// Blocking board authoring forms. Only ordinary actions and locations are saved;
// paths, durations, previews and collaboration reservations remain derived data.
import { validateDirection, cloneScene } from './validate.js';
import { compileSchedule, locationsOf } from './schedule.js';
import { sceneHealth } from './health.js';
import { STYLES } from './blocking.js';
import { spatialOf, insideFootprint, presetFurniture, tableOf } from './spatial.js';
import { newSessionId } from './link.js';

const idOK = (s) => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,55}$/.test(s);
const stableJson = (value) => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v);
const pointOK = (p, { bounds: ROOM, gallery: GALLERY }) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
  && p[0] >= ROOM.minX && p[0] <= ROOM.maxX && p[2] >= ROOM.minZ && p[2] <= ROOM.maxZ
  && (p[1] === 0 || !!GALLERY && p[1] === GALLERY.y);
export const newBoardId = () => `board_${newSessionId()}${newSessionId()}`.replaceAll('-', '_');
export const boardContext = (app) => `${app.project?.id || ''}/${app.take()?.id || app.scene.meta?.take?.id || 'base'}`;
export const boardPlans = (scene, actorId) => [...new Set(scene.actions.filter((a) => a.actorId === actorId && a.blockingPlanId?.startsWith('board_')).map((a) => a.blockingPlanId))];

/** Every narrow edit has exactly one reservation, on desktop and companion. */
export function boardEditResource(command) {
  if (command?.kind === 'location') return 'locations';
  if (command?.kind === 'objectPosition') return 'set';
  const id = command?.kind === 'route' ? command.route?.actorId : command?.kind === 'actorPosition' ? command.actorId : null;
  return typeof id === 'string' ? `actor:${id}` : null;
}

export function boardObject(scene, collection, id) {
  if (collection === 'preset') return presetFurniture(scene, id);
  if (!['setPieces', 'props'].includes(collection)) return null;
  const object = scene[collection]?.find((p) => p.id === id);
  if (!object || object.kind === 'preset_placement' || collection === 'props' && object.kind !== 'screen') return null;
  return object;
}

/** A resource fingerprint permits unrelated actors to commit concurrently. */
export function boardSignature(scene, resource) {
  const spatial = { set: scene.meta?.set || null, pieces: scene.setPieces || [], fixtures: (scene.props || []).filter((p) => p.kind === 'screen') };
  if (resource === 'set') return stableJson({ spatial, props: scene.props || [] });
  if (resource === 'locations') return stableJson({ locations: scene.locations || [], spatial });
  const actorId = resource.replace(/^actor:/, '');
  return stableJson({ spatial, actor: scene.actors.find((a) => a.id === actorId),
    actions: scene.actions.filter((a) => a.actorId === actorId),
    rules: scene.rules.filter((r) => r.trigger?.actorId === actorId || r.targetActorId === actorId || r.targetActorIds?.includes(actorId) || r.targetGroup),
    groups: scene.groups || {}, notes: scene.notes || [], constraints: scene.constraints || [], locations: scene.locations || [], dialogue: scene.dialogue || [] });
}

/** Reconstruct a board form from its canonical action chain, never stored twice. */
export function readBoardRoute(scene, planId) {
  const actions = scene.actions.filter((a) => a.blockingPlanId === planId);
  if (!actions.length) return null;
  const first = actions[0];
  const speed = actions.find((a) => a.type === 'walk')?.speedMps;
  return { actorId: first.actorId, planId, points: actions.filter((a) => a.type === 'walk').map((a) => ({ target: structuredClone(a.to) })),
    start: first.start || 0, anchor: first.anchor ? { ...first.anchor } : null,
    style: Object.keys(STYLES).find((s) => !STYLES[s].pauseMs && !STYLES[s].approx && STYLES[s].speedMps === speed) || 'normal',
    standUp: first.clip === 'Sitting_Exit', facingDeg: actions.find((a) => a.type === 'turn')?.facingDeg ?? null,
    waitMs: actions.find((a) => a.type === 'hold')?.durationMs || 0 };
}

export function boardTarget(scene, target) {
  return Array.isArray(target) ? target : locationsOf(scene)[target]?.position || null;
}

export function boardPointIssue(point, scene) {
  const geometry = spatialOf(scene); const GALLERY = geometry.gallery;
  if (!pointOK(point, geometry)) return 'Choose a point on a supported floor inside this scene’s working area.';
  if (GALLERY && point[1] === GALLERY.y) {
    if (point[0] < GALLERY.minX || point[0] > GALLERY.maxX || point[2] < GALLERY.minZ || point[2] > GALLERY.maxZ) return 'This point is outside the gallery.';
    return null;
  }
  const o = geometry.obstacles.find((o) => insideFootprint(o, point[0], point[2]));
  // Navigation's conservative grid may mark valid authored edge marks occupied;
  // let the existing planner handle clearance instead of rejecting those marks.
  return o ? `Destination inside ${o.label || o.id}.` : null;
}

/** Validate a narrow board command against the current scene on the host. */
export function prepareBoardEdit(command, { scene, clipDuration, clipMarkers = {} }) {
  const fail = (error) => ({ ok: false, errors: [error], warnings: [], health: [] });
  if (!command || typeof command !== 'object') return fail('Invalid board edit.');
  if (command.kind === 'objectPosition') {
    const object = boardObject(scene, command.collection, command.id);
    if (!object) return fail('This furniture or fixture is no longer available.');
    if (!Array.isArray(command.position) || command.position.length !== 3 || !command.position.every(Number.isFinite)
      || !pointOK([command.position[0], 0, command.position[2]], spatialOf(scene)) || command.position[1] !== object.position[1]) return fail('Move furniture within the working area on its existing level.');
    const next = cloneScene(scene);
    if (command.collection === 'preset') {
      next.setPieces ||= [];
      let placement = next.setPieces.find((p) => p.kind === 'preset_placement' && p.presetId === command.id);
      if (!placement) {
        placement = { id: `placement_${command.id}`, kind: 'preset_placement', presetId: command.id, name: object.label, position: [...object.position] };
        if (next.setPieces.some((p) => p.id === placement.id)) return fail('The furniture placement ID is already in use.');
        next.setPieces.push(placement);
      }
      // Resting props on a moved table follow its surface; ownership remains semantic.
      const table = command.id === 'table' ? tableOf(scene) : null;
      if (table) for (const prop of next.props || []) {
        const [x, y, z] = prop.position;
        if (Math.abs(y - table.topY) < .1 && x >= table.minX && x <= table.maxX && z >= table.minZ && z <= table.maxZ && !prop.owner) {
          prop.position = [x + command.position[0] - object.position[0], y, z + command.position[2] - object.position[2]];
        }
      }
      placement.position = [...command.position];
    } else next[command.collection].find((p) => p.id === command.id).position = [...command.position];
    return finish(next);
  }
  if (command.kind === 'actorPosition') {
    const actor = scene.actors.find((a) => a.id === command.actorId);
    if (!actor) return fail('This actor is no longer available.');
    if (command.position?.[1] !== actor.position[1]) return fail('Moving an actor preserves its starting level.');
    const issue = boardPointIssue(command.position, scene);
    const seatedMark = issue && pointOK(command.position, spatialOf(scene)) && (actor.posture === 'sitting' || actor.currentAnimation?.startsWith('Sitting_'))
      && spatialOf(scene).chairs.some((c) => Math.hypot(command.position[0] - c.seat[0], command.position[2] - c.seat[2]) < .2);
    if (issue && !seatedMark) return fail(issue);
    const next = cloneScene(scene);
    next.actors.find((a) => a.id === actor.id).position = [...command.position];
    return finish(next);
  }
  if (command.kind === 'location') {
    const l = command.location;
    if (!l || !idOK(l.id) || !l.id.startsWith('loc_') || typeof l.label !== 'string' || !l.label.trim() || l.label.length > 40) return fail('A location needs an id and a name (1–40 characters).');
    const issue = boardPointIssue(l.position, scene);
    if (issue) return fail(issue);
    if (l.facing !== null && l.facing !== undefined && !(Number.isFinite(l.facing) && Math.abs(l.facing) <= Math.PI * 2)) return fail('Invalid location orientation.');
    const next = cloneScene(scene);
    next.locations = (next.locations || []).filter((x) => x.id !== l.id).concat([{ id: l.id, label: l.label.trim(), position: [...l.position], facing: l.facing ?? null }]);
    return finish(next);
  }
  if (command.kind !== 'route') return fail('Unsupported board edit.');
  const r = command.route;
  if (!r || !scene.actors.some((a) => a.id === r.actorId) || typeof r.planId !== 'string' || !/^board_[A-Za-z0-9_]{1,26}$/.test(r.planId)) return fail('Choose an actor and a valid board route.');
  if (!Array.isArray(r.points) || !r.points.length || r.points.length > 32) return fail('A route needs 1–32 waypoints.');
  if (!Object.hasOwn(STYLES, r.style) || STYLES[r.style].approx || STYLES[r.style].pauseMs) return fail('Choose an available walking speed.');
  if (typeof r.standUp !== 'boolean' || !Number.isFinite(r.waitMs) || r.waitMs < 0 || r.waitMs > 20000) return fail('Invalid stand-up or wait setting.');
  if (r.facingDeg !== null && !(Number.isFinite(r.facingDeg) && Math.abs(r.facingDeg) <= 360)) return fail('Facing must be between −360° and 360°.');
  if (r.anchor) {
    if (!scene.dialogue?.some((l) => l.id === r.anchor.lineId) || !['start', 'end'].includes(r.anchor.edge) || !Number.isFinite(r.anchor.offsetMs) || Math.abs(r.anchor.offsetMs) > 20000) return fail('Choose a valid dialogue cue.');
  } else if (!(Number.isFinite(r.start) && r.start >= 0 && r.start <= 600)) return fail('Start must be between 0 and 600 seconds.');
  const locs = locationsOf(scene);
  for (const p of r.points) {
    if (!p || !(pointOK(p.target, spatialOf(scene)) || (typeof p.target === 'string' && Object.hasOwn(locs, p.target) && !locs[p.target].offstage))) return fail('A waypoint references an unavailable location.');
    const issue = boardPointIssue(boardTarget(scene, p.target), scene);
    if (issue) return fail(issue);
  }
  const old = scene.actions.filter((a) => a.blockingPlanId === r.planId);
  if (old.some((a) => a.actorId !== r.actorId)) return fail('This route belongs to another actor.');
  const base = cloneScene(scene);
  base.actions = base.actions.filter((a) => a.blockingPlanId !== r.planId);
  const steps = [ ...(r.standUp ? [{ type: 'standUp' }] : []), ...r.points.map((p) => ({ type: 'moveTo', target: p.target })),
    ...(r.facingDeg !== null ? [{ type: 'faceTo', facingDeg: r.facingDeg }] : []), ...(r.waitMs > 0 ? [{ type: 'wait', durationMs: r.waitMs }] : []) ];
  const res = validateDirection({ blocking: [{ id: r.planId, actorId: r.actorId, style: r.style,
    ...(r.anchor ? { anchor: { lineId: r.anchor.lineId, edge: r.anchor.edge, offsetMs: r.anchor.offsetMs } } : { start: r.start }), steps }] }, { scene: base, clipDuration, clipMarkers });
  if (!res.ok) return res;
  // Do not remove events another authored action, rule or note still references.
  const removed = new Set(old.filter((a) => !res.nextScene.actions.some((b) => b.id === a.id)).map((a) => a.id));
  const referencesRemoved = (value) => {
    if (!value || typeof value !== 'object') return false;
    return (typeof value.actionId === 'string' && removed.has(value.actionId)) || Object.values(value).some(referencesRemoved);
  };
  if ([base.actions, base.rules, base.notes, base.dialogue].some(referencesRemoved)) return fail('A removed step is used by another cue. Keep that step or update its dependent cue first.');
  return finish(res.nextScene);

  function finish(nextScene) {
    const schedule = compileSchedule(nextScene, clipDuration, clipMarkers);
    const known = new Set(sceneHealth(scene, compileSchedule(scene, clipDuration, clipMarkers)).map((f) => `${f.title}|${f.text}`));
    const health = sceneHealth(nextScene, schedule).filter((f) => !known.has(`${f.title}|${f.text}`));
    return { ok: true, errors: [], warnings: schedule.warnings, health, nextScene, schedule };
  }
}

/** Ephemeral per-resource reservations. Disconnected owners are released by the host. */
export function createBoardLocks({ now = () => Date.now(), ttl = 30000 } = {}) {
  const locks = new Map();
  const prune = () => { for (const [key, l] of locks) if (l.expires <= now()) locks.delete(key); };
  return {
    acquire(resource, owner, name) { prune(); const l = locks.get(resource); if (l && l.owner !== owner) return false; locks.set(resource, { resource, owner, name, expires: now() + ttl }); return true; },
    owns(resource, owner) { prune(); return locks.get(resource)?.owner === owner; },
    release(resource, owner) { if (locks.get(resource)?.owner === owner) locks.delete(resource); },
    releaseOwner(owner) { for (const [r, l] of locks) if (l.owner === owner) locks.delete(r); },
    clear() { locks.clear(); },
    list() { prune(); return [...locks.values()].map((l) => ({ ...l })); },
  };
}
