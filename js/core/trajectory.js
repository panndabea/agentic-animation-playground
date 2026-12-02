// Authored timed blocking paths. Times are clip-local seconds, positions metres.
// The compiler copies/scales these into its schedule; evaluation never integrates deltas.
import { pointAlong } from './nav.js';
export const MAX_TRAJECTORY_POINTS = 2000;
export function trajectoryError(points, duration) {
  if (!Array.isArray(points) || points.length < 2 || points.length > MAX_TRAJECTORY_POINTS) return 'Laufweg braucht 2–2000 Messpunkte.';
  let prev = -1;
  for (const p of points) {
    if (!p || !Number.isFinite(p.time) || p.time < 0 || p.time <= prev || !Array.isArray(p.position) || p.position.length !== 3
      || !p.position.every(Number.isFinite) || Math.abs(p.position[0]) > 13 || Math.abs(p.position[2]) > 13 || p.position[1] < 0 || p.position[1] > 4) return 'Ungültige Laufweg-Zeit oder Position.';
    if (Math.abs(p.position[1] - points[0].position[1]) > 1e-6) return 'Aufgenommene Laufwege unterstützen eine ebene Fläche.';
    prev = p.time;
  }
  if (points[0].time !== 0 || !(duration > 0) || Math.abs(prev - duration) > 0.002) return 'Laufweg und Clip müssen dieselbe Dauer haben.';
  return null;
}
export function sampleTrajectory(points, t) {
  if (t <= points[0].time) return [...points[0].position];
  const last = points[points.length - 1];
  if (t >= last.time) return [...last.position];
  let lo = 0; let hi = points.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (points[mid].time <= t) lo = mid; else hi = mid; }
  const a = points[lo]; const b = points[hi]; const u = (t - a.time) / (b.time - a.time);
  return a.position.map((v, i) => v + (b.position[i] - v) * u);
}
export const trajectoryLength = (points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.position.map((v, k) => v - points[i].position[k])), 0);
export function walkPlacement(segment, t) {
  const elapsed = Math.max(0, Math.min(t, segment.end) - segment.start);
  return segment.trajectory ? { position: sampleTrajectory(segment.trajectory, elapsed), heading: segment.startFacing }
    : pointAlong(segment.path, elapsed * segment.walkSpeed);
}

/** Refuse collisions instead of silently replanning a captured performance. */
export function trajectorySpaceError(points, navigation) {
  if (Math.abs(points[0].position[1]) > 1e-6) return 'Marker-Laufwege unterstützen derzeit nur den Bühnenboden, keine Galerie oder Treppen.';
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].position; const b = points[i].position;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.08));
    for (let j = 0; j <= n; j++) if (!navigation.isFree(a[0] + (b[0] - a[0]) * j / n, a[2] + (b[2] - a[2]) * j / n)) return 'Laufweg liegt außerhalb der Bühne oder schneidet ein Hindernis. Startversatz, Richtung oder Maßstab ändern.';
  }
  return null;
}
