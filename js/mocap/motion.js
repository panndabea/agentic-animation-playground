// Canonical recorded-motion format (v10.3). A motion keeps its raw capture untouched; trimming,
// smoothing and speed are non-destructive edit parameters applied by `processed()`. Recorded motions
// become ordinary AnimationClips (`mocap:<id>`) so the schedule, seeking, takes and cameras treat them
// like library clips.
import * as THREE from 'three';
import { DRIVEN_BONES, ROOT_MOTION_BONE, RIG_ID } from './rig.js';
import { rootCaptureError } from './root-motion.js';

export const MOTION_FORMAT = 'aap-motion';
export const MOTION_VERSION = 2;
export const MARKER_TYPES = ['start', 'contact', 'secured', 'release', 'impact', 'hold', 'end', 'custom'];
export const SMOOTHING = { off: 0, light: 1, medium: 2.5, strong: 5 }; // Gaussian sigma in frames
export const CATEGORIES = ['gesture', 'reaction', 'prop', 'emotional', 'conversation', 'locomotion', 'idle', 'custom'];
export const MAX_SECONDS = 30;

export const clipName = (id) => `mocap:${id}`;
export const isMocapClip = (name) => typeof name === 'string' && name.startsWith('mocap:');

const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const r5 = (v) => Math.round(v * 1e5) / 1e5;

/** Builds a motion from recorder samples [{ t (s), rotations: Map, hipsY, confidence: Map }]. */
export function motionFromSamples(samples, { name = 'Untitled motion', fps = 30, rigSignature = '', calibration = null, source = 'webcam', gaps = [] } = {}) {
  const t0 = samples[0]?.t ?? 0;
  const times = samples.map((s) => r5(s.t - t0));
  const rot = Object.fromEntries(DRIVEN_BONES.map((b) => [b, samples.map((s) => (s.rotations.get(b)?.toArray() || [0, 0, 0, 1]).map(r5))]));
  const hipsY = samples.map((s) => r5(s.hipsY ?? 0));
  const confidence = samples.map((s) => r5(DRIVEN_BONES.reduce((a, b) => a + (s.confidence?.get(b) ?? 1), 0) / DRIVEN_BONES.length));
  const duration = times[times.length - 1] || 0;
  return {
    format: MOTION_FORMAT, version: MOTION_VERSION, id: uid('mo'), name, createdAt: new Date().toISOString(), revision: 1,
    fps, duration, rig: { id: RIG_ID, signature: rigSignature, bones: [...DRIVEN_BONES] },
    raw: { times, rot, hipsY, confidence },
    edit: { trimStart: 0, trimEnd: duration, smoothing: 'light', speed: 1 },
    markers: [], gaps, calibration,
    meta: { category: 'gesture', descriptors: [], notes: '', source, needsReview: gaps.length > 0 },
  };
}

function alignHemisphere(list) {
  for (let i = 1; i < list.length; i++) { const a = list[i - 1]; const b = list[i]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) list[i] = b.map((v) => -v); }
  return list;
}

/** Velocity-aware Gaussian smoothing: fast intentional gestures (e.g. a slam) keep their sharpness. */
function smoothQuats(list, sigma) {
  if (!(sigma > 0) || list.length < 3) return list.map((q) => q.slice());
  const q = alignHemisphere(list.map((x) => x.slice()));
  const speed = q.map((_, i) => (i ? new THREE.Quaternion().fromArray(q[i - 1]).angleTo(new THREE.Quaternion().fromArray(q[i])) : 0));
  return q.map((_, i) => {
    const s = sigma / (1 + 12 * Math.max(speed[i], speed[i + 1] || 0));
    if (s < 0.3) return q[i].slice();
    const R = Math.ceil(s * 2.5); const acc = [0, 0, 0, 0]; let wsum = 0;
    for (let k = -R; k <= R; k++) { const j = Math.min(q.length - 1, Math.max(0, i + k)); const w = Math.exp(-(k * k) / (2 * s * s)); for (let c = 0; c < 4; c++) acc[c] += q[j][c] * w; wsum += w; }
    const len = Math.hypot(...acc) || 1; return acc.map((v) => v / len);
  });
}

/** Applies the non-destructive edit: trim, smoothing, speed. Markers are rebased to the trimmed clip. */
export function processed(m, { raw = false } = {}) {
  const e = raw ? { trimStart: 0, trimEnd: m.duration, smoothing: 'off', speed: 1 } : m.edit;
  const speed = Math.min(4, Math.max(0.25, Number(e.speed) || 1));
  const idx = m.raw.times.map((t, i) => [t, i]).filter(([t]) => t >= e.trimStart - 1e-6 && t <= e.trimEnd + 1e-6).map(([, i]) => i);
  if (idx.length < 2) return { times: [0, 0.001], rot: Object.fromEntries(Object.entries(m.raw.rot).map(([b, l]) => [b, [l[0], l[0]]])), hipsY: [0, 0], duration: 0.001, markers: [] };
  const base = m.raw.times[idx[0]];
  const times = idx.map((i) => r5((m.raw.times[i] - base) / speed));
  const sigma = SMOOTHING[e.smoothing] ?? 0;
  const rot = Object.fromEntries(Object.entries(m.raw.rot).map(([b, list]) => [b, smoothQuats(idx.map((i) => list[i]), sigma)]));
  const hipsY = idx.map((i) => m.raw.hipsY[i]);
  const duration = times[times.length - 1];
  const markers = (m.markers || []).filter((k) => k.time >= e.trimStart - 1e-6 && k.time <= e.trimEnd + 1e-6).map((k) => ({ ...k, clipTime: r5((k.time - e.trimStart) / speed) }));
  return { times, rot, hipsY, duration, markers };
}

/** Recorded motion → THREE.AnimationClip; `restHips` is the rig's rest pelvis translation. */
export function toAnimationClip(m, restHips = null, opts = {}) {
  const p = processed(m, opts);
  const tracks = Object.entries(p.rot).map(([b, list]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, p.times, list.flat()));
  if (restHips && m.meta.rootMotion !== 'none') tracks.push(new THREE.VectorKeyframeTrack(`${ROOT_MOTION_BONE}.position`, p.times, p.hipsY.flatMap((y) => [restHips[0], restHips[1], restHips[2] + y])));
  return new THREE.AnimationClip(clipName(m.id), p.duration, tracks);
}

/** Clip markers in the shape the schedule reads ({ id, label, normalizedTime }). */
export function clipMarkersOf(m) {
  const p = processed(m);
  return p.markers.map((k) => ({ id: k.id, type: k.type, label: k.label || k.type, normalizedTime: p.duration ? Math.min(1, k.clipTime / p.duration) : 0 }));
}

export function addMarker(m, { type = 'custom', label, time }) {
  if (!MARKER_TYPES.includes(type)) throw new Error(`Unknown marker type ${type}`);
  const base = (label || type).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || type;
  let id = base; let n = 2; while (m.markers.some((k) => k.id === id)) id = `${base}_${n++}`;
  const k = { id, type, label: label || type, time: Math.min(m.duration, Math.max(0, time)) };
  m.markers.push(k); m.markers.sort((a, b) => a.time - b.time); return k;
}

/** Tracking gaps from per-sample confidence (fraction of driven bones tracked). */
export function findGaps(times, confidence, min = 0.6, minLen = 0.2) {
  const gaps = []; let s = null;
  times.forEach((t, i) => { const low = confidence[i] < min; if (low && s === null) s = t; if ((!low || i === times.length - 1) && s !== null) { const end = low ? t : times[i - 1] ?? t; if (end - s >= minLen) gaps.push({ start: s, end }); s = null; } });
  return gaps;
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** Validates untrusted motion JSON (import). Returns { ok, motion, errors }. Compatibility is checked separately. */
export function validateMotion(input) {
  const errors = [];
  if (!isObj(input) || input.format !== MOTION_FORMAT) return { ok: false, errors: ['Not an Agentic Animation Playground motion file.'] };
  if (!(input.version >= 1 && input.version <= MOTION_VERSION)) errors.push(`Unsupported motion version ${input.version}.`);
  const raw = input.raw;
  if (!isObj(raw) || !Array.isArray(raw.times) || raw.times.length < 2) errors.push('Missing raw samples.');
  else {
    for (let i = 1; i < raw.times.length; i++) if (!(raw.times[i] > raw.times[i - 1])) { errors.push('Sample times must increase.'); break; }
    if (!isObj(raw.rot) || !Object.keys(raw.rot).length) errors.push('Missing rotations.');
    else for (const [b, list] of Object.entries(raw.rot)) if (!Array.isArray(list) || list.length !== raw.times.length || !list.every((q) => Array.isArray(q) && q.length === 4 && q.every(Number.isFinite) && Math.abs(Math.hypot(...q) - 1) < 0.05)) { errors.push(`Invalid rotations for ${b}.`); break; }
  }
  if (errors.length) return { ok: false, errors };
  const duration = raw.times[raw.times.length - 1];
  if (input.root !== undefined) {
    const error = input.version < 2 ? 'Marker paths require motion format version 2.' : rootCaptureError(input.root, duration);
    if (error) return { ok: false, errors: [error] };
  }
  if (input.edit?.path !== undefined) {
    const p = input.edit.path;
    if (!isObj(p) || typeof p.enabled !== 'boolean' || !Number.isFinite(p.scale) || p.scale < 0.1 || p.scale > 5
      || !Number.isFinite(p.yawDeg) || Math.abs(p.yawDeg) > 180 || !Number.isFinite(p.offsetX) || Math.abs(p.offsetX) > 26
      || !Number.isFinite(p.offsetZ) || Math.abs(p.offsetZ) > 26) return { ok: false, errors: ['Invalid path alignment.'] };
  }
  const m = {
    format: MOTION_FORMAT, version: MOTION_VERSION, id: typeof input.id === 'string' && /^[\w-]{1,64}$/.test(input.id) ? input.id : uid('mo'),
    name: String(input.name || 'Imported motion').slice(0, 120), createdAt: String(input.createdAt || new Date().toISOString()), revision: Number(input.revision) || 1,
    fps: Number(input.fps) || 30, duration, rig: { id: String(input.rig?.id || ''), signature: String(input.rig?.signature || ''), bones: Object.keys(raw.rot) },
    raw: { times: raw.times.slice(), rot: raw.rot, hipsY: Array.isArray(raw.hipsY) && raw.hipsY.length === raw.times.length ? raw.hipsY.slice() : raw.times.map(() => 0), confidence: Array.isArray(raw.confidence) ? raw.confidence.slice() : raw.times.map(() => 1) },
    edit: { trimStart: Math.max(0, Number(input.edit?.trimStart) || 0), trimEnd: Math.min(duration, Number(input.edit?.trimEnd) || duration), smoothing: SMOOTHING[input.edit?.smoothing] !== undefined ? input.edit.smoothing : 'off', speed: Number(input.edit?.speed) || 1,
      ...(input.edit?.path ? { path: { ...input.edit.path } } : {}) },
    ...(input.root ? { root: JSON.parse(JSON.stringify(input.root)) } : {}),
    markers: (Array.isArray(input.markers) ? input.markers : []).filter((k) => isObj(k) && typeof k.id === 'string' && MARKER_TYPES.includes(k.type) && Number.isFinite(k.time)).map((k) => ({ id: k.id, type: k.type, label: String(k.label || k.type), time: k.time })),
    gaps: (Array.isArray(input.gaps) ? input.gaps : []).filter((g) => Number.isFinite(g?.start) && Number.isFinite(g?.end)),
    calibration: input.calibration ?? null,
    meta: { category: CATEGORIES.includes(input.meta?.category) ? input.meta.category : 'custom', descriptors: (input.meta?.descriptors || []).map(String).slice(0, 20), notes: String(input.meta?.notes || ''), source: String(input.meta?.source || 'import'), needsReview: !!input.meta?.needsReview, rootMotion: input.meta?.rootMotion === 'none' ? 'none' : 'vertical' },
  };
  return { ok: true, motion: m, errors: [] };
}

/** Whether a rig can play a motion: every motion bone must exist on it. */
export function compatibility(m, def) {
  const have = new Set(def.bones.map((b) => b.name));
  const missing = m.rig.bones.filter((b) => !have.has(b));
  return { ok: missing.length === 0, missing };
}
