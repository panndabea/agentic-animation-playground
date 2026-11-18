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
