import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { mediaPipeToBody } from '../../js/mocap/landmarks.js';
import { DRIVEN_BONES, missingBones, rigSignature } from '../../js/mocap/rig.js';
import { Retargeter } from '../../js/mocap/retarget.js';
import { Calibrator } from '../../js/mocap/calibrate.js';

/** Rig definition straight from the GLB JSON chunk (no DOM needed). */
export function rigFromGlb(path) {
  const b = fs.readFileSync(path); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
  const joints = new Set(j.skins[0].joints);
  const bones = [];
  const visit = (i, parent) => {
    const n = j.nodes[i];
    bones.push({ name: n.name, parent, translation: n.translation || [0, 0, 0], rotation: n.rotation || [0, 0, 0, 1], scale: n.scale || [1, 1, 1] });
    for (const c of n.children || []) if (joints.has(c)) visit(c, n.name);
  };
  visit(j.nodes.findIndex((n) => n.name === 'root'), null);
  return { id: 'quaternius-ual-ue', bones };
}
const seq = JSON.parse(fs.readFileSync('data/mocap/synthetic-sequence.json', 'utf8'));
const frameAt = (i) => mediaPipeToBody({ timestamp: (i * 1000) / seq.fps, world: seq.frames[i].map(([x, y, z, visibility]) => ({ x, y, z, visibility })) });

test('both playground mannequins carry the canonical motion skeleton', () => {
  for (const k of ['m', 'f']) assert.deepEqual(missingBones(rigFromGlb(`assets/characters/mannequin-${k}.glb`)), [], k);
  assert.match(rigSignature(rigFromGlb('assets/characters/mannequin-m.glb')), /^[0-9a-f]{8}$/);
});

test('retargeter maps the synthetic performance onto the UE mannequin: finite, unit, varying arm rotations', () => {
  const def = rigFromGlb('assets/characters/mannequin-m.glb');
  const rt = new Retargeter(def);
  const cal = new Calibrator(def);
  let calibration = null;
  for (let i = 0; i < 90 && !calibration; i++) { const f = frameAt(0); f.timestamp = i * 33; calibration = cal.addFrame(f).result || null; }
  assert.ok(calibration, 'calibrates on a still neutral pose');
  const arm = [];
  for (let i = 0; i < seq.frames.length; i += 3) {
    const r = rt.solve(frameAt(i), calibration, 0.1);
    for (const n of DRIVEN_BONES) { const q = r.rotations.get(n); assert.ok([q.x, q.y, q.z, q.w].every(Number.isFinite), n); assert.ok(Math.abs(q.length() - 1) < 1e-6); }
    arm.push(r.rotations.get('upperarm_r').clone());
  }
  const spread = Math.max(...arm.map((q) => q.angleTo(arm[0])));
  assert.ok(spread > 0.5, `right upper arm moves (max ${spread.toFixed(2)} rad)`);
  // neutral frame stays close to the rest pose for the torso
  const r0 = new Retargeter(def).solve(frameAt(0), calibration, 0.1);
  const rest = new THREE.Quaternion().fromArray(def.bones.find((b) => b.name === 'pelvis').rotation);
  assert.ok(r0.rotations.get('pelvis').angleTo(rest) < 0.2);
});

import { motionFromSamples, processed, toAnimationClip, clipMarkersOf, addMarker, findGaps, validateMotion, compatibility, clipName } from '../../js/mocap/motion.js';

function recorded(def, n = 120) {
  const rt = new Retargeter(def); const samples = [];
  for (let i = 0; i < n; i++) { const f = frameAt(i); if (i >= 50 && i < 62) f.visibility = f.visibility.map(() => 0.1); const r = rt.solve(f, undefined, 1 / 30); samples.push({ t: i / 30, rotations: r.rotations, hipsY: 0, confidence: r.confidence }); }
  return samples;
}

test('C/D/M: raw capture preserved, trim/smoothing non-destructive, markers survive trim and JSON round trip, gaps flagged (N)', () => {
  const def = rigFromGlb('assets/characters/mannequin-m.glb');
  const samples = recorded(def);
  const gaps = findGaps(samples.map((s) => s.t), samples.map((s) => [...s.confidence.values()].reduce((a, b) => a + b, 0) / s.confidence.size));
  assert.equal(gaps.length, 1); assert.ok(gaps[0].start > 1.5 && gaps[0].end < 2.2);
  const m = motionFromSamples(samples, { name: 'Hesitant Phone Reach', gaps });
  assert.equal(m.meta.needsReview, true);
  const rawCopy = JSON.stringify(m.raw);
  const contact = addMarker(m, { type: 'contact', label: 'phone contact', time: 2.5 });
  m.edit = { trimStart: 0.5, trimEnd: 3.5, smoothing: 'strong', speed: 1 };
  const p = processed(m); const r = processed(m, { raw: true });
  assert.ok(Math.abs(p.duration - 3) < 0.05);
  assert.equal(JSON.stringify(m.raw), rawCopy, 'raw capture untouched');
  const diff = Math.max(...p.rot.upperarm_r.map((q, i) => new THREE.Quaternion().fromArray(q).angleTo(new THREE.Quaternion().fromArray(r.rot.upperarm_r[i + 15]))));
  assert.ok(diff > 0.001, 'smoothing changes the processed motion');
  assert.ok(Math.abs(p.markers[0].clipTime - 2.0) < 1e-6);
  const clip = toAnimationClip(m, [0, 0.05, 0.9]);
  assert.equal(clip.name, clipName(m.id)); assert.ok(Math.abs(clip.duration - p.duration) < 1e-9);
  assert.ok(clip.tracks.some((t) => t.name === 'upperarm_r.quaternion'));
  assert.ok(Math.abs(clipMarkersOf(m)[0].normalizedTime - 2 / 3) < 0.02);
  const back = validateMotion(JSON.parse(JSON.stringify(m)));
  assert.ok(back.ok, back.errors?.join(';'));
  assert.deepEqual(back.motion.markers, [contact]); assert.equal(back.motion.name, 'Hesitant Phone Reach');
  assert.equal(validateMotion({ format: 'x' }).ok, false);
  assert.ok(compatibility(m, rigFromGlb('assets/characters/mannequin-f.glb')).ok);
  assert.deepEqual(compatibility(m, { bones: def.bones.filter((b) => b.name !== 'hand_r') }).missing, ['hand_r']);
});
