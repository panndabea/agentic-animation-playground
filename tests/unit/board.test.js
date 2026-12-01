import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { prepareBoardEdit, readBoardRoute, boardPlans, boardSignature, boardEditResource, createBoardLocks, newBoardId } from '../../js/core/board.js';
import { buildMessages } from '../../js/core/director.js';
import { serialize } from '../../js/core/scene.js';
import { validateScene } from '../../js/core/validate.js';
import { spatialOf, tableOf, presetFurniture } from '../../js/core/spatial.js';
import { locationsOf } from '../../js/core/schedule.js';
import { surfaceAt } from '../../js/core/props.js';
import { diffScenes, applyOverlay } from '../../js/core/takes.js';

const clipDuration = () => 1;
const route = (extra = {}) => ({ actorId: 'falk', planId: 'board_test', points: [{ target: [3, 0, 1] }, { target: [5, 0, 0] }],
  start: 2, anchor: null, style: 'normal', standUp: false, facingDeg: 90, waitMs: 500, ...extra });
const edit = (scene, r) => prepareBoardEdit({ kind: 'route', route: r }, { scene, clipDuration });

test('direct actor moves update only the canonical starting position and recompile existing walks', () => {
  const scene = edit(scene90(), route()).nextScene;
  const before = structuredClone(scene); const signature = boardSignature(scene, 'actor:falk');
  const command = { kind: 'actorPosition', actorId: 'falk', position: [4, 0, 2] };
  const result = prepareBoardEdit(command, { scene, clipDuration });
  assert.equal(result.ok, true, result.errors?.join());
  assert.deepEqual(scene, before);
  assert.deepEqual(result.nextScene.actors.find((a) => a.id === 'falk').position, command.position);
  assert.deepEqual(result.nextScene.actions, scene.actions);
  assert.deepEqual(result.nextScene.locations, scene.locations);
  assert.deepEqual(result.nextScene.actors.filter((a) => a.id !== 'falk'), scene.actors.filter((a) => a.id !== 'falk'));
  const firstWalk = result.nextScene.actions.find((a) => a.blockingPlanId === 'board_test' && a.type === 'walk');
  assert.deepEqual(result.schedule.segments.find((s) => s.id === firstWalk.id).path[0], command.position);
  assert.notEqual(boardSignature(result.nextScene, 'actor:falk'), signature);
  assert.equal(boardEditResource(command), 'actor:falk');
  const state = evaluateSceneAt(result.schedule, result.nextScene, 3);
  evaluateSceneAt(result.schedule, result.nextScene, 100);
  assert.deepEqual(evaluateSceneAt(result.schedule, result.nextScene, 3), state);
});

test('actor moves reject missing actors, invalid positions, changed levels and real obstacles', () => {
  const scene = scene90(); const before = structuredClone(scene);
  for (const [actorId, position] of [['missing', [3, 0, 2]], ['falk', [80, 0, 0]], ['falk', [0, 0, -3.2]], ['falk', [3, 3.6, 2]], ['falk', [NaN, 0, 0]], ['falk', null]]) {
    assert.equal(prepareBoardEdit({ kind: 'actorPosition', actorId, position }, { scene, clipDuration }).ok, false);
  }
  assert.deepEqual(scene, before);
  assert.equal(boardEditResource({ kind: 'actorPosition', actorId: 'rothier' }), 'actor:rothier');
  assert.equal(boardEditResource({ kind: 'unknown', actorId: 'falk' }), null);
});

test('moving library furniture preserves rotation/scale and changes current-scene footprints', () => {
  const scene = scene90(); delete scene.meta.set;
  scene.setPieces = [{ id: 'my_table', kind: 'table', position: [0, 0, 0], rotationY: .7, scale: [2, 1, .6] }];
  const before = structuredClone(scene);
  const command = { kind: 'objectPosition', collection: 'setPieces', id: 'my_table', position: [3, 0, 2] };
  const res = prepareBoardEdit(command, { scene, clipDuration });
  assert.equal(res.ok, true, res.errors?.join());
  assert.deepEqual(scene, before);
  assert.deepEqual(res.nextScene.setPieces[0], { ...scene.setPieces[0], position: command.position });
  const old = spatialOf(scene).display[0]; const next = spatialOf(res.nextScene).display[0];
  next.points.forEach(([x, z], i) => { assert.ok(Math.abs(x - old.points[i][0] - 3) < 1e-10); assert.ok(Math.abs(z - old.points[i][1] - 2) < 1e-10); });
  assert.equal(boardEditResource(command), 'set');
  assert.notEqual(boardSignature(res.nextScene, 'actor:falk'), boardSignature(scene, 'actor:falk'));
  for (const extra of [{ collection: 'actors' }, { id: 'missing' }, { position: [3, 2, 1] }, { position: [99, 0, 0] }]) {
    assert.equal(prepareBoardEdit({ ...command, ...extra }, { scene, clipDuration }).ok, false);
  }
});

test('preset table placement preserves its model, carries resting props and updates landmarks and contact targets', () => {
  const scene = scene90(); const before = structuredClone(scene); const origin = presetFurniture(scene, 'table').position;
  const command = { kind: 'objectPosition', collection: 'preset', id: 'table', position: [origin[0] + 1, 0, origin[2] + 1] };
  const res = prepareBoardEdit(command, { scene, clipDuration });
  assert.equal(res.ok, true, res.errors?.join());
  assert.deepEqual(scene, before);
  const saved = res.nextScene.setPieces.find((p) => p.presetId === 'table');
  assert.equal(saved.kind, 'preset_placement'); assert.deepEqual(saved.position, command.position);
  assert.equal(spatialOf(res.nextScene).display.filter((o) => o.id === 'table').length, 1);
  assert.equal(spatialOf(res.nextScene).display.some((o) => o.placeholder), false);
  assert.equal(tableOf(res.nextScene).minX, tableOf(scene).minX + 1);
  assert.deepEqual(locationsOf(res.nextScene).head_of_table.position, [-2.5, 0, -2.2]);
  const oldProp = scene.props.find((p) => p.id === 'laser_pointer');
  const newProp = res.nextScene.props.find((p) => p.id === oldProp.id);
  assert.deepEqual(newProp.position, [oldProp.position[0] + 1, oldProp.position[1], oldProp.position[2] + 1]);
  assert.equal(surfaceAt(newProp.position, res.nextScene).id, 'table');
  const imported = validateScene(serialize(res.nextScene), clipDuration);
  assert.equal(imported.ok, true); assert.deepEqual(tableOf(imported.scene), tableOf(res.nextScene));
  const target = res.schedule.segments.find((s) => s.id === 'lackner_table_slam').target;
  const table = tableOf(res.nextScene);
  assert.ok(target[0] >= table.minX && target[0] <= table.maxX && target[2] >= table.minZ && target[2] <= table.maxZ);
  assert.notDeepEqual(target, compileSchedule(scene, clipDuration).segments.find((s) => s.id === 'lackner_table_slam').target);
  const take = applyOverlay(scene, diffScenes(scene, res.nextScene)).scene;
  assert.deepEqual(tableOf(take), table); assert.deepEqual(tableOf(scene), tableOf(before));
  assert.equal(prepareBoardEdit({ ...command, id: 'stair_wall' }, { scene, clipDuration }).ok, false);
});

test('preset chair seats and screen landmarks follow board placement; malformed preset entries are dropped on import', () => {
  const scene = scene90(); const chair = presetFurniture(scene, 'chair_w1');
  const res = prepareBoardEdit({ kind: 'objectPosition', collection: 'preset', id: chair.id, position: [-4, 0, -5] }, { scene, clipDuration });
  assert.equal(res.ok, true);
  assert.deepEqual(spatialOf(res.nextScene).chairs.find((c) => c.id === chair.id).seat, [-4, 0, -5]);
  const seatedActor = scene.actors.find((a) => a.posture === 'sitting');
  assert.equal(prepareBoardEdit({ kind: 'actorPosition', actorId: seatedActor.id, position: [-4, 0, -5] }, { scene: res.nextScene, clipDuration }).ok, true);
  const screen = scene.props.find((p) => p.kind === 'screen');
  const moved = prepareBoardEdit({ kind: 'objectPosition', collection: 'props', id: screen.id, position: [7.3, 0, -3.2] }, { scene, clipDuration });
  assert.equal(moved.ok, true); assert.deepEqual(locationsOf(moved.nextScene).in_front_of_screen.position, [6.15, 0, -3.2]);
  scene.setPieces = [{ id: 'bad', kind: 'preset_placement', presetId: 'stair_wall', position: [0, 0, 0] },
    { id: 'ok', kind: 'preset_placement', presetId: 'table', position: [0, 0, 0] },
    { id: 'duplicate', kind: 'preset_placement', presetId: 'table', position: [1, 0, 0] }];
  const imported = validateScene(serialize(scene), clipDuration);
  assert.deepEqual(imported.scene.setPieces.map((p) => p.id), ['ok']);
});

test('board routes are ordinary canonical actions; reloading and backwards seeking preserve them', () => {
  const original = scene90(); const result = edit(original, route());
  assert.equal(result.ok, true, result.errors?.join());
  assert.equal(original.actions.some((a) => a.blockingPlanId === 'board_test'), false);
  assert.deepEqual(boardPlans(result.nextScene, 'falk'), ['board_test']);
  assert.deepEqual(readBoardRoute(result.nextScene, 'board_test'), route());
  assert.equal(result.nextScene.actions.filter((a) => a.blockingPlanId === 'board_test').length, 4);
  assert.equal(result.nextScene.actions.some((a) => 'path' in a || 'end' in a), false);
  const scene = JSON.parse(JSON.stringify(result.nextScene)); const schedule = compileSchedule(scene, clipDuration);
  const t = 4; const forward = evaluateSceneAt(schedule, scene, t).actors.falk;
  evaluateSceneAt(schedule, scene, 300);
  assert.deepEqual(evaluateSceneAt(schedule, scene, t).actors.falk, forward);
});

test('generated route IDs survive blocking expansion unchanged', () => {
  for (let i = 0; i < 32; i++) assert.match(newBoardId(), /^board_[A-Za-z0-9_]{1,26}$/);
  const planId = newBoardId(); const res = edit(scene90(), route({ planId }));
  assert.deepEqual(boardPlans(res.nextScene, 'falk'), [planId]);
  assert.ok(readBoardRoute(res.nextScene, planId));
  assert.equal(edit(scene90(), route({ planId: 'board_with-dash' })).ok, false);
});

test('editing a board route replaces its own actions while retaining other actors and routes', () => {
  const first = edit(scene90(), route());
  const other = edit(first.nextScene, route({ actorId: 'technician', planId: 'board_other', start: 10 }));
  const changed = edit(other.nextScene, route({ points: [{ target: [4, 0, 2] }] }));
  assert.equal(changed.ok, true, changed.errors?.join());
  assert.equal(changed.nextScene.actions.filter((a) => a.blockingPlanId === 'board_test' && a.type === 'walk').length, 1);
  assert.deepEqual(changed.nextScene.actions.filter((a) => a.actorId === 'technician'), other.nextScene.actions.filter((a) => a.actorId === 'technician'));
  assert.equal(edit(changed.nextScene, route({ actorId: 'technician' })).ok, false);
});

test('spatial errors and unsupported board inputs cannot enter the canonical scene', () => {
  const scene = scene90();
  for (const extra of [ { points: [{ target: [0, 0, -3.2] }] }, { points: [{ target: [80, 0, 0] }] }, { points: [{ target: [0, 4, 0] }] },
    { points: [{ target: 'missing' }] }, { points: [] }, { start: -1 }, { style: 'flying' }, { facingDeg: NaN }, { waitMs: -2 },
    { anchor: { lineId: 'missing', edge: 'end', offsetMs: 0 } }, { planId: 'not_a_board_route' } ]) {
    assert.equal(edit(scene, route(extra)).ok, false, JSON.stringify(extra));
  }
});

test('named destinations remain references; moving a location recomputes the path', () => {
  const initial = prepareBoardEdit({ kind: 'location', location: { id: 'loc_window', label: 'Window mark', position: [3, 0, 1], facing: null } }, { scene: scene90(), clipDuration });
  const first = edit(initial.nextScene, route({ points: [{ target: 'loc_window' }] }));
  assert.equal(first.ok, true);
  assert.equal(first.nextScene.actions.find((a) => a.blockingPlanId === 'board_test' && a.type === 'walk').to, 'loc_window');
  const moved = prepareBoardEdit({ kind: 'location', location: { ...initial.nextScene.locations[0], position: [5, 0, 1] } }, { scene: first.nextScene, clipDuration });
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.schedule.segments.find((a) => a.id === 'board_test_1_moveTo').path.at(-1), [5, 0, 1]);
  assert.equal(edit(scene90(), route({ points: [{ target: 'head_of_table' }] })).ok, true);
});

test('removing a board step referenced by another cue is rejected', () => {
  const first = edit(scene90(), route());
  first.nextScene.actions.push({ id: 'dependent', actorId: 'technician', clip: 'Idle_Loop', anchor: { actionId: 'board_test_2_moveTo', event: 'complete' } });
  const result = edit(first.nextScene, route({ points: [{ target: [4, 0, 1] }] }));
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /another cue/);
});

test('unrelated actors may edit concurrently; relevant changes invalidate a draft', () => {
  const scene = scene90(); const initial = boardSignature(scene, 'actor:falk');
  const other = edit(scene, route({ actorId: 'technician', planId: 'board_other' }));
  assert.equal(boardSignature(other.nextScene, 'actor:falk'), initial);
  assert.notEqual(boardSignature(edit(scene, route()).nextScene, 'actor:falk'), initial);
  other.nextScene.dialogue[0].gap = 3;
  assert.notEqual(boardSignature(other.nextScene, 'actor:falk'), initial);
});

test('resource signatures survive transport normalization and object key reordering', () => {
  const host = scene90(); const mirrored = validateScene(serialize(host), clipDuration).scene;
  assert.equal(boardSignature(host, 'actor:falk'), boardSignature(mirrored, 'actor:falk'));
  assert.equal(boardSignature(host, 'actor:technician'), boardSignature(mirrored, 'actor:technician'));
  mirrored.actors.find((a) => a.id === 'falk').position[0] += .1;
  assert.notEqual(boardSignature(host, 'actor:falk'), boardSignature(mirrored, 'actor:falk'));
});

test('reservations exclude another editor, renew, expire and release on disconnect', () => {
  let now = 100; const locks = createBoardLocks({ now: () => now, ttl: 30 });
  assert.equal(locks.acquire('actor:falk', 'a', 'Tablet A'), true);
  assert.equal(locks.acquire('actor:falk', 'b', 'Tablet B'), false);
  assert.equal(locks.acquire('actor:technician', 'b', 'Tablet B'), true);
  now = 120; assert.equal(locks.acquire('actor:falk', 'a', 'Tablet A'), true);
  now = 131; assert.equal(locks.owns('actor:falk', 'a'), true);
  assert.equal(locks.owns('actor:technician', 'b'), false);
  locks.release('actor:falk', 'b'); assert.equal(locks.owns('actor:falk', 'a'), true);
  locks.releaseOwner('a'); assert.deepEqual(locks.list(), []);
  locks.acquire('locations', 'a', 'Tablet A'); locks.clear(); assert.deepEqual(locks.list(), []);
});

test('Director context includes readable custom location names on a scene without a built-in set', () => {
  const scene = scene90(); delete scene.meta.set;
  scene.locations = [{ id: 'loc_custom', label: 'Fenstermarker', position: [3, 0, 1] }];
  const messages = buildMessages(scene, [], {}, 'Zum Fenstermarker gehen');
  assert.ok(messages.some((m) => m.content.includes('"label":"Fenstermarker"')));
});
