import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { prepareBoardEdit, readBoardRoute, boardPlans, boardSignature, createBoardLocks, newBoardId } from '../../js/core/board.js';
import { buildMessages } from '../../js/core/director.js';
import { serialize } from '../../js/core/scene.js';
import { validateScene } from '../../js/core/validate.js';

const clipDuration = () => 1;
const route = (extra = {}) => ({ actorId: 'falk', planId: 'board_test', points: [{ target: [3, 0, 1] }, { target: [5, 0, 0] }],
  start: 2, anchor: null, style: 'normal', standUp: false, facingDeg: 90, waitMs: 500, ...extra });
const edit = (scene, r) => prepareBoardEdit({ kind: 'route', route: r }, { scene, clipDuration });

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
