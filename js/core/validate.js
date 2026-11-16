// Validation for structured directions (from the LLM or pasted JSON) and for
// imported scenes. Nothing from outside is applied before it passes here.
import { compileSchedule, REACTION_TYPES, MAX_ACTORS, EVENT_START, EVENT_COMPLETE, reactionId } from './schedule.js';
import { EMOTION_IDS } from './catalog.js';

const ID_RE = /^[A-Za-z0-9_:.-]{1,64}$/;
const DIRECTION_KEYS = new Set(['summary', 'actions', 'rules', 'emotions', 'removeRules', 'notes']);
const LIMITS = { start: [0, 120], speed: [0.25, 2], delayMs: [0, 10000], durationMs: [100, 20000], repeats: [1, 20] };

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
  for (const k of Object.keys(direction)) if (!DIRECTION_KEYS.has(k)) errors.push(`Unsupported top-level field "${k}".`);

  const next = cloneScene(scene);
  const actorIds = new Set(next.actors.map((a) => a.id));
  const hasClip = (c) => typeof c === 'string' && clipDuration(c) > 0;

  for (const [i, a] of arr(direction.actions, 'actions', errors).entries()) {
    const at = `actions[${i}]`;
    if (!isObj(a)) { errors.push(`${at} must be an object.`); continue; }
    if (!validId(a.id)) { errors.push(`${at}.id must be a short identifier.`); continue; }
    if (!actorIds.has(a.actorId)) errors.push(`${at} (${a.id}): actor "${a.actorId}" does not exist.`);
    if (!hasClip(a.clip)) errors.push(`${at} (${a.id}): animation "${a.clip}" is not in the loaded library.`);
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
    const clean = pick(a, ['id', 'actorId', 'clip', 'start', 'speed', 'repeats']);
    clean.markers = markers.filter(isObj).map((m) => pick(m, ['id', 'label', 'normalizedTime']));
    const idx = next.actions.findIndex((x) => x.id === a.id);
    if (idx >= 0) {
      if (next.actions[idx].actorId !== a.actorId) errors.push(`${at}: action "${a.id}" belongs to another actor.`);
      next.actions[idx] = { ...next.actions[idx], ...clean, markers: a.markers ? clean.markers : next.actions[idx].markers };
      changes.push({ kind: 'action.update', id: a.id, text: `Update action ${a.id}: ${a.actorId} plays ${a.clip} at ${fmt(a.start)}s` });
    } else {
      next.actions.push({ start: 0, speed: 1, ...clean });
      changes.push({ kind: 'action.add', id: a.id, text: `Add action ${a.id}: ${a.actorId} plays ${a.clip} at ${fmt(a.start ?? 0)}s` });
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
    if (!actorIds.has(t.actorId)) errors.push(`${at}: trigger actor "${t.actorId}" does not exist.`);
    const trig = findTriggerSource(next, t.actionId, clipMarkers);
    if (!trig) errors.push(`${at}: trigger action "${t.actionId}" does not exist.`);
    else {
      if (trig.actorId && trig.actorId !== t.actorId) errors.push(`${at}: action "${t.actionId}" is performed by "${trig.actorId}", not "${t.actorId}".`);
      if (!trig.events.includes(t.event)) {
        errors.push(`${at}: event "${t.event}" does not exist on "${t.actionId}" (available: ${trig.events.join(', ')}).`);
      }
    }
    if (!actorIds.has(r.targetActorId)) errors.push(`${at}: target actor "${r.targetActorId}" does not exist.`);
    const rx = r.reaction;
    if (!isObj(rx) || !REACTION_TYPES.includes(rx.type)) {
      errors.push(`${at}: reaction.type must be one of ${REACTION_TYPES.join(', ')}.`);
      continue;
    }
    if (rx.type === 'playAnimation' && !hasClip(rx.animation)) errors.push(`${at}: animation "${rx.animation}" is not in the loaded library.`);
    if (rx.type === 'lookAt') {
      if (!actorIds.has(rx.targetActorId)) errors.push(`${at}: lookAt target "${rx.targetActorId}" does not exist.`);
      if (rx.targetActorId === r.targetActorId) errors.push(`${at}: an actor cannot look at itself.`);
    }
    checkRange(r, 'delayMs', at, errors);
    checkRange(rx, 'speed', `${at}.reaction`, errors);
    checkRange(rx, 'durationMs', `${at}.reaction`, errors);
    const rule = {
      id,
      trigger: pick(t, ['actorId', 'actionId', 'event']),
      targetActorId: r.targetActorId,
      reaction: pick(rx, ['type', 'animation', 'targetActorId', 'speed', 'durationMs']),
      delayMs: r.delayMs ?? 0,
      source: ctx.source || 'ai',
    };
    const dup = next.rules.find((x) => x.targetActorId === rule.targetActorId && sameTrigger(x.trigger, rule.trigger) && x.reaction.type === rule.reaction.type);
    if (dup) warnings.push(`${at}: "${dup.id}" already reacts to the same event with the same reaction type.`);
    next.rules.push(rule);
    changes.push({ kind: 'rule.add', id, text: describeRule(rule, next) });
  }

  for (const [i, e] of arr(direction.emotions, 'emotions', errors).entries()) {
    if (!isObj(e) || !actorIds.has(e.actorId)) { errors.push(`emotions[${i}]: actor "${e?.actorId}" does not exist.`); continue; }
    if (!EMOTION_IDS.includes(e.emotion)) { warnings.push(`Ignored emotion "${String(e.emotion).slice(0, 40)}" for ${e.actorId}: supported tags are ${EMOTION_IDS.join(', ')}.`); continue; }
    next.actors.find((a) => a.id === e.actorId).emotion = e.emotion;
    changes.push({ kind: 'emotion', id: e.actorId, text: `Set ${e.actorId} emotion tag to ${e.emotion}` });
  }

  if (errors.length) return fail(errors, warnings);

  const schedule = compileSchedule(next, clipDuration, clipMarkers);
  for (const w of schedule.warnings) (w.includes('cyclic') ? errors : warnings).push(w);
  warnings.push(...overlapWarnings(schedule));
  if (!changes.length) errors.push('The direction contains no changes.');
  if (errors.length) return fail(errors, warnings);
  return { ok: true, errors, warnings, changes, nextScene: next, notes: arr(direction.notes, 'notes', []).map(String) };

  function fail(errs, warns = []) {
    return { ok: false, errors: errs, warnings: warns, changes, nextScene: null };
  }
}

function findTriggerSource(scene, actionId, clipMarkers) {
  const a = scene.actions.find((x) => x.id === actionId);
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
  const rx = rule.reaction;
  const what = rx.type === 'playAnimation' ? `plays ${rx.animation}`
    : rx.type === 'lookAt' ? `looks at ${name(rx.targetActorId)}` : 'freezes';
  const delay = rule.delayMs ? ` after ${rule.delayMs} ms` : '';
  return `When ${name(rule.trigger.actorId)} hits "${rule.trigger.event}" of ${rule.trigger.actionId}, ${name(rule.targetActorId)} ${what}${delay}`;
}

/** Structural validation for imported scene files. */
export function validateScene(data, clipDuration) {
  const errors = [];
  if (!isObj(data)) return { ok: false, errors: ['File is not a JSON object.'] };
  if (data.format !== 'agentic-animation-playground/scene') errors.push('Missing "format": "agentic-animation-playground/scene".');
  const actors = Array.isArray(data.actors) ? data.actors : [];
  if (!actors.length) errors.push('Scene needs at least one actor.');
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
    meta: isObj(data.meta) ? pick(data.meta, ['title', 'description', 'demo']) : {},
    actors: actors.map((a) => ({
      id: a.id, name: String(a.name || a.id).slice(0, 40), personality: String(a.personality || '').slice(0, 200),
      emotion: a.emotion || 'neutral', character: a.character === 'f' ? 'f' : 'm',
      currentAnimation: typeof a.currentAnimation === 'string' ? a.currentAnimation : 'Idle_Loop',
      speed: Number(a.speed) || 1, loop: a.loop !== false,
      position: a.position || [0, 0, 0], rotation: Array.isArray(a.rotation) ? a.rotation.map(Number) : [0, 0, 0],
    })),
    actions: [],
    rules: [],
  };
  const warnings = [];
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  for (const a of scene.actors) {
    if (!clipDuration(a.currentAnimation)) { warnings.push(`${a.id}: unknown animation "${String(a.currentAnimation).slice(0, 40)}" replaced by Idle_Loop.`); a.currentAnimation = 'Idle_Loop'; }
    a.speed = num(a.speed, 0.25, 2, 1);
    a.position = a.position.map((v) => num(v, -8, 8, 0));
  }
  const actionIds = new Set();
  for (const [i, x] of (data.actions || []).entries()) {
    const at = `actions[${i}]`;
    if (!isObj(x) || !validId(x.id) || actionIds.has(x.id)) { warnings.push(`${at}: invalid or duplicate id, dropped.`); continue; }
    if (!ids.has(x.actorId)) { warnings.push(`${at} (${x.id}): unknown actor, dropped.`); continue; }
    if (!clipDuration(x.clip)) { warnings.push(`${at} (${x.id}): unknown clip "${String(x.clip).slice(0, 40)}", dropped.`); continue; }
    actionIds.add(x.id);
    const markers = (Array.isArray(x.markers) ? x.markers : [])
      .filter((m) => isObj(m) && validId(m.id) && !['start', 'complete'].includes(m.id) && typeof m.normalizedTime === 'number' && m.normalizedTime >= 0 && m.normalizedTime <= 1)
      .map((m) => ({ id: m.id, label: String(m.label || m.id).slice(0, 40), normalizedTime: m.normalizedTime }));
    scene.actions.push({ id: x.id, actorId: x.actorId, clip: x.clip, start: num(x.start, 0, LIMITS.start[1], 0), speed: num(x.speed, 0.25, 2, 1), repeats: Math.round(num(x.repeats, 1, 20, 1)), markers });
  }
  const ruleIds = new Set();
  for (const [i, r] of (data.rules || []).entries()) {
    const at = `rules[${i}]`;
    const rx = r?.reaction;
    const okReaction = isObj(rx) && REACTION_TYPES.includes(rx.type)
      && (rx.type !== 'playAnimation' || clipDuration(rx.animation))
      && (rx.type !== 'lookAt' || ids.has(rx.targetActorId));
    if (!isObj(r) || !validId(r.id) || ruleIds.has(r.id) || !isObj(r.trigger) || !ids.has(r.trigger.actorId) || !ids.has(r.targetActorId) || !okReaction) {
      warnings.push(`${at}${r?.id ? ` (${String(r.id).slice(0, 40)})` : ''}: invalid rule, dropped.`); continue;
    }
    ruleIds.add(r.id);
    scene.rules.push({
      id: r.id, trigger: pick(r.trigger, ['actorId', 'actionId', 'event']), targetActorId: r.targetActorId,
      reaction: pick(rx, ['type', 'animation', 'speed', 'targetActorId', 'durationMs']),
      delayMs: num(r.delayMs, 0, 10000, 0), source: ['ai', 'json', 'demo', 'manual'].includes(r.source) ? r.source : 'manual', enabled: r.enabled !== false,
    });
  }
  const schedule = compileSchedule(scene, clipDuration);
  return { ok: true, errors: [], warnings: [...warnings, ...schedule.warnings], scene };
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
function validId(v) { return typeof v === 'string' && ID_RE.test(v); }
function pick(o, keys) {
  const out = {};
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
function fmt(n) { return Number(n || 0).toFixed(2); }
