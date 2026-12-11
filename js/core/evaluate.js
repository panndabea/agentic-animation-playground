// evaluateSceneAt: the complete semantic state of the scene at time t, derived only
// from the compiled schedule and the scene's initial conditions. Path-independent:
// playing, seeking and scrubbing backwards all return identical results.
import { actorStateAt } from './schedule.js';
import { walkPlacement } from './trajectory.js';
import { can } from './props.js';
import { flameIntensity } from './banquet-hall.js';

export function placementAt(schedule, actor, t, depth = 0) {
  let position = [...(actor.position || [0, 0, 0])];
  let facing = actor.rotation?.[1] || 0;
  let walking = null;
  const walks = schedule.segments.filter((s) => s.actorId === actor.id && (s.type === 'walk' || s.type === 'turn' || s.placeAt) && s.start <= t).sort((a, b) => a.start - b.start);
  for (const s of walks) {
    if (s.placeAt) { position = [...s.placeAt]; facing = s.placeFacing ?? facing; continue; }
    if (s.type === 'turn') {
      const u = s.duration > 0 ? Math.min(1, (Math.min(t, s.end) - s.start) / s.duration) : 1;
      const e = u * u * (3 - 2 * u);
      // rotate from the evaluated heading; aim at where a faced actor is when the turn starts
      const from = facing;
      let want = s.endFacing;
      if (s.faceActor && depth < 3) {
        const p = placementAt(schedule, s.faceActor, s.start, depth + 1).position;
        want = Math.atan2(p[0] - position[0], p[2] - position[2]);
      }
      const to = from + Math.atan2(Math.sin(want - from), Math.cos(want - from));
      facing = from + (to - from) * e;
      continue;
    }
    const p = walkPlacement(s, t);
    position = p.position;
    if (t < s.end) {
      walking = s.id;
      if (p.heading !== null) facing = p.heading;
    } else if (s.interruptedAt !== undefined) {
      if (p.heading !== null) facing = p.heading;
    } else facing = s.endFacing ?? p.heading ?? facing;
  }
  return { position, facing, walking };
}

export function postureAt(schedule, actor, t) {
  let posture = actor.posture || 'standing';
  for (const e of schedule.events) {
    if (e.time > t + 1e-9) break;
    if (e.kind === 'state' && e.actorId === actor.id && (e.event === 'sitDown' || e.event === 'startWalking' || e.event === 'standUp')) {
      posture = e.event === 'sitDown' ? 'sitting' : 'standing';
    }
  }
  return posture;
}

export function propsAt(schedule, scene, t) {
  const props = new Map((scene.props || []).map((p) => [p.id, { id: p.id, kind: p.kind, owner: null, hand: null, position: [...p.position], rotationY: p.rotationY || 0,
    ...(can(p, 'light') ? { lit: p.lit !== false } : {}) }]));
  for (const e of schedule.events) {
    if (e.time > t + 1e-9) break;
    if (!e.prop || e.rejected) continue;
    const p = props.get(e.prop.propId);
    if (!p) continue;
    if (e.prop.op === 'attach') Object.assign(p, { owner: e.prop.actorId, hand: e.prop.hand || 'r', since: e.time });
    else if (e.prop.op === 'place') Object.assign(p, { owner: null, hand: null, position: [...e.prop.position] });
  }
  for (const s of schedule.segments.filter((s) => s.type === 'propState' && s.start <= t).sort((a, b) => a.start - b.start)) {
    const p = props.get(s.propId); if (p && can(p, 'light')) p.lit = s.lit;
  }
  for (const p of props.values()) if (p.lit !== undefined) p.flameIntensity = p.lit ? flameIntensity(p.id, t) : 0;
  return props;
}

export function restClipFor(actor, posture, speaking) {
  if (posture === 'sitting') return speaking ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop';
  if (actor.business?.clip) return actor.business.clip;
  if (speaking && (actor.currentAnimation || 'Idle_Loop') === 'Idle_Loop') return 'Idle_Talking_Loop';
  return actor.currentAnimation || 'Idle_Loop';
}

export function evaluateSceneAt(schedule, scene, t) {
  const lines = (schedule.lines || []).filter((l) => l.start <= t && t < l.end);
  const speaking = new Set(lines.map((l) => l.speaker).filter(Boolean));
  const actors = {};
  for (const a of scene.actors) {
    const body = actorStateAt(schedule, a.id, t);
    if (body.frozenBy && body.lookAt?.targetActorId) { // a frozen head keeps looking where it looked at the freeze
      const ta = scene.actors.find((x) => x.id === body.lookAt.targetActorId);
      const p = ta && placementAt(schedule, ta, body.frozenAt).position;
      if (p) body.lookAt = { ...body.lookAt, frozenPoint: [p[0], 1.5, p[2]] };
    }
    // a frozen actor keeps where it was and how it sat or stood at the freeze
    const at = body.frozenBy ? body.frozenAt : t;
    const place = placementAt(schedule, a, at);
    const posture = postureAt(schedule, a, at);
    const talking = speaking.has(a.id) && !body.frozenBy;
    const visibility = schedule.segments.filter((s) => s.actorId === a.id && s.type === 'visibility' && s.start <= t)
      .sort((x, y) => x.start - y.start).at(-1);
    actors[a.id] = { ...body, ...(a.visible !== undefined || visibility ? { visible: visibility?.visible ?? a.visible !== false } : {}), position: place.position, facing: place.facing, walking: body.frozenBy ? null : place.walking,
      posture, speaking: talking, restClip: restClipFor(a, posture, talking) };
  }
  const props = Object.fromEntries(propsAt(schedule, scene, t));
  for (const st of Object.values(actors)) {
    const g = st.gesture;
    if (!g?.propId) continue;
    const seg = schedule.segById.get(g.segmentId);
    const before = seg ? propsAt(schedule, scene, seg.start - 1e-6).get(g.propId) : null;
    st.gesture = { ...g, propRest: before?.position || null, propKind: before?.kind || props[g.propId]?.kind || null };
  }
  const last = (schedule.lines || []).filter((l) => l.start <= t).pop() || null;
  return { time: t, actors, props, lines, lastLineId: last?.id || null };
}
