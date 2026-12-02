// Marker position in a FIXED camera's coordinates, not camera pose in marker space.
// No camera pixels are retained. Chest compensation is approximate (MediaPipe metres).
import { sampleTrajectory } from '../core/trajectory.js';
const finite3 = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
export const ROOT_MAX_GAP = 0.5;

export function torsoOffset(world, mount = 'chest') {
  if (mount === 'hip') return [0, 0, 0];
  const ids = [11, 12, 23, 24];
  if (!world || ids.some((i) => !world[i] || (world[i].visibility ?? 0) < 0.65)) return null;
  const v = ['x', 'y', 'z'].map((k) => 0.75 * ((world[11][k] + world[12][k]) / 2 - (world[23][k] + world[24][k]) / 2));
  return finite3(v) ? [v[0], -v[1], v[2]] : null;
}
export function hipFromMarker(marker, offset) {
  return finite3(marker) && finite3(offset) ? marker.map((v, i) => v - offset[i]) : null;
}
export function rootCaptureError(root, duration) {
  if (!Number.isFinite(duration) || duration <= 0 || !root || root.version !== 1 || !['chest', 'hip'].includes(root.mount) || !Number.isFinite(root.markerMm) || root.markerMm < 50 || root.markerMm > 300
    || !Number.isFinite(root.hfovDeg) || root.hfovDeg < 30 || root.hfovDeg > 120 || !Array.isArray(root.samples) || root.samples.length < 2 || root.samples.length > 2000) return 'Ungültige Marker-Laufwegdaten.';
  let prev = -1;
  for (const s of root.samples) {
    if (!s || !Number.isFinite(s.time) || s.time < 0 || s.time > duration + 0.002 || s.time <= prev
      || (s.position !== null && (!finite3(s.position) || s.position.some((v) => Math.abs(v) > 30) || Math.abs(s.position[1]) > 1e-6))) return 'Ungültige Marker-Messpunkte.';
    prev = s.time;
  }
  return null;
}

/** Trim/rebase/speed edits preserve raw data and never bridge missing measurements. */
export function processedRoot(m) {
  if (!m.root) return { points: [], gaps: [], duration: 0 };
  const kept = m.raw.times.filter((t) => t >= m.edit.trimStart - 1e-6 && t <= m.edit.trimEnd + 1e-6);
  const start = kept[0] ?? m.edit.trimStart; const end = kept[kept.length - 1] ?? m.edit.trimEnd;
  const speed = Math.min(4, Math.max(0.25, Number(m.edit.speed) || 1));
  const duration = (end - start) / speed; const raw = m.root.samples;
  const value = (t) => {
    let i = 0; while (i < raw.length - 1 && raw[i + 1].time <= t) i++;
    const a = raw[i]; const b = raw[i + 1];
    if (Math.abs(t - a.time) < 1e-7) return a.position;
    if (t < a.time) return a.position && a.time - t <= ROOT_MAX_GAP ? a.position : null;
    if (!b) return a.position && t - a.time <= ROOT_MAX_GAP ? a.position : null;
    if (!a.position || !b.position || b.time - a.time > ROOT_MAX_GAP) return null;
    return sampleTrajectory([a, b], t);
  };
  const times = [...new Set([start, ...raw.map((s) => s.time).filter((t) => t > start && t < end), end])];
  const samples = times.map((time) => ({ time: (time - start) / speed, position: value(time) }));
  const gaps = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]; const b = samples[i];
    if (!a.position || !b.position || (b.time - a.time) * speed > ROOT_MAX_GAP) gaps.push({ start: a.time, end: b.time });
  }
  const first = samples.find((s) => s.position)?.position;
  return { duration, gaps, points: first ? samples.filter((s) => s.position).map((s) => ({ time: s.time, position: s.position.map((v, k) => v - first[k]) })) : [] };
}

/** Map camera-floor offsets (+X subject left, +Z towards camera) onto the stage. */
export function mappedRoot(m, origin, facing = 0) {
  const p = processedRoot(m); const edit = m.edit.path || {};
  const yaw = facing + (Number(edit.yawDeg) || 0) * Math.PI / 180;
  const scale = Number.isFinite(edit.scale) ? edit.scale : 1;
  const points = p.points.map(({ time, position: [x, , z] }) => ({ time, position: [
    origin[0] + (Number(edit.offsetX) || 0) + scale * (Math.cos(yaw) * x + Math.sin(yaw) * z),
    origin[1], origin[2] + (Number(edit.offsetZ) || 0) + scale * (-Math.sin(yaw) * x + Math.cos(yaw) * z),
  ] }));
  return { ...p, points, facing: yaw };
}
