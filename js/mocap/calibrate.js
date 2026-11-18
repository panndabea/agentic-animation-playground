// Neutral-pose calibration: the performer stands upright facing the camera and holds still; the
// averaged torso orientation is mapped onto the rest pose. Ported from panndabea/motion-recorder (MIT).
import * as THREE from 'three';
import { forwardKinematics, rigLandmarks } from './rig.js';
import { identityCalibration, segmentFrames } from './retarget.js';
import { LM } from './landmarks.js';

const REQUIRED = [[LM.leftShoulder, 'left shoulder'], [LM.rightShoulder, 'right shoulder'], [LM.leftHip, 'left hip'], [LM.rightHip, 'right hip'], [LM.nose, 'head']];
const LEGS = [LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle];

function averageQuaternion(qs) {
  const ref = qs[0]; let x = 0; let y = 0; let z = 0; let w = 0;
  for (const q of qs) { const s = q.dot(ref) < 0 ? -1 : 1; x += q.x * s; y += q.y * s; z += q.z * s; w += q.w * s; }
  return new THREE.Quaternion(x, y, z, w).normalize();
}

export class Calibrator {
  constructor(def, options = {}) {
    this.options = { holdSeconds: 1.5, minVisibility: 0.65, maxDeviationDeg: 7, ...options };
    const fk = forwardKinematics(def); this.rest = segmentFrames(rigLandmarks(fk, fk)); this.reset();
  }
  reset() { this.samples = []; this.resets = { missing: 0, deviation: 0 }; }
  addFrame(frame) {
    const o = this.options;
    const missing = REQUIRED.filter(([i]) => (frame.visibility[i] ?? 0) < o.minVisibility).map(([, n]) => n);
    if (missing.length) { this.resets.missing++; this.samples = []; return { status: { phase: 'waiting', progress: 0, missing, message: `Step back so the camera sees your ${missing.join(', ')}.` } }; }
    const legs = LEGS.every((i) => (frame.visibility[i] ?? 0) >= o.minVisibility);
    const f = segmentFrames(frame.points);
    if (this.samples.length) {
      const dev = Math.max(averageQuaternion(this.samples.map((s) => s.hips)).angleTo(f.hips), averageQuaternion(this.samples.map((s) => s.chest)).angleTo(f.chest)) * (180 / Math.PI);
      if (dev > o.maxDeviationDeg) { this.resets.deviation++; this.lastDeviation = dev; this.samples = []; }
    }
    this.samples.push({ t: frame.timestamp, ...f, legs });
    const progress = Math.min(1, (frame.timestamp - this.samples[0].t) / 1000 / o.holdSeconds);
    const legNote = legs ? '' : ' Legs not fully visible: legs will stay in rest pose.';
    if (progress < 1) return { status: { phase: 'holding', progress, missing: [], message: `Stand upright facing the camera and hold still…${legNote}` } };
    const measured = { hips: averageQuaternion(this.samples.map((s) => s.hips)), chest: averageQuaternion(this.samples.map((s) => s.chest)), head: averageQuaternion(this.samples.map((s) => s.head)) };
    const legsTracked = this.samples.filter((s) => s.legs).length >= this.samples.length * 0.8;
    this.samples = [];
    return { status: { phase: 'done', progress: 1, missing: [], message: legsTracked ? 'Calibrated (full body).' : 'Calibrated (upper body only).' }, result: calibrationFromFrames(this.rest, measured, legsTracked) };
  }
}

export function calibrationFromFrames(rest, measured, legsTracked) {
  const c = identityCalibration();
  c.correction = rest.hips.clone().multiply(measured.hips.clone().invert());
  const dOf = (m, r) => c.correction.clone().multiply(m).multiply(r.clone().invert());
  const dHips = dOf(measured.hips, rest.hips); const dChest = dOf(measured.chest, rest.chest); const dHead = dOf(measured.head, rest.head);
  c.chestOffset = dHips.clone().invert().multiply(dChest);
  c.headOffset = dChest.clone().multiply(c.chestOffset.clone().invert()).invert().multiply(dHead);
  c.legsTracked = legsTracked;
  return c;
}
export const serializeCalibration = (c) => ({ correction: c.correction.toArray(), chestOffset: c.chestOffset.toArray(), headOffset: c.headOffset.toArray(), legsTracked: c.legsTracked });
export const parseCalibration = (j) => ({ correction: new THREE.Quaternion().fromArray(j.correction), chestOffset: new THREE.Quaternion().fromArray(j.chestOffset), headOffset: new THREE.Quaternion().fromArray(j.headOffset), legsTracked: !!j.legsTracked });
