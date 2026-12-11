// Validation for structured directions (from the LLM or pasted JSON) and for
// imported scenes. Nothing from outside is applied before it passes here.
import { compileSchedule, REACTION_TYPES, GESTURES, MAX_ACTORS, EVENT_START, EVENT_COMPLETE, BLOCKING_TYPES, reactionId } from './schedule.js';
import { expandDirection } from './blocking.js';
import { sceneHealth } from './health.js';
import { EMOTION_IDS } from './catalog.js';
import { MAX_CAMERAS, SHOT_PRESETS, FOCAL_RANGE, makeCamera, nextCameraId, presetCamera, validateCameras } from './camera.js';
import { PRESET_FURNITURE_IDS } from './spatial.js';
import { trajectoryError } from './trajectory.js';
import { can } from './props.js';

const ID_RE = /^[A-Za-z0-9_:.-]{1,64}$/;
const DIRECTION_KEYS = new Set(['summary', 'actions', 'rules', 'emotions', 'removeRules', 'cameras', 'notes', 'note', 'patches', 'constraints', 'baseRevision', 'blocking', 'scope', 'newTake']);
const ACTION_FIELDS = ['business', 'until', 'targetId', 'surface', 'id', 'actorId', 'clip', 'start', 'speed', 'repeats', 'type', 'to', 'speedMps', 'gesture', 'target', 'propId', 'hand', 'phases',
  'anchor', 'seat', 'posture', 'semantic', 'label', 'avoidActorId', 'script', 'faceActorId', 'location', 'facingDeg', 'lookAtActorId', 'point', 'durationMs', 'blockingPlanId',
  'targetActorId', 'distanceM', 'faceTarget', 'trajectory', 'visible', 'lit'];
const RX_FIELDS = ['business', 'targetId', 'surface', 'type', 'animation', 'targetActorId', 'speed', 'durationMs', 'gesture', 'propId', 'target', 'to', 'speedMps', 'location', 'point', 'hand', 'phases', 'avoidActorId', 'semantic'];
const PATCH_FIELDS = ['phases', 'anchor', 'speed', 'start', 'speedMps'];
const CONDITIONS = ['reaching', 'walking', 'busy'];
const LIMITS = { start: [0, 600], speed: [0.25, 2], delayMs: [0, 10000], durationMs: [100, 20000], repeats: [1, 20] };

function capturedPathError(a, clipDuration) {
  if (a.type !== 'walk' || typeof a.clip !== 'string' || !a.clip.startsWith('mocap:') || (a.repeats ?? 1) !== 1 || a.targetActorId !== undefined
    || (a.facingDeg !== undefined && !Number.isFinite(a.facingDeg))) return 'A recorded path requires one mocap walk with a fixed heading.';
  const error = trajectoryError(a.trajectory, clipDuration(a.clip));
  if (error) return error;
  const last = a.trajectory[a.trajectory.length - 1].position;
  if (!Array.isArray(a.to) || a.to.length !== 3 || a.to.some((v, k) => !Number.isFinite(v) || Math.abs(v - last[k]) > 0.001)) return 'Recorded path destination does not match its endpoint.';
  return null;
}

export function cloneScene(scene) {
  return JSON.parse(JSON.stringify(scene));
}

/**
 * @param {unknown} direction
 * @param {{scene:object, clipDuration:(n:string)=>number|undefined, clipMarkers?:object}} ctx
 * @returns {{ok:boolean, errors:string[], warnings:string[], changes:object[], nextScene:object|null}}
 */
export function validateDirection(direction, ctx) {
  const errors = [];
  const warnings = [];
  const changes = [];
  const { scene, clipDuration, clipMarkers = {} } = ctx;

  if (!isObj(direction)) return fail(['Response is not a JSON object.']);
  const blk = expandDirection(direction, scene);
  errors.push(...blk.errors); warnings.push(...blk.warnings);
  direction = blk.direction;
  for (const k of Object.keys(direction)) if (!DIRECTION_KEYS.has(k)) errors.push(`Unsupported top-level field "${k}".`);

  if (direction.scope !== undefined && !['take', 'base'].includes(direction.scope)) errors.push('scope must be "take" or "base".');
  if (direction.newTake !== undefined && !(isObj(direction.newTake) && (direction.newTake.name === undefined || (typeof direction.newTake.name === 'string' && direction.newTake.name.length <= 80)))) errors.push('newTake must be an object with an optional "name" (max 80 characters).');
  const next = cloneScene(scene);
  const actorIds = new Set(next.actors.map((a) => a.id));
  const hasClip = (c) => typeof c === 'string' && clipDuration(c) > 0;
  const rev = sceneRevision(scene);
  if (direction.baseRevision !== undefined && direction.baseRevision !== rev) {
    return fail([`Stale proposal: it was made for scene revision ${direction.baseRevision}, but the scene is now at revision ${rev}. Nothing was applied — regenerate or re-validate it on the current scene.`]);
  }
  const groups = next.groups || {};
  const lineIds = new Set((next.dialogue || []).map((l) => l.id));
  const newIds = new Set();
  let baseSched = null;

  // A persistent director note owns everything this direction adds (provenance + enable/disable/delete).
  let noteId = null;
  if (direction.note !== undefined) {
    const n = direction.note;
    if (!isObj(n) || typeof n.text !== 'string' || !n.text.trim()) errors.push('note.text must be the original natural-language direction.');
    else {
      const used = new Set((next.notes || []).map((x) => x.id));
      if (n.id !== undefined && (!validId(n.id) || used.has(n.id))) errors.push(`note.id "${String(n.id).slice(0, 40)}" is invalid or already used.`);
      noteId = validId(n.id) && !used.has(n.id) ? n.id : uniqueId('note', used);
      const scope = {};
      if (isObj(n.scope)) {
        if (Array.isArray(n.scope.actors)) {
          scope.actors = n.scope.actors.filter((id) => actorIds.has(id));
          for (const id of n.scope.actors) if (!actorIds.has(id)) errors.push(`note.scope: actor "${id}" does not exist.`);
        }
        if (n.scope.group !== undefined) {
          if (n.scope.group === 'all' || groups[n.scope.group]) scope.group = n.scope.group;
          else errors.push(`note.scope: group "${n.scope.group}" does not exist (available: all, ${Object.keys(groups).join(', ')}).`);
        }
      }
      next.notes = [...(next.notes || []), { id: noteId, text: n.text.trim().slice(0, 500), enabled: true, source: ctx.source || 'ai', scope,
        ...(ctx.model ? { model: String(ctx.model).slice(0, 80) } : {}), ...(ctx.provider ? { provider: String(ctx.provider).slice(0, 60) } : {}), revision: rev + 1 }];
      changes.push({ kind: 'note.add', id: noteId, text: `Persistent director note ${noteId}: “${n.text.trim().slice(0, 120)}”` });
    }
  }
  const tag = (x) => (noteId ? { ...x, noteId } : x);

  for (const [i, a] of arr(direction.actions, 'actions', errors).entries()) {
    const at = `actions[${i}]`;
    if (!isObj(a)) { errors.push(`${at} must be an object.`); continue; }
    if (!validId(a.id)) { errors.push(`${at}.id must be a short identifier.`); continue; }
    if (!actorIds.has(a.actorId)) errors.push(`${at} (${a.id}): actor "${a.actorId}" does not exist.`);
    if (a.trajectory !== undefined) { const e = capturedPathError(a, clipDuration); if (e) errors.push(`${at}: ${e}`); }
    if (a.type === 'gesture') { if (!GESTURES.includes(a.gesture)) errors.push(`${at} (${a.id}): gesture must be one of ${GESTURES.join(', ')}.`); }
    else if (a.type === 'walk') {
      const pointTarget = typeof a.to === 'string' || (Array.isArray(a.to) && a.to.length === 3 && a.to.every(Number.isFinite));
      const actorTarget = typeof a.targetActorId === 'string';
      if (pointTarget === actorTarget) errors.push(`${at} (${a.id}): walk needs exactly one destination: "to" or "targetActorId".`);
      if (actorTarget && !actorIds.has(a.targetActorId)) errors.push(`${at} (${a.id}): target actor "${a.targetActorId}" does not exist.`);
      if (actorTarget && a.targetActorId === a.actorId) errors.push(`${at} (${a.id}): an actor cannot approach itself.`);
      if (actorTarget && a.distanceM !== undefined && !(Number.isFinite(a.distanceM) && a.distanceM >= 0.6 && a.distanceM <= 3)) errors.push(`${at} (${a.id}): distanceM must be between 0.6 and 3 metres.`);
      if (actorTarget && a.faceTarget !== undefined && typeof a.faceTarget !== 'boolean') errors.push(`${at} (${a.id}): faceTarget must be true or false.`);
    }
    else if (a.type === 'visibility') { if (typeof a.visible !== 'boolean') errors.push(`${at}: visibility needs a boolean visible.`); }
    else if (a.type === 'propState') { if (typeof a.lit !== 'boolean' || !can(next.props?.find((p) => p.id === a.propId), 'light')) errors.push(`${at}: propState needs a candle prop and boolean lit.`); }
    else if (BLOCKING_TYPES.includes(a.type)) { /* turn / lookAt / hold: targets are resolved by the compiler, unknown ones become warnings */ }
    else if (a.type !== undefined && a.type !== 'playAnimation') errors.push(`${at} (${a.id}): type must be playAnimation, walk, gesture, turn, lookAt, hold, visibility or propState.`);
    else if (!hasClip(a.clip)) errors.push(`${at} (${a.id}): animation "${a.clip}" is not in the loaded library.`);
    if (a.anchor !== undefined) anchorErrors(a.anchor, `${at}.anchor`, next, lineIds, errors);
    checkRange(a, 'start', at, errors, true);
    checkRange(a, 'speed', at, errors);
    checkRange(a, 'repeats', at, errors);
    const markers = arr(a.markers, `${at}.markers`, errors);
    const mids = new Set();
    for (const [j, m] of markers.entries()) {
      if (!isObj(m) || !validId(m.id)) { errors.push(`${at}.markers[${j}] needs an id.`); continue; }
      if (m.id === EVENT_START || m.id === EVENT_COMPLETE) errors.push(`${at}.markers[${j}]: "${m.id}" is reserved.`);
      if (mids.has(m.id)) errors.push(`${at}: duplicate marker "${m.id}".`);
      mids.add(m.id);
      if (!(typeof m.normalizedTime === 'number' && m.normalizedTime >= 0 && m.normalizedTime <= 1)) {
        errors.push(`${at}.markers[${j}]: normalizedTime must be a number between 0 and 1.`);
      }
    }
    const clean = sanitizeJson(pick(a, ACTION_FIELDS));
    newIds.add(a.id);
    clean.markers = markers.filter(isObj).map((m) => pick(m, ['id', 'label', 'normalizedTime']));
    const idx = next.actions.findIndex((x) => x.id === a.id);
    if (idx >= 0) {
      if (next.actions[idx].actorId !== a.actorId) errors.push(`${at}: action "${a.id}" belongs to another actor.`);
      if (noteId) errors.push(`${at}: a persistent note cannot overwrite existing action "${a.id}"; use "patches" instead.`);
      next.actions[idx] = { ...next.actions[idx], ...clean, markers: a.markers ? clean.markers : next.actions[idx].markers };
      changes.push({ kind: 'action.update', id: a.id, text: `Update action ${a.id}: ${describeAction(a)}` });
    } else {
      next.actions.push(tag({ ...(a.type ? {} : { start: 0, speed: 1 }), ...clean }));
      changes.push({ kind: 'action.add', id: a.id, text: `Add action ${a.id}: ${describeAction(a)}` });
    }
  }

  for (const [i, id] of arr(direction.removeRules, 'removeRules', errors).entries()) {
    const idx = next.rules.findIndex((r) => r.id === id);
    if (idx < 0) errors.push(`removeRules[${i}]: rule "${id}" does not exist.`);
    else { next.rules.splice(idx, 1); changes.push({ kind: 'rule.remove', id, text: `Remove rule ${id}` }); }
  }

  const usedRuleIds = new Set(next.rules.map((r) => r.id));
  for (const [i, r] of arr(direction.rules, 'rules', errors).entries()) {
    const at = `rules[${i}]`;
    if (!isObj(r)) { errors.push(`${at} must be an object.`); continue; }
    const id = r.id ?? uniqueId('rule', usedRuleIds);
    if (!validId(id)) { errors.push(`${at}.id must be a short identifier.`); continue; }
    if (usedRuleIds.has(id) && r.id) { errors.push(`${at}: rule id "${id}" already exists.`); continue; }
    usedRuleIds.add(id);
    const t = r.trigger;
    if (!isObj(t)) { errors.push(`${at}.trigger is required.`); continue; }
    newIds.add(id);
    let trig = null;
    if (t.lineId !== undefined) {
      if (!lineIds.has(t.lineId)) errors.push(`${at}: dialogue line "${t.lineId}" does not exist.`);
    } else if (t.state !== undefined) {
      if (!actorIds.has(t.actorId)) errors.push(`${at}: trigger actor "${t.actorId}" does not exist.`);
      if (!validId(t.state)) errors.push(`${at}: trigger.state must be an actor state such as leave, sitDown, standUp, frozen.`);
    } else {
      if (!actorIds.has(t.actorId)) errors.push(`${at}: trigger actor "${t.actorId}" does not exist.`);
      trig = findTriggerSource(next, t.actionId, clipMarkers, () => (baseSched ||= compileSchedule(next, clipDuration, clipMarkers)));
      if (!trig) errors.push(`${at}: trigger action "${t.actionId}" does not exist.`);
    }
    if (trig) {
      if (trig.actorId && trig.actorId !== t.actorId) errors.push(`${at}: action "${t.actionId}" is performed by "${trig.actorId}", not "${t.actorId}".`);
      if (!trig.events.includes(t.event)) {
        errors.push(`${at}: event "${t.event}" does not exist on "${t.actionId}" (available: ${trig.events.join(', ')}).`);
      }
    }
    if (r.targetGroup !== undefined) {
      if (r.targetGroup !== 'all' && !groups[r.targetGroup]) errors.push(`${at}: group "${r.targetGroup}" does not exist (available: all, ${Object.keys(groups).join(', ')}).`);
    } else if (Array.isArray(r.targetActorIds)) {
      for (const x of r.targetActorIds) if (!actorIds.has(x)) errors.push(`${at}: target actor "${x}" does not exist.`);
    } else if (!actorIds.has(r.targetActorId)) errors.push(`${at}: target actor "${r.targetActorId}" does not exist.`);
    if (r.onlyIf !== undefined && !CONDITIONS.includes(r.onlyIf)) errors.push(`${at}: onlyIf must be one of ${CONDITIONS.join(', ')}.`);
    const rx = r.reaction;
    if (!isObj(rx) || !REACTION_TYPES.includes(rx.type)) {
      errors.push(`${at}: reaction.type must be one of ${REACTION_TYPES.join(', ')}.`);
      continue;
    }
    if (rx.type === 'playAnimation' && !hasClip(rx.animation)) errors.push(`${at}: animation "${rx.animation}" is not in the loaded library.`);
    if (rx.type === 'lookAt' && !rx.location && !rx.point) {
      if (!actorIds.has(rx.targetActorId)) errors.push(`${at}: lookAt target "${rx.targetActorId}" does not exist.`);
      if (rx.targetActorId === r.targetActorId) errors.push(`${at}: an actor cannot look at itself.`);
    }
    if (rx.type === 'gesture' && !GESTURES.includes(rx.gesture)) errors.push(`${at}: gesture must be one of ${GESTURES.join(', ')}.`);
    if (rx.type === 'walk' && rx.to === undefined) errors.push(`${at}: a walk reaction needs "to".`);
    checkRange(r, 'delayMs', at, errors);
    checkRange(rx, 'speed', `${at}.reaction`, errors);
    checkRange(rx, 'durationMs', `${at}.reaction`, errors);
    const rule = tag({
      id,
      trigger: pick(t, ['actorId', 'actionId', 'event', 'lineId', 'edge', 'word', 'state', 'location', 'occurrence']),
      ...pick(r, ['targetActorId', 'targetGroup', 'targetActorIds', 'onlyIf', 'label']),
      reaction: sanitizeJson(pick(rx, RX_FIELDS)),
      delayMs: r.delayMs ?? 0,
      source: ctx.source || 'ai',
    });
    const dup = next.rules.find((x) => x.targetActorId === rule.targetActorId && sameTrigger(x.trigger, rule.trigger) && x.reaction.type === rule.reaction.type);
    if (dup) warnings.push(`${at}: "${dup.id}" already reacts to the same event with the same reaction type.`);
    next.rules.push(rule);
    changes.push({ kind: 'rule.add', id, text: describeRule(rule, next) });
  }

  for (const [i, e] of arr(direction.emotions, 'emotions', errors).entries()) {
    if (!isObj(e) || !actorIds.has(e.actorId)) { errors.push(`emotions[${i}]: actor "${e?.actorId}" does not exist.`); continue; }
    if (!EMOTION_IDS.includes(e.emotion)) { warnings.push(`Ignored emotion "${String(e.emotion).slice(0, 40)}" for ${e.actorId}: supported tags are ${EMOTION_IDS.join(', ')}.`); continue; }
    const owner = noteId && next.notes.find((n) => n.id === noteId);
    if (owner) (owner.emotions ||= []).push({ actorId: e.actorId, emotion: e.emotion }); // toggles with the note
    else next.actors.find((a) => a.id === e.actorId).emotion = e.emotion;
    changes.push({ kind: 'emotion', id: e.actorId, text: `Set ${e.actorId} emotion tag to ${e.emotion}` });
  }

  const patches = arr(direction.patches, 'patches', errors);
  if (patches.length && !noteId) errors.push('"patches" change existing timing and must belong to a persistent "note".');
  const note = noteId && next.notes.find((n) => n.id === noteId);
  for (const [i, p] of patches.entries()) {
    const at = `patches[${i}]`;
    if (!isObj(p) || !isObj(p.set)) { errors.push(`${at} needs "set".`); continue; }
    if (p.ruleId !== undefined) {
      const rule = next.rules.find((r) => r.id === p.ruleId);
      const keys = Object.keys(p.set);
      if (!rule) errors.push(`${at}: rule "${p.ruleId}" does not exist.`);
      if (keys.length !== 1 || keys[0] !== 'delayMs') errors.push(`${at}: a rule patch can only set "delayMs".`);
      checkRange(p.set, 'delayMs', `${at}.set`, errors);
      if (p.actorId !== undefined && !actorIds.has(p.actorId)) errors.push(`${at}: actor "${p.actorId}" does not exist.`);
      else if (p.actorId !== undefined && rule && !ruleTargets(rule, next).includes(p.actorId)) errors.push(`${at}: "${p.actorId}" is not a target of rule "${p.ruleId}".`);
      if (note && rule && !errors.length) {
        (note.patches ||= []).push({ ruleId: p.ruleId, ...(p.actorId !== undefined ? { actorId: p.actorId } : {}), set: { delayMs: Number(p.set.delayMs) } });
        changes.push({ kind: 'patch', id: p.ruleId, text: `Delay rule ${p.ruleId}${p.actorId ? ` for ${p.actorId}` : ''} to ${Number(p.set.delayMs)} ms after its trigger` });
      }
      continue;
    }
    const bad = Object.keys(p.set).filter((k) => !PATCH_FIELDS.includes(k));
    if (bad.length) errors.push(`${at}: cannot patch ${bad.join(', ')} (allowed: ${PATCH_FIELDS.join(', ')}).`);
    if (p.lineId !== undefined) { if (!lineIds.has(p.lineId)) errors.push(`${at}: dialogue line "${p.lineId}" does not exist.`); }
    else if (!next.actions.some((a) => a.id === p.actionId)) errors.push(`${at}: action "${p.actionId}" does not exist.`);
    if (p.set.anchor !== undefined) anchorErrors(p.set.anchor, `${at}.set.anchor`, next, lineIds, errors);
    if (note) {
      (note.patches ||= []).push(sanitizeJson({ ...(p.lineId !== undefined ? { lineId: p.lineId } : { actionId: p.actionId }), set: pick(p.set, PATCH_FIELDS) }));
      changes.push({ kind: 'patch', id: p.lineId || p.actionId, text: `Retime ${p.lineId ? `line ${p.lineId}` : `action ${p.actionId}`}: ${JSON.stringify(pick(p.set, PATCH_FIELDS))}` });
    }
  }
  for (const [i, c] of arr(direction.constraints, 'constraints', errors).entries()) {
    const at = `constraints[${i}]`;
    if (!isObj(c) || c.type !== 'keepClear' || !actorIds.has(c.actorId) || !actorIds.has(c.ofActorId)) { errors.push(`${at}: only {"type":"keepClear","actorId","ofActorId","margin"} is supported.`); continue; }
    const used = new Set((next.constraints || []).map((x) => x.id));
    const cid = validId(c.id) && !used.has(c.id) ? c.id : uniqueId('keep_clear', used);
    next.constraints = [...(next.constraints || []), tag({ id: cid, type: 'keepClear', actorId: c.actorId, ofActorId: c.ofActorId, margin: clampNum(c.margin, 0.3, 3, 0.9) })];
    changes.push({ kind: 'constraint.add', id: cid, text: `${c.actorId} keeps ${fmt(clampNum(c.margin, 0.3, 3, 0.9))} m clear of ${c.ofActorId}'s path` });
  }

  cameraOps(direction.cameras, next, ctx, errors, changes);

  if (errors.length) return fail(errors, warnings);

  const schedule = compileSchedule(next, clipDuration, clipMarkers);
  const mentionsNew = (w) => [...newIds].some((id) => w.includes(id));
  for (const w of schedule.warnings) (w.includes('cyclic') || (mentionsNew(w) && /not found|unknown|does not exist|never reaches|needs a target/.test(w)) ? errors : warnings).push(w);
  warnings.push(...overlapWarnings(schedule));
  if (!changes.length) errors.push('The direction contains no changes.');
  if (errors.length) return fail(errors, warnings);
  const known = new Set(sceneHealth(scene, compileSchedule(scene, clipDuration, clipMarkers)).map((f) => `${f.title}|${f.text}`));
  const health = sceneHealth(next, schedule).filter((f) => !known.has(`${f.title}|${f.text}`));
  return { ok: true, errors, warnings, changes, nextScene: next, schedule, blocking: blk.plans, health, notes: arr(direction.notes, 'notes', []).map(String) };

  function fail(errs, warns = []) {
    return { ok: false, errors: errs, warnings: warns, changes, nextScene: null };
  }
}

const CAMERA_OPS = ['add', 'update', 'remove'];
const DEG = Math.PI / 180;

/** Explicit camera operations from a direction: add (preset or current view), update, remove. */
function cameraOps(list, next, ctx, errors, changes) {
  next.cameras ||= [];
  const actorIds = new Set(next.actors.map((a) => a.id));
  const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const vec = (v, lo, hi) => Array.isArray(v) && v.length === 3 && v.every((x) => inRange(x, lo, hi));
  for (const [i, op] of arr(list, 'cameras', errors).entries()) {
    const at = `cameras[${i}]`;
    if (!isObj(op) || !CAMERA_OPS.includes(op.op)) { errors.push(`${at}.op must be one of ${CAMERA_OPS.join(', ')}.`); continue; }
    if (op.preset !== undefined && !SHOT_PRESETS[op.preset]) { errors.push(`${at}: preset must be one of ${Object.keys(SHOT_PRESETS).join(', ')}.`); continue; }
    if (op.preset && op.preset !== 'master_wide' && !actorIds.has(op.actorId)) { errors.push(`${at}: preset "${op.preset}" needs an existing actorId.`); continue; }
    if (op.focalLengthMm !== undefined && !inRange(op.focalLengthMm, ...FOCAL_RANGE)) { errors.push(`${at}.focalLengthMm must be between ${FOCAL_RANGE[0]} and ${FOCAL_RANGE[1]}.`); continue; }
    if (op.position !== undefined && !vec(op.position, -50, 50)) { errors.push(`${at}.position must be [x, y, z] in metres (-50..50).`); continue; }
    if (op.rotationDeg !== undefined && !vec(op.rotationDeg, -360, 360)) { errors.push(`${at}.rotationDeg must be [pitch, yaw, roll] in degrees.`); continue; }
    if (op.enabled !== undefined && typeof op.enabled !== 'boolean') { errors.push(`${at}.enabled must be true or false.`); continue; }
    if ((op.sensorWidthMm !== undefined || op.sensorHeightMm !== undefined)
      && !(Number.isFinite(op.sensorWidthMm) && Number.isFinite(op.sensorHeightMm) && op.sensorWidthMm >= 4 && op.sensorWidthMm <= 70 && op.sensorHeightMm >= 3 && op.sensorHeightMm <= 60)) {
      errors.push(`${at}: sensorWidthMm and sensorHeightMm must both be given (4–70 × 3–60 mm).`); continue;
    }
    const shot = op.preset ? presetCamera(op.preset, next, op.actorId, { heads: ctx.heads }) : null;
    const patch = (c) => {
      if (shot) Object.assign(c, { position: shot.position, rotation: shot.rotation, focalLengthMm: shot.focalLengthMm });
      if (op.name !== undefined) c.name = String(op.name).slice(0, 40) || c.name;
      if (op.focalLengthMm !== undefined) c.focalLengthMm = op.focalLengthMm;
      if (op.position) c.position = [...op.position];
      if (op.rotationDeg) c.rotation = op.rotationDeg.map((d) => d * DEG);
      if (op.enabled !== undefined) c.enabled = op.enabled;
      if (Number.isFinite(op.sensorWidthMm) && Number.isFinite(op.sensorHeightMm) && op.sensorWidthMm >= 4 && op.sensorWidthMm <= 70 && op.sensorHeightMm >= 3 && op.sensorHeightMm <= 60) {
        c.sensorWidthMm = op.sensorWidthMm; c.sensorHeightMm = op.sensorHeightMm;
      }
    };
    if (op.op === 'add') {
      if (next.cameras.length >= MAX_CAMERAS) { errors.push(`${at}: at most ${MAX_CAMERAS} cameras.`); continue; }
      if (op.id !== undefined && (!validId(op.id) || next.cameras.some((c) => c.id === op.id))) { errors.push(`${at}: camera id "${op.id}" is invalid or already used.`); continue; }
      let cam;
      if (shot) cam = { ...shot };
      else if (op.fromView) {
        if (!ctx.viewCamera) { errors.push(`${at}: the current Stage view is not available.`); continue; }
        cam = makeCamera({ ...ctx.viewCamera, name: 'Stage view' });
      } else if (op.position) cam = makeCamera({ name: 'Camera' });
      else { errors.push(`${at}: add needs a preset, fromView: true, or a position.`); continue; }
      cam.id = op.id || nextCameraId(next.cameras);
      patch(cam);
      next.cameras.push(cam);
      changes.push({ kind: 'camera.add', id: cam.id, text: `Add camera ${cam.id} "${cam.name}" (${Math.round(cam.focalLengthMm)} mm${op.preset ? `, approximate ${SHOT_PRESETS[op.preset].name}` : op.fromView ? ', from the Stage view' : ''})` });
    } else {
      const cam = next.cameras.find((c) => c.id === op.id);
      if (!cam) { errors.push(`${at}: camera "${op.id}" does not exist.`); continue; }
      if (op.op === 'remove') {
        next.cameras = next.cameras.filter((c) => c !== cam);
        changes.push({ kind: 'camera.remove', id: cam.id, text: `Remove camera ${cam.id} "${cam.name}"` });
      } else {
        patch(cam);
        const what = ['name', 'preset', 'focalLengthMm', 'position', 'rotationDeg', 'enabled', 'sensorWidthMm', 'sensorHeightMm'].filter((k) => op[k] !== undefined);
        if (!what.length) { errors.push(`${at}: update changes nothing.`); continue; }
        changes.push({ kind: 'camera.update', id: cam.id, text: `Update camera ${cam.id}: ${what.map((k) => (k === 'focalLengthMm' ? `${op[k]} mm` : k === 'preset' ? `approximate ${SHOT_PRESETS[op.preset].name}` : k)).join(', ')}` });
      }
    }
  }
}

function findTriggerSource(scene, actionId, clipMarkers, sched) {
  const a = scene.actions.find((x) => x.id === actionId);
  if (a && (a.type === 'walk' || a.type === 'gesture' || a.anchor)) {
    const evs = sched().events.filter((e) => e.segmentId === actionId && e.kind !== 'state').map((e) => e.event);
    return { actorId: a.actorId, events: [...new Set([EVENT_START, EVENT_COMPLETE, ...evs, ...(a.markers || []).map((m) => m.id)])] };
  }
  if (a) return { actorId: a.actorId, events: [EVENT_START, EVENT_COMPLETE, ...(a.markers || []).map((m) => m.id)] };
  const r = scene.rules.find((x) => reactionId(x.id) === actionId);
  if (r) {
    const clipEvents = r.reaction.type === 'playAnimation' ? (clipMarkers[r.reaction.animation] || []).map((m) => m.id) : [];
    return { actorId: r.targetActorId, events: [EVENT_START, EVENT_COMPLETE, ...clipEvents] };
  }
  return null;
}

function overlapWarnings(schedule) {
  const out = [];
  const reactions = schedule.segments.filter((s) => s.kind === 'reaction' && s.type === 'playAnimation');
  for (let i = 0; i < reactions.length; i++) {
    for (let j = i + 1; j < reactions.length; j++) {
      const a = reactions[i]; const b = reactions[j];
      if (a.actorId === b.actorId && a.start < b.end && b.start < a.end) {
        out.push(`Reactions ${a.ruleId} and ${b.ruleId} overlap on ${a.actorId}; the later one interrupts the earlier one.`);
      }
    }
  }
  return out;
}

export function describeRule(rule, scene) {
  const name = (id) => scene.actors.find((a) => a.id === id)?.name || id;
  const rx = rule.reaction || {};
  const what = rx.type === 'playAnimation' ? `plays ${rx.animation}`
    : rx.type === 'lookAt' ? `looks at ${rx.targetActorId ? name(rx.targetActorId) : rx.location || 'a point'}`
      : rx.type === 'walk' ? `walks to ${Array.isArray(rx.to) ? rx.to.join(', ') : rx.to}`
        : rx.type === 'gesture' ? `${rx.gesture}${rx.propId ? ` (${rx.propId})` : ''}` : rx.type === 'release' ? 'is released' : 'freezes';
  const ms = rule.offsetMs ?? rule.delayMs;
  const delay = ms ? ` after ${ms} ms` : '';
  const t = rule.trigger || {};
  const when = t.lineId ? `line ${t.lineId} ${t.edge === 'end' ? 'ends' : 'starts'}` : t.state ? `${name(t.actorId)} reaches state "${t.state}"`
    : `${name(t.actorId)} hits "${t.event}" of ${t.actionId}`;
  const who = rule.targetGroup ? (rule.targetGroup === 'all' ? 'everyone' : `group ${rule.targetGroup}`) : rule.targetActorIds ? rule.targetActorIds.map(name).join(', ') : name(rule.targetActorId);
  return `When ${when}, ${who}${rule.onlyIf ? ` (only if ${rule.onlyIf})` : ''} ${what}${delay}`;
}

const clampNum = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Structural validation for imported scene files. */
export function validateScene(data, clipDuration) {
  const errors = [];
  if (!isObj(data)) return { ok: false, errors: ['File is not a JSON object.'] };
  if (data.format !== 'agentic-animation-playground/scene') errors.push('Missing "format": "agentic-animation-playground/scene".');
  const actors = Array.isArray(data.actors) ? data.actors : [];
  if (actors.length > MAX_ACTORS) errors.push(`At most ${MAX_ACTORS} actors are supported.`);
  const ids = new Set();
  for (const [i, a] of actors.entries()) {
    if (!isObj(a) || !validId(a.id)) { errors.push(`actors[${i}].id is invalid.`); continue; }
    if (ids.has(a.id)) errors.push(`Duplicate actor id "${a.id}".`);
    ids.add(a.id);
    if (a.emotion && !EMOTION_IDS.includes(a.emotion)) errors.push(`actors[${i}]: unknown emotion "${a.emotion}".`);
    if (a.position && !(Array.isArray(a.position) && a.position.length === 3 && a.position.every(Number.isFinite))) errors.push(`actors[${i}].position must be [x,y,z].`);
  }
  for (const k of ['actions', 'rules']) if (data[k] !== undefined && !Array.isArray(data[k])) errors.push(`"${k}" must be an array.`);
  if (errors.length) return { ok: false, errors };
  const scene = {
    meta: isObj(data.meta) ? { ...pick(data.meta, ['title', 'description', 'demo', 'set', 'template']), ...(Number.isInteger(data.meta.revision) && data.meta.revision > 0 ? { revision: data.meta.revision } : {}) } : {},
    actors: actors.map((a) => ({
      id: a.id, name: String(a.name || a.id).slice(0, 40), personality: String(a.personality || '').slice(0, 200),
      emotion: a.emotion || 'neutral', character: a.character === 'f' ? 'f' : 'm',
      currentAnimation: typeof a.currentAnimation === 'string' ? a.currentAnimation : 'Idle_Loop',
      speed: Number(a.speed) || 1, loop: a.loop !== false,
      position: a.position || [0, 0, 0], rotation: Array.isArray(a.rotation) ? a.rotation.map(Number) : [0, 0, 0],
      ...(typeof a.role === 'string' ? { role: a.role.slice(0, 120) } : {}),
      ...(a.posture === 'sitting' || a.posture === 'standing' ? { posture: a.posture } : {}),
      ...(typeof a.chair === 'string' && validId(a.chair) ? { chair: a.chair } : {}),
      ...(typeof a.visible === 'boolean' ? { visible: a.visible } : {}),
      ...(isObj(a.business) ? { business: sanitizeJson(a.business) } : {}),
    })),
    actions: [],
    rules: [],
  };
  const warnings = [];
  scene.cameras = validateCameras(data.cameras, warnings);
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  for (const a of scene.actors) {
    if (!clipDuration(a.currentAnimation)) { warnings.push(`${a.id}: unknown animation "${String(a.currentAnimation).slice(0, 40)}" replaced by Idle_Loop.`); a.currentAnimation = 'Idle_Loop'; }
    a.speed = num(a.speed, 0.25, 2, 1);
    a.position = a.position.map((v, k) => num(v, k === 1 ? 0 : -13, k === 1 ? 4 : 13, 0));
  }
  const actionIds = new Set();
  for (const [i, x] of (data.actions || []).entries()) {
    const at = `actions[${i}]`;
    if (!isObj(x) || !validId(x.id) || actionIds.has(x.id)) { warnings.push(`${at}: invalid or duplicate id, dropped.`); continue; }
    if (!ids.has(x.actorId)) { warnings.push(`${at} (${x.id}): unknown actor, dropped.`); continue; }
    if (x.trajectory !== undefined) { const e = capturedPathError(x, clipDuration); if (e) { warnings.push(`${at}: ${e}, dropped.`); continue; } }
    if (isSemanticAction(x)) {
      if (x.type === 'propState' && (typeof x.lit !== 'boolean' || !can(Array.isArray(data.props) ? data.props.find((p) => p.id === x.propId) : null, 'light'))) { warnings.push(`${at} (${x.id}): propState needs a candle prop and boolean lit, dropped.`); continue; }
      if (x.type === 'visibility' && typeof x.visible !== 'boolean') { warnings.push(`${at} (${x.id}): visibility needs a boolean visible, dropped.`); continue; }
      if (x.type !== 'walk' && x.type !== 'gesture' && !['visibility', 'propState'].includes(x.type) && !BLOCKING_TYPES.includes(x.type) && !clipDuration(x.clip)) { warnings.push(`${at} (${x.id}): unknown clip "${String(x.clip).slice(0, 40)}", dropped.`); continue; }
      if (x.type === 'gesture' && !GESTURES.includes(x.gesture)) { warnings.push(`${at} (${x.id}): unknown gesture, dropped.`); continue; }
      if (x.type === 'walk' && x.targetActorId !== undefined) {
        if (!ids.has(x.targetActorId) || x.targetActorId === x.actorId || x.to !== undefined
          || (x.distanceM !== undefined && !(Number.isFinite(x.distanceM) && x.distanceM >= 0.6 && x.distanceM <= 3))) {
          warnings.push(`${at} (${x.id}): invalid actor approach, dropped.`); continue;
        }
      }
      actionIds.add(x.id); scene.actions.push(sanitizeJson(x)); continue;
    }
    if (!clipDuration(x.clip)) { warnings.push(`${at} (${x.id}): unknown clip "${String(x.clip).slice(0, 40)}", dropped.`); continue; }
    actionIds.add(x.id);
    const markers = (Array.isArray(x.markers) ? x.markers : [])
      .filter((m) => isObj(m) && validId(m.id) && !['start', 'complete'].includes(m.id) && typeof m.normalizedTime === 'number' && m.normalizedTime >= 0 && m.normalizedTime <= 1)
      .map((m) => ({ id: m.id, label: String(m.label || m.id).slice(0, 40), normalizedTime: m.normalizedTime, ...(typeof m.type === 'string' && /^[a-z]{1,16}$/.test(m.type) ? { type: m.type } : {}) }));
    scene.actions.push({ id: x.id, actorId: x.actorId, clip: x.clip, start: num(x.start, 0, LIMITS.start[1], 0), speed: num(x.speed, 0.25, 2, 1), repeats: Math.round(num(x.repeats, 1, 20, 1)), markers });
  }
  const ruleIds = new Set();
  for (const [i, r] of (data.rules || []).entries()) {
    const at = `rules[${i}]`;
    const rx = r?.reaction;
    const okReaction = isObj(rx) && REACTION_TYPES.includes(rx.type)
      && (rx.type !== 'playAnimation' || clipDuration(rx.animation))
      && (rx.type !== 'lookAt' || ids.has(rx.targetActorId));
    if (isObj(r) && validId(r.id) && !ruleIds.has(r.id) && isObj(r.trigger) && isObj(rx) && REACTION_TYPES.includes(rx.type) && isSemanticRule(r)) {
      ruleIds.add(r.id); scene.rules.push(sanitizeJson(r)); continue;
    }
    if (!isObj(r) || !validId(r.id) || ruleIds.has(r.id) || !isObj(r.trigger) || !ids.has(r.trigger.actorId) || !ids.has(r.targetActorId) || !okReaction) {
      warnings.push(`${at}${r?.id ? ` (${String(r.id).slice(0, 40)})` : ''}: invalid rule, dropped.`); continue;
    }
    ruleIds.add(r.id);
    scene.rules.push({
      id: r.id, trigger: pick(r.trigger, ['actorId', 'actionId', 'event', 'lineId', 'edge', 'word']), targetActorId: r.targetActorId,
      reaction: pick(rx, ['type', 'animation', 'speed', 'targetActorId', 'durationMs']),
      delayMs: num(r.delayMs, 0, 10000, 0), source: ['ai', 'json', 'demo', 'manual'].includes(r.source) ? r.source : 'manual', enabled: r.enabled !== false,
    });
  }
  for (const k of ['dialogue', 'props', 'notes', 'constraints', 'changes', 'setPieces', 'locations']) {
    if (data[k] === undefined) continue;
    if (!Array.isArray(data[k])) { warnings.push(`"${k}" must be an array; ignored.`); continue; }
    const seen = new Set(); const placements = new Set();
    scene[k] = data[k].filter((x, i) => {
      const placement = k === 'setPieces' && x?.kind === 'preset_placement';
      const ok = isObj(x) && validId(x.id) && !seen.has(x.id) && (k !== 'dialogue' || typeof x.text === 'string')
        && (k !== 'props' || !can(x, 'light') || x.lit === undefined || typeof x.lit === 'boolean')
        && (!placement || PRESET_FURNITURE_IDS.includes(x.presetId) && !placements.has(x.presetId) && x.position?.[1] === 0
          && (x.rotationY === undefined || x.rotationY === 0) && (x.scale === undefined || Array.isArray(x.scale) && x.scale.length === 3 && x.scale.every((n) => n === 1)))
        && ((k !== 'props' && k !== 'setPieces' && k !== 'locations') || (Array.isArray(x.position) && x.position.length === 3 && x.position.every((v) => Number.isFinite(v))));
      if (!ok) warnings.push(`${k}[${i}]: invalid or duplicate entry, dropped.`);
      else { seen.add(x.id); if (placement) placements.add(x.presetId); }
      return ok;
    }).map((x) => sanitizeJson(x));
  }
  if (isObj(data.groups)) scene.groups = Object.fromEntries(Object.entries(data.groups).filter(([g, m]) => validId(g) && Array.isArray(m)).map(([g, m]) => [g, m.filter((id) => ids.has(id))]));
  if (isObj(data.voices)) scene.voices = Object.fromEntries(Object.entries(data.voices).filter(([id, v]) => ids.has(id) && isObj(v)).map(([id, v]) => [id, sanitizeJson(pick(v, ['browser', 'generated']))]));
  if (isObj(data.alignments)) { const lids = new Set((scene.dialogue || []).map((l) => l.id)); scene.alignments = Object.fromEntries(Object.entries(data.alignments).filter(([id, a]) => lids.has(id) && isObj(a)).map(([id, a]) => [id, sanitizeJson(a)])); }
  const schedule = compileSchedule(scene, clipDuration);
  return { ok: true, errors: [], warnings: [...warnings, ...schedule.warnings], scene };
}

export function sceneRevision(scene) { return Number(scene?.meta?.revision) || 0; }

function anchorErrors(anc, at, scene, lineIds, errors) {
  if (!isObj(anc)) { errors.push(`${at} must be an object.`); return; }
  if (anc.lineId !== undefined) { if (!lineIds.has(anc.lineId)) errors.push(`${at}: dialogue line "${anc.lineId}" does not exist.`); }
  else if (anc.actionId !== undefined) { if (!(scene.actions || []).some((a) => a.id === anc.actionId) && !String(anc.actionId).startsWith('rx:')) errors.push(`${at}: action "${anc.actionId}" does not exist.`); }
  else if (anc.state === undefined) errors.push(`${at} needs lineId, actionId or state.`);
  if (anc.offsetMs !== undefined && !(Number.isFinite(anc.offsetMs) && Math.abs(anc.offsetMs) <= 20000)) errors.push(`${at}.offsetMs must be within ±20000.`);
}

function describeAction(a) {
  if (a.type === 'propState') return `${a.lit ? 'Light' : 'Extinguish'} ${a.propId}`;
  if (a.type === 'visibility') return `${a.actorId} ${a.visible ? 'appears' : 'disappears'}`;
  if (a.type === 'walk') return a.targetActorId ? `${a.actorId} approaches ${a.targetActorId} at ${Number(a.distanceM) || 1} m` : `${a.actorId} walks to ${Array.isArray(a.to) ? a.to.join(', ') : a.to}`;
  if (a.type === 'turn') return `${a.actorId} turns toward ${a.faceActorId || a.location || `${a.facingDeg}°`}`;
  if (a.type === 'lookAt') return `${a.actorId} looks at ${a.lookAtActorId || a.location || 'a point'}`;
  if (a.type === 'hold') return `${a.actorId} holds for ${((a.durationMs || 1000) / 1000).toFixed(1)} s`;
  if (a.type === 'gesture') return `${a.actorId} ${a.gesture}${a.propId ? ` (${a.propId})` : ''}`;
  return `${a.actorId} plays ${a.clip}${a.anchor ? '' : ` at ${fmt(a.start ?? 0)}s`}`;
}

function sameTrigger(a, b) {
  return a.actorId === b.actorId && a.actionId === b.actionId && a.event === b.event;
}
function uniqueId(prefix, used) {
  let i = used.size + 1;
  while (used.has(`${prefix}_${i}`)) i++;
  return `${prefix}_${i}`;
}
function checkRange(o, key, at, errors, allowMissing = true) {
  if (o[key] === undefined && allowMissing) return;
  const [lo, hi] = LIMITS[key];
  if (!(typeof o[key] === 'number' && o[key] >= lo && o[key] <= hi)) errors.push(`${at}.${key} must be a number between ${lo} and ${hi}.`);
}
function arr(v, name, errors) {
  if (v === undefined) return [];
  if (!Array.isArray(v)) { errors.push(`"${name}" must be an array.`); return []; }
  return v;
}
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
/** Actors a rule can react with (the trigger actor is excluded from group targets at compile time). */
function ruleTargets(rule, scene) {
  if (rule.targetActorIds?.length) return rule.targetActorIds;
  if (rule.targetGroup) {
    const g = rule.targetGroup === 'all' ? scene.actors.map((a) => a.id) : scene.groups?.[rule.targetGroup] || [];
    return g.filter((id) => id !== rule.trigger?.actorId);
  }
  return rule.targetActorId ? [rule.targetActorId] : [];
}
function validId(v) { return typeof v === 'string' && ID_RE.test(v); }
function isSemanticAction(x) {
  if (x.type === 'propState') return true;
  return x.type === 'visibility' || x.type === 'walk' || x.type === 'gesture' || BLOCKING_TYPES.includes(x.type) || isObj(x.anchor) || typeof x.seat === 'string' || typeof x.noteId === 'string' || typeof x.posture === 'string' || typeof x.semantic === 'string';
}
function isSemanticRule(r) {
  const t = r.trigger;
  return t.lineId !== undefined || t.state !== undefined || t.eventId !== undefined || r.targetGroup !== undefined || Array.isArray(r.targetActorIds)
    || ['freeze', 'release', 'walk', 'gesture'].includes(r.reaction.type) || r.onlyIf !== undefined || r.noteId !== undefined || r.offsetMs !== undefined || r.reaction.point || r.reaction.location;
}
const SECRET_KEY = /^(api_?key|apikey|token|authorization|secret|password)$/i;
/** Deep copy of plain JSON with size limits; drops anything that looks like a credential. */
export function sanitizeJson(v, depth = 0) {
  if (depth > 8) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') return v.slice(0, 2000);
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 500).map((x) => sanitizeJson(x, depth + 1));
  if (isObj(v)) {
    const out = {};
    for (const [k, x] of Object.entries(v)) if (/^[A-Za-z0-9_]{1,40}$/.test(k) && !SECRET_KEY.test(k) && x !== undefined) out[k] = sanitizeJson(x, depth + 1);
    return out;
  }
  return null;
}

function pick(o, keys) {
  const out = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
function fmt(n) { return Number(n || 0).toFixed(2); }
