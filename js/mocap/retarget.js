// Body-space landmarks → local bone rotations of the mannequin. Ported from
// panndabea/motion-recorder (MIT). Every driven bone is solved in model space as D * restModel,
// where D rotates the bone's rest direction (measured on the rig via its landmark anchors) onto the
// tracked direction; pelvis/chest/head use full frames, upper arms/thighs a hinge-plane twist.
import * as THREE from 'three';
import { BONES, DRIVEN_BONES, ROOT_MOTION_BONE, forwardKinematics, rigLandmarks } from './rig.js';
import { LM } from './landmarks.js';

export function identityCalibration() {
  return { correction: new THREE.Quaternion(), chestOffset: new THREE.Quaternion(), headOffset: new THREE.Quaternion(), legsTracked: true };
}
export const DEFAULT_RETARGET_OPTIONS = { minVisibility: 0.5, holdTime: 0.6, releaseTau: 0.6, grounding: true };

export function basisFromXY(x, yHint, out = new THREE.Quaternion()) {
  const bx = x.clone().normalize(); const bz = new THREE.Vector3().crossVectors(bx, yHint).normalize(); const by = new THREE.Vector3().crossVectors(bz, bx);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz));
}
export function basisFromXZ(x, zHint, out = new THREE.Quaternion()) {
  const bx = x.clone().normalize(); const by = new THREE.Vector3().crossVectors(zHint, bx).normalize(); const bz = new THREE.Vector3().crossVectors(bx, by);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz));
}
const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);

export function segmentFrames(p) {
  const hipMid = mid(p[LM.leftHip], p[LM.rightHip]); const shoulderMid = mid(p[LM.leftShoulder], p[LM.rightShoulder]);
  const up = shoulderMid.clone().sub(hipMid); const earMid = mid(p[LM.leftEar], p[LM.rightEar]);
  return {
    hips: basisFromXY(p[LM.leftHip].clone().sub(p[LM.rightHip]), up),
    chest: basisFromXY(p[LM.leftShoulder].clone().sub(p[LM.rightShoulder]), up),
    head: basisFromXZ(p[LM.leftEar].clone().sub(p[LM.rightEar]), p[LM.nose].clone().sub(earMid)),
  };
}

const AIMS = [
  { bone: BONES.upperArmL, from: LM.leftShoulder, to: LM.leftElbow, needs: [LM.leftShoulder, LM.leftElbow], hingeChild: { bone: BONES.forearmL, to: LM.leftWrist } },
  { bone: BONES.forearmL, from: LM.leftElbow, to: LM.leftWrist, needs: [LM.leftElbow, LM.leftWrist] },
  { bone: BONES.handL, from: LM.leftWrist, to: [LM.leftIndex, LM.leftPinky], needs: [LM.leftWrist, LM.leftIndex, LM.leftPinky] },
  { bone: BONES.upperArmR, from: LM.rightShoulder, to: LM.rightElbow, needs: [LM.rightShoulder, LM.rightElbow], hingeChild: { bone: BONES.forearmR, to: LM.rightWrist } },
  { bone: BONES.forearmR, from: LM.rightElbow, to: LM.rightWrist, needs: [LM.rightElbow, LM.rightWrist] },
  { bone: BONES.handR, from: LM.rightWrist, to: [LM.rightIndex, LM.rightPinky], needs: [LM.rightWrist, LM.rightIndex, LM.rightPinky] },
  { bone: BONES.thighL, from: LM.leftHip, to: LM.leftKnee, needs: [LM.leftHip, LM.leftKnee], hingeChild: { bone: BONES.shinL, to: LM.leftAnkle } },
  { bone: BONES.shinL, from: LM.leftKnee, to: LM.leftAnkle, needs: [LM.leftKnee, LM.leftAnkle] },
  { bone: BONES.footL, from: LM.leftAnkle, to: LM.leftFootIndex, needs: [LM.leftAnkle, LM.leftFootIndex] },
  { bone: BONES.thighR, from: LM.rightHip, to: LM.rightKnee, needs: [LM.rightHip, LM.rightKnee], hingeChild: { bone: BONES.shinR, to: LM.rightAnkle } },
  { bone: BONES.shinR, from: LM.rightKnee, to: LM.rightAnkle, needs: [LM.rightKnee, LM.rightAnkle] },
  { bone: BONES.footR, from: LM.rightAnkle, to: LM.rightFootIndex, needs: [LM.rightAnkle, LM.rightFootIndex] },
];
const LEG_BONES = new Set([BONES.thighL, BONES.shinL, BONES.footL, BONES.thighR, BONES.shinR, BONES.footR]);
const TORSO_NEEDS = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip];
const HEAD_NEEDS = [LM.nose, LM.leftEar, LM.rightEar];
const SPINE_WEIGHTS = [[BONES.spine1, 1 / 3], [BONES.spine2, 2 / 3], [BONES.spine3, 1]];
const FOOT_POINTS = [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFootIndex, LM.rightFootIndex];
const pick = (p, ref) => (typeof ref === 'number' ? p[ref].clone() : mid(p[ref[0]], p[ref[1]]));
const smoothstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export class Retargeter {
  constructor(def, options = {}) {
    this.def = def; this.options = { ...DEFAULT_RETARGET_OPTIONS, ...options };
    this.bones = new Map(def.bones.map((b) => [b.name, b]));
    const missing = [...DRIVEN_BONES, BONES.root].filter((b) => !this.bones.has(b));
    if (missing.length) throw new Error(`Rig is missing required bones: ${missing.join(', ')}`);
    this.restLocal = new Map(def.bones.map((b) => [b.name, new THREE.Quaternion().fromArray(b.rotation)]));
    this.restFk = forwardKinematics(def);
    this.restModel = new Map([...this.restFk].map(([n, t]) => [n, t.quaternion.clone()]));
    const restLm = rigLandmarks(this.restFk, this.restFk);
    this.restDir = new Map(AIMS.map((a) => [a.bone, pick(restLm, a.to).sub(pick(restLm, a.from)).normalize()]));
    this.restBend = new Map();
    for (const aim of AIMS) {
      if (!aim.hingeChild) continue;
      const pd = this.restDir.get(aim.bone); const cd = this.restDir.get(aim.hingeChild.bone);
      const bend = cd.clone().sub(pd.clone().multiplyScalar(cd.dot(pd)));
      if (bend.lengthSq() < 1e-10) throw new Error(`Rest pose of ${aim.bone} has no bend direction`);
      this.restBend.set(aim.bone, bend.normalize().applyQuaternion(this.restModel.get(aim.bone).clone().invert()));
    }
    this.restFrames = segmentFrames(restLm);
    this.restGroundY = Math.min(...FOOT_POINTS.map((i) => restLm[i].y));
    this.reset();
  }

  reset() {
    this.lastLocal = new Map(DRIVEN_BONES.map((n) => [n, this.restLocal.get(n).clone()]));
    this.lostFor = new Map(DRIVEN_BONES.map((n) => [n, 0]));
    this.groundOffset = 0;
  }

  /** frame: { points: Vector3[] (body space), visibility: number[] }. Returns local rotations + confidence. */
  solve(frame, calibration = identityCalibration(), dt = 1 / 30) {
    const o = this.options;
    const points = frame.points.map((p) => p.clone().applyQuaternion(calibration.correction));
    const vis = frame.visibility; const visible = (ids) => ids.every((i) => (vis[i] ?? 0) >= o.minVisibility);
    const model = new Map(); const local = new Map(); const confidence = new Map();
    model.set(BONES.root, this.restModel.get(BONES.root).clone());
    const parentOf = (b) => this.bones.get(b).parent;
    const setFromModel = (bone, q) => { model.set(bone, q); local.set(bone, model.get(parentOf(bone)).clone().invert().multiply(q)); };
    const ensureParentChain = (bone) => {
      const parent = parentOf(bone);
      if (!model.has(parent)) { ensureParentChain(parent); model.set(parent, model.get(parentOf(parent)).clone().multiply(this.restLocal.get(parent))); }
    };
    const hold = (bone) => {
      const lost = (this.lostFor.get(bone) ?? 0) + dt; this.lostFor.set(bone, lost);
      const last = this.lastLocal.get(bone);
      if (lost > o.holdTime) last.slerp(this.restLocal.get(bone), 1 - Math.exp(-dt / o.releaseTau));
      ensureParentChain(bone);
      setFromModel(bone, model.get(parentOf(bone)).clone().multiply(last));
      confidence.set(bone, 0);
    };
    const accept = (bone) => { this.lastLocal.get(bone).copy(local.get(bone)); this.lostFor.set(bone, 0); confidence.set(bone, 1); };

    const torsoVisible = visible(TORSO_NEEDS);
    let dChest = new THREE.Quaternion();
    if (torsoVisible) {
      const f = segmentFrames(points);
      const dHips = f.hips.clone().multiply(this.restFrames.hips.clone().invert());
      dChest = f.chest.clone().multiply(this.restFrames.chest.clone().invert()).multiply(calibration.chestOffset.clone().invert());
      setFromModel(BONES.hips, dHips.clone().multiply(this.restModel.get(BONES.hips))); accept(BONES.hips);
      for (const [bone, w] of SPINE_WEIGHTS) { const d = new THREE.Quaternion().slerpQuaternions(dHips, dChest, w); setFromModel(bone, d.multiply(this.restModel.get(bone))); accept(bone); }
    } else { hold(BONES.hips); for (const [bone] of SPINE_WEIGHTS) hold(bone); }

    if (torsoVisible && visible(HEAD_NEEDS)) {
      const f = segmentFrames(points);
      const dHead = f.head.clone().multiply(this.restFrames.head.clone().invert()).multiply(calibration.headOffset.clone().invert());
      const dNeck = new THREE.Quaternion().slerpQuaternions(dChest, dHead, 0.5);
      setFromModel(BONES.neck, dNeck.multiply(this.restModel.get(BONES.neck))); accept(BONES.neck);
      setFromModel(BONES.head, dHead.clone().multiply(this.restModel.get(BONES.head))); accept(BONES.head);
    } else { hold(BONES.neck); hold(BONES.head); }

    for (const aim of AIMS) {
      if ((LEG_BONES.has(aim.bone) && !calibration.legsTracked) || !visible(aim.needs)) { hold(aim.bone); continue; }
      ensureParentChain(aim.bone);
      const q0 = model.get(parentOf(aim.bone)).clone().multiply(this.restLocal.get(aim.bone));
      const restToNow = q0.clone().multiply(this.restModel.get(aim.bone).clone().invert());
      const d0 = this.restDir.get(aim.bone).clone().applyQuaternion(restToNow);
      const target = pick(points, aim.to).sub(pick(points, aim.from));
      if (target.lengthSq() < 1e-10) { hold(aim.bone); continue; }
      target.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(d0, target).multiply(q0);
      if (aim.hingeChild && visible([aim.hingeChild.to])) {
        const child = pick(points, aim.hingeChild.to).sub(pick(points, aim.to)).normalize();
        const perp = child.clone().sub(target.clone().multiplyScalar(child.dot(target)));
        const w = smoothstep(0.08, 0.3, perp.length());
        if (w > 0) {
          perp.normalize();
          const bendNow = this.restBend.get(aim.bone).clone().applyQuaternion(q);
          const twist = Math.atan2(new THREE.Vector3().crossVectors(bendNow, perp).dot(target), bendNow.dot(perp));
          q.premultiply(new THREE.Quaternion().setFromAxisAngle(target, twist * w));
        }
      }
      setFromModel(aim.bone, q.normalize()); accept(aim.bone);
    }

    const translations = new Map();
    if (o.grounding) {
      const legsOk = calibration.legsTracked && [...LEG_BONES].every((b) => confidence.get(b) === 1);
      const lm = rigLandmarks(forwardKinematics(this.def, { rotations: local, translations: new Map() }), this.restFk);
      const lowest = Math.min(...FOOT_POINTS.map((i) => lm[i].y));
      const target = legsOk ? this.restGroundY - lowest : 0;
      this.groundOffset += (target - this.groundOffset) * (1 - Math.exp(-dt / 0.08));
      const rootInv = this.restModel.get(BONES.root).clone().invert();
      const hipsRest = new THREE.Vector3().fromArray(this.bones.get(ROOT_MOTION_BONE).translation);
      translations.set(ROOT_MOTION_BONE, hipsRest.add(new THREE.Vector3(0, this.groundOffset, 0).applyQuaternion(rootInv)));
    }
    const rotations = new Map(DRIVEN_BONES.map((n) => [n, local.get(n).clone().normalize()]));
    return { rotations, translations, confidence, groundOffset: this.groundOffset };
  }
}
