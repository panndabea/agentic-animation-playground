// Compiles scene data (actors, source actions, markers, reaction rules) into a
// deterministic, time-ordered schedule. The schedule — not playback callbacks —
// is the source of truth: evaluating it at any time t yields the same state,
// whether reached by playing forward or by seeking.

export const EVENT_START = 'start';
export const EVENT_COMPLETE = 'complete';
export const REACTION_TYPES = ['playAnimation', 'lookAt', 'freeze'];
export const MAX_ACTORS = 5;
export const FADE_S = 0.25;
export const DEFAULT_LOOKAT_S = 2.5;
export const DEFAULT_FREEZE_S = 1.5;

export class ScheduleError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ScheduleError';
    this.details = details;
  }
}

/**
 * @param {object} scene  { actors, actions, rules }
 * @param {(clip:string)=>number|undefined} clipDuration  seconds at speed 1
 * @param {object} [clipMarkers]  { [clip]: [{id, normalizedTime, label}] } defaults for derived reactions
 */
export function compileSchedule(scene, clipDuration, clipMarkers = {}) {
  const actorIds = new Set(scene.actors.map((a) => a.id));
  const segments = [];
  const events = [];
  const segById = new Map();
  const warnings = [];

  const addSegment = (seg) => {
    segments.push(seg);
    segById.set(seg.id, seg);
    events.push(evt(seg, EVENT_START, seg.start));
    for (const m of seg.markers) events.push(evt(seg, m.id, seg.start + m.normalizedTime * seg.duration, m));
    events.push(evt(seg, EVENT_COMPLETE, seg.end));
  };

  for (const action of scene.actions || []) {
    if (!actorIds.has(action.actorId)) {
      warnings.push(`Action ${action.id}: unknown actor ${action.actorId}`);
      continue;
    }
    const base = clipDuration(action.clip);
    if (!(base > 0)) {
      warnings.push(`Action ${action.id}: clip ${action.clip} is not loaded`);
      continue;
    }
    const speed = clampSpeed(action.speed);
    const repeats = Math.max(1, Math.round(action.repeats || 1));
    const duration = (base / speed) * repeats;
    addSegment({
      id: action.id,
      kind: 'source',
      type: 'playAnimation',
      actorId: action.actorId,
      clip: action.clip,
      speed,
      clipDuration: base,
      start: Math.max(0, Number(action.start) || 0),
      duration,
      end: Math.max(0, Number(action.start) || 0) + duration,
      markers: normalizeMarkers(action.markers),
      ruleId: null,
      cause: null,
    });
  }

  // Resolve rules in dependency order. A rule can trigger on a source action
  // or on another rule's derived reaction (id "rx:<ruleId>").
  const rules = (scene.rules || []).filter((r) => r && r.enabled !== false);
  const pending = new Map(rules.map((r) => [r.id, r]));
  let progressed = true;
  while (pending.size && progressed) {
    progressed = false;
    for (const [id, rule] of pending) {
      const src = segById.get(rule.trigger?.actionId);
      if (!src) continue;
      pending.delete(id);
      progressed = true;
      const triggerEvent = events.find((e) => e.segmentId === src.id && e.event === rule.trigger.event);
      if (!triggerEvent) {
        warnings.push(`Rule ${id}: event "${rule.trigger.event}" does not exist on ${src.id}`);
        continue;
      }
      if (!actorIds.has(rule.targetActorId)) {
        warnings.push(`Rule ${id}: unknown target actor ${rule.targetActorId}`);
        continue;
      }
      const seg = deriveReaction(rule, triggerEvent, clipDuration, clipMarkers, warnings);
      if (seg) addSegment(seg);
    }
  }
  for (const [id, rule] of pending) {
    const reason = isRuleInCycle(rule, rules) ? 'cyclic dependency' : `trigger action ${rule.trigger?.actionId} not found`;
    warnings.push(`Rule ${id}: ${reason}`);
  }

  segments.sort((a, b) => a.start - b.start || order(a) - order(b));
  events.sort((a, b) => a.time - b.time); // stable: causes stay before their effects
  const duration = segments.reduce((m, s) => Math.max(m, s.end), 0);
  return { segments, events, duration, warnings, segById };
}

function order(s) {
  return s.kind === 'source' ? 0 : 1;
}

function evt(seg, event, time, marker) {
  return {
    id: `${seg.id}@${event}`,
    segmentId: seg.id,
    actorId: seg.actorId,
    event,
    time,
    label: marker?.label || event,
    kind: event === EVENT_START || event === EVENT_COMPLETE ? event : 'marker',
  };
}

function deriveReaction(rule, triggerEvent, clipDuration, clipMarkers, warnings) {
  const r = rule.reaction || {};
  const start = triggerEvent.time + Math.max(0, Number(rule.delayMs) || 0) / 1000;
  const common = {
    id: reactionId(rule.id),
    kind: 'reaction',
    type: r.type,
    actorId: rule.targetActorId,
    start,
    ruleId: rule.id,
    cause: triggerEvent.id,
    markers: [],
  };
  if (r.type === 'playAnimation') {
    const base = clipDuration(r.animation);
    if (!(base > 0)) {
      warnings.push(`Rule ${rule.id}: clip ${r.animation} is not loaded`);
      return null;
    }
    const speed = clampSpeed(r.speed);
    const duration = base / speed;
    return { ...common, clip: r.animation, speed, clipDuration: base, duration, end: start + duration,
      markers: normalizeMarkers(clipMarkers[r.animation]) };
  }
  if (r.type === 'lookAt') {
    const duration = clampDuration(r.durationMs, DEFAULT_LOOKAT_S);
    return { ...common, lookAtActorId: r.targetActorId, duration, end: start + duration };
  }
  if (r.type === 'freeze') {
    const duration = clampDuration(r.durationMs, DEFAULT_FREEZE_S);
    return { ...common, duration, end: start + duration };
  }
  warnings.push(`Rule ${rule.id}: unsupported reaction type ${r.type}`);
  return null;
}

export function reactionId(ruleId) {
  return `rx:${ruleId}`;
}

function clampSpeed(s) {
  const v = Number(s) || 1;
  return Math.min(2, Math.max(0.25, v));
}
function clampDuration(ms, fallbackS) {
  const v = Number(ms);
  if (!(v > 0)) return fallbackS;
  return Math.min(20, Math.max(0.1, v / 1000));
}
function normalizeMarkers(markers) {
  return (markers || [])
    .filter((m) => m && m.id)
    .map((m) => ({ id: String(m.id), label: m.label || String(m.id),
      normalizedTime: Math.min(1, Math.max(0, Number(m.normalizedTime) || 0)) }));
}

/** True if following trigger.actionId → rule ids leads back to this rule. */
export function isRuleInCycle(rule, rules) {
  const byRx = new Map(rules.map((r) => [reactionId(r.id), r]));
  const seen = new Set();
  let cur = rule;
  while (cur) {
    if (seen.has(cur.id)) return true;
    seen.add(cur.id);
    cur = byRx.get(cur.trigger?.actionId);
  }
  return false;
}

/**
 * Semantic state of one actor at time t, reconstructed purely from the schedule.
 * Returns the body layer (clip + local time, optional fade-from), plus overlays
 * (lookAt, freeze). Freeze holds the body pose the actor had at freeze start.
 */
export function actorStateAt(schedule, actorId, t, exclude = new Set()) {
  const segs = schedule.segments.filter((s) => s.actorId === actorId && !exclude.has(s));
  const body = segs.filter((s) => s.type === 'playAnimation');
  const freezes = segs.filter((s) => s.type === 'freeze' && s.start <= t && t < s.end);
  const looks = segs.filter((s) => s.type === 'lookAt' && s.start <= t && t < s.end);

  if (freezes.length) {
    const f = freezes[freezes.length - 1];
    // Ignore every freeze starting at or after f, so the held pose comes from strictly earlier state.
    const skip = new Set([...exclude, ...freezes.filter((g) => g.start >= f.start)]);
    const held = actorStateAt(schedule, actorId, f.start, skip);
    return { ...held, frozenBy: f.id, lookAt: lookAtState(looks, t), active: [f.id, ...held.active] };
  }

  const activeBody = body.filter((s) => s.start <= t && t < s.end);
  const current = activeBody.length ? activeBody[activeBody.length - 1] : null;
  let fadeFrom = null;
  if (current && t - current.start < FADE_S) {
    const prev = body.filter((s) => s !== current && s.start <= current.start && s.end > current.start - FADE_S)
      .pop();
    if (prev) fadeFrom = { segmentId: prev.id, clip: prev.clip, localTime: localTime(prev, Math.min(t, prev.end - 1e-4)),
      weight: 1 - (t - current.start) / FADE_S };
  }
  // After the last body segment ends, fade back to the base animation.
  let returning = null;
  if (!current) {
    const last = body.filter((s) => s.end <= t).sort((a, b) => a.end - b.end).pop();
    if (last && t - last.end < FADE_S) {
      returning = { segmentId: last.id, clip: last.clip, localTime: localTime(last, last.end - 1e-4),
        weight: 1 - (t - last.end) / FADE_S };
    }
  }
  return {
    segmentId: current?.id || null,
    clip: current?.clip || null,
    localTime: current ? localTime(current, t) : null,
    fadeFrom: fadeFrom || returning,
    frozenBy: null,
    lookAt: lookAtState(looks, t),
    active: [current?.id, ...looks.map((l) => l.id)].filter(Boolean),
  };
}

function lookAtState(looks, t) {
  if (!looks.length) return null;
  const l = looks[looks.length - 1];
  const ramp = 0.3;
  const w = Math.min(1, (t - l.start) / ramp, (l.end - t) / ramp);
  return { segmentId: l.id, targetActorId: l.lookAtActorId, weight: Math.max(0, w) };
}

export function localTime(seg, t) {
  const tt = Math.min(Math.max(t - seg.start, 0), seg.duration) * seg.speed;
  // Repeated source actions loop the clip inside their duration.
  if (tt >= seg.clipDuration && seg.duration * seg.speed > seg.clipDuration + 1e-6) {
    const r = tt % seg.clipDuration;
    return tt >= seg.duration * seg.speed - 1e-6 ? seg.clipDuration : r;
  }
  return Math.min(tt, seg.clipDuration);
}

/** Events in (t0, t1] — used for forward-playback notifications only. */
export function eventsBetween(schedule, t0, t1) {
  return schedule.events.filter((e) => e.time > t0 && e.time <= t1);
}

/** Rules (and derived segments) that depend on the given event id. */
export function dependentsOf(schedule, eventId) {
  return schedule.segments.filter((s) => s.cause === eventId);
}
