// MediaPipe BlazePose landmark topology and the body space used by the retargeter.
// Ported from panndabea/motion-recorder (MIT).
import * as THREE from 'three';

/** Landmark indices (33-point BlazePose). Left/right are the subject's. */
export const LM = {
  nose: 0, leftEyeInner: 1, leftEye: 2, leftEyeOuter: 3, rightEyeInner: 4, rightEye: 5, rightEyeOuter: 6,
  leftEar: 7, rightEar: 8, mouthLeft: 9, mouthRight: 10, leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14, leftWrist: 15, rightWrist: 16, leftPinky: 17, rightPinky: 18,
  leftIndex: 19, rightIndex: 20, leftThumb: 21, rightThumb: 22, leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28, leftHeel: 29, rightHeel: 30,
  leftFootIndex: 31, rightFootIndex: 32,
};
export const LANDMARK_COUNT = 33;

export const POSE_CONNECTIONS = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
  [0, 7], [0, 8], [9, 10],
];

/**
 * MediaPipe world space (+x image right = subject's left, +y down, +z away, metres, hip-centred) →
 * body space (+X subject's left, +Y up, +Z subject's forward): a 180° rotation about X.
 */
export function mediaPipeToBody(frame) {
  return {
    timestamp: frame.timestamp,
    points: frame.world.map((p) => new THREE.Vector3(p.x, -p.y, -p.z)),
    visibility: frame.world.map((p) => p.visibility ?? 1),
  };
}

/** Which body regions are visible enough to drive the rig. */
export function regionsVisible(vis, min = 0.5) {
  const ok = (ids) => ids.every((i) => (vis[i] ?? 0) >= min);
  return {
    torso: ok([LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip]),
    head: ok([LM.nose, LM.leftEar, LM.rightEar]),
    armL: ok([LM.leftShoulder, LM.leftElbow, LM.leftWrist]),
    armR: ok([LM.rightShoulder, LM.rightElbow, LM.rightWrist]),
    legs: ok([LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle]),
  };
}
