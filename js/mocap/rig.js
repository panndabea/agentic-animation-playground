// Skeleton description, forward kinematics and landmark anchors of the playground mannequins
// (Quaternius UAL, UE-style bone names). Ported from panndabea/motion-recorder (MIT), remapped from
// the Rigify names used there.
import * as THREE from 'three';
import { LANDMARK_COUNT, LM } from './landmarks.js';

export const RIG_ID = 'quaternius-ual-ue';

export const BONES = {
  root: 'root', hips: 'pelvis', spine1: 'spine_01', spine2: 'spine_02', spine3: 'spine_03', neck: 'neck_01', head: 'Head',
  upperArmL: 'upperarm_l', forearmL: 'lowerarm_l', handL: 'hand_l', upperArmR: 'upperarm_r', forearmR: 'lowerarm_r', handR: 'hand_r',
  thighL: 'thigh_l', shinL: 'calf_l', footL: 'foot_l', toeL: 'ball_l', thighR: 'thigh_r', shinR: 'calf_r', footR: 'foot_r', toeR: 'ball_r',
  pinky1L: 'pinky_01_l', index1L: 'index_01_l', thumb3L: 'thumb_03_l', pinky1R: 'pinky_01_r', index1R: 'index_01_r', thumb3R: 'thumb_03_r',
};

/** Bones written by the retargeter and stored in recordings (canonical motion skeleton). */
export const DRIVEN_BONES = [
  BONES.hips, BONES.spine1, BONES.spine2, BONES.spine3, BONES.neck, BONES.head,
  BONES.upperArmL, BONES.forearmL, BONES.handL, BONES.upperArmR, BONES.forearmR, BONES.handR,
  BONES.thighL, BONES.shinL, BONES.footL, BONES.thighR, BONES.shinR, BONES.footR,
];
export const ROOT_MOTION_BONE = BONES.hips;

/** Pure skeleton description from a three.js bone hierarchy (parents first). */
export function rigDefinitionFromBones(id, rootBone) {
  const bones = [];
  const visit = (bone, parent) => {
    bones.push({ name: bone.name, parent, translation: bone.position.toArray(), rotation: bone.quaternion.toArray(), scale: bone.scale.toArray() });
    for (const c of bone.children) if (c.isBone) visit(c, bone.name);
  };
  visit(rootBone, null);
  return { id, bones };
}
export function rigDefinitionFromModel(model, id = RIG_ID) {
  let root = null;
  model.traverse((o) => { if (!root && o.isBone && o.name === BONES.root) root = o; });
  if (!root) throw new Error('Character has no "root" bone');
  return rigDefinitionFromBones(id, root);
}

export function rigSignature(def) {
  let h = 0x811c9dc5;
  const text = def.bones.map((b) => `${b.name}<${b.parent ?? ''}`).join('|');
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Bones a motion needs that a rig lacks (empty → compatible). */
export function missingBones(def, bones = DRIVEN_BONES) {
  const have = new Set(def.bones.map((b) => b.name));
  return bones.filter((b) => !have.has(b));
}

const tmpScale = new THREE.Vector3();
/** Forward kinematics in the armature's parent space. Missing pose entries use the rest transform. */
export function forwardKinematics(def, pose) {
  const out = new Map(); const local = new THREE.Matrix4();
  for (const bone of def.bones) {
    const r = pose?.rotations.get(bone.name); const t = pose?.translations.get(bone.name);
    const rot = r ? r.clone() : new THREE.Quaternion().fromArray(bone.rotation);
    const pos = t ? t.clone() : new THREE.Vector3().fromArray(bone.translation);
    local.compose(pos, rot, tmpScale.fromArray(bone.scale));
    const matrix = new THREE.Matrix4();
    const parent = bone.parent ? out.get(bone.parent) : null;
    if (parent) matrix.multiplyMatrices(parent.matrix, local); else matrix.copy(local);
    const position = new THREE.Vector3(); const quaternion = new THREE.Quaternion();
    matrix.decompose(position, quaternion, tmpScale);
    out.set(bone.name, { position, quaternion, matrix });
  }
  return out;
}

const mirror = (o) => [-o[0], o[1], o[2]];
const face = (x, y, z) => ({ bone: BONES.head, offset: [x, y, z] });
const HEEL = [0, -0.075, -0.045]; const TOE_TIP = [0, 0, 0.075];
/** Where each landmark sits on the mannequin: bone head plus optional offset in rest model axes. */
const ANCHORS = (() => {
  const a = new Array(LANDMARK_COUNT);
  a[LM.nose] = face(0, 0.11, 0.105);
  a[LM.leftEyeInner] = face(0.016, 0.14, 0.09); a[LM.leftEye] = face(0.032, 0.14, 0.088); a[LM.leftEyeOuter] = face(0.046, 0.14, 0.08);
  a[LM.rightEyeInner] = face(-0.016, 0.14, 0.09); a[LM.rightEye] = face(-0.032, 0.14, 0.088); a[LM.rightEyeOuter] = face(-0.046, 0.14, 0.08);
  a[LM.leftEar] = face(0.078, 0.12, 0); a[LM.rightEar] = face(-0.078, 0.12, 0);
  a[LM.mouthLeft] = face(0.025, 0.07, 0.09); a[LM.mouthRight] = face(-0.025, 0.07, 0.09);
  a[LM.leftShoulder] = { bone: BONES.upperArmL }; a[LM.rightShoulder] = { bone: BONES.upperArmR };
  a[LM.leftElbow] = { bone: BONES.forearmL }; a[LM.rightElbow] = { bone: BONES.forearmR };
  a[LM.leftWrist] = { bone: BONES.handL }; a[LM.rightWrist] = { bone: BONES.handR };
  a[LM.leftPinky] = { bone: BONES.pinky1L }; a[LM.rightPinky] = { bone: BONES.pinky1R };
  a[LM.leftIndex] = { bone: BONES.index1L }; a[LM.rightIndex] = { bone: BONES.index1R };
  a[LM.leftThumb] = { bone: BONES.thumb3L }; a[LM.rightThumb] = { bone: BONES.thumb3R };
  a[LM.leftHip] = { bone: BONES.thighL }; a[LM.rightHip] = { bone: BONES.thighR };
  a[LM.leftKnee] = { bone: BONES.shinL }; a[LM.rightKnee] = { bone: BONES.shinR };
  a[LM.leftAnkle] = { bone: BONES.footL }; a[LM.rightAnkle] = { bone: BONES.footR };
  a[LM.leftHeel] = { bone: BONES.footL, offset: HEEL }; a[LM.rightHeel] = { bone: BONES.footR, offset: mirror(HEEL) };
  a[LM.leftFootIndex] = { bone: BONES.toeL, offset: TOE_TIP }; a[LM.rightFootIndex] = { bone: BONES.toeR, offset: mirror(TOE_TIP) };
  return a;
})();

const tmpQ = new THREE.Quaternion(); const tmpRestInv = new THREE.Quaternion();
/** Model-space positions of all 33 landmarks for a posed skeleton. */
export function rigLandmarks(fk, restFk) {
  return ANCHORS.map(({ bone, offset }) => {
    const t = fk.get(bone); if (!t) throw new Error(`Rig is missing bone ${bone}`);
    const p = t.position.clone();
    if (offset) {
      tmpRestInv.copy(restFk.get(bone).quaternion).invert();
      tmpQ.multiplyQuaternions(t.quaternion, tmpRestInv);
      p.add(new THREE.Vector3(...offset).applyQuaternion(tmpQ));
    }
    return p;
  });
}
