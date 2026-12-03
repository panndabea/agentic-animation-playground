// Camera authoring math. No clock, DOM, renderer or scene mutation.
import { FOCAL_RANGE } from './camera.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const PITCH_LIMIT = Math.PI / 2 - 0.001;
const lookScale = (camera) => Math.min(1, 35 / camera.focalLengthMm);

/** Smooth normalized pan/tilt input with bounded, exactly integrated ramps.
 * Accelerate over 160 ms; brake to rest within 90 ms. No persistent scene state.
 * The averaged input keeps the traveled angle independent of frame partitioning.
 */
export function smoothLookInput(velocity, input, dt) {
  const seconds = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
  const next = {}; const averaged = {};
  for (const axis of ['pitch', 'yaw']) {
    const from = velocity[axis] || 0; const to = clamp(input[axis] || 0, -1, 1);
    const rate = 1 / (to ? 0.16 : 0.09);
    const ramp = Math.min(seconds, Math.abs(to - from) / rate);
    const acceleration = Math.sign(to - from) * rate;
    next[axis] = Math.abs(to - from) <= rate * seconds + 1e-12 ? to : from + acceleration * ramp;
    averaged[axis] = seconds ? (from * ramp + acceleration * ramp * ramp / 2 + to * (seconds - ramp)) / seconds : 0;
  }
  return { velocity: next, input: averaged };
}

/** Advance a camera pose from signed control axes. dt is seconds; speed is m/s.
 * Ground travel uses yaw only; flight uses the camera's full YXZ orientation.
 * Height remains world-up in both modes. Angles and lens inputs are independent
 * of translation speed. Returns only the authored fields that controls change.
 */
export function navigateCamera(camera, input, dt, { speed = 1, flight = false, fine = false, fast = false } = {}) {
  const seconds = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
  const factor = fine ? 0.15 : fast ? 4 : 1;
  const turn = seconds * factor * Math.PI / 10 * lookScale(camera); // 18°/s at 35 mm and wider
  const rotation = [...camera.rotation];
  if (input.pitch) rotation[0] = clamp(rotation[0] + input.pitch * turn, -PITCH_LIMIT, PITCH_LIMIT);
  if (input.yaw) rotation[1] = angle(rotation[1] + input.yaw * turn);
  if (input.roll) rotation[2] = angle(rotation[2] + input.roll * seconds * factor * Math.PI / 4);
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
  const sensitivity = 0.0015 * lookScale(camera) * (fine ? 0.15 : 1);
  return { rotation: [
    clamp(camera.rotation[0] - dy * sensitivity, -PITCH_LIMIT, PITCH_LIMIT),
    angle(camera.rotation[1] - dx * sensitivity),
    camera.rotation[2],
  ] };
}
