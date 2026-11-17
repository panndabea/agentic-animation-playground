// Shot Planning (v10): a Shot is editorial metadata that references an existing camera setup, one take and a
// time range (absolute or anchored to semantic events). It never edits the performance; storyboard frames are
// captured renders stored next to the shot with a signature of the evaluated state they came from.
import { evaluateSceneAt } from './evaluate.js';
import { projectToCamera } from './checks.js';

export const SHOT_TYPES = ['EWS', 'WS', 'MS', 'MCU', 'CU', 'ECU', 'OTS', 'Insert', 'Reaction', 'POV', 'Master', 'Custom'];
export const SHOT_STATUS = ['Draft', 'Planned', 'Reviewed', 'Approved'];
export const NOTE_KINDS = ['intention', 'camera', 'actor', 'timing', 'production'];
export const FRAME_KINDS = ['start', 'middle', 'end', 'event', 'custom'];
const r3 = (v) => Math.round(v * 1000) / 1000;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function ensureShots(project) {
  if (!project.shots || !Array.isArray(project.shots.list)) project.shots = { list: [], storyboardOrder: null, requiredEvents: [] };
  return project.shots;
}

/** Next free scene-based number: 90A, 90B … 90Z, 90AA … */
export function nextShotNumber(list, sceneNo = '') {
  const used = new Set(list.map((s) => s.number));
  for (let i = 0; i < 702; i++) {
    const l = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    if (!used.has(`${sceneNo}${l}`)) return `${sceneNo}${l}`;
  }
  return `${sceneNo}${list.length + 1}`;
}

export function makeShot(list, o = {}) {
  const now = new Date().toISOString();
  return {
    id: uid('shot'), number: o.number || nextShotNumber(list, o.sceneNo || ''), name: o.name || 'New shot', shotType: SHOT_TYPES.includes(o.shotType) ? o.shotType : 'Custom',
    cameraSetupId: o.cameraSetupId || null, takeId: o.takeId || null,
    start: o.start || { type: 'time', t: 0 }, end: o.end || { type: 'time', t: 4 }, handles: { pre: 0, post: 0, ...(o.handles || {}) },
    subjectIds: o.subjectIds || [], description: o.description || '', notes: Object.fromEntries(NOTE_KINDS.map((k) => [k, o.notes?.[k] || ''])),
    status: 'Draft', sceneRevision: o.sceneRevision ?? 0, createdAt: now, updatedAt: now, frames: [], source: o.source || 'manual',
  };
}

/** Copy with a new id/number; the camera setup is shared, frames are not copied. */
export function duplicateShot(list, s, extra = {}) {
  const d = JSON.parse(JSON.stringify(s));
  return { ...d, id: uid('shot'), number: nextShotNumber(list, (s.number.match(/^\d+/) || [''])[0]), name: `${s.name} (alt)`, status: 'Draft', frames: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...extra };
}

/** Event names of a compiled take, first occurrence each (what boundaries anchor to). */
export function anchorEvents(schedule) {
  const out = new Map();
  for (const e of schedule.events || []) if (e.name && !out.has(e.name)) out.set(e.name, e);
  return [...out.values()].sort((a, b) => a.time - b.time);
}

export function resolveBoundary(b, schedule) {
  if (!b) return { time: null, error: 'No boundary set.' };
  if (b.type === 'time') return Number.isFinite(b.t) ? { time: b.t } : { time: null, error: 'Invalid time.' };
  if (b.type === 'event') {
    const e = (schedule.events || []).find((x) => x.name === b.event);
    if (!e) return { time: null, error: `Event “${b.event}” does not exist in this take.`, missing: b.event };
    return { time: r3(e.time + (Number(b.offset) || 0)), event: e };
  }
  return { time: null, error: 'Unknown boundary type.' };
}

export function resolveShot(shot, schedule) {
  const s = resolveBoundary(shot.start, schedule); const e = resolveBoundary(shot.end, schedule);
  const problems = [s.error, e.error].filter(Boolean);
  if (s.time !== null && e.time !== null && e.time <= s.time) problems.push(`End (${e.time.toFixed(2)} s) is not after start (${s.time.toFixed(2)} s).`);
  const ok = !problems.length;
  return { start: s.time, end: e.time, duration: ok ? r3(e.time - s.time) : null, ok, problems, missing: [s.missing, e.missing].filter(Boolean) };
}

export function frameTime(frame, shot, schedule) {
  const r = resolveShot(shot, schedule);
  if (frame.kind === 'custom') return Number.isFinite(frame.t) ? frame.t : null;
  if (frame.kind === 'event') return resolveBoundary({ type: 'event', event: frame.event, offset: frame.offset || 0 }, schedule).time;
  if (!r.ok) return null;
  return frame.kind === 'start' ? r.start : frame.kind === 'end' ? Math.max(r.start, r.end - 1 / 30) : r3((r.start + r.end) / 2);
}

/** Signature of what a frame shows: the camera data plus the evaluated state at that time. */
export function frameSignature(scene, schedule, cam, t) {
  const st = evaluateSceneAt(schedule, scene, t);
  return hash(JSON.stringify([cam && [cam.position, cam.rotation, cam.focalLengthMm, cam.sensorWidthMm, cam.sensorHeightMm],
    Object.entries(st.actors).map(([id, a]) => [id, a.position.map((v) => Math.round(v * 100)), Math.round((a.facing || 0) * 100), a.clip || null, Math.round((a.localTime || 0) * 30), !!a.frozenBy]),
    Object.entries(st.props).map(([id, p]) => [id, p.owner || null, (p.position || []).map((v) => Math.round(v * 100))])]));
}

/**
 * Problems of one shot. ctx: { cameras, takes:[{id}], evaluate(takeId) -> {scene, schedule} | null, revision }.
 * Coverage of subjects is advisory (info): composition is the director's choice.
 */
export function shotIssues(shot, ctx) {
  const out = [];
  const push = (severity, title, text, extra = {}) => out.push({ severity, title, text, shotId: shot.id, ...extra });
  const cam = (ctx.cameras || []).find((c) => c.id === shot.cameraSetupId);
  if (!shot.cameraSetupId) push('error', 'Shot has no camera', `${shot.number}: choose a camera setup.`);
  else if (!cam) push('error', 'Camera missing', `${shot.number} references camera “${shot.cameraSetupId}”, which no longer exists.`);
  const take = (ctx.takes || []).find((t) => t.id === shot.takeId);
  if (!shot.takeId) push('error', 'Shot has no take', `${shot.number}: choose the take this shot uses.`);
  else if (!take) push('error', 'Take missing', `${shot.number} references take “${shot.takeId}”, which no longer exists.`);
  const ev = take ? ctx.evaluate(take.id) : null;
  if (!ev) return out;
  const r = resolveShot(shot, ev.schedule);
  for (const p of r.problems) push(r.missing.length && /does not exist/.test(p) ? 'warning' : 'error', /does not exist/.test(p) ? 'Event anchor missing' : 'Invalid shot range', `${shot.number}: ${p}`, { missing: r.missing });
  for (const id of shot.subjectIds || []) if (!ev.scene.actors.some((a) => a.id === id) && !(ev.scene.props || []).some((p) => p.id === id)) push('warning', 'Subject missing', `${shot.number}: subject “${id}” is not in Take ${take.label}.`);
  if (Number(shot.sceneRevision) < Number(ctx.revision) && !shot.revisionAck) push('info', 'Planned on an earlier scene revision', `${shot.number} was planned on revision ${shot.sceneRevision}; the take is now at ${ctx.revision}. References still resolve.`);
  if (cam && r.ok) {
    const mid = (r.start + r.end) / 2; const st = evaluateSceneAt(ev.schedule, ev.scene, mid);
    for (const id of shot.subjectIds || []) {
      const a = st.actors[id]; if (!a) continue;
      const p = projectToCamera(cam, [a.position[0], a.position[1] + 1.4, a.position[2]]);
      if (!p.inFrame) push('info', 'Subject outside frame', `${shot.number}: ${id}'s head is outside ${cam.setupId || cam.name} at ${mid.toFixed(2)} s (approximate; may be intentional).`, { provenance: 'approximate' });
    }
  }
  for (const f of shot.frames || []) {
    const t = frameTime(f, shot, ev.schedule);
    if (t === null) { push('warning', 'Storyboard frame unresolved', `${shot.number}: frame “${f.label || f.kind}” has no valid time any more.`, { frameId: f.id }); continue; }
    if (cam && frameSignature(ev.scene, ev.schedule, cam, t) !== f.signature) push('warning', 'Storyboard frame outdated', `${shot.number}: “${f.label || f.kind}” — storyboard image captured from an earlier scene state.`, { frameId: f.id });
  }
  return out;
}

// ---- CSV ------------------------------------------------------------------
export const CSV_COLUMNS = ['Scene', 'Shot Number', 'Shot Name', 'Shot Type', 'Camera ID', 'Focal Length', 'Sensor', 'Aspect Ratio', 'Take', 'Start Time', 'End Time', 'Duration', 'Subject', 'Director Notes', 'Planning Status'];
/** RFC 4180 cell; text that a spreadsheet would run as a formula is prefixed with an apostrophe. */
export function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (typeof v === 'string' && /^[\s=+\-@\uff1d\uff0b\uff0d\uff20]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function shotRows(shots, ctx) {
  return shots.map((s) => {
    const cam = (ctx.cameras || []).find((c) => c.id === s.cameraSetupId); const take = (ctx.takes || []).find((t) => t.id === s.takeId);
    const ev = take ? ctx.evaluate(take.id) : null; const r = ev ? resolveShot(s, ev.schedule) : { start: null, end: null, duration: null };
    const notes = NOTE_KINDS.filter((k) => s.notes?.[k]).map((k) => `${k}: ${s.notes[k]}`).join(' | ');
    return [ctx.sceneTitle || '', s.number, s.name, s.shotType, cam ? (cam.setupId || cam.id) : `${s.cameraSetupId || ''} (missing)`, cam ? `${cam.focalLengthMm} mm` : '',
      cam ? `${cam.sensorWidthMm} × ${cam.sensorHeightMm} mm` : '', cam ? (cam.sensorWidthMm / cam.sensorHeightMm).toFixed(2) : '', take ? `${take.label} — ${take.name}` : `${s.takeId || ''} (missing)`,
      r.start ?? '', r.end ?? '', r.duration ?? '', (s.subjectIds || []).join(', '), [s.description, notes].filter(Boolean).join(' | '), s.status];
  });
}
export function shotsCsv(shots, ctx) {
  return `\ufeff${[CSV_COLUMNS, ...shotRows(shots, ctx)].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
export const fileSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
