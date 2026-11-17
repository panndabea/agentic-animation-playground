// Tracking math without Three.js (unit-tested): marker pose → device pose, scene
// calibration and reprojection error. Coordinate spaces are kept apart:
//  - POSIT camera space (js-aruco2): x right, y up, z forward, millimetres.
//  - marker/tracking space: origin at the marker centre, x right, y up, z out of
//    the printed face (towards the viewer), metres. Mount the marker upright.
//  - scene space: Three.js world, metres.
//  cameraWorldPose = sceneCalibration × trackedDevicePose (mount offset = identity).

const S = [1, 1, -1];

/** Quaternion [x, y, z, w] from a 3×3 rotation matrix given as rows. */
export function quatFromMatrix(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m; const tr = a + e + i;
  let x; let y; let z; let w;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = s / 4; x = (h - f) / s; y = (c - g) / s; z = (d - b) / s; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; w = (h - f) / s; x = s / 4; y = (b + d) / s; z = (c + g) / s; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; w = (c - g) / s; x = (b + d) / s; y = s / 4; z = (f + h) / s; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; w = (d - b) / s; x = (c + g) / s; y = (f + h) / s; z = s / 4; }
  const n = Math.hypot(x, y, z, w) || 1;
  return [x / n, y / n, z / n, w / n];
}

/** Device (camera) pose in marker space from a POSIT result (rotation rows, translation mm). */
export function devicePoseFromPosit(R, t) {
  const R3 = R.map((row, r) => row.map((v, c) => v * S[r] * S[c]));
  const t3 = t.map((v, r) => (v * S[r]) / 1000);
  const Rt = [0, 1, 2].map((r) => [0, 1, 2].map((c) => R3[c][r])); // camera orientation in marker space
  const position = [0, 1, 2].map((r) => -(Rt[r][0] * t3[0] + Rt[r][1] * t3[1] + Rt[r][2] * t3[2]));
  return { position, quaternion: quatFromMatrix(Rt) };
}

/** Mean corner reprojection error in pixels of a POSIT pose. `size` = marker edge mm, `corners` centred with y up. */
export function reprojectionError(R, t, size, focalPx, corners) {
  const hs = size / 2; const model = [[-hs, hs, 0], [hs, hs, 0], [hs, -hs, 0], [-hs, -hs, 0]];
  let sum = 0;
  model.forEach((p, k) => {
    const X = R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2] + t[0];
    const Y = R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2] + t[1];
    const Z = R[2][0] * p[0] + R[2][1] * p[1] + R[2][2] * p[2] + t[2];
    sum += Math.hypot((focalPx * X) / Z - corners[k].x, (focalPx * Y) / Z - corners[k].y);
  });
  return sum / 4;
}

const rotY = (a, [x, y, z]) => [Math.cos(a) * x + Math.sin(a) * z, y, -Math.sin(a) * x + Math.cos(a) * z];
const qMul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
/** Heading (rotation about +Y) of a camera quaternion; the camera looks down −Z. */
export function headingOf([x, y, z, w]) {
  const fx = -(2 * (x * z + w * y)); const fz = -(1 - 2 * (x * x + y * y));
  return Math.atan2(-fx, -fz);
}

/**
 * Calibration that maps the current tracked pose onto the current virtual camera
 * pose. Only heading and position are aligned, so the measured horizon is kept.
 * `scale` multiplies physical translation (0.5, 1, 2); rotation is never scaled.
 */
export function calibrate(tracked, virtual, scale = 1) {
  const yaw = headingOf(virtual.quaternion) - headingOf(tracked.quaternion);
  const p = rotY(yaw, tracked.position.map((v) => v * scale));
  return { yaw, scale, origin: virtual.position.map((v, i) => v - p[i]) };
}
export function applyCalibration(cal, tracked) {
  const p = rotY(cal.yaw, tracked.position.map((v) => v * cal.scale));
  return { position: p.map((v, i) => v + cal.origin[i]), quaternion: qMul([0, Math.sin(cal.yaw / 2), 0, Math.cos(cal.yaw / 2)], tracked.quaternion) };
}
/** Approximate focal length in pixels for an assumed horizontal field of view. */
export const focalPxFromFov = (widthPx, hfovDeg) => (widthPx / 2) / Math.tan((hfovDeg * Math.PI) / 360);
