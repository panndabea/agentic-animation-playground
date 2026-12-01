// Blocking plans: an ordered list of semantic steps for one actor (stand up, move to,
// face, look at, wait, sit down, take a prop, begin a line). A plan is only an authoring
// form: expandPlan turns it into ordinary scene actions chained by anchors (and line
// patches), so the canonical scene stays the single source of truth.
import { locationsOf, GESTURES } from './schedule.js';
import { tableOf } from './spatial.js';
import { sceneChair } from './spatial.js';
import { BUSINESS, PROP_KINDS, REACH_M, can } from './props.js';

export const STEP_TYPES = ['standUp', 'moveTo', 'approachActor', 'faceTo', 'lookAt', 'wait', 'sitDown', 'takeProp', 'pickUp', 'putDown', 'pointAt', 'business', 'speak'];

/** Walking speeds per style. Only speed changes; there are no stylised walk cycles. */
export const STYLES = {
  slowly: { speedMps: 0.8 },
  calmly: { speedMps: 1.0 },
  normal: { speedMps: 1.25 },
  confidently: { speedMps: 1.4 },
  quickly: { speedMps: 1.9 },
  hesitantly: { speedMps: 0.75, pauseMs: 600, approx: 'slower walk with a short pause before moving; there is no hesitant walk cycle' },
  nervously: { speedMps: 1.5, approx: 'faster walk only; there is no nervous walk cycle' },
  aggressively: { speedMps: 1.8, approx: 'faster walk only; there is no aggressive walk cycle' },
};

/** What drives each step visually. `fidelity` is honest: clip, procedural or placeholder. */
export const CAPABILITIES = {
  standUp: { clip: 'Sitting_Exit', fidelity: 'clip' },
  sitDown: { clip: 'Sitting_Enter', fidelity: 'clip' },
  moveTo: { clip: 'Walk_Loop', fidelity: 'clip' },
  approachActor: { clip: 'Walk_Loop', fidelity: 'clip', note: 'walks to a deterministic free point near the target actor; the target position is sampled when the walk starts' },
  stairs: { clip: 'Walk_Loop', fidelity: 'placeholder', note: 'no stair-climbing clip in the library; the walk cycle follows the step heights' },
  faceTo: { clip: null, fidelity: 'procedural', note: 'body yaw is interpolated; there is no turn-in-place clip' },
  lookAt: { clip: null, fidelity: 'procedural', note: 'neck/head bones are aimed on top of the body action' },
  wait: { clip: null, fidelity: 'procedural', note: 'keeps position and posture; the body plays the posture idle' },
  takeProp: { clip: null, fidelity: 'procedural', note: 'arm IK reach; the prop attaches to the hand at the secured marker' },
  pickUp: { clip: null, fidelity: 'procedural', note: 'approach (walk) → arm IK reach → contact → secured (ownership) → lift' },
  putDown: { clip: null, fidelity: 'procedural', note: 'arm IK lower → contact → released (placed on the surface) → withdraw' },
  pointAt: { clip: null, fidelity: 'procedural', note: 'arm IK aim; with the laser pointer a beam runs from its tip' },
  business: { clip: null, fidelity: 'procedural', note: 'procedural arm loop; no dedicated business clips in the library' },
  speak: { clip: null, fidelity: 'procedural' },
};

const ID_SAFE = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);

function targetOf(step, scene, locs) {
  const t = step.target ?? step.to ?? step.targetId;
  if (Array.isArray(t) && t.length === 3 && t.every(Number.isFinite)) return { point: t.map(Number) };
  if (typeof t !== 'string') return null;
  if (scene.actors.some((a) => a.id === t)) return { actorId: t };
  if (locs[t]) return { location: t };
  if (sceneChair(scene, t)) return { chair: t };
  if ((scene.props || []).some((p) => p.id === t)) return { propId: t };
  return { unknown: t };
}

/**
 * Expand a blocking plan into scene actions. Returns
 * { actions, patches, errors, warnings, steps } where steps describe what each step resolved to.
 */
export function expandPlan(plan, scene) {
  const TABLE = tableOf(scene);
  const chairSeat = (id) => sceneChair(scene, id);
  const errors = []; const warnings = []; const actions = []; const patches = []; const steps = [];
  const locs = locationsOf(scene);
  const actor = scene.actors.find((a) => a.id === plan?.actorId);
  if (!actor) return { actions, patches, errors: [`blocking: actor "${plan?.actorId}" does not exist.`], warnings, steps };
  const list = Array.isArray(plan.steps) ? plan.steps : [];
  if (!list.length) errors.push(`blocking (${actor.id}): needs at least one step.`);
  const pid = ID_SAFE(plan.id || `${actor.id}_blk`);
  const style = plan.style || null;
  if (style && !STYLES[style]) errors.push(`blocking (${actor.id}): style "${style}" is not available (available: ${Object.keys(STYLES).join(', ')}).`);
  let prev = null; // id of the previous body step
  let here = actor.position || [0, 0, 0]; // where the plan has the actor so far
  let anchor = plan.anchor || null;
  const chain = () => (anchor ? { ...anchor } : prev ? { actionId: prev, event: 'complete' } : null);
  const tag = (a, i, step) => ({ ...a, id: `${pid}_${i + 1}_${step.type}`, actorId: actor.id, blockingPlanId: pid, label: step.label || undefined, ...(plan.noteId ? { noteId: plan.noteId } : {}) });
  list.forEach((step, i) => {
    const at = `blocking.steps[${i}]`;
    if (!step || !STEP_TYPES.includes(step.type)) { errors.push(`${at}: type must be one of ${STEP_TYPES.join(', ')}.`); return; }
    const st = STYLES[step.style || style] || null;
    if (step.style && !STYLES[step.style]) errors.push(`${at}: style "${step.style}" is not available (available: ${Object.keys(STYLES).join(', ')}).`);
    if (st?.approx) warnings.push(`${at}: “${step.style || style}” is approximated: ${st.approx}.`);
    const tgt = targetOf(step, scene, locs);
    if (tgt?.unknown) { errors.push(`${at}: "${tgt.unknown}" is not an actor, location, chair or prop in this scene.`); return; }
    const until = step.until || null;
    const desc = { type: step.type, ...tgt, capability: CAPABILITIES[step.type] };
    let a = null;
    if (step.type === 'standUp') a = { clip: 'Sitting_Exit', posture: 'standing', semantic: 'stand_up' };
    else if (step.type === 'sitDown') {
      const seat = tgt?.chair;
      if (!seat) { errors.push(`${at}: sitDown needs a chair (e.g. ${['chair_r5', 'chair_head'].join(', ')}).`); return; }
      const wid = `${pid}_${i + 1}_toSeat`;
      actions.push({ id: wid, actorId: actor.id, type: 'walk', to: seat, speedMps: st?.speedMps || 1.2, blockingPlanId: pid, semantic: 'move_to',
        ...(chain() ? { anchor: chain() } : {}), ...(plan.noteId ? { noteId: plan.noteId } : {}) });
      prev = wid; anchor = null; here = chairSeat(seat)?.seat || here;
      a = { clip: 'Sitting_Enter', seat, posture: 'sitting', semantic: 'sit_down' };
    } else if (step.type === 'moveTo') {
      if (!tgt || tgt.actorId || tgt.propId) { errors.push(`${at}: moveTo needs a named location, chair or [x, 0, z] point.`); return; }
      if (st?.pauseMs) {
        const hid = `${pid}_${i + 1}_pause`;
        actions.push({ id: hid, actorId: actor.id, type: 'hold', durationMs: st.pauseMs, blockingPlanId: pid, semantic: 'hesitate', anchor: chain(), ...(plan.noteId ? { noteId: plan.noteId } : {}) });
        prev = hid; anchor = null;
      }
      here = tgt.point || locs[tgt.location]?.position || chairSeat(tgt.chair)?.seat || here;
      a = { type: 'walk', to: tgt.point || tgt.location || tgt.chair, speedMps: Number(step.speedMps) || st?.speedMps || 1.25,
        ...(step.avoidActorId ? { avoidActorId: step.avoidActorId } : {}), semantic: 'move_to' };
    } else if (step.type === 'approachActor') {
      if (!tgt?.actorId) { errors.push(`${at}: approachActor needs another actor.`); return; }
      if (tgt.actorId === actor.id) { errors.push(`${at}: an actor cannot approach itself.`); return; }
      const distanceM = step.distanceM === undefined ? 1 : Number(step.distanceM);
      if (!(Number.isFinite(distanceM) && distanceM >= 0.6 && distanceM <= 3)) { errors.push(`${at}.distanceM must be between 0.6 and 3 metres.`); return; }
      here = scene.actors.find((x) => x.id === tgt.actorId)?.position || here;
      a = { type: 'walk', targetActorId: tgt.actorId, distanceM, faceTarget: step.faceTarget !== false,
        speedMps: Number(step.speedMps) || st?.speedMps || 1.25,
        ...(step.avoidActorId ? { avoidActorId: step.avoidActorId } : {}), semantic: 'approach_actor' };
    } else if (step.type === 'faceTo') {
      if (!tgt && !Number.isFinite(step.facingDeg)) { errors.push(`${at}: faceTo needs an actor, location or facingDeg.`); return; }
      a = { type: 'turn', ...(tgt?.actorId ? { faceActorId: tgt.actorId } : tgt?.location ? { location: tgt.location } : { facingDeg: step.facingDeg }), semantic: 'face_to' };
    } else if (step.type === 'lookAt') {
      if (!tgt || tgt.chair) { errors.push(`${at}: lookAt needs an actor, location or point.`); return; }
      const look = { type: 'lookAt', ...(tgt.actorId ? { lookAtActorId: tgt.actorId } : tgt.location ? { location: tgt.location } : { point: tgt.point }), durationMs: Number(step.durationMs) || 2500, semantic: 'look_at' };
      // a look runs on the head layer: in parallel with the previous body step when asked
      const anc = step.parallel && prev ? { actionId: prev, event: 'start', offsetMs: Number(step.offsetMs) || 0 } : chain();
      const id = `${pid}_${i + 1}_lookAt`;
      actions.push({ ...look, id, actorId: actor.id, blockingPlanId: pid, ...(anc ? { anchor: anc } : {}), ...(plan.noteId ? { noteId: plan.noteId } : {}) });
      steps.push({ ...desc, actionId: id, parallel: !!step.parallel });
      if (!step.parallel) { prev = id; anchor = null; }
      return;
    } else if (step.type === 'wait') {
      if (until) { anchor = { ...until, offsetMs: Number(until.offsetMs) || 0 }; steps.push({ ...desc, until }); return; }
      a = { type: 'hold', durationMs: Number(step.durationMs) || 1000, semantic: 'hold' };
    } else if (step.type === 'takeProp' || step.type === 'pickUp') {
      const pr = (scene.props || []).find((x) => x.id === (tgt?.propId || step.propId));
      if (!pr) { errors.push(`${at}: ${step.type} needs a prop id.`); return; }
      if (!can(pr, 'pickUp')) { errors.push(`${at}: ${pr.id} (${pr.kind}) cannot be picked up (it supports: ${(PROP_KINDS[pr.kind]?.capabilities || []).join(', ') || 'nothing'}).`); return; }
      // approach: walk to the table edge (or next to the prop) when it is out of reach from where the actor starts
      const from = here;
      if (step.approach === true || (step.approach !== false && Math.hypot(pr.position[0] - from[0], pr.position[2] - from[2]) > REACH_M)) {
        const onTable = pr.position[0] >= TABLE.minX && pr.position[0] <= TABLE.maxX && pr.position[2] >= TABLE.minZ && pr.position[2] <= TABLE.maxZ;
        const dz = from[2] < TABLE.centerZ ? -1 : 1;
        const to = onTable ? [pr.position[0], 0, dz < 0 ? TABLE.minZ - 0.4 : TABLE.maxZ + 0.4] : [pr.position[0] + 0.5, 0, pr.position[2]];
        const wid = `${pid}_${i + 1}_approach`;
        actions.push({ id: wid, actorId: actor.id, type: 'walk', to: to.map((v) => Math.round(v * 1000) / 1000), speedMps: st?.speedMps || 1.25, blockingPlanId: pid, semantic: 'approach',
          ...(chain() ? { anchor: chain() } : {}), ...(plan.noteId ? { noteId: plan.noteId } : {}) });
        steps.push({ type: 'moveTo', point: to, capability: CAPABILITIES.moveTo, approach: true, actionId: wid });
        prev = wid; anchor = null; here = to;
      }
      a = { type: 'gesture', gesture: 'reach', propId: pr.id, semantic: `pickup_${ID_SAFE(pr.id)}`,
        ...(Number(step.reachMs) > 0 ? { phases: [{ id: 'reach', duration: Number(step.reachMs) / 1000, marker: 'contact', label: 'Contact', type: 'contact' }, { id: 'secure', duration: 0.3, marker: 'secured', label: 'Secured' }, { id: 'lift', duration: 0.8 }] } : {}) };
    } else if (step.type === 'putDown') {
      const pr = (scene.props || []).find((x) => x.id === (tgt?.propId || step.propId));
      if (!pr) { errors.push(`${at}: putDown needs a prop id.`); return; }
      const where = Array.isArray(step.at) && step.at.length === 3 ? { target: step.at.map(Number) } : step.surface === 'floor' ? { surface: 'floor' } : {};
      a = { type: 'gesture', gesture: 'putDown', propId: pr.id, ...where, semantic: step.surface === 'floor' ? `drop_${ID_SAFE(pr.id)}` : `putdown_${ID_SAFE(pr.id)}` };
    } else if (step.type === 'pointAt') {
      if (!tgt || tgt.chair) { errors.push(`${at}: pointAt needs a target (screen, actor or prop).`); return; }
      const hold = Math.max(0.5, (Number(step.durationMs) || 2500) / 1000);
      a = { type: 'gesture', gesture: 'point', ...(tgt.point ? { target: tgt.point } : tgt.location ? { location: tgt.location } : { targetId: tgt.actorId || tgt.propId }),
        phases: [{ id: 'raise', duration: 0.5, marker: 'on_target', label: 'On target' }, { id: 'hold', duration: hold }, { id: 'lower', duration: 0.5 }], semantic: 'point_at' };
    } else if (step.type === 'business') {
      const b = BUSINESS[step.business];
      if (!b) { errors.push(`${at}: business must be one of ${Object.keys(BUSINESS).join(', ')}.`); return; }
      const kinds = b.needs || b.needsHeld || [];
      const own = (scene.props || []).filter((x) => kinds.includes(x.kind));
      const from = actor.position || [0, 0, 0];
      const pr = tgt?.propId ? own.find((x) => x.id === tgt.propId) : own.sort((x, y) => Math.hypot(x.position[0] - from[0], x.position[2] - from[2]) - Math.hypot(y.position[0] - from[0], y.position[2] - from[2]))[0];
      if (tgt?.propId && !pr) { errors.push(`${at}: ${tgt.propId} does not support ${step.business}.`); return; }
      if (b.needsHeld && pr && !list.slice(0, i).some((x) => (x.type === 'pickUp' || x.type === 'takeProp') && (x.target === pr.id || x.propId === pr.id))) {
        // a phone is checked in the hand: pick it up first
        const rid = `${pid}_${i + 1}_pickUp`;
        actions.push({ id: rid, actorId: actor.id, type: 'gesture', gesture: 'reach', propId: pr.id, blockingPlanId: pid, semantic: `pickup_${ID_SAFE(pr.id)}`,
          ...(chain() ? { anchor: chain() } : Number.isFinite(plan.start) ? { start: plan.start } : {}), ...(plan.noteId ? { noteId: plan.noteId } : {}) });
        steps.push({ type: 'pickUp', propId: pr.id, capability: CAPABILITIES.pickUp, actionId: rid });
        prev = rid; anchor = null;
      }
      if (!step.until && !(Number(step.durationMs) > 0)) warnings.push(`${at}: ${step.business} has no "until" cue; it runs 4 s.`);
      a = { type: 'gesture', gesture: 'business', business: step.business, ...(pr ? { propId: pr.id } : {}), semantic: step.business,
        ...(until ? { until } : { phases: [{ id: 'loop', duration: Math.max(0.5, (Number(step.durationMs) || 4000) / 1000) }] }) };
    } else if (step.type === 'speak') {
      const line = (scene.dialogue || []).find((l) => l.id === step.lineId);
      if (!line) { errors.push(`${at}: dialogue line "${step.lineId}" does not exist.`); return; }
      if (line.speaker && line.speaker !== actor.id) warnings.push(`${at}: line ${line.id} is spoken by ${line.speaker}, not ${actor.id}.`);
      const anc = chain();
      if (anc) patches.push({ lineId: line.id, set: { anchor: { ...anc, offsetMs: (anc.offsetMs || 0) + (Number(step.offsetMs) || 0) } } });
      steps.push({ ...desc, lineId: line.id });
      return;
    }
    const act = tag(a, i, step);
    const anc = chain();
    if (anc) act.anchor = anc;
    else if (Number.isFinite(plan.start)) act.start = plan.start;
    actions.push(act);
    steps.push({ ...desc, actionId: act.id });
    prev = act.id; anchor = null;
  });
  // the first step(s) without an anchor start at the plan's fixed time (or 0)
  for (const a of actions) {
    if (a.anchor) continue;
    delete a.anchor;
    if (Number.isFinite(plan.start)) a.start = plan.start;
  }
  return { actions, patches, errors, warnings, steps };
}

/** Pull every blocking plan out of a direction and merge it into plain actions + patches. */
export function expandDirection(direction, scene) {
  const plans = Array.isArray(direction?.blocking) ? direction.blocking : direction?.blocking ? [direction.blocking] : [];
  if (!plans.length) return { direction, errors: [], warnings: [], plans: [] };
  const out = { ...direction }; delete out.blocking;
  out.actions = [...(direction.actions || [])]; out.patches = [...(direction.patches || [])];
  const errors = []; const warnings = []; const expanded = [];
  for (const p of plans) {
    const r = expandPlan(p, scene);
    errors.push(...r.errors); warnings.push(...r.warnings);
    out.actions.push(...r.actions); out.patches.push(...r.patches);
    expanded.push({ actorId: p?.actorId, steps: r.steps });
  }
  return { direction: out, errors, warnings, plans: expanded };
}
