import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateDirection, validateScene } from '../../js/core/validate.js';
import { categorize, searchClips } from '../../js/core/catalog.js';

const DUR = { Punch_Cross: 1.0, Hit_Chest: 0.33, Idle_Loop: 2.5 };
const clipDuration = (c) => DUR[c];
const base = () => ({
  actors: [{ id: 'lackner', name: 'Lackner' }, { id: 'rothier', name: 'Rothier' }, { id: 'falk', name: 'Falk' }],
  actions: [{ id: 'table_slam', actorId: 'lackner', clip: 'Punch_Cross', start: 1, markers: [{ id: 'impact', normalizedTime: 0.5 }] }],
  rules: [],
});

test('valid direction produces preview changes and a next scene', () => {
  const res = validateDirection({
    rules: [
      { trigger: { actorId: 'lackner', actionId: 'table_slam', event: 'impact' }, targetActorId: 'rothier', reaction: { type: 'playAnimation', animation: 'Hit_Chest' } },
      { trigger: { actorId: 'lackner', actionId: 'table_slam', event: 'impact' }, targetActorId: 'falk', reaction: { type: 'lookAt', targetActorId: 'lackner' } },
    ],
    emotions: [{ actorId: 'falk', emotion: 'nervous' }],
  }, { scene: base(), clipDuration });
  assert.equal(res.ok, true, res.errors.join('\n'));
  assert.equal(res.changes.length, 3);
  assert.equal(res.nextScene.rules.length, 2);
  assert.equal(res.nextScene.actors[2].emotion, 'nervous');
});

test('invalid references are rejected with explanations', () => {
  const res = validateDirection({
    rules: [{ trigger: { actorId: 'lackner', actionId: 'table_slam', event: 'kick' }, targetActorId: 'ghost', reaction: { type: 'playAnimation', animation: 'Startle' } }],
    actions: [{ id: 'x', actorId: 'falk', clip: 'Moonwalk', speed: 9 }],
    eval: 'alert(1)',
  }, { scene: base(), clipDuration });
  assert.equal(res.ok, false);
  const all = res.errors.join('\n');
  for (const s of ['"eval"', 'Moonwalk', 'speed', '"kick"', 'ghost', 'Startle']) assert.ok(all.includes(s), `missing: ${s}\n${all}`);
});

test('cyclic chains are rejected', () => {
  const res = validateDirection({
    rules: [
      { id: 'a', trigger: { actorId: 'falk', actionId: 'rx:b', event: 'start' }, targetActorId: 'rothier', reaction: { type: 'freeze' } },
      { id: 'b', trigger: { actorId: 'rothier', actionId: 'rx:a', event: 'start' }, targetActorId: 'falk', reaction: { type: 'freeze' } },
    ],
  }, { scene: base(), clipDuration });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('does not exist') || e.includes('cyclic')));
});

test('scene import strips unknown fields', () => {
  const res = validateScene({ format: 'agentic-animation-playground/scene', apiKey: 'sk-123', ...base() }, clipDuration);
  assert.equal(res.ok, true);
  assert.equal(JSON.stringify(res.scene).includes('sk-123'), false);
});

test('categories come from clip names', () => {
  assert.equal(categorize('Idle_Loop'), 'Idle');
  assert.equal(categorize('Walk_Formal_Loop'), 'Walking & Running');
  assert.equal(categorize('Sitting_Idle_Loop'), 'Sitting & Standing');
  assert.equal(categorize('Yes'), 'Gestures');
  assert.equal(categorize('Punch_Cross'), 'Actions');
  assert.equal(categorize('PickUp_Table'), 'Interactions');
  const clips = [{ name: 'Walk_Loop', category: 'Walking & Running', pack: 'UAL1' }, { name: 'Idle_Loop', category: 'Idle', pack: 'UAL1' }];
  assert.deepEqual(searchClips(clips, { query: 'walk' }).map((c) => c.name), ['Walk_Loop']);
});

test('scene import drops unknown clips, actors and malformed rules', async () => {
  const { validateScene } = await import('../../js/core/validate.js');
  const durations = { Idle_Loop: 2, Punch_Cross: 1, Hit_Chest: 1 };
  const res = validateScene({
    format: 'agentic-animation-playground/scene', apiKey: 'sk-secret',
    actors: [{ id: 'a', name: 'A', currentAnimation: 'Nope' }, { id: 'b', name: 'B', position: [99, 0, 0] }],
    actions: [
      { id: 'hit', actorId: 'a', clip: 'Punch_Cross', start: 1, markers: [{ id: 'impact', normalizedTime: 0.3 }, { id: 'start', normalizedTime: 0.1 }] },
      { id: 'fake', actorId: 'a', clip: 'Moonwalk', start: 0 },
      { id: 'ghost', actorId: 'zz', clip: 'Idle_Loop', start: 0 },
    ],
    rules: [
      { id: 'ok', trigger: { actorId: 'a', actionId: 'hit', event: 'impact' }, targetActorId: 'b', reaction: { type: 'playAnimation', animation: 'Hit_Chest' } },
      { id: 'evil', trigger: { actorId: 'a', actionId: 'hit', event: 'impact' }, targetActorId: 'b', reaction: { type: 'eval', code: 'alert(1)' } },
    ],
  }, (n) => durations[n]);
  assert.equal(res.ok, true);
  assert.deepEqual(res.scene.actions.map((a) => a.id), ['hit']);
  assert.deepEqual(res.scene.actions[0].markers.map((m) => m.id), ['impact']);
  assert.deepEqual(res.scene.rules.map((r) => r.id), ['ok']);
  assert.equal(res.scene.actors[0].currentAnimation, 'Idle_Loop');
  assert.equal(res.scene.actors[1].position[0], 13);
  assert.ok(!JSON.stringify(res.scene).includes('sk-secret'));
  assert.ok(res.warnings.length >= 4);
});
