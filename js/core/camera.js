// Virtual camera data model: lens math on a fixed full-frame sensor, actor-relative
// presets and validation. Pure data + math, no Three.js, so it is unit-testable.

export const MAX_CAMERAS = 16; // saved setups per scene
export const MONITOR_SLOTS = 4; // Camera Studio shows the first four enabled cameras
export const SENSOR = { width: 36, height: 24 }; // mm, full frame (default)
/** Sensor presets. Super 35 varies by camera; this preset is the ARRI ALEXA 35 4:3 Super 35 area (27.99 × 19.22 mm). */
export const SENSORS = {
  ff: { id: 'ff', short: 'FF 36×24', label: 'Full Frame 36 × 24 mm', width: 36, height: 24 },
  s35: { id: 's35', short: 'S35 27.99×19.22', label: 'Super 35 27.99 × 19.22 mm (ALEXA 35, 4:3)', width: 27.99, height: 19.22 },
};
export const sensorOf = (c) => ({ width: c?.sensorWidthMm || SENSOR.width, height: c?.sensorHeightMm || SENSOR.height });
export const LENS_PRESETS = [18, 24, 35, 50, 85];
export const FOCAL_RANGE = [8, 300];
export const SHOT_PRESETS = {
  master_wide: { name: 'Master Wide', focal: 24 },
  medium: { name: 'Medium Shot', focal: 50 },
  close_up: { name: 'Close-up', focal: 85 },
  reaction: { name: 'Reaction Shot', focal: 50 },
};
const HEAD_Y = 1.62; // approximate mannequin head height (m) when no measured value is given
const DEG = Math.PI / 180;

/** Vertical / horizontal field of view in degrees for a focal length on the sensor. */
export function fovFromFocal(focalMm, sensor = SENSOR) {
  return {
    vertical: 2 * Math.atan(sensor.height / (2 * focalMm)) / DEG,
    horizontal: 2 * Math.atan(sensor.width / (2 * focalMm)) / DEG,
  };
}

/** Inverse of fovFromFocal for a vertical field of view in degrees. */
export function focalFromVerticalFov(vfovDeg, sensor = SENSOR) {
  return sensor.height / (2 * Math.tan((vfovDeg * DEG) / 2));
}

/**
 * Euler angles [pitch, yaw, roll] (radians, order YXZ) for a camera at `pos`
 * looking at `target` (a camera looks down its local -Z axis).
 */
export function lookAtRotation(pos, target) {
  const dx = target[0] - pos[0]; const dy = target[1] - pos[1]; const dz = target[2] - pos[2];
  return [Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0];
}

export function makeCamera(o = {}) {
  return {
    id: o.id, name: o.name || 'Camera', position: o.position || [0, 1.6, 5], rotation: o.rotation || [0, 0, 0],
    focalLengthMm: o.focalLengthMm ?? 35, sensorWidthMm: o.sensorWidthMm ?? SENSOR.width, sensorHeightMm: o.sensorHeightMm ?? SENSOR.height,
    near: o.near ?? 0.1, far: o.far ?? 1000, enabled: o.enabled !== false,
  };
}

/** Next free setup id with a prefix ("90" → 90A, 90B, … 90Z, 90AA). Never reuses an existing id. */
export function nextSetupId(cameras, prefix = '') {
  const used = new Set(cameras.map((c) => c.setupId));
  for (let i = 0; i < 702; i++) {
    const tag = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    if (!used.has(`${prefix}${tag}`)) return `${prefix}${tag}`;
  }
  return `${prefix}${Date.now()}`;
}

export function nextCameraId(cameras) {
  let n = 1;
  while (cameras.some((c) => c.id === `camera_${String(n).padStart(2, '0')}`)) n++;
  return `camera_${String(n).padStart(2, '0')}`;
}

const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d || 0;
const facing = (a) => [Math.sin(a.rotation?.[1] || 0), Math.cos(a.rotation?.[1] || 0)];

/**
 * Approximate actor-relative shot. `heads` optionally maps actor id → measured head
 * height. The framing is a starting point, not an exact composition.
 */
export function presetCamera(kind, scene, actorId, { heads = {}, id, aspect = SENSOR.width / SENSOR.height } = {}) {
  const p = SHOT_PRESETS[kind];
  if (!p) throw new Error(`Unknown preset "${kind}"`);
  const vfov = fovFromFocal(p.focal).vertical * DEG;
  const actors = scene.actors;
  const actor = actors.find((a) => a.id === actorId) || actors[0];
  const headY = (a) => heads[a.id] ?? HEAD_Y;
  let pos; let target;
  if (kind === 'master_wide') {
    const xs = actors.map((a) => a.position[0]); const zs = actors.map((a) => a.position[2]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const halfW = (Math.max(...xs) - Math.min(...xs)) / 2 + 0.7;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const dist = Math.max(halfW / Math.tan(hfov / 2), 1.05 / Math.tan(vfov / 2)) + (Math.max(...zs) - cz);
    target = [cx, 0.95, cz];
    pos = [cx, 1.7, cz + dist];
  } else {
    const [fx, fz] = facing(actor);
    const [x, , z] = actor.position;
    const hy = headY(actor);
    const visible = kind === 'close_up' ? 0.5 : kind === 'medium' ? 1.25 : 0.8; // metres of actor in frame height
    const dist = (visible / 2) / Math.tan(vfov / 2);
    const side = kind === 'reaction' ? 32 * DEG : 0;
    const ax = fx * Math.cos(side) - fz * Math.sin(side); const az = fx * Math.sin(side) + fz * Math.cos(side);
    target = [x, kind === 'medium' ? hy - 0.45 : hy - 0.08, z];
    pos = [x + ax * dist, target[1] + 0.05, z + az * dist];
  }
  return makeCamera({
    id, name: kind === 'master_wide' ? p.name : `${p.name} · ${actor.name}`,
    position: pos.map((v) => round(v)), rotation: lookAtRotation(pos, target).map((v) => round(v, 4)), focalLengthMm: p.focal,
  });
}

const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
const ID_RE = /^[A-Za-z0-9_:.-]{1,64}$/;

/** Clamps a camera object to supported ranges. Returns null if it is unusable. */
export function sanitizeCamera(c) {
  if (!isObj(c) || typeof c.id !== 'string' || !ID_RE.test(c.id)) return null;
  const near = num(c.near, 0.01, 10, 0.1);
  return {
    id: c.id,
    name: String(c.name || c.id).slice(0, 40),
    position: vec3(c.position) ? c.position.map((v) => num(v, -50, 50, 0)) : [0, 1.6, 5],
    rotation: vec3(c.rotation) ? c.rotation.map((v) => num(v, -Math.PI * 2, Math.PI * 2, 0)) : [0, 0, 0],
    focalLengthMm: num(c.focalLengthMm, FOCAL_RANGE[0], FOCAL_RANGE[1], 35),
    sensorWidthMm: num(c.sensorWidthMm, 4, 70, SENSOR.width),
    sensorHeightMm: num(c.sensorHeightMm, 3, 60, SENSOR.height),
    near,
    far: Math.max(near + 0.1, num(c.far, 0.2, 5000, 1000)),
    enabled: c.enabled !== false,
    ...(typeof c.setupId === 'string' && ID_RE.test(c.setupId) ? { setupId: c.setupId } : {}),
    ...(typeof c.note === 'string' ? { note: c.note.slice(0, 400) } : {}),
    ...cue('inPoint', c.inPoint), ...cue('outPoint', c.outPoint),
    ...(typeof c.source === 'string' ? { source: c.source.slice(0, 20) } : {}),
    ...(typeof c.sceneTime === 'number' && Number.isFinite(c.sceneTime) ? { sceneTime: Math.max(0, c.sceneTime) } : {}),
    ...(['gyro', 'marker', 'manual', 'desktop'].includes(c.trackingMode) ? { trackingMode: c.trackingMode } : {}),
    ...(typeof c.dropId === 'string' && ID_RE.test(c.dropId) ? { dropId: c.dropId } : {}),
  };
}
/** In/out points are scene cues ({lineId, edge}) or seconds. */
function cue(key, v) {
  if (typeof v === 'number' && Number.isFinite(v)) return { [key]: Math.max(0, v) };
  if (isObj(v) && typeof v.lineId === 'string' && ID_RE.test(v.lineId)) return { [key]: { lineId: v.lineId, edge: v.edge === 'end' ? 'end' : 'start' } };
  return {};
}

/** Validates an imported camera list: drops invalid / duplicate entries and keeps at most four. */
export function validateCameras(list, warnings) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) { warnings.push('"cameras" must be an array; ignored.'); return []; }
  const out = [];
  for (const [i, raw] of list.entries()) {
    const c = sanitizeCamera(raw);
    if (!c || out.some((x) => x.id === c.id)) { warnings.push(`cameras[${i}]: invalid or duplicate camera, dropped.`); continue; }
    if (out.length >= MAX_CAMERAS) { warnings.push(`cameras[${i}] (${c.id}): at most ${MAX_CAMERAS} cameras, dropped.`); continue; }
    out.push(c);
  }
  return out;
}

export function cameraLabel(c, i) {
  return `CAM ${i + 1} · ${c.name} · ${Math.round(c.focalLengthMm)} mm`;
}

/** Resolve an in/out cue ({lineId, edge} or seconds) against a compiled schedule. */
export function cueTime(cue, schedule) {
  if (typeof cue === 'number') return cue;
  const l = cue?.lineId && schedule?.lineById?.get(cue.lineId);
  return l ? l[cue.edge === 'end' ? 'end' : 'start'] : null;
}

/** True while t lies between the camera's in and out points (open ends are unbounded). */
export function cameraLive(c, schedule, t) {
  if (c.inPoint === undefined && c.outPoint === undefined) return null;
  const a = c.inPoint === undefined ? -Infinity : cueTime(c.inPoint, schedule);
  const b = c.outPoint === undefined ? Infinity : cueTime(c.outPoint, schedule);
  if (a === null || b === null) return null;
  return t >= a && t <= b;
}
