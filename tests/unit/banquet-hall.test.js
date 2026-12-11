import { test } from 'node:test';
import assert from 'node:assert/strict';
import { macbethScene, stageMacbeth } from '../../js/core/macbeth.js';
import { createNavigation } from '../../js/core/nav.js';
import { builtInLocations } from '../../js/core/spatial.js';
import { surfaceAt, can } from '../../js/core/props.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { serialize } from '../../js/core/scene.js';
import { validateScene, validateDirection } from '../../js/core/validate.js';

const duration = () => 1;

test('hall solids block walls, keep the portal open, and allow the authored exit route', () => {
  const scene = macbethScene(); const nav = createNavigation(scene);
  assert.equal(nav.isFree(-7, 0), false); assert.equal(nav.isFree(0, 6), false);
  assert.equal(nav.isFree(-7, 3.4), true); assert.equal(nav.isFree(0, 0), false);
  const path = nav.planPath([0, 0, 2.5], builtInLocations(scene).hall_exit.position);
  assert.deepEqual(path.warnings, []);
  assert.ok(path.points.some((p) => p[0] < -7));
  const compiled = compileSchedule(stageMacbeth(scene), duration);
  assert.deepEqual(compiled.warnings, []);
  for (const id of scene.groups.guests) assert.equal(compiled.segById.get(`mb_exit_${id}`).to.location, 'hall_exit');
});

test('moving and rotating the hall keeps named marks and the navigation doorway aligned', () => {
  const scene = macbethScene(); const hall = scene.setPieces.find((p) => p.kind === 'banquet_hall');
  hall.position = [2, 0, -1]; hall.rotationY = Math.PI / 2;
  const mark = builtInLocations(scene).hall_exit.position;
  assert.ok(Math.abs(mark[0] - 5.4) < 1e-6); assert.ok(Math.abs(mark[2] - 7.1) < 1e-6);
  const nav = createNavigation(scene);
  assert.equal(nav.isFree(5.4, 6), true); assert.equal(nav.isFree(2, 6), false);
});

test('scaled, rotated library tables are real support surfaces', () => {
  const scene = { setPieces: [{ id: 'dining', kind: 'table', position: [2, 0, 1], rotationY: Math.PI / 2, scale: [1.5, 2, 1] }] };
  assert.deepEqual(surfaceAt([2, 1.54, 1], scene), { id: 'dining', y: 1.54 });
  assert.equal(surfaceAt([2, .77, 1], scene), null);
  assert.equal(surfaceAt([2, 0, 1], scene), null);
});

test('candle cue, flicker, reverse seeking and disabling its note are deterministic and Take-local', () => {
  const base = macbethScene(); const scene = stageMacbeth(base); const schedule = compileSchedule(scene, duration);
  const t = schedule.segById.get('mb_ghost_appears').start;
  const state = (at) => evaluateSceneAt(schedule, scene, at).props.banquo_candle;
  assert.equal(state(t - .001).lit, true); assert.equal(state(t).lit, false); assert.equal(state(t).flameIntensity, 0);
  const before = state(t - .5); state(schedule.duration);
  assert.deepEqual(state(t - .5), before);
  assert.equal(evaluateSceneAt(compileSchedule(base, duration), base, t).props.banquo_candle.lit, true);
  scene.notes.find((n) => n.id === 'mb_candle_direction').enabled = false;
  assert.equal(evaluateSceneAt(compileSchedule(scene, duration), scene, t).props.banquo_candle.lit, true);
  assert.ok(base.props.every((p) => p.flameIntensity === undefined));
});

test('candle state round trips; malformed cues and unsupported props are rejected', () => {
  const scene = stageMacbeth(macbethScene()); const checked = validateScene(serialize(scene), duration);
  assert.equal(checked.ok, true); assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.scene.props, scene.props);
  for (const change of [{ lit: 'yes', propId: 'banquo_candle' }, { lit: false, propId: 'missing' }]) {
    assert.equal(validateDirection({ actions: [{ id: 'bad', actorId: 'macbeth', type: 'propState', start: 0, ...change }] }, { scene, clipDuration: duration }).ok, false);
  }
  assert.equal(can(scene.props[0], 'light'), true); assert.equal(can(scene.props[0], 'pickUp'), false);
  const cue = { id: 'light', actorId: 'macbeth', type: 'propState', lit: true, propId: 'banquo_candle', start: 2 };
  assert.equal(validateDirection({ actions: [cue] }, { scene, clipDuration: duration }).ok, true);
  const malformed = validateScene({ ...serialize(scene), props: {} }, duration);
  assert.equal(malformed.ok, true); assert.ok(malformed.warnings.some((w) => w.includes('props')));
});

test('a body freeze cannot suppress a candle cue, and fresh presets share no mutable placement', () => {
  const scene = macbethScene();
  const original = macbethScene().actors[0].position[0]; scene.actors[0].position[0] += 1;
  assert.equal(macbethScene().actors[0].position[0], original);
  scene.actions = [{ id: 'out', actorId: 'macbeth', type: 'propState', propId: 'banquo_candle', lit: false, start: 2 }];
  scene.rules = [{ id: 'frozen', trigger: { lineId: scene.dialogue[0].id, edge: 'start' }, targetActorId: 'macbeth', reaction: { type: 'freeze', durationMs: 10000 } }];
  const schedule = compileSchedule(scene, duration);
  assert.deepEqual(schedule.warnings, []); assert.equal(evaluateSceneAt(schedule, scene, 3).props.banquo_candle.lit, false);
});
