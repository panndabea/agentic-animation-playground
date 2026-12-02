import { test } from 'node:test';
import assert from 'node:assert/strict';
import { torsoOffset, hipFromMarker, processedRoot, mappedRoot } from '../../js/mocap/root-motion.js';
import { motionFromSamples, processed, validateMotion } from '../../js/mocap/motion.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { validateScene, validateDirection } from '../../js/core/validate.js';
import { demoScene, serialize } from '../../js/core/scene.js';
import { trajectoryError, trajectorySpaceError } from '../../js/core/trajectory.js';
import { createNavigation } from '../../js/core/nav.js';
import { applyOverlay, diffScenes } from '../../js/core/takes.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
function motion() {
  const m = motionFromSamples(Array.from({ length: 21 }, (_, i) => ({ t: i / 10, rotations: new Map(), confidence: new Map() })));
  m.root = { version: 1, mount: 'chest', markerMm: 150, hfovDeg: 63, samples: Array.from({ length: 11 }, (_, i) => ({ time: i / 5, position: [Math.max(0, i / 5 - 1), 0, 0] })) };
  m.edit.path = { enabled: true, yawDeg: 0, scale: 1, offsetX: 0, offsetZ: 0 };
  return m;
}
const cd = (clip) => clip === 'mocap:route' ? 2 : 1;
const trajectory = [{ time: 0, position: [0, 0, 0] }, { time: 1, position: [0, 0, 0] }, { time: 2, position: [1, 0, 0] }];
function scene() {
  const s = demoScene('gallery'); s.actions = [{ id: 'recorded_walk', actorId: 'a1', type: 'walk', clip: 'mocap:route', start: 1, speed: 1, repeats: 1, to: [1, 0, 0], trajectory, markers: [{ id: 'contact', normalizedTime: 0.75 }] }];
  return s;
}

test('a chest lean cancels out of measured hip translation; a true step remains; missing body anchors stay unknown', () => {
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 1 }));
  world[11] = { x: -0.2, y: -0.6, z: 0, visibility: 1 }; world[12] = { x: 0.2, y: -0.6, z: 0, visibility: 1 };
  const a = torsoOffset(world); const root = [0.1, 0.8, 2];
  const initial = hipFromMarker(root.map((v, k) => v + a[k]), a);
  world[11].z = world[12].z = -0.3;
  const b = torsoOffset(world); const bent = hipFromMarker(root.map((v, k) => v + b[k]), b);
  initial.forEach((v, k) => near(v, bent[k]));
  const moved = hipFromMarker(root.map((v, k) => v + b[k] + (k === 0 ? 1 : 0)), b); near(moved[0] - initial[0], 1);
  world[11].visibility = 0; assert.equal(torsoOffset(world), null); assert.equal(hipFromMarker(root, null), null);
  assert.deepEqual(torsoOffset(undefined, 'hip'), [0, 0, 0]);
});

test('root trim, speed, scale, rotation and offset preserve raw samples and match the processed clip duration', () => {
  const m = motion(); const raw = JSON.stringify(m.root);
  m.edit.trimStart = 0.4; m.edit.trimEnd = 1.6; m.edit.speed = 2;
  Object.assign(m.edit.path, { yawDeg: 90, scale: 2, offsetX: 1, offsetZ: -1 });
  const p = mappedRoot(m, [2, 0, 3]); near(p.duration, processed(m).duration);
  assert.equal(p.gaps.length, 0); near(p.points[0].position[0], 3); near(p.points.at(-1).position[2], 0.8);
  assert.equal(JSON.stringify(m.root), raw);
});

test('root loss is not bridged; trimming away a loss recovers a usable path; import validates v2 and retains v1 compatibility', () => {
  const m = motion(); m.root.samples[5].position = null;
  assert.ok(processedRoot(m).gaps.length > 0);
  m.edit.trimStart = 1.4; assert.equal(processedRoot(m).gaps.length, 0);
  const restored = validateMotion(JSON.parse(JSON.stringify(m))); assert.equal(restored.ok, true); assert.deepEqual(restored.motion.root, m.root);
  const broken = structuredClone(m); broken.root.samples[2].time = -1; assert.equal(validateMotion(broken).ok, false);
  const old = motion(); delete old.root; delete old.edit.path; old.version = 1; assert.equal(validateMotion(old).ok, true);
  old.root = m.root; assert.equal(validateMotion(old).ok, false);
});

test('recorded timed walks preserve pauses, markers, speed and end placement across arbitrary seeks and freezes', () => {
  const s = scene(); const before = JSON.stringify(s); const sch = compileSchedule(s, cd);
  const at = (t) => evaluateSceneAt(sch, s, t).actors.a1;
  near(at(1.75).position[0], 0); near(at(2.5).position[0], 0.5); near(at(4).position[0], 1);
  const state = at(2.5); at(4); assert.deepEqual(at(2.5), state);
  near(sch.events.find((e) => e.event === 'contact').time, 2.5); assert.equal(JSON.stringify(s), before);
  s.rules = [{ id: 'stop', trigger: { actorId: 'a1', actionId: 'recorded_walk', event: 'contact' }, targetActorId: 'a1', reaction: { type: 'freeze' } }];
  const frozen = compileSchedule(s, cd); const a = evaluateSceneAt(frozen, s, 4).actors.a1;
  near(a.position[0], 0.5); near(a.localTime, 1.5); assert.ok(a.frozenBy);
  s.rules = []; s.actions[0].speed = 2; const fast = compileSchedule(s, cd);
  near(evaluateSceneAt(fast, s, 1.75).actors.a1.position[0], 0.5); near(fast.segments[0].end, 2);
});

test('path actions survive validation and Take overlays; malformed times and mismatched destinations are rejected', () => {
  const s = scene(); const imported = validateScene(serialize(s), cd); assert.equal(imported.ok, true);
  assert.deepEqual(imported.scene.actions[0].trajectory, trajectory);
  const base = scene(); base.actions = []; const ops = diffScenes(base, s); const take = applyOverlay(base, ops);
  assert.equal(base.actions.length, 0); assert.deepEqual(take.scene.actions[0].trajectory, trajectory);
  const ctx = { scene: base, clipDuration: cd, clipMarkers: {}, source: 'json' };
  assert.equal(validateDirection({ actions: s.actions }, ctx).ok, true);
  const bad = structuredClone(s.actions[0]); bad.trajectory[1].time = 3;
  assert.equal(validateDirection({ actions: [bad] }, ctx).ok, false);
  assert.equal(validateScene(serialize({ ...s, actions: [bad] }), cd).scene.actions.length, 0);
  assert.ok(trajectoryError([{ time: 0, position: [0, 0, 0] }, { time: 2, position: [99, 0, 0] }], 2));
});

test('recorded paths check the whole segment against current-scene obstacles instead of replacing it with an A* route', () => {
  const s = demoScene('gallery');
  s.setPieces = [{ id: 'table', kind: 'table', position: [0, 0, 0], rotationY: 0, scale: [1, 1, 1] }];
  const p = [{ time: 0, position: [-3, 0, 0] }, { time: 2, position: [3, 0, 0] }];
  assert.ok(trajectorySpaceError(p, createNavigation(s)));
  assert.equal(trajectorySpaceError(p, createNavigation({ ...s, setPieces: [] })), null);
});
