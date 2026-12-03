// Camera authoring math. No clock, DOM, renderer or scene mutation.
import { FOCAL_RANGE } from './camera.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const PITCH_LIMIT = Math.PI / 2 - 0.001;

/** Advance a camera pose from signed control axes. dt is seconds; speed is m/s.
 * Ground travel uses yaw only; flight uses the camera's full YXZ orientation.
 * Height remains world-up in both modes. Angles and lens inputs are independent
 * of translation speed. Returns only the authored fields that controls change.
 */
export function navigateCamera(camera, input, dt, { speed = 1, flight = false, fine = false, fast = false } = {}) {
  const seconds = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
  const factor = fine ? 0.15 : fast ? 4 : 1;
  const turn = seconds * factor * Math.PI / 4;
  const rotation = [...camera.rotation];
  if (input.pitch) rotation[0] = clamp(rotation[0] + input.pitch * turn, -PITCH_LIMIT, PITCH_LIMIT);
  if (input.yaw) rotation[1] = angle(rotation[1] + input.yaw * turn);
  if (input.roll) rotation[2] = angle(rotation[2] + input.roll * turn);
  const [pitch, yaw, roll] = rotation;
  let x = input.right || 0; let y = 0; let z = -(input.forward || 0);
  if (flight) {
    // R_y(yaw) * R_x(pitch) * R_z(roll), matching CameraRig's YXZ order.
    const rx = x * Math.cos(roll); const ry = x * Math.sin(roll);
    x = rx; y = ry * Math.cos(pitch) - z * Math.sin(pitch);
    z = ry * Math.sin(pitch) + z * Math.cos(pitch);
  }
  const dx = x * Math.cos(yaw) + z * Math.sin(yaw);
  const dz = -x * Math.sin(yaw) + z * Math.cos(yaw);
  y += input.up || 0;
  const length = Math.max(1, Math.hypot(dx, y, dz));
  const distance = seconds * clamp(speed, 0.1, 10) * factor / length;
  return {
    position: camera.position.map((v, i) => clamp(v + [dx, y, dz][i] * distance, -50, 50)),
    rotation,
    focalLengthMm: clamp(camera.focalLengthMm + (input.zoom || 0) * seconds * factor * 25, ...FOCAL_RANGE),
  };
}

/** Mouse drag deltas in CSS pixels. Drag right looks right; drag up looks up. */
export function lookCamera(camera, dx, dy, fine = false) {
  const sensitivity = 0.003 * (fine ? 0.15 : 1);
  return { rotation: [
    clamp(camera.rotation[0] - dy * sensitivity, -PITCH_LIMIT, PITCH_LIMIT),
    angle(camera.rotation[1] - dx * sensitivity),
    camera.rotation[2],
  ] };
}
