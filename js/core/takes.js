// Takes: creative variations of one canonical scene. The base scene stays the single source of truth;
// every take is an overlay of field-level operations addressed by stable ids (actors, actions, rules,
// props, notes, cameras, …). Nothing here touches the DOM, the renderer or the network.

import { phasesOf } from './schedule.js';

const ENTITY_COLLECTIONS = ['actors', 'actions', 'rules', 'props', 'notes', 'cameras', 'dialogue', 'setPieces', 'constraints', 'groups'];
const SKIP_KEYS = new Set(['format', 'version', 'exportedAt', 'meta']);
const SKIP_META = new Set(['revision', 'take']);
export const OP_TYPES = new Set(['set', 'unset', 'add', 'remove', 'setKey', 'setMeta']);

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined); const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
}

const isEntityList = (v) => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string') && new Set(v.map((x) => x.id)).size === v.length;
const entityKey = (k, a, b) => ENTITY_COLLECTIONS.includes(k) && (a === undefined || isEntityList(a)) && (b === undefined || isEntityList(b));

/** Structured difference from scene `a` to scene `b` as overlay operations (with `before` values from `a`). */
export function diffScenes(a, b) {
  const ops = [];
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) {
    if (SKIP_KEYS.has(k)) continue;
    const va = a?.[k]; const vb = b?.[k];
    if (deepEqual(va, vb)) continue;
    if (entityKey(k, va, vb)) {
      const ma = new Map((va || []).map((x) => [x.id, x])); const mb = new Map((vb || []).map((x) => [x.id, x]));
      for (const [id, ea] of ma) if (!mb.has(id)) ops.push({ op: 'remove', coll: k, id, before: clone(ea) });
      (vb || []).forEach((eb, index) => {
        const ea = ma.get(eb.id);
        if (!ea) { ops.push({ op: 'add', coll: k, id: eb.id, value: clone(eb), index }); return; }
        ops.push(...fieldOps(k, eb.id, ea, eb));
      });
    } else ops.push({ op: 'setKey', key: k, value: clone(vb), before: clone(va) });
  }
  const ma = a?.meta || {}; const mb = b?.meta || {};
  for (const f of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
    if (SKIP_META.has(f) || deepEqual(ma[f], mb[f])) continue;
    ops.push({ op: 'setMeta', field: f, value: clone(mb[f]), before: clone(ma[f]) });
  }
  return ops;
}

function fieldOps(coll, id, ea, eb) {
  const out = [];
  for (const f of new Set([...Object.keys(ea), ...Object.keys(eb)])) {
    if (f === 'id' || deepEqual(ea[f], eb[f])) continue;
    out.push(eb[f] === undefined ? { op: 'unset', coll, id, field: f, before: clone(ea[f]) } : { op: 'set', coll, id, field: f, value: clone(eb[f]), before: clone(ea[f]) });
  }
  return out;
}

export const opTarget = (o) => (o.op === 'setKey' ? `key:${o.key}` : o.op === 'setMeta' ? `meta:${o.field}` : `${o.coll}:${o.id}${o.field ? `.${o.field}` : ''}`);
const entityOf = (o) => (o.coll ? `${o.coll}:${o.id}` : null);

/**
 * Applies overlay operations to a copy of `base`. An operation only applies when the base still holds the
 * value it was authored against; otherwise it is reported as stale and NOT applied (no silent rewrite).
 */
export function applyOverlay(base, ops = []) {
  const scene = clone(base);
  const stale = [];
  const listOf = (coll) => { if (!Array.isArray(scene[coll])) scene[coll] = []; return scene[coll]; };
  for (const o of ops) {
    const why = (reason) => stale.push({ op: o, target: opTarget(o), reason });
    if (!o || !OP_TYPES.has(o.op)) { why('unknown operation'); continue; }
    if (o.op === 'setKey') {
      if (!deepEqual(scene[o.key], o.before)) { why('the base scene changed this since the take was made'); continue; }
      if (o.value === undefined) delete scene[o.key]; else scene[o.key] = clone(o.value);
      continue;
    }
    if (o.op === 'setMeta') {
      scene.meta = scene.meta || {};
      if (!deepEqual(scene.meta[o.field], o.before)) { why('the base scene changed this since the take was made'); continue; }
      if (o.value === undefined) delete scene.meta[o.field]; else scene.meta[o.field] = clone(o.value);
      continue;
    }
    const list = listOf(o.coll);
    const i = list.findIndex((x) => x.id === o.id);
    if (o.op === 'add') {
      if (i >= 0) { why(`"${o.id}" now also exists in the base scene`); continue; }
      list.splice(Math.min(Number.isInteger(o.index) ? o.index : list.length, list.length), 0, clone(o.value));
      continue;
    }
    if (i < 0) { why(`"${o.id}" no longer exists in the base scene`); continue; }
    if (o.op === 'remove') {
      if (!deepEqual(list[i], o.before)) { why(`"${o.id}" changed in the base scene since the take removed it`); continue; }
      list.splice(i, 1);
      continue;
    }
    if (!deepEqual(list[i][o.field], o.before)) { why('the base scene changed this since the take was made'); continue; }
    if (o.op === 'unset') delete list[i][o.field]; else list[i][o.field] = clone(o.value);
  }
  return { scene, stale };
}

/**
 * Merges an edit (`delta`, ops from the previous effective scene to the next one) into a take's overlay.
 * Every touched target is re-derived against the current base so the overlay stays minimal; operations on
 * untouched targets (including stale ones awaiting a decision) are kept as they are.
 */
export function mergeOps(takeOps, delta, base, next) {
  let ops = [...takeOps];
  const baseEntity = (coll, id) => (base[coll] || []).find((x) => x.id === id);
  const nextEntity = (coll, id) => (next[coll] || []).find((x) => x.id === id);
  const handled = new Set();
  for (const d of delta) {
    if (d.op === 'setKey' || d.op === 'setMeta') {
      const t = opTarget(d);
      ops = ops.filter((o) => opTarget(o) !== t);
      const before = d.op === 'setKey' ? base[d.key] : base.meta?.[d.field];
      if (!deepEqual(before, d.value)) ops.push({ ...d, before: clone(before) });
      continue;
    }
    const ent = entityOf(d);
    const b = baseEntity(d.coll, d.id); const n = nextEntity(d.coll, d.id);
    if (d.op === 'add' || d.op === 'remove' || !b) {
      if (handled.has(ent)) continue;
      handled.add(ent);
      ops = ops.filter((o) => entityOf(o) !== ent);
      if (!b && n) ops.push({ op: 'add', coll: d.coll, id: d.id, value: clone(n), index: (next[d.coll] || []).indexOf(n) });
      else if (b && !n) ops.push({ op: 'remove', coll: d.coll, id: d.id, before: clone(b) });
      else if (b && n) ops.push(...fieldOps(d.coll, d.id, b, n));
      continue;
    }
    const t = opTarget(d);
    ops = ops.filter((o) => opTarget(o) !== t && !(o.op === 'remove' && entityOf(o) === ent));
    ops.push(...fieldOps(d.coll, d.id, { [d.field]: b[d.field] }, { [d.field]: n?.[d.field] }));
  }
  return ops;
}

// ---- take records ------------------------------------------------------------------------------------

const now = () => new Date().toISOString();
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function nextLabel(list) {
  const used = new Set(list.map((t) => t.label));
  for (let i = 0; ; i++) {
    const l = i < 26 ? LETTERS[i] : `${LETTERS[Math.floor(i / 26) - 1]}${LETTERS[i % 26]}`;
    if (!used.has(l)) return l;
  }
}
const idFor = (label, list) => { let id = `take_${label.toLowerCase()}`; let n = 2; while (list.some((t) => t.id === id)) id = `take_${label.toLowerCase()}${n++}`; return id; };

export function makeTake(list, { name, description = '', from = null, sceneRevision = 0 } = {}) {
  const label = nextLabel(list);
  const t = {
    id: idFor(label, list), label, name: (name || '').trim() || (from ? `Variation of Take ${from.label}` : 'Original'),
    description, baseTakeId: from ? from.id : null, sceneRevision,
    createdAt: now(), updatedAt: now(), notes: '', rev: 0,
    operations: clone(from?.operations || []), log: []
  };
  return t;
}

/** Ensures `project.takes` exists (older projects get one empty Take A) and points at a valid take. */
export function ensureTakes(project, base) {
  const rev = Number(base?.meta?.revision) || 0;
  if (!isObj(project.takes) || !Array.isArray(project.takes.list) || !project.takes.list.length) {
    const a = makeTake([], { name: 'Original', sceneRevision: rev });
    project.takes = { activeId: a.id, list: [a] };
  }
  if (!project.takes.list.some((t) => t.id === project.takes.activeId)) project.takes.activeId = project.takes.list[0].id;
  return project.takes;
}

export const takeTitle = (t) => (t ? `Take ${t.label} — ${t.name}` : '');

/** Structural validation for imported / stored take data. Returns {errors, warnings}. */
export function validateTakes(takes, base) {
  const errors = []; const warnings = [];
  if (!isObj(takes) || !Array.isArray(takes.list) || !takes.list.length) { errors.push('Project has no takes.'); return { errors, warnings }; }
  const ids = new Set();
  for (const [i, t] of takes.list.entries()) {
    const at = `Take ${t?.label || i + 1}`;
    if (!isObj(t) || typeof t.id !== 'string' || !t.id) { errors.push(`${at}: missing id.`); continue; }
    if (ids.has(t.id)) errors.push(`${at}: duplicate id "${t.id}".`);
    ids.add(t.id);
    if (typeof t.name !== 'string') errors.push(`${at}: name must be text.`);
    if (!Array.isArray(t.operations)) errors.push(`${at}: operations must be a list.`);
    else for (const [j, o] of t.operations.entries()) {
      if (!isObj(o) || !OP_TYPES.has(o.op)) errors.push(`${at}: operation ${j + 1} has an unknown type.`);
      else if (['set', 'unset', 'add', 'remove'].includes(o.op) && (typeof o.coll !== 'string' || typeof o.id !== 'string')) errors.push(`${at}: operation ${j + 1} needs a collection and an id.`);
      else if ((o.op === 'set' || o.op === 'unset') && typeof o.field !== 'string') errors.push(`${at}: operation ${j + 1} needs a field.`);
    }
  }
  for (const t of takes.list) {
    if (!isObj(t) || t.baseTakeId == null) continue;
    if (!ids.has(t.baseTakeId)) { warnings.push(`Take ${t.label}: its parent take "${t.baseTakeId}" is missing; lineage cleared.`); t.baseTakeId = null; }
  }
  const byId = new Map(takes.list.map((t) => [t?.id, t]));
  for (const t of takes.list) {
    const seen = new Set([t?.id]); let p = t?.baseTakeId;
    while (p) { if (seen.has(p)) { errors.push(`Take ${t.label}: circular parent chain.`); break; } seen.add(p); p = byId.get(p)?.baseTakeId; }
  }
  if (!ids.has(takes.activeId)) warnings.push('The active take reference was invalid; the first take is active.');
  if (!errors.length && base) for (const t of takes.list) {
    const { stale } = applyOverlay(base, t.operations);
    if (stale.length) warnings.push(`Take ${t.label}: ${stale.length} override(s) no longer match the base scene and are not applied.`);
  }
  return { errors, warnings };
}

// ---- semantic descriptions ------------------------------------------------------------------------------

const secs = (ms) => `${ms > 0 ? '+' : ms < 0 ? '−' : '±'}${(Math.abs(ms) / 1000).toFixed(1)} s`;
const PROP_ACTION = /pick|put|prop|point|phone|laser|paper|cable|laptop/i;

function actorName(scene, id) { return (scene?.actors || []).find((a) => a.id === id)?.name || id; }

function categoryOf(o, a, b) {
  if (o.coll === 'cameras') return 'Cameras';
  if (o.coll === 'notes') return 'Director Notes';
  if (o.coll === 'rules') return 'Reactions';
  if (o.coll === 'props') return 'Props';
  if (o.coll === 'dialogue') return 'Timing';
  if (o.coll === 'actors') return 'Blocking';
  if (o.coll === 'actions') {
    const act = (b?.actions || []).find((x) => x.id === o.id) || (a?.actions || []).find((x) => x.id === o.id) || o.value || o.before || {};
    if (act.blocking || ['walk', 'turn', 'sit', 'stand', 'face'].includes(act.type)) return o.field && ['anchor', 'start', 'delayMs', 'phases', 'durationMs'].includes(o.field) ? 'Timing' : 'Blocking';
    if (act.prop || act.propId || PROP_ACTION.test(`${act.id} ${act.gesture || ''} ${act.semantic || ''}`)) return o.field && ['anchor', 'start', 'phases', 'reachMs'].includes(o.field) ? 'Timing' : 'Props';
    return 'Timing';
  }
  return 'Timing';
}

function timingText(field, before, value, act = {}) {
  if (field === 'anchor' && isObj(before) && isObj(value)) {
    const d = (Number(value.offsetMs) || 0) - (Number(before.offsetMs) || 0);
    if ((before.lineId ?? before.actionId) === (value.lineId ?? value.actionId) && before.edge === value.edge) return `cue offset ${secs(d)}`;
    return `cue moved to ${value.lineId ? `line ${value.lineId}` : value.actionId || 'another event'}`;
  }
  if (field === 'phases' && (before === undefined || Array.isArray(before)) && Array.isArray(value)) {
    const pa = phasesOf({ ...act, phases: before }); const pb = phasesOf({ ...act, phases: value });
    const parts = pb.map((p) => { const q = pa.find((x) => x.id === p.id); const d = ((Number(p.duration) || 0) - (Number(q?.duration) || 0)) * 1000; return q && Math.abs(d) > 1 ? `${p.id} phase ${secs(d)}` : null; }).filter(Boolean);
    if (parts.length) return parts.join(', ');
  }
  if (['delayMs', 'offsetMs', 'reachMs', 'durationMs'].includes(field) && typeof before === 'number' && typeof value === 'number') return `${field.replace(/Ms$/, '')} ${secs(value - before)}`;
  if (field === 'delayMs' && before === undefined && typeof value === 'number') return `delay ${secs(value)}`;
  if (['start', 'duration'].includes(field) && typeof before === 'number' && typeof value === 'number') return `${field} ${secs((value - before) * 1000)}`;
  return null;
}

/** One human-readable line per authored difference between two effective scenes (a → b). */
export function describeChanges(a, b) {
  return diffScenes(a, b).map((o) => {
    const cat = o.coll ? categoryOf(o, a, b) : 'Timing';
    const ent = o.coll ? ((b?.[o.coll] || []).find((x) => x.id === o.id) || (a?.[o.coll] || []).find((x) => x.id === o.id) || {}) : {};
    const who = ent.actorId ? `${actorName(b, ent.actorId)}: ` : o.coll === 'actors' ? `${actorName(b, o.id)}: ` : '';
    const what = o.coll === 'notes' ? `note “${String(ent.text || o.id).slice(0, 60)}”` : o.coll === 'actors' ? '' : `${o.coll === 'rules' ? 'reaction' : o.coll?.replace(/s$/, '') || ''} ${o.id || o.key || o.field}`;
    let text;
    if (o.op === 'add') text = `${who}${what} added`;
    else if (o.op === 'remove') text = `${who}${what} removed`;
    else if (o.op === 'setKey') text = `${o.key} changed`;
    else if (o.op === 'setMeta') text = `scene ${o.field} changed`;
    else if (o.coll === 'notes' && o.field === 'enabled') text = `${what} ${o.value === false ? 'disabled' : 'enabled'}`;
    else if (o.coll === 'actors' && o.field === 'position' && Array.isArray(o.before) && Array.isArray(o.value)) text = `${who}starting position moved ${Math.hypot(o.value[0] - o.before[0], o.value[2] - o.before[2]).toFixed(2)} m`;
    else {
      const t = timingText(o.field, o.before, o.value, o.coll === 'actions' ? ent : {});
      text = `${who}${what ? `${what.trim()} · ` : ''}${t || `${o.field} ${o.op === 'unset' ? 'cleared' : `→ ${short(o.value)}`}`}`;
    }
    return { category: cat, kind: 'authored', text: text.replace(/\s+/g, ' ').trim(), op: o,
      actorId: o.coll === 'actors' ? o.id : ent.actorId || null, actionId: o.coll === 'actions' ? o.id : null, ruleId: o.coll === 'rules' ? o.id : null };
  });
}
function short(v) { const s = typeof v === 'string' ? `“${v}”` : JSON.stringify(v); return s && s.length > 48 ? `${s.slice(0, 45)}…` : s; }

const keyEvent = (e) => e.name && !e.rejected && (e.kind === 'state' || /impact|contact|secured|released|placed|dropped|interrupted|start|complete/.test(e.event || ''));

/** Stable semantic events of a compiled schedule, for Event Sync and derived-change detection. */
export function syncEvents(schedule) {
  const seen = new Set(); const out = [];
  for (const e of schedule?.events || []) {
    if (!keyEvent(e) || seen.has(e.id)) continue;
    seen.add(e.id); out.push({ id: e.id, name: e.name, time: e.time, actorId: e.actorId || null, segmentId: e.segmentId || null, lineId: e.lineId || null, event: e.event });
  }
  return out;
}

/** Consequences of authored changes: semantic events that moved, appeared or vanished (never stored as edits). */
export function derivedChanges(schA, schB, sceneB, authored = []) {
  const ea = new Map(syncEvents(schA).map((e) => [e.id, e])); const eb = new Map(syncEvents(schB).map((e) => [e.id, e]));
  const direct = new Set(authored.map((c) => c.actionId || c.ruleId).filter(Boolean));
  const out = [];
  const label = (e) => {
    if (e.lineId) return `line ${e.lineId} ${e.event}`;
    const seg = e.segmentId || '';
    if (seg.startsWith('rx:')) return `reaction “${seg.slice(3).split('~')[0]}”${e.event === 'start' ? '' : ` ${e.event}`}`;
    return e.kind === 'state' ? `${e.event} state` : e.name;
  };
  for (const [id, b] of eb) {
    const a = ea.get(id);
    const seg = b.segmentId || '';
    const rule = seg.startsWith('rx:') ? seg.slice(3).split('~')[0] : null;
    if (!a) { out.push({ category: rule ? 'Reactions' : 'Timing', kind: 'derived', text: `${label(b)} now occurs (at ${b.time.toFixed(1)} s)`, eventId: id, time: b.time, actorId: b.actorId, actionId: seg || null }); continue; }
    const d = (b.time - a.time) * 1000;
    if (Math.abs(d) < 50) continue;
    const isDirect = direct.has(seg) || (rule && direct.has(rule));
    if (isDirect && !/impact|contact|secured|released/.test(b.event || '')) continue;
    out.push({ category: rule || /rx/.test(seg) ? 'Reactions' : b.lineId ? 'Timing' : /secured|released|placed|dropped/.test(b.event || '') ? 'Props' : 'Timing', kind: 'derived',
      text: `${b.actorId && !b.lineId ? `${actorName(sceneB, b.actorId)}: ` : ''}${label(b)} ${d > 0 ? `${(d / 1000).toFixed(1)} s later` : `${(-d / 1000).toFixed(1)} s earlier`}`,
      eventId: id, time: b.time, actorId: b.actorId, actionId: seg && !seg.startsWith('rx:') ? seg : null, deltaMs: Math.round(d) });
  }
  for (const [id, a] of ea) if (!eb.has(id)) out.push({ category: 'Timing', kind: 'derived', text: `${label(a)} no longer occurs`, eventId: id, time: a.time, actorId: a.actorId, actionId: null });
  return out.sort((x, y) => (x.time ?? 0) - (y.time ?? 0));
}

/** Event Sync: maps a shared time `t` (relative to the anchor in A) into both takes; missing anchors are reported, never invented. */
export function eventSync(schA, schB, eventId) {
  const a = (schA?.events || []).find((e) => e.id === eventId && !e.rejected);
  const b = (schB?.events || []).find((e) => e.id === eventId && !e.rejected);
  const missing = [!a && 'A', !b && 'B'].filter(Boolean);
  return { ok: !missing.length, missing, timeA: a?.time ?? null, timeB: b?.time ?? null, name: (a || b)?.name || eventId };
}

/** Compensating revert of a logged edit: restores values that are still as the edit left them; numeric timing fields
 * that changed afterwards are shifted back by the edit's own delta; anything else is reported as a conflict. */
export function revertOps(entryOps, current) {
  const desired = clone(current); const conflicts = []; const done = [];
  const get = (o) => (o.op === 'setKey' ? desired[o.key] : o.op === 'setMeta' ? desired.meta?.[o.field] : (desired[o.coll] || []).find((x) => x.id === o.id));
  for (const o of entryOps) {
    if (o.op === 'add') {
      const list = desired[o.coll] || [];
      const i = list.findIndex((x) => x.id === o.id);
      if (i >= 0 && deepEqual(list[i], o.value)) { list.splice(i, 1); done.push(o); } else conflicts.push({ op: o, reason: `${o.id} changed after it was added` });
      continue;
    }
    if (o.op === 'remove') {
      const list = desired[o.coll] = desired[o.coll] || [];
      if (list.some((x) => x.id === o.id)) conflicts.push({ op: o, reason: `${o.id} exists again` }); else { list.push(clone(o.before)); done.push(o); }
      continue;
    }
    if (o.op === 'setKey' || o.op === 'setMeta') {
      if (deepEqual(get(o), o.value)) { if (o.op === 'setKey') desired[o.key] = clone(o.before); else desired.meta[o.field] = clone(o.before); done.push(o); } else conflicts.push({ op: o, reason: 'changed again later' });
      continue;
    }
    const ent = get(o);
    if (!ent) { conflicts.push({ op: o, reason: `${o.id} no longer exists` }); continue; }
    const cur = ent[o.field];
    if (deepEqual(cur, o.value)) { if (o.before === undefined) delete ent[o.field]; else ent[o.field] = clone(o.before); done.push(o); }
    else if (typeof cur === 'number' && typeof o.value === 'number' && typeof o.before === 'number') { ent[o.field] = cur + (o.before - o.value); done.push({ ...o, compensated: true }); }
    else if (o.field === 'anchor' && isObj(cur) && isObj(o.value) && isObj(o.before) && (cur.lineId ?? cur.actionId) === (o.value.lineId ?? o.value.actionId)) {
      ent.anchor = { ...cur, offsetMs: (Number(cur.offsetMs) || 0) + (Number(o.before.offsetMs) || 0) - (Number(o.value.offsetMs) || 0) }; done.push({ ...o, compensated: true });
    } else conflicts.push({ op: o, reason: `${o.coll} ${o.id} · ${o.field} changed again later` });
  }
  return { scene: desired, done, conflicts };
}
