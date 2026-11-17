import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { validateDirection } from '../../js/core/validate.js';
import { expandPlan } from '../../js/core/blocking.js';

const cd = (n) => (n ? 1.5 : undefined);
const ctx = (s) => ({ scene: s, clipDuration: cd, clipMarkers: {}, source: 'json' });
const plan = {
  actorId: 'bierpriegl', id: 'bp_dod', anchor: { lineId: 'l12', edge: 'end', offsetMs: 200 },
  steps: [{ type: 'standUp' }, { type: 'moveTo', target: 'screen_pace_south', style: 'slowly' },
    { type: 'wait', until: { lineId: 'l17', edge: 'end' } }, { type: 'faceTo', target: 'lackner' }, { type: 'lookAt', target: 'lackner', parallel: true }],
};

test('blocking plan expands into chained scene actions', () => {
  const s = scene90();
  const r = expandPlan(plan, s);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.actions.map((a) => a.type || 'clip'), ['clip', 'walk', 'turn', 'lookAt']);
  assert.equal(r.actions[1].anchor.actionId, r.actions[0].id);
  assert.equal(r.actions[2].anchor.lineId, 'l17', 'turn waits for Rothier to finish');
  assert.equal(r.actions[3].anchor.actionId, r.actions[2].id);
  assert.equal(r.actions[3].anchor.event, 'start', 'look runs in parallel with the turn');
});

test('blocking direction validates, compiles and evaluates deterministically', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Bierpriegl, stand up, walk slowly to the screen, wait for Rothier, then turn to Lackner.' }, blocking: plan, baseRevision: s.meta?.revision || 0 }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const turn = sch.segments.find((x) => x.id === 'bp_dod_4_faceTo');
  const l17 = sch.lines.find((l) => l.id === 'l17');
  assert.ok(Math.abs(turn.start - l17.end) < 1e-6);
  const walk = sch.segments.find((x) => x.id === 'bp_dod_2_moveTo');
  assert.equal(walk.walkSpeed, 0.8);
  const after = evaluateSceneAt(sch, res.nextScene, turn.end + 0.5);
  const me = after.actors.bierpriegl; const la = after.actors.lackner;
  const want = Math.atan2(la.position[0] - me.position[0], la.position[2] - me.position[2]);
  assert.ok(Math.abs(Math.atan2(Math.sin(me.facing - want), Math.cos(me.facing - want))) < 0.05, 'faces Lackner');
  assert.equal(me.lookAt?.targetActorId, 'lackner');
  // seeking backwards gives the same state
  const mid = turn.start + turn.duration / 2;
  const a1 = evaluateSceneAt(sch, res.nextScene, mid).actors.bierpriegl;
  evaluateSceneAt(sch, res.nextScene, 300);
  const a2 = evaluateSceneAt(sch, res.nextScene, mid).actors.bierpriegl;
  assert.deepEqual(a1, a2);
});

test('unsupported style and unknown target are reported, not invented', () => {
  const s = scene90();
  const r = expandPlan({ actorId: 'falk', steps: [{ type: 'moveTo', target: 'over_there' }, { type: 'moveTo', target: 'entrance', style: 'sadly' }] }, s);
  assert.ok(r.errors.some((e) => e.includes('over_there')));
  assert.ok(r.errors.some((e) => e.includes('sadly') && e.includes('slowly')));
  const n = expandPlan({ actorId: 'falk', steps: [{ type: 'moveTo', target: 'entrance', style: 'nervously' }] }, s);
  assert.ok(n.warnings.some((w) => w.includes('no nervous walk cycle')));
});
