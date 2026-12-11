// Compiles the canonical scene (actors, dialogue, source actions with phases and
// semantic markers, reaction rules, constraints, director notes) into a
// deterministic, time-ordered schedule. The schedule — not playback callbacks —
// is the source of truth: evaluating it at any time t yields the same state,
// whether reached by playing forward, by seeking or by scrubbing backwards.
// Computed times are never written back into the scene.
import { wordTime } from './voice.js';
import { createNavigation } from './nav.js';
import { builtInLocations, tableOf } from './spatial.js';
import { BUSINESS, REACH_M, can, surfaceAt, pointTargetOf } from './props.js';
import { trajectoryError, trajectoryLength, trajectorySpaceError, walkPlacement } from './trajectory.js';

export const EVENT_START = 'start';
export const EVENT_COMPLETE = 'complete';
export const REACTION_TYPES = ['playAnimation', 'lookAt', 'freeze', 'release', 'walk', 'gesture'];
export const GESTURES = ['tableSlam', 'reach', 'point', 'putDown', 'business'];
export const STATE_EVENTS = ['startWalking', 'arrive', 'leave', 'sitDown', 'standUp', 'frozen'];
export const CONDITIONS = ['reaching', 'busy', 'walking'];
export const MAX_ACTORS = 12;
export const BLOCKING_TYPES = ['turn', 'lookAt', 'hold'];
export const VISIBILITY_TYPE = 'visibility';
export const PROP_STATE_TYPE = 'propState';
export const FADE_S = 0.25;
export const DEFAULT_LOOKAT_S = 2.5;
export const DEFAULT_FREEZE_S = 1.5;
export const WALK_SPEED = 1.25;
export const LINE_GAP_S = 0.4;
export const FIRST_LINE_S = 1.0;

/** Default phases per procedural gesture. A phase may end in a semantic marker. */
export const DEFAULT_PHASES = {
  tableSlam: [
    { id: 'raise', duration: 0.6, marker: 'raised', label: 'Arm raised' },
    { id: 'strike', duration: 0.16, marker: 'impact', label: 'Impact', type: 'contact' },
    { id: 'settle', duration: 1.6 },
  ],
  reach: [
    { id: 'reach', duration: 0.9, marker: 'contact', label: 'Contact', type: 'contact' },
    { id: 'secure', duration: 0.3, marker: 'secured', label: 'Secured' },
    { id: 'lift', duration: 0.8 },
  ],
  point: [
    { id: 'raise', duration: 0.5, marker: 'on_target', label: 'On target' },
    { id: 'hold', duration: 2.5 },
    { id: 'lower', duration: 0.5 },
  ],
  putDown: [
    { id: 'lower', duration: 0.6, marker: 'contact', label: 'Contact', type: 'contact' },
    { id: 'release', duration: 0.15, marker: 'released', label: 'Released' },
    { id: 'withdraw', duration: 0.5 },
  ],
  business: [{ id: 'loop', duration: 4 }],
};

export class ScheduleError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ScheduleError';
    this.details = details;
  }
}

export function reactionId(ruleId, actorId = null) {
  return actorId ? `rx:${ruleId}~${actorId}` : `rx:${ruleId}`;
}

export function lineDuration(line) {
  if (Number(line.duration) > 0) return Number(line.duration);
  const words = String(line.text || '').split(/\s+/).filter(Boolean).length;
  return Math.round((0.6 + words / 2.7) * 100) / 100;
}

export function phasesOf(action) {
  const def = DEFAULT_PHASES[action.gesture] || [];
  const own = Array.isArray(action.phases) ? action.phases : [];
  if (!def.length) return own.map((p) => ({ ...p, duration: clampPhase(p.duration) }));
  return def.map((p) => {
    const o = own.find((x) => x.id === p.id);
    return { ...p, ...(o || {}), duration: clampPhase(o?.duration ?? p.duration) };
  });
}
const clampPhase = (d) => Math.min(20, Math.max(0.05, Number(d) || 0.05));

/** Apply enabled director notes: their items are tagged with noteId; patches edit existing actions. */
export function effectiveScene(scene) {
  const notes = new Map((scene.notes || []).map((n) => [n.id, n]));
  const live = (x) => !x?.noteId || (notes.has(x.noteId) && notes.get(x.noteId).enabled !== false);
  const actions = (scene.actions || []).filter(live).map((a) => ({ ...a }));
  const dialogue = (scene.dialogue || []).filter(live).map((l) => ({ ...l }));
  const actors = (scene.actors || []).map((a) => ({ ...a }));
  const rules = (scene.rules || []).filter((r) => r && r.enabled !== false && live(r));
  for (const n of scene.notes || []) {
    if (n.enabled === false) continue;
    for (const e of n.emotions || []) { const a = actors.find((x) => x.id === e.actorId); if (a) a.emotion = e.emotion; }
    for (const p of n.patches || []) {
      if (p.ruleId) {
        const i = rules.findIndex((x) => x.id === p.ruleId);
        if (i < 0 || p.set?.delayMs === undefined) continue;
        const r = rules[i] = { ...rules[i], patchedBy: [...(rules[i].patchedBy || []), n.id] };
        if (p.actorId) r.actorDelayMs = { ...(r.actorDelayMs || {}), [p.actorId]: Number(p.set.delayMs) || 0 };
        else { r.delayMs = Number(p.set.delayMs) || 0; delete r.offsetMs; }
        continue;
      }
      if (p.lineId) {
        const l = dialogue.find((x) => x.id === p.lineId);
        if (l) { Object.assign(l, p.set || {}); (l.patchedBy ||= []).push(n.id); }
        continue;
      }
      const a = actions.find((x) => x.id === p.actionId);
      if (!a) continue;
      const { phases, ...rest } = p.set || {};
      Object.assign(a, rest);
      if (phases) a.phases = phasesOf(a).map((ph) => ({ ...ph, ...(phases.find((q) => q.id === ph.id) || {}) }));
      (a.patchedBy ||= []).push(n.id);
    }
  }
  return { ...scene, actors, actions, dialogue, rules,
    constraints: (scene.constraints || []).filter((c) => c && c.enabled !== false && live(c)) };
}

/**
 * @param {object} scene  canonical scene
 * @param {(clip:string)=>number|undefined} clipDuration  seconds at speed 1
 * @param {object} [clipMarkers]  { [clip]: [{id, normalizedTime, label}] } defaults for derived reactions
 */
export function compileSchedule(sceneIn, clipDuration, clipMarkers = {}) {
  const navigation = createNavigation(sceneIn);
  // A held freeze only learns its real end (release / scene end) after everything is placed. Recompile with
  // that end known, so cues on its completion are resolved like any other cue (offsets, clamps, anchors, lines).
  const hints = new Map();
  let out;
  for (let pass = 0, max = 6; pass < max; pass++) {
    out = compileOnce(sceneIn, clipDuration, clipMarkers, hints, navigation);
    // each pass settles at least one more freeze in a release chain
    max = Math.min(64, Math.max(max, out.segments.filter((s) => s.type === 'freeze' || s.type === 'walk').length + 2));
    const moved = out.segments.filter((s) => s.type === 'freeze' && (s.releasedBy || s.open || s.interruptedAt !== undefined) && !hints.has(s.id) || hints.has(s.id) && Math.abs(hints.get(s.id).end - s.end) > 1e-6);
    const { walkFrom } = out;
    delete out.walkFrom;
    if (!moved.length && !walkFrom.length) break;
    if (pass === max - 1) out.warnings.push('Freeze and walk timing did not settle; some cues or walk starts may be off');
    for (const s of moved) hints.set(s.id, { end: s.end, releasedBy: s.releasedBy || null, open: !!s.open, cut: s.interruptedAt });
    // walks resolved out of time order started from the wrong spot; replan them from where the actor really is
    for (const w of walkFrom) hints.set(`walk:${w.id}`, { position: w.position, facing: w.facing });
  }
  return out;
}

function compileOnce(sceneIn, clipDuration, clipMarkers, hints, navigation) {
  const { planPath, planApproach, sweptCells, nearestFree, isFree, chairSeat } = navigation;
  const scene = effectiveScene(sceneIn);
  const TABLE = tableOf(scene);
  const locations = locationsOf(scene);
  const actors = new Map(scene.actors.map((a) => [a.id, a]));
  const segments = [];
  const events = [];
  const segById = new Map();
  const warnings = [];
  const lines = [];
  const lineById = new Map();
  // Per-actor placement chain in resolution order: where the next walk starts from.
  const chain = new Map(scene.actors.map((a) => [a.id, { position: [...(a.position || [0, 0, 0])], facing: a.rotation?.[1] || 0,
    posture: a.posture || 'standing' }]));
  const propRest = new Map((scene.props || []).map((p) => [p.id, [...p.position]]));

  const pushEvent = (e) => { events.push(e); return e; };
  const addSegment = (seg) => {
    segments.push(seg);
    segById.set(seg.id, seg);
    const sem = seg.semantic || seg.id;
    const mk = (event, time, extra = {}) => pushEvent({ id: `${seg.id}@${event}`, segmentId: seg.id, actorId: seg.actorId, event,
      name: `${seg.actorId}.${sem}.${event}`, time, label: extra.label || event, kind: extra.kind || event, ...extra });
    mk(EVENT_START, seg.start, { kind: EVENT_START });
    for (const m of seg.markers) {
      mk(m.id, seg.start + m.normalizedTime * seg.duration, { label: m.label || m.id, kind: 'marker', markerType: m.type || null, prop: m.prop || null });
    }
    mk(EVENT_COMPLETE, seg.end, { kind: EVENT_COMPLETE, posture: seg.posture || null });
    if (seg.type === 'walk') {
      stateEvent(seg, 'startWalking', seg.start);
      stateEvent(seg, 'arrive', seg.end, { location: seg.to?.location || null, targetActorId: seg.targetActorId || null });
      if (seg.to?.location === 'entrance' || locations[seg.to?.location]?.offstage) stateEvent(seg, 'leave', seg.end, { location: seg.to.location });
    }
    if (seg.posture === 'sitting') stateEvent(seg, 'sitDown', seg.end);
    if (seg.posture === 'standing') stateEvent(seg, 'standUp', seg.end);
    if (seg.type === 'freeze') stateEvent(seg, 'frozen', seg.start);
  };
  const stateEvent = (seg, state, time, extra = {}) => pushEvent({ id: `${seg.id}@state:${state}`, segmentId: seg.id, actorId: seg.actorId,
    event: state, name: `${seg.actorId}.${state}`, time, label: state, kind: 'state', ...extra });

  // ---------------------------------------------------------------- references
  const PENDING = Symbol('pending');
  function resolveRef(ref, final) {
    if (!ref) return { error: 'missing trigger' };
    if (ref.lineId) {
      const l = lineById.get(ref.lineId);
      if (!l) return (scene.dialogue || []).some((x) => x.id === ref.lineId) && !final ? PENDING : { error: `dialogue line ${ref.lineId} not found` };
      const edge = ref.edge === 'end' ? 'end' : 'start';
      if (Number.isInteger(ref.word)) {
        const r = wordTime(l, ref.word, scene.alignments?.[l.id], edge);
        if (r.error) return { error: r.error };
        return { time: r.time, eventId: `line:${l.id}@w${ref.word}`, actorId: l.speaker, quality: r.quality, approximate: r.quality !== 'word' };
      }
      return { time: l[edge], eventId: `line:${l.id}@${edge}` };
    }
    if (ref.state) {
      const occ = Math.max(0, Math.round(ref.occurrence || 0));
      const hits = events.filter((e) => e.kind === 'state' && e.actorId === ref.actorId && e.event === ref.state
        && (!ref.location || e.location === ref.location)).sort((a, b) => a.time - b.time);
      if (hits[occ]) return { time: hits[occ].time, eventId: hits[occ].id };
      return final ? { error: `${ref.actorId} never reaches state "${ref.state}"${ref.location ? ` at ${ref.location}` : ''}` } : PENDING;
    }
    if (ref.eventId) {
      const e = events.find((x) => x.id === ref.eventId);
      return e ? { time: e.time, eventId: e.id } : final ? { error: `event ${ref.eventId} not found` } : PENDING;
    }
    const src = segById.get(ref.actionId);
    if (!src) return final ? { error: `trigger action ${ref.actionId} not found` } : PENDING;
    const e = events.find((x) => x.segmentId === src.id && x.event === ref.event);
    return e ? { time: e.time, eventId: e.id } : { error: `event "${ref.event}" does not exist on ${src.id}` };
  }
  const isDeferred = (ref) => !!ref?.state;

  // ---------------------------------------------------------------- builders
  function buildBody(spec, actorId, base) {
    const a = actors.get(actorId);
    const c = chain.get(actorId);
    const type = spec.type === 'walk' ? 'walk' : spec.type === 'gesture' || spec.gesture ? 'gesture' : 'playAnimation';
    if (type === 'walk') {
      if (spec.trajectory) {
        const cd = clipDuration(spec.clip); const error = trajectoryError(spec.trajectory, cd);
        if (error || !spec.clip?.startsWith('mocap:') || (spec.repeats ?? 1) !== 1) { warnings.push(`${base.id}: ${error || 'A captured path requires one recorded clip.'}`); return null; }
        const speed = clampSpeed(spec.speed); const duration = cd / speed;
        const trajectory = spec.trajectory.map((p) => ({ time: p.time / speed, position: [...p.position] }));
        const path = trajectory.map((p) => p.position); const last = path[path.length - 1];
        const facing = Number.isFinite(spec.facingDeg) ? spec.facingDeg * Math.PI / 180 : c.facing;
        const length = trajectoryLength(trajectory);
        const spaceError = trajectorySpaceError(trajectory, navigation);
        if (spaceError) warnings.push(`${base.id}: ${spaceError}`);
        return { ...base, type, clip: spec.clip, clipDuration: cd, speed, duration, trajectory, path, pathLength: length,
          walkSpeed: length / duration, startFacing: facing, endFacing: facing, to: { position: [...last], location: null },
          markers: normalizeMarkers(spec.markers || clipMarkers[spec.clip]), posture: 'standing',
          after: () => { c.position = [...last]; c.facing = facing; c.posture = 'standing'; } };
      }
      const avoid = spec.avoidActorId ? avoidCells(spec.avoidActorId) : null;
      const from = hints.get(`walk:${base.id}`);
      const startPos = from ? from.position : c.position;
      const startFacing = from ? from.facing : c.facing;
      let dest;
      let plan;
      if (spec.targetActorId) {
        if (!actors.has(spec.targetActorId)) { warnings.push(`${base.id}: unknown target actor ${spec.targetActorId}`); return null; }
        if (spec.targetActorId === actorId) { warnings.push(`${base.id}: an actor cannot approach itself`); return null; }
        const target = placementAt(spec.targetActorId, Number(base.startTime) || 0).position;
        plan = planApproach(startPos, target, { distanceM: spec.distanceM, avoid });
        if (!plan.position) { for (const w of plan.warnings) warnings.push(`${base.id}: ${w}`); return null; }
        dest = { location: null, actorId: spec.targetActorId, position: [...plan.position], targetPosition: [...target], facing: null };
      } else {
        dest = destination(spec.to, warnings, base.id, locations, chairSeat);
        if (!dest) return null;
        plan = planPath(startPos, dest.position, { avoid });
      }
      for (const w of plan.warnings) warnings.push(`${base.id}: ${w}`);
      const speed = Math.min(2.5, Math.max(0.4, Number(spec.speedMps) || WALK_SPEED));
      const duration = Math.max(0.3, plan.length / speed);
      const last = plan.points[plan.points.length - 1];
      const prev = plan.points[plan.points.length - 2] || startPos;
      const facing = dest.actorId && spec.faceTarget !== false
        ? Math.atan2(dest.targetPosition[0] - last[0], dest.targetPosition[2] - last[2])
        : dest.facing ?? Math.atan2(last[0] - prev[0], last[2] - prev[2]);
      const clip = spec.clip || 'Walk_Loop';
      const cd = clipDuration(clip) || 1;
      return { ...base, type, clip, clipDuration: cd, speed: speed / WALK_SPEED, duration, path: plan.points, pathLength: plan.length,
        walkSpeed: speed, to: dest, startFacing, endFacing: facing, markers: [], posture: c.posture === 'sitting' ? 'standing' : null,
        ...(dest.actorId ? { targetActorId: dest.actorId, targetStartPosition: [...dest.targetPosition], approachDistanceM: Number(spec.distanceM) || 1, faceTarget: spec.faceTarget !== false } : {}),
        after: () => { c.position = [...last]; c.facing = facing; c.posture = 'standing'; } };
    }
    if (type === 'gesture') {
      const gesture = spec.gesture;
      if (!GESTURES.includes(gesture)) { warnings.push(`${base.id}: unknown gesture ${gesture}`); return null; }
      const phases = phasesOf(spec);
      const duration = phases.reduce((s, p) => s + p.duration, 0);
      let acc = 0;
      const markers = [];
      const phaseSpans = phases.map((p) => {
        const span = { id: p.id, start: acc / duration, end: (acc + p.duration) / duration };
        acc += p.duration;
        if (p.marker) markers.push({ id: p.marker, label: p.label || p.marker, type: p.type || null, normalizedTime: span.end });
        return span;
      });
      const hand = spec.hand === 'l' ? 'l' : 'r';
      const target = gestureTarget(spec, c, warnings, base.id);
      if (!target) return null;
      const contact = markers.find((m) => m.id === 'contact');
      const secured = markers.find((m) => m.id === 'secured') || contact; // ownership changes when the grip is secure
      const released = markers.find((m) => m.id === 'released') || contact;
      const prop = spec.propId ? (scene.props || []).find((p) => p.id === spec.propId) : null;
      if (gesture === 'reach' && prop) {
        if (prop.kind && !can(prop, 'pickUp') && !can(prop, 'reach')) { warnings.push(`${base.id}: ${prop.id} (${prop.kind}) cannot be picked up`); return null; }
      }
      if (gesture === 'putDown' && !surfaceAt(target, scene)) { warnings.push(`${base.id}: [${target.join(', ')}] is not on a surface; ${spec.propId || 'the prop'} would float or intersect`); return null; }
      if (gesture === 'business' && !BUSINESS[spec.business]) { warnings.push(`${base.id}: unknown business "${spec.business}" (available: ${Object.keys(BUSINESS).join(', ')})`); return null; }
      if (gesture === 'reach' && spec.propId && secured) secured.prop = { op: 'attach', propId: spec.propId, actorId, hand };
      if (gesture === 'putDown' && spec.propId && released) released.prop = { op: 'place', propId: spec.propId, position: target };
      const clip = spec.clip || (c.posture === 'sitting' ? 'Sitting_Idle_Loop' : (a.currentAnimation || 'Idle_Loop'));
      return { ...base, type, gesture, hand, target, phases: phaseSpans, phaseDefs: phases, clip, clipDuration: clipDuration(clip) || 1, speed: 1,
        duration, markers, semantic: spec.semantic || base.semantic || snake(gesture), propId: spec.propId || null, business: spec.business || null,
        after: () => { if (gesture === 'putDown' && spec.propId) propRest.set(spec.propId, target); } };
    }
    const clip = spec.clip || spec.animation;
    const cd = clipDuration(clip);
    if (!(cd > 0)) { warnings.push(`${base.id}: clip ${clip} is not loaded`); return null; }
    const speed = clampSpeed(spec.speed);
    const repeats = Math.max(1, Math.round(spec.repeats || 1));
    const posture = spec.posture === 'sitting' || spec.posture === 'standing' ? spec.posture : null;
    const st = spec.seat ? chairSeat(spec.seat) : null;
    if (spec.seat && !st) warnings.push(`${base.id}: unknown chair ${spec.seat}`);
    if (st && Math.hypot(st.seat[0] - c.position[0], st.seat[2] - c.position[2]) > 0.3) {
      warnings.push(`${base.id}: ${actorId} is not at ${spec.seat} and would jump into it; walk there first ("to": "${spec.seat}")`);
    }
    return { ...base, type, clip, speed, clipDuration: cd, duration: (cd / speed) * repeats,
      markers: normalizeMarkers(spec.markers || (base.kind === 'reaction' ? clipMarkers[clip] : null)), posture,
      placeAt: st ? st.seat : null, placeFacing: st ? st.facing : null, seat: spec.seat || null,
      after: () => { if (posture) c.posture = posture; if (st) { c.position = [...st.seat]; c.facing = st.facing; } } };
  }

  // In-place blocking steps: turn the body, look at something, or hold the current pose.
  function buildBlocking(spec, base) {
    const c = chain.get(base.actorId);
    if (spec.type === PROP_STATE_TYPE) {
      const prop = scene.props?.find((p) => p.id === spec.propId);
      if (!prop || !can(prop, 'light') || typeof spec.lit !== 'boolean') { warnings.push(`${base.id}: propState needs a candle prop and boolean lit`); return null; }
      return { ...base, type: PROP_STATE_TYPE, propId: spec.propId, lit: spec.lit, markers: [], duration: .001,
        semantic: base.semantic || (spec.lit ? 'light' : 'extinguish') };
    }
    if (spec.type === VISIBILITY_TYPE) {
      if (typeof spec.visible !== 'boolean') { warnings.push(`${base.id}: visibility needs a boolean visible`); return null; }
      return { ...base, type: VISIBILITY_TYPE, visible: spec.visible, markers: [], duration: 0.001,
        semantic: base.semantic || (spec.visible ? 'appear' : 'disappear') };
    }
    if (spec.type === 'lookAt') {
      const point = spec.location ? (locationsOf(scene)[spec.location]?.position || null) : Array.isArray(spec.point) ? spec.point.map(Number) : null;
      if (!spec.lookAtActorId && !point) { warnings.push(`${base.id}: lookAt needs an actor, location or point`); return null; }
      if (spec.lookAtActorId && !actors.has(spec.lookAtActorId)) { warnings.push(`${base.id}: unknown look-at actor ${spec.lookAtActorId}`); return null; }
      return { ...base, type: 'lookAt', lookAtActorId: spec.lookAtActorId || null, lookAtPoint: point, markers: [],
        duration: clampDuration(spec.durationMs, DEFAULT_LOOKAT_S), semantic: base.semantic || 'look_at' };
    }
    if (spec.type === 'hold') {
      return { ...base, type: 'hold', markers: [], duration: clampDuration(spec.durationMs, 1), semantic: base.semantic || 'hold' };
    }
    // turn: rotate toward an actor, a location or an absolute heading without moving
    let to = null;
    if (spec.faceActorId) {
      const o = chain.get(spec.faceActorId);
      if (!o) { warnings.push(`${base.id}: unknown actor ${spec.faceActorId}`); return null; }
      const p = o.position;
      to = Math.atan2(p[0] - c.position[0], p[2] - c.position[2]);
    } else if (spec.location) {
      const l = locationsOf(scene)[spec.location];
      if (!l) { warnings.push(`${base.id}: unknown location ${spec.location}`); return null; }
      to = Math.atan2(l.position[0] - c.position[0], l.position[2] - c.position[2]);
    } else if (Number.isFinite(Number(spec.facingDeg))) to = Number(spec.facingDeg) * Math.PI / 180;
    if (to === null) { warnings.push(`${base.id}: turn needs an actor, location or facingDeg`); return null; }
    const from = c.facing;
    const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const pos = [...c.position];
    const fa = spec.faceActorId ? actors.get(spec.faceActorId) : null;
    return { ...base, type: 'turn', markers: [], fromFacing: from, endFacing: from + delta, turnPosition: pos,
      ...(fa ? { faceActor: { id: fa.id, position: [...(fa.position || [0, 0, 0])], rotation: fa.rotation ? [...fa.rotation] : undefined } } : {}),
      duration: Math.max(0.3, Math.abs(delta) / 2.6), semantic: base.semantic || 'turn',
      after: () => { c.facing = from + delta; } };
  }

  function avoidCells(otherId) {
    const pts = segments.filter((s) => s.actorId === otherId && s.type === 'walk').map((s) => s.path);
    const set = new Set();
    for (const p of pts) for (const k of sweptCells(p, 0.8)) set.add(k);
    return set;
  }

  function place(seg) {
    seg.end = seg.start + seg.duration;
    const after = seg.after;
    delete seg.after;
    addSegment(seg);
    after?.();
    return seg;
  }

  // ---------------------------------------------------------------- dialogue
  const dialogue = scene.dialogue || [];
  function tryLine(i, final) {
    const l = dialogue[i];
    let start;
    if (l.anchor) {
      const r = resolveRef(l.anchor, final);
      if (r === PENDING) return false;
      if (r.error) { warnings.push(`Line ${l.id}: ${r.error}`); start = prevEnd(i); }
      else start = r.time + (Number(l.anchor.offsetMs) || 0) / 1000;
    } else if (Number.isFinite(Number(l.start)) && l.start !== null && l.start !== undefined) start = Number(l.start);
    else {
      if (i > 0 && !lineById.has(dialogue[i - 1].id)) return false;
      start = i === 0 ? FIRST_LINE_S : lineById.get(dialogue[i - 1].id).end + (l.gap ?? LINE_GAP_S);
    }
    const duration = lineDuration(l);
    const rec = { id: l.id, index: i, speaker: l.speaker || null, text: l.text, sourceStart: l.sourceStart, parenthetical: l.parenthetical || null,
      start: Math.max(0, start), duration, end: Math.max(0, start) + duration, noteId: l.noteId || null };
    lines.push(rec);
    lineById.set(l.id, rec);
    pushEvent({ id: `line:${l.id}@start`, segmentId: null, lineId: l.id, actorId: l.speaker || null, event: 'start', name: `line.${l.id}.start`,
      time: rec.start, label: `“${short(l.text)}”`, kind: 'dialogue' });
    pushEvent({ id: `line:${l.id}@end`, segmentId: null, lineId: l.id, actorId: l.speaker || null, event: 'end', name: `line.${l.id}.end`,
      time: rec.end, label: 'line ends', kind: 'dialogue' });
    return true;
  }
  const prevEnd = (i) => (i > 0 && lineById.get(dialogue[i - 1].id)?.end) || FIRST_LINE_S;

  // ---------------------------------------------------------------- source actions
  function tryAction(action, final) {
    if (!actors.has(action.actorId)) { warnings.push(`Action ${action.id}: unknown actor ${action.actorId}`); return true; }
    let anchorTime = null; let cause = null; let until = null;
    if (action.until && action.type === 'gesture') { // a looping business runs until a cue
      const r = resolveRef(action.until, final);
      if (r === PENDING) return false;
      if (r.error) warnings.push(`Action ${action.id}: ${r.error}`);
      else until = { time: r.time + (Number(action.until.offsetMs) || 0) / 1000, eventId: r.eventId };
    }
    if (action.anchor) {
      const r = resolveRef(action.anchor, final);
      if (r === PENDING) return false;
      if (r.error) { warnings.push(`Action ${action.id}: ${r.error}`); return true; }
      anchorTime = r.time + (Number(action.anchor.offsetMs) || 0) / 1000;
      cause = r.eventId;
    }
    const base = { id: action.id, kind: 'source', actorId: action.actorId, ruleId: null, cause: null,
      anchor: action.anchor || null, anchorEvent: cause, noteId: action.noteId || null, patchedBy: action.patchedBy || null,
      semantic: action.semantic || null, label: action.label || null,
      startTime: anchorTime !== null ? anchorTime : Number(action.start) || 0 };
    const seg = BLOCKING_TYPES.includes(action.type) || [VISIBILITY_TYPE, PROP_STATE_TYPE].includes(action.type) ? buildBlocking(action, base) : buildBody(action, action.actorId, base);
    if (!seg) return true;
    delete seg.startTime;
    if (anchorTime !== null) seg.start = action.anchor.align === 'end' ? anchorTime - seg.duration : anchorTime;
    else seg.start = Number(action.start) || 0;
    if (seg.start < 0) { warnings.push(`Action ${action.id}: would start before the scene; clamped to 0 s`); seg.start = 0; }
    if (until) {
      if (until.time - seg.start < 0.3) warnings.push(`Action ${action.id}: its "until" cue comes before it can start`);
      seg.duration = Math.max(0.3, until.time - seg.start); seg.untilEvent = until.eventId;
    }
    place(seg);
    return true;
  }

  // ---------------------------------------------------------------- rules
  function targetsOf(rule, triggerActorId) {
    if (rule.targetActorIds?.length) return rule.targetActorIds.filter((id) => actors.has(id));
    if (rule.targetGroup) {
      const g = rule.targetGroup === 'all' ? [...actors.keys()] : scene.groups?.[rule.targetGroup] || [];
      return g.filter((id) => actors.has(id) && id !== triggerActorId);
    }
    return [rule.targetActorId];
  }
  const multi = (rule) => !!(rule.targetActorIds?.length || rule.targetGroup);

  function tryRule(rule, final) {
    const r = resolveRef(rule.trigger, final);
    if (r === PENDING) return false;
    if (r.error) { warnings.push(`Rule ${rule.id}: ${r.error}`); return true; }
    const offMs = Number(rule.offsetMs ?? rule.delayMs) || 0;
    if (offMs < 0 && !rule.anticipate) warnings.push(`Rule ${rule.id}: negative offset needs "anticipate"; using 0`);
    const trigActor = r.actorId ?? events.find((e) => e.id === r.eventId)?.actorId;
    for (const target of targetsOf(rule, trigActor)) {
      const ms = rule.actorDelayMs?.[target] ?? offMs;
      const t0 = r.time + (ms < 0 && !rule.anticipate ? 0 : ms) / 1000;
      if (!actors.has(target)) { warnings.push(`Rule ${rule.id}: unknown target actor ${target}`); continue; }
      if (rule.onlyIf && !conditionHolds(rule.onlyIf, target, r.time)) continue;
      const seg = deriveReaction(rule, target, r.eventId, multi(rule));
      if (!seg) continue;
      seg.start = rule.align === 'end' ? t0 - seg.duration : t0;
      if (seg.start < 0) seg.start = 0;
      const h = seg.type === 'freeze' && hints.get(seg.id);
      if (h) {
        seg.duration = Math.max(h.cut !== undefined ? 0 : 0.001, h.end - seg.start);
        if (h.cut !== undefined) seg.interruptedAt = h.cut;
        if (h.open) seg.open = true; else { seg.holdUntilReleased = false; seg.releasedBy = h.releasedBy; }
      }
      place(seg);
    }
    return true;
  }

  function conditionHolds(cond, actorId, t) {
    const active = segments.filter((s) => s.actorId === actorId && s.start <= t + 1e-9 && t < s.end - 1e-9);
    if (cond === 'reaching') return active.some((s) => s.type === 'gesture' && s.gesture === 'reach');
    if (cond === 'walking') return active.some((s) => s.type === 'walk');
    if (cond === 'busy') return active.some((s) => !['lookAt', 'freeze', VISIBILITY_TYPE, PROP_STATE_TYPE].includes(s.type)) || isBusyBase(actorId);
    return true;
  }
  const isBusyBase = (actorId) => !!actors.get(actorId)?.business;

  function deriveReaction(rule, target, causeId, isMulti) {
    const rx = rule.reaction || {};
    const base = { id: reactionId(rule.id, isMulti ? target : null), kind: 'reaction', actorId: target, ruleId: rule.id, cause: causeId,
      noteId: rule.noteId || null, markers: [], semantic: rx.semantic || null };
    if (rx.type === 'playAnimation') return buildBody({ clip: rx.animation, speed: rx.speed }, target, base);
    if (rx.type === 'walk') return buildBody({ type: 'walk', to: rx.to, speedMps: rx.speedMps, clip: rx.clip, avoidActorId: rx.avoidActorId }, target, base);
    if (rx.type === 'gesture') return buildBody({ ...rx, type: 'gesture' }, target, base);
    if (rx.type === 'lookAt') {
      return { ...base, type: 'lookAt', lookAtActorId: rx.targetActorId || null, lookAtPoint: rx.location ? locations[rx.location]?.position || null : rx.point || null,
        duration: clampDuration(rx.durationMs, DEFAULT_LOOKAT_S) };
    }
    if (rx.type === 'freeze') {
      const held = !(Number(rx.durationMs) > 0);
      const duration = held ? 1e6 : clampDuration(rx.durationMs, DEFAULT_FREEZE_S);
      return { ...base, type: 'freeze', holdUntilReleased: held, duration, configured: duration };
    }
    if (rx.type === 'release') return { ...base, type: 'release', duration: 0.001 };
    warnings.push(`Rule ${rule.id}: unsupported reaction type ${rx.type}`);
    return null;
  }

  // ---------------------------------------------------------------- fixpoint
  const pendLines = dialogue.map((_, i) => i);
  const pendActions = [...(scene.actions || [])];
  const pendRules = [...(scene.rules || [])];
  const deferredAction = (a) => isDeferred(a.anchor) || !!a.avoidActorId || !!a.targetActorId;
  const deferredRule = (r) => isDeferred(r.trigger) || !!r.onlyIf || !!r.reaction?.avoidActorId;
  let guard = 0;
  for (;;) {
    if (++guard > 500) { warnings.push('Scene compile stopped: too many dependency passes'); break; }
    let progressed = false;
    const sweep = (final) => {
      for (let k = 0; k < pendLines.length;) { if (tryLine(pendLines[k], final)) { pendLines.splice(k, 1); progressed = true; } else k++; }
      for (let k = 0; k < pendActions.length;) {
        if (!deferredAction(pendActions[k]) && tryAction(pendActions[k], final)) { pendActions.splice(k, 1); progressed = true; } else k++;
      }
      for (let k = 0; k < pendRules.length;) {
        if (!deferredRule(pendRules[k]) && tryRule(pendRules[k], final)) { pendRules.splice(k, 1); progressed = true; } else k++;
      }
    };
    sweep(false);
    if (progressed) continue;
    // State-dependent items only once nothing else can move, one at a time, so they see all earlier facts.
    const nextA = pendActions.find(deferredAction);
    const nextR = pendRules.find(deferredRule);
    const pick = [nextA && { kind: 'a', item: nextA }, nextR && { kind: 'r', item: nextR }].filter(Boolean)[0];
    if (pick) {
      const ok = pick.kind === 'a' ? tryAction(pick.item, false) : tryRule(pick.item, false);
      if (ok) { (pick.kind === 'a' ? pendActions : pendRules).splice((pick.kind === 'a' ? pendActions : pendRules).indexOf(pick.item), 1); continue; }
      // Pending deferred item: try the others before giving up.
      const rest = [...pendActions.filter(deferredAction), ...pendRules.filter(deferredRule)].slice(1);
      let any = false;
      for (const it of rest) {
        const isA = pendActions.includes(it);
        if (isA ? tryAction(it, false) : tryRule(it, false)) { (isA ? pendActions : pendRules).splice((isA ? pendActions : pendRules).indexOf(it), 1); any = true; break; }
      }
      if (any) continue;
    }
    // Final pass: everything left is unresolvable; report why.
    for (const i of pendLines) tryLine(i, true);
    for (const a of pendActions) tryAction(a, true);
    for (const r of pendRules) {
      if (isRuleInCycle(r, scene.rules || [])) warnings.push(`Rule ${r.id}: cyclic dependency`);
      else tryRule(r, true);
    }
    break;
  }

  applyConstraints();
  applyFreezes();
  const walkFrom = misplacedWalks();
  annotateApproachTargets();

  segments.sort((a, b) => a.start - b.start || order(a) - order(b));
  events.sort((a, b) => a.time - b.time); // stable: causes stay before their effects
  const finiteEnd = Math.max(0, ...segments.filter((s) => !s.holdUntilReleased).map((s) => s.end), ...lines.map((l) => l.end));
  for (const s of segments) if (s.holdUntilReleased && s.end > finiteEnd + 2) { s.end = finiteEnd + 2; s.duration = s.end - s.start; s.open = true; }
  checkProps();
  const duration = Math.max(finiteEnd, ...segments.map((s) => s.end));
  const emotions = Object.fromEntries(scene.actors.map((a) => [a.id, a.emotion]));
  return { segments, events, duration, warnings, segById, lines, lineById, emotions, beats: beatsOf(lines, events), walkFrom };

  // Where each walk must start when the actor's moves are replayed in time order (not resolution order).
  function misplacedWalks() {
    const out = [];
    const rank = new Map(segments.map((x, i) => [x, i]));
    for (const w of segments) {
      if (w.type !== 'walk' || w.constraintId || w.trajectory) continue;
      const a = actors.get(w.actorId);
      let position = [...(a.position || [0, 0, 0])];
      let facing = a.rotation?.[1] || 0;
      const before = segments.filter((x) => x !== w && x.actorId === w.actorId && (x.type === 'walk' || x.placeAt)
        && (x.start < w.start - 1e-9 || Math.abs(x.start - w.start) <= 1e-9 && rank.get(x) < rank.get(w)))
        .sort((x, y) => x.start - y.start || rank.get(x) - rank.get(y));
      for (const s of before) {
        if (s.placeAt) { position = [...s.placeAt]; facing = s.placeFacing ?? facing; continue; }
        if (w.start >= s.end - 1e-9 && s.interruptedAt === undefined) { position = [...s.path[s.path.length - 1]]; facing = s.endFacing; continue; }
        // still walking, or stopped early by an interruption: where it got to along its path
        const at = walkPlacement(s, w.start);
        position = at.position;
        facing = at.heading ?? facing;
      }
      const p0 = w.path[0];
      if (Math.hypot(p0[0] - position[0], p0[2] - position[2]) > 1e-3) out.push({ id: w.id, position, facing });
    }
    return out;
  }

  // ---------------------------------------------------------------- constraints
  function applyConstraints() {
    for (const c of scene.constraints || []) {
      if (c.type !== 'keepClear') { warnings.push(`Constraint ${c.id}: unsupported type ${c.type}`); continue; }
      if (!actors.has(c.actorId) || !actors.has(c.ofActorId)) { warnings.push(`Constraint ${c.id}: unknown actor`); continue; }
      const margin = Number(c.margin) || 0.8;
      const walks = segments.filter((s) => s.actorId === c.ofActorId && s.type === 'walk').sort((a, b) => a.start - b.start);
      for (const w of walks) {
        const cells = sweptCells(w.path, margin);
        const pos = placementAt(c.actorId, w.start);
        if (isFree(pos.position[0], pos.position[2], cells)) continue;
        const spot = nearestFree(pos.position[0], pos.position[2], cells);
        if (!spot || pos.position[1] > 1) { warnings.push(`Constraint ${c.id}: ${c.actorId} cannot get out of ${c.ofActorId}'s path at ${w.start.toFixed(1)} s`); continue; }
        const seg = buildBody({ type: 'walk', to: [spot[0], 0, spot[1]], speedMps: 1.6 }, c.actorId,
          { id: `cx:${c.id}@${w.id}`, kind: 'reaction', actorId: c.actorId, ruleId: c.id, constraintId: c.id, cause: `${w.id}@state:startWalking`,
            noteId: c.noteId || null, markers: [], semantic: 'step_aside', label: `Steps out of ${c.ofActorId}'s path` });
        if (!seg) continue;
        // planned from the actor's actual position at that moment, not the end of its chain
        const plan = planPath(pos.position, [spot[0], 0, spot[1]]);
        Object.assign(seg, { path: plan.points, pathLength: plan.length, duration: Math.max(0.3, plan.length / seg.walkSpeed), start: w.start });
        delete seg.after;
        seg.end = seg.start + seg.duration;
        addSegment(seg);
        const overlap = segments.filter((s) => s.actorId === c.actorId && s !== seg && !['lookAt', VISIBILITY_TYPE, PROP_STATE_TYPE].includes(s.type) && s.start < seg.end && s.end > seg.start && s.type !== 'walk');
        for (const s of overlap) { s.plannedDuration ??= s.duration; s.plannedEnd ??= s.end; s.interruptedAt = Math.max(s.start, seg.start); s.end = Math.max(s.start, seg.start); s.duration = s.end - s.start; }
      }
    }
  }

  function placementAt(actorId, t) {
    const a = actors.get(actorId);
    let position = [...(a.position || [0, 0, 0])];
    for (const s of segments.filter((x) => x.actorId === actorId && (x.type === 'walk' || x.placeAt) && x.start <= t).sort((x, y) => x.start - y.start)) {
      if (s.placeAt) { position = [...s.placeAt]; continue; }
      position = walkPlacement(s, t).position;
    }
    return { position };
  }

  function annotateApproachTargets() {
    for (const s of segments) {
      if (s.type !== 'walk' || !s.targetActorId || s.suppressed) continue;
      const atEnd = placementAt(s.targetActorId, s.end).position;
      s.targetEndPosition = [...atEnd];
      s.targetMovedM = Math.hypot(atEnd[0] - s.targetStartPosition[0], (atEnd[1] || 0) - (s.targetStartPosition[1] || 0), atEnd[2] - s.targetStartPosition[2]);
    }
  }

  // ---------------------------------------------------------------- freeze / interruption
  function applyFreezes() {
    for (let pass = 0; pass < 6; pass++) {
      const removed = new Set();
      for (const f of segments.filter((s) => s.type === 'freeze')) {
        const later = segments.filter((s) => s.actorId === f.actorId && s.kind === 'reaction' && s !== f && s.start > f.start + 1e-9
          && (s.type === 'release' || s.type === 'playAnimation' || s.type === 'walk' || s.type === 'gesture'));
        // from the configured length, not a previous pass's end hint, so a moved freeze never outlasts it
        const natural = Math.min(f.start + (f.configured ?? f.duration), f.interruptedAt ?? Infinity); // keepClear cuts are final
        const until = Math.min(natural, ...later.map((s) => s.start));
        if (Math.abs(until - f.end) > 1e-9) { f.end = until; f.duration = f.end - f.start; }
        if (until < natural - 1e-9) { f.releasedBy = later.find((s) => s.start === until)?.id || null; f.holdUntilReleased = false; }
        else if (f.releasedBy && !f.open) { f.releasedBy = null; f.holdUntilReleased = f.configured >= 1e6; }
        for (const s of segments) {
          if (s.actorId !== f.actorId || s === f || ['lookAt', VISIBILITY_TYPE, PROP_STATE_TYPE, 'freeze', 'release'].includes(s.type)) continue;
          if (s.start < f.start - 1e-9 && s.end > f.start + 1e-9) {
            s.interruptedAt = f.start; s.interruptedBy = f.id; s.plannedEnd ??= s.end; s.plannedDuration ??= s.duration; s.end = f.start; s.duration = s.end - s.start;
            for (const e of events) if (e.segmentId === s.id && e.time > f.start + 1e-9 && e.kind !== 'state') removed.add(e.id);
            for (const e of events) if (e.segmentId === s.id && e.kind === 'state' && e.time > f.start + 1e-9) removed.add(e.id);
          } else if (s.kind === 'source' && s.start >= f.start - 1e-9 && s.start < f.end - 1e-9) {
            warnings.push(`${s.id} is skipped: ${f.actorId} is frozen by ${f.id}`);
            s.suppressed = true;
            for (const e of events) if (e.segmentId === s.id) removed.add(e.id);
          }
        }
      }
      const drop = new Set(segments.filter((s) => s.suppressed).map((s) => s.id));
      let grew = true;
      while (grew) {
        grew = false;
        for (const s of segments) {
          if (!drop.has(s.id) && ((s.cause && removed.has(s.cause)) || (s.anchorEvent && removed.has(s.anchorEvent)))) {
            drop.add(s.id); grew = true;
            warnings.push(`${s.id} does not happen: its cue ${s.cause || s.anchorEvent} was interrupted`);
            for (const e of events) if (e.segmentId === s.id) removed.add(e.id);
          }
        }
      }
      if (!removed.size && !drop.size) break;
      for (let k = events.length - 1; k >= 0; k--) if (removed.has(events[k].id)) events.splice(k, 1);
      for (let k = segments.length - 1; k >= 0; k--) if (drop.has(segments[k].id)) { segById.delete(segments[k].id); segments.splice(k, 1); }
      // a complete event for an interrupted segment now sits at the interruption
      for (const s of segments) if (s.interruptedAt !== undefined && !events.some((e) => e.segmentId === s.id && e.kind === EVENT_COMPLETE)) {
        events.push({ id: `${s.id}@interrupted`, segmentId: s.id, actorId: s.actorId, event: 'interrupted', name: `${s.actorId}.${s.semantic || s.id}.interrupted`,
          time: s.interruptedAt, label: 'interrupted', kind: 'interrupted' });
      }
      if (!drop.size) break;
    }
  }

  // ---------------------------------------------------------------- props
  function checkProps() {
    const owner = new Map(); const hands = new Map(); // propId → actor, actor:hand → propId
    const propAt = new Map((scene.props || []).map((p) => [p.id, p.position]));
    // where an actor stands at time t: the end of the last finished walk, else its start position
    const whereAt = (id, t) => {
      let pos = actors.get(id)?.position || null; let last = -Infinity;
      for (const s of segments) {
        if (s.actorId !== id || s.type !== 'walk' || s.suppressed || !s.path?.length || s.start > t + 1e-9 || s.start < last) continue;
        last = s.start;
        if (s.trajectory) { pos = walkPlacement(s, t).position; continue; }
        if (s.end <= t + 1e-9 && s.interruptedAt === undefined) { pos = s.path[s.path.length - 1]; continue; }
        // mid-walk or cut short by a freeze: the point along the path at the planned pace
        let want = (s.pathLength || 0) * (Math.min(t, s.end) - s.start) / Math.max(1e-6, (s.plannedEnd ?? s.end) - s.start); pos = s.path[0];
        for (let i = 1; i < s.path.length; i++) {
          const a = s.path[i - 1]; const b = s.path[i]; const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
          if (want <= L) { const u = L > 0 ? want / L : 0; pos = [a[0] + (b[0] - a[0]) * u, 0, a[2] + (b[2] - a[2]) * u]; break; }
          want -= L; pos = b;
        }
      }
      return pos;
    };
    for (const e of [...events].sort((a, b) => a.time - b.time)) {
      if (!e.prop) continue;
      if (e.prop.op === 'attach') {
        const cur = owner.get(e.prop.propId);
        if (cur && cur !== e.prop.actorId) { warnings.push(`${e.id}: ${e.prop.propId} is already held by ${cur}`); e.rejected = true; continue; }
        const at = whereAt(e.prop.actorId, e.time); const rest = propAt.get(e.prop.propId);
        const d = at && rest ? Math.hypot(rest[0] - at[0], rest[2] - at[2]) : 0;
        if (d > REACH_M) { warnings.push(`${e.id}: ${e.prop.propId} is out of reach for ${e.prop.actorId} (${d.toFixed(2)} m; walk closer first)`); e.rejected = true; continue; }
        const hk = `${e.prop.actorId}:${e.prop.hand || 'r'}`;
        if (hands.has(hk) && hands.get(hk) !== e.prop.propId) { warnings.push(`${e.id}: ${e.prop.actorId}'s ${e.prop.hand === 'l' ? 'left' : 'right'} hand already holds ${hands.get(hk)}`); e.rejected = true; continue; }
        owner.set(e.prop.propId, e.prop.actorId); hands.set(hk, e.prop.propId);
      } else if (e.prop.op === 'place') {
        if (owner.get(e.prop.propId) !== e.actorId) { warnings.push(`${e.id}: ${e.actorId} does not hold ${e.prop.propId}; nothing is put down`); e.rejected = true; continue; }
        propAt.set(e.prop.propId, e.prop.position);
        for (const [k, v] of hands) if (v === e.prop.propId) hands.delete(k);
        owner.delete(e.prop.propId);
      }
    }
  }

  function gestureTarget(spec, c, warn, id) {
    if (Array.isArray(spec.target) && spec.target.length === 3) return spec.target.map(Number);
    if (spec.targetId) {
      const p = pointTargetOf(scene, spec.targetId);
      if (p) return p;
      warn.push(`${id}: unknown target ${spec.targetId}`); return null;
    }
    if (spec.gesture === 'business') {
      const p = spec.propId && propRest.get(spec.propId);
      if (spec.propId && !p) { warn.push(`${id}: unknown prop ${spec.propId}`); return null; }
      if (spec.business === 'cableWork') return p ? [p[0], 0.15, p[2]] : [11.6, 0.15, -1.6];
      return p ? [...p] : [round3(c.position[0] + Math.sin(c.facing) * 0.4), TABLE.topY, round3(c.position[2] + Math.cos(c.facing) * 0.4)];
    }
    if (spec.propId) {
      const p = propRest.get(spec.propId);
      if (!p) { warn.push(`${id}: unknown prop ${spec.propId}`); return null; }
      if (spec.gesture === 'reach') return [...p];
    }
    if (spec.location && locations[spec.location]) return [...locations[spec.location].position];
    if (spec.gesture === 'tableSlam') {
      // the tabletop in front of the actor's right hand
      const fx = Math.sin(c.facing); const fz = Math.cos(c.facing);
      const rx = -fz; const rz = fx;
      const x = clamp(c.position[0] + fx * 0.45 + rx * 0.18, TABLE.minX + 0.08, TABLE.maxX - 0.08);
      const z = clamp(c.position[2] + fz * 0.45 + rz * 0.18, TABLE.minZ + 0.08, TABLE.maxZ - 0.08);
      const onTable = Math.abs(x - (c.position[0] + fx * 0.45 + rx * 0.18)) < 0.35 && Math.abs(z - (c.position[2] + fz * 0.45 + rz * 0.18)) < 0.35;
      if (!onTable) warn.push(`${id}: ${spec.actorId || 'actor'} is not standing at the table; the slam cannot reach the tabletop`);
      return [round3(x), TABLE.topY, round3(z)];
    }
    if (spec.gesture === 'putDown') {
      const p = [round3(c.position[0] + Math.sin(c.facing) * 0.5), TABLE.topY, round3(c.position[2] + Math.cos(c.facing) * 0.5)];
      if (spec.surface === 'floor' || !surfaceAt(p, scene)) p[1] = 0; // in front of the actor: on the table when there is one, else the floor
      return p;
    }
    warn.push(`${id}: gesture ${spec.gesture} needs a target`);
    return null;
  }
}

/** Built-in set locations plus the scene's own named locations (scene.locations). */
export function locationsOf(scene) {
  const out = builtInLocations(scene);
  for (const l of scene?.locations || []) {
    if (l && typeof l.id === 'string' && Array.isArray(l.position)) out[l.id] = { label: l.label || l.id, position: l.position.map(Number), facing: Number.isFinite(l.facing) ? l.facing : null, custom: true };
  }
  return out;
}

function destination(to, warnings, id, locs, chairSeat) {
  if (typeof to === 'string') {
    const l = locs[to];
    if (l) return { location: to, position: [...l.position], facing: l.facing };
    const st = chairSeat(to);
    if (st) return { location: null, chair: to, position: [...st.seat], facing: st.facing };
    warnings.push(`${id}: unknown location ${to}`);
    return null;
  }
  if (Array.isArray(to) && to.length >= 2) return { location: null, position: [Number(to[0]), Number(to[1]) || 0, Number(to[to.length - 1])], facing: null };
  warnings.push(`${id}: walk needs a destination`);
  return null;
}

function beatsOf(lines, events) {
  const t = new Set(lines.map((l) => round3(l.start)));
  for (const e of events) if (e.kind === 'marker' && e.markerType === 'contact') t.add(round3(e.time));
  return [...t].sort((a, b) => a - b);
}

const order = (s) => (s.kind === 'source' ? 0 : 1);
const snake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const short = (s) => { const w = String(s || '').split(/\s+/); return w.slice(0, 6).join(' ') + (w.length > 6 ? '…' : ''); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round3 = (v) => Math.round(v * 1000) / 1000;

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
    .map((m) => ({ id: String(m.id), label: m.label || String(m.id), type: m.type || null,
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
    const id = String(cur.trigger?.actionId || '').replace(/~.*$/, '');
    cur = byRx.get(id);
  }
  return false;
}

const BODY = new Set(['playAnimation', 'walk', 'gesture']);

/**
 * Semantic state of one actor at time t, reconstructed purely from the schedule.
 * Returns the body layer (clip + local time, optional fade-from, gesture), plus overlays
 * (lookAt, freeze). Freeze holds the complete body state the actor had at freeze start.
 */
export function actorStateAt(schedule, actorId, t, exclude = new Set(), inclusive = false) {
  const segs = schedule.segments.filter((s) => s.actorId === actorId && !exclude.has(s));
  const body = segs.filter((s) => BODY.has(s.type));
  const freezes = segs.filter((s) => s.type === 'freeze' && s.start <= t && t < s.end);
  const looks = segs.filter((s) => s.type === 'lookAt' && s.start <= t && t < s.end);

  if (freezes.length) {
    const f = freezes[freezes.length - 1];
    const skip = new Set([...exclude, ...freezes.filter((g) => g.start >= f.start)]);
    const held = actorStateAt(schedule, actorId, f.start, skip, true);
    return { ...held, fadeFrom: null, frozenBy: f.id, frozenAt: f.start, lookAt: lookAtState(segs.filter((s) => s.type === 'lookAt' && s.start <= f.start && f.start < s.end), f.start), active: [f.id, ...held.active] };
  }

  const isActive = (s) => s.start <= t && (t < s.end || (inclusive && s.interruptedAt !== undefined && t <= s.end + 1e-9));
  const activeBody = body.filter(isActive);
  const current = activeBody.length ? activeBody[activeBody.length - 1] : null;
  let fadeFrom = null;
  if (current && t - current.start < FADE_S) {
    const prev = body.filter((s) => s !== current && s.start <= current.start && s.end > current.start - FADE_S).pop();
    if (prev) fadeFrom = { segmentId: prev.id, clip: prev.clip, localTime: localTime(prev, Math.min(t, prev.end - 1e-4)),
      weight: 1 - (t - current.start) / FADE_S };
  }
  let returning = null;
  if (!current) {
    const last = body.filter((s) => s.end <= t).sort((a, b) => a.end - b.end).pop();
    if (last && t - last.end < FADE_S && last.type !== 'walk') {
      returning = { segmentId: last.id, clip: last.clip, localTime: localTime(last, last.end - 1e-4),
        weight: 1 - (t - last.end) / FADE_S };
    }
  }
  return {
    segmentId: current?.id || null,
    type: current?.type || null,
    clip: current?.clip || null,
    localTime: current ? localTime(current, Math.min(t, current.end)) : null,
    gesture: current?.type === 'gesture' ? gestureState(current, Math.min(t, current.end)) : null,
    fadeFrom: fadeFrom || returning,
    frozenBy: null,
    lookAt: lookAtState(looks, t),
    active: [current?.id, ...looks.map((l) => l.id)].filter(Boolean),
  };
}

/** Where a gesture is at time t: phase, progress inside the phase and overall progress. */
export function gestureState(seg, t) {
  const d = seg.plannedDuration ?? seg.duration;
  const u = d > 0 ? Math.min(1, Math.max(0, (t - seg.start) / d)) : 1;
  const ph = seg.phases.find((p) => u >= p.start && u < p.end) || seg.phases[seg.phases.length - 1];
  const pu = ph.end > ph.start ? Math.min(1, Math.max(0, (u - ph.start) / (ph.end - ph.start))) : 1;
  return { segmentId: seg.id, gesture: seg.gesture, hand: seg.hand, target: seg.target, propId: seg.propId, phase: ph.id, phaseU: pu, u,
    business: seg.business || null, elapsed: t - seg.start, remaining: seg.end - t };
}

function lookAtState(looks, t) {
  if (!looks.length) return null;
  const l = looks[looks.length - 1];
  const ramp = 0.3;
  const w = Math.min(1, (t - l.start) / ramp, (l.end - t) / ramp);
  return { segmentId: l.id, targetActorId: l.lookAtActorId, point: l.lookAtPoint || null, weight: Math.max(0, w) };
}

export function localTime(seg, t) {
  const tt = Math.min(Math.max(t - seg.start, 0), seg.duration) * seg.speed;
  if (seg.trajectory) return Math.min(tt, seg.clipDuration);
  if (seg.type === 'walk' || seg.type === 'gesture') return tt % seg.clipDuration;
  if (tt >= seg.clipDuration && seg.duration * seg.speed > seg.clipDuration + 1e-6) {
    const r = tt % seg.clipDuration;
    const planned = (seg.interruptedAt !== undefined ? seg.plannedDuration ?? seg.duration : seg.duration) * seg.speed;
    return tt >= planned - 1e-6 ? seg.clipDuration : r; // an interrupted repeat holds its current frame
  }
  return Math.min(tt, seg.clipDuration);
}

/** Events in (t0, t1] — used for forward-playback notifications only. */
export function eventsBetween(schedule, t0, t1) {
  return schedule.events.filter((e) => e.time > t0 && e.time <= t1);
}

/** Segments that were caused by the given event id. */
export function dependentsOf(schedule, eventId) {
  return schedule.segments.filter((s) => s.cause === eventId);
}
