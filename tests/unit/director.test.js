import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages } from '../../js/core/director.js';
import { scene90 } from '../../js/core/scene90.js';
import { validateDirection } from '../../js/core/validate.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { ROTHIER_DIRECTION, invalidWalkingSteps, duplicateRulesWithInvalidWait } from '../fixtures/director-rothier.js';

const clipDuration = () => 1.5;
const validate = (direction, scene) => validateDirection(direction, { scene, clipDuration, clipMarkers: {}, source: 'ai' });

test('repair requests include the full system prompt, current scene and only the latest failed answer', () => {
  const scene = scene90();
  const original = JSON.stringify(scene);
  const first = invalidWalkingSteps();
  const firstResult = validate(first, scene);
  assert.equal(firstResult.ok, false);
  assert.match(firstResult.errors.join('\n'), /type must be one of/);
  assert.equal(JSON.stringify(scene), original, 'rejection cannot change the scene');

  scene.meta.revision = 42;
  const second = duplicateRulesWithInvalidWait();
  const secondResult = validate(second, scene);
  assert.equal(secondResult.ok, false);
  assert.match(secondResult.errors.join('\n'), /reaction.type/);
  assert.match(secondResult.errors.join('\n'), /rx:rothier_wait.*does not exist/);
  const options = { repair: { raw: JSON.stringify(second), errors: secondResult.errors } };
  const messages = buildMessages(scene, [], {}, ROTHIER_DIRECTION.note.text, options);
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(messages[0].content, buildMessages(scene, [], {}, ROTHIER_DIRECTION.note.text)[0].content);
  assert.match(messages[1].content, /"revision":42/);
  assert.equal(messages[2].content, JSON.stringify(second));
  for (const error of secondResult.errors) assert.ok(messages[3].content.includes(error));
  assert.ok(!messages[3].content.includes(firstResult.errors[0]), 'no stale errors from earlier attempts');
});

test('the corrected Rothier plan compiles once and evaluates identically on forward and backward seeking', () => {
  const scene = scene90();
  const result = validate(ROTHIER_DIRECTION, scene);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.deepEqual(result.nextScene.rules, scene.rules, 'the blocking sequence adds no reaction rules');
  const actions = result.nextScene.actions.filter((a) => a.blockingPlanId === 'rothier_blk');
  assert.equal(actions.length, 6, 'stand, two walks, wait, return walk and sit');
  assert.equal(actions.filter((a) => a.type === 'walk' && a.to === 'chair_r2').length, 1);
  const schedule = result.schedule;
  const line = schedule.lines.find((l) => l.id === 'l01');
  const stand = schedule.segments.find((s) => s.id === actions[0].id);
  assert.equal(stand.start, line.start);
  const walk = schedule.segments.find((s) => s.id === actions[1].id);
  const middle = walk.start + walk.duration / 2;
  const expected = evaluateSceneAt(schedule, result.nextScene, middle).actors.rothier;
  assert.notDeepEqual(expected.position, scene.actors.find((a) => a.id === 'rothier').position);
  evaluateSceneAt(schedule, result.nextScene, schedule.duration);
  assert.deepEqual(evaluateSceneAt(schedule, result.nextScene, middle).actors.rothier, expected);
  const sit = schedule.segments.find((s) => s.id === actions.at(-1).id);
  assert.equal(evaluateSceneAt(schedule, result.nextScene, sit.end + 0.1).actors.rothier.posture, 'sitting');
});
