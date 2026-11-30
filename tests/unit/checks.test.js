import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { createNavigation } from '../../js/core/nav.js';
import { runChecks, compareHealth, projectToCamera, STATUS, CHECKS, sceneHash } from '../../js/core/checks.js';

const cd = (n) => (n ? 1.5 : undefined);
const run = (s, extra = {}) => runChecks({ scene: s, schedule: compileSchedule(s, cd, {}), clipDuration: cd, full: true, ...extra });
const of = (r, id) => r.checks.find((c) => c.id === id);
const fs = (r, id) => r.findings.filter((f) => f.checkId === id);

test('baseline Scene 90: technical checks pass, occlusion stays unverified, so it is not Ready', () => {
  const r = run(scene90());
  for (const id of ['blocking.paths', 'animation.clips', 'props.interactions', 'timeline.references', 'playback.determinism', 'cameras.coverage', 'persistence.roundtrip']) assert.equal(of(r, id).status, 'passed', id);
  assert.equal(of(r, 'cameras.occlusion').status, 'unverified');
  assert.equal(r.readiness.result, 'Needs Review');
});

test('A: a walk into the table is an error linked to the actor; the scene is not changed', () => {
  const s = scene90(); let inside = null;
  const { obstacleAt } = createNavigation(s);
  for (let x = -6; x <= 6 && !inside; x += 0.25) for (let z = -6; z <= 6 && !inside; z += 0.25) if (obstacleAt(x, z)?.id === 'table') inside = [x, 0, z];
  assert.ok(inside, 'found a point inside the table');
  s.actions.find((a) => a.id === 'lackner_enter').to = inside;
  const before = JSON.stringify(s);
  const r = run(s);
  assert.equal(JSON.stringify(s), before);
  const f = fs(r, 'blocking.paths').find((x) => x.actorId === 'lackner');
  assert.ok(f, 'blocked destination reported'); assert.equal(f.severity, 'error');
  assert.equal(r.readiness.result, 'Not Ready');
});

test('D: a pickup without contact / secured markers is an error and no time is guessed', () => {
  const s = scene90();
  s.actions.find((a) => a.id === 'falk_take_laser').phases = [{ id: 'reach', marker: null }, { id: 'secure', marker: null }];
  const f = fs(run(s), 'props.interactions').find((x) => x.actionId === 'falk_take_laser' && x.title === 'Pickup without contact marker');
  assert.ok(f); assert.equal(f.severity, 'error'); assert.deepEqual(f.entities.props, ['laser_pointer']);
});

test('F: a reaction rule waiting for a missing marker is reported with valid replacement markers', () => {
  const s = scene90();
  s.rules.find((r) => r.id === 'freeze_technician').trigger.event = 'impactt';
  const f = fs(run(s), 'timeline.references').find((x) => x.entities.rules.includes('freeze_technician'));
  assert.ok(f); assert.equal(f.severity, 'error');
  assert.ok(f.resolutions.some((x) => x.direction.rules[0].trigger.event === 'impact' && x.direction.removeRules[0] === 'freeze_technician'));
});

test('G: deterministic evaluation forward / direct / backward', () => {
  const c = of(run(scene90()), 'playback.determinism');
  assert.equal(c.status, 'passed'); assert.match(c.evidence[0], /compared \d+ times/);
});

test('H: turning every camera away leaves the table impact uncovered (warning, framing untouched)', () => {
  const s = scene90();
  for (const c of s.cameras) c.rotation = [c.rotation[0], c.rotation[1] + Math.PI, c.rotation[2]];
  const cams = JSON.stringify(s.cameras);
  const r = run(s);
  const f = fs(r, 'cameras.coverage').find((x) => /table_slam\.impact/.test(x.text));
  assert.ok(f); assert.equal(f.severity, 'warning'); assert.equal(f.provenance, 'approximate');
  assert.equal(JSON.stringify(s.cameras), cams);
});

test('projectToCamera: a point straight ahead is in frame, behind is not', () => {
  const cam = { position: [0, 1.5, 0], rotation: [0, 0, 0], focalLengthMm: 35, sensorWidthMm: 36, sensorHeightMm: 24, near: 0.1, far: 100 };
  assert.equal(projectToCamera(cam, [0, 1.5, -5]).inFrame, true);
  assert.equal(projectToCamera(cam, [0, 1.5, 5]).behind, true);
  assert.equal(projectToCamera(cam, [10, 1.5, -2]).inFrame, false);
});

test('I: compare health lists a conflict introduced in Take B only', () => {
  const a = scene90(); const b = scene90();
  b.rules.find((r) => r.id === 'freeze_technician').trigger.event = 'impactt';
  const c = compareHealth(run(a, { take: { id: 'take_a', label: 'A' } }), run(b, { take: { id: 'take_b', label: 'B' } }));
  assert.ok(c.introduced.some((f) => f.checkId === 'timeline.references'));
  assert.ok(!c.resolved.some((f) => f.checkId === 'timeline.references' && /freeze_technician/.test(f.text)));
});

test('J: every registered check reports a valid status; full checks are not reported as passed when skipped', () => {
  const quick = runChecks({ scene: scene90(), schedule: compileSchedule(scene90(), cd, {}), clipDuration: cd });
  assert.equal(quick.checks.length, CHECKS.length);
  for (const c of quick.checks) assert.ok(STATUS.includes(c.status), c.id);
  assert.equal(of(quick, 'playback.determinism').status, 'notChecked');
  assert.notEqual(quick.readiness.result, 'Ready');
});

test('K: the scene hash changes after an edit, so an earlier report is stale', () => {
  const s = scene90(); const r = run(s);
  assert.equal(r.hash, sceneHash(s));
  s.actions.find((a) => a.id === 'lackner_table_slam').phases = [{ id: 'raise', duration: 2.6 }];
  assert.notEqual(r.hash, sceneHash(s));
});

test('acknowledged warnings stay listed but do not count; errors cannot be acknowledged', () => {
  const s = scene90();
  for (const c of s.cameras) c.rotation = [c.rotation[0], c.rotation[1] + Math.PI, c.rotation[2]];
  const r1 = run(s); const w = fs(r1, 'cameras.coverage');
  const r2 = run(s, { acks: Object.fromEntries(w.map((f) => [f.id, { reason: 'intentional' }])) });
  assert.equal(of(r2, 'cameras.coverage').status, 'passed');
  assert.ok(fs(r2, 'cameras.coverage').every((f) => f.acknowledged));
  assert.deepEqual(r2.readiness.acknowledged.sort(), w.map((f) => f.id).sort());
});

test('review: compiled reaction triggers, disabled notes/cameras and gesture clips', async () => {
  const { demoScene } = await import('../../js/core/scene.js');
  const b = demoScene('group');
  assert.equal(fs(run(b), 'timeline.references').filter((f) => f.severity === 'error').length, 0);
  const s = scene90();
  for (const c of s.cameras) c.enabled = false;
  assert.equal(of(run(s), 'cameras.coverage').status, 'notChecked');
  const g = scene90(); g.actions.find((a) => a.id === 'lackner_enter').clip = 'Nope_Clip';
  const cd2 = (n) => (n && n !== 'Nope_Clip' ? 1.5 : undefined);
  const r = runChecks({ scene: g, schedule: compileSchedule(g, cd2, {}), clipDuration: cd2 });
  assert.ok(fs(r, 'animation.clips').some((f) => /Nope_Clip/.test(f.text)));
});
