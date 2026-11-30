import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { demoScene } from '../../js/core/scene.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { validateDirection } from '../../js/core/validate.js';
import { expandPlan } from '../../js/core/blocking.js';
import { buildMessages } from '../../js/core/director.js';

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

test('approachActor keeps an actor reference in the scene and derives a deterministic free endpoint', () => {
  const s = demoScene('director');
  const res = validateDirection({ note: { text: 'Mara, walk to Tom and face him.' }, blocking: {
    actorId: 'mara', id: 'mara_to_tom', start: 0,
    steps: [{ type: 'approachActor', target: 'tom', distanceM: 1, faceTarget: true }],
  } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const action = res.nextScene.actions.find((a) => a.id === 'mara_to_tom_1_approachActor');
  assert.equal(action.targetActorId, 'tom');
  assert.equal(action.distanceM, 1);
  assert.ok(!('to' in action), 'computed endpoint is not written into the canonical scene');
  const walk = res.schedule.segments.find((x) => x.id === action.id);
  assert.equal(walk.targetActorId, 'tom');
  const end = walk.path.at(-1);
  const d = Math.hypot(end[0] - walk.targetStartPosition[0], end[2] - walk.targetStartPosition[2]);
  assert.ok(d >= 0.95 && d <= 1.3, `approach distance ${d}`);
  const after = evaluateSceneAt(res.schedule, res.nextScene, walk.end + 0.01).actors;
  const want = Math.atan2(walk.targetStartPosition[0] - after.mara.position[0], walk.targetStartPosition[2] - after.mara.position[2]);
  assert.ok(Math.abs(Math.atan2(Math.sin(after.mara.facing - want), Math.cos(after.mara.facing - want))) < 0.02, 'faces target snapshot');
  const mid = walk.start + walk.duration / 2;
  const direct = evaluateSceneAt(res.schedule, res.nextScene, mid).actors.mara;
  evaluateSceneAt(res.schedule, res.nextScene, 100);
  assert.deepEqual(evaluateSceneAt(res.schedule, res.nextScene, mid).actors.mara, direct, 'backward seek is identical');
});

test('approachActor rejects invalid targets and warns when the target moves during the walk', () => {
  const s = demoScene('director');
  const bad = expandPlan({ actorId: 'mara', steps: [{ type: 'approachActor', target: 'mara' }, { type: 'approachActor', target: 'tom', distanceM: 0.2 }] }, s);
  assert.ok(bad.errors.some((e) => e.includes('cannot approach itself')));
  assert.ok(bad.errors.some((e) => e.includes('between 0.6 and 3')));
  s.actions.push({ id: 'tom_crosses', actorId: 'tom', type: 'walk', to: [-3.5, 0, 2.5], start: 0, speedMps: 1.25 });
  const res = validateDirection({ note: { text: 'Mara approaches Tom.' }, blocking: {
    actorId: 'mara', id: 'mara_moving_target', start: 0, steps: [{ type: 'approachActor', target: 'tom' }],
  } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  assert.ok(res.health.some((f) => f.title === 'Target moves during approach'), JSON.stringify(res.health));
});

test('AI Director prompt maps actor-relative movement to approachActor instead of guessed coordinates', () => {
  const s = demoScene('director');
  const messages = buildMessages(s, [], {}, 'Mara goes to Tom and stops one metre away.');
  assert.match(messages[0].content, /use approachActor with that actor id/);
  assert.match(messages[0].content, /"type": "approachActor"/);
  assert.match(messages[1].content, /"id":"mara"/);
  assert.match(messages[1].content, /"id":"tom"/);
});

test('unsupported style and unknown target are reported, not invented', () => {
  const s = scene90();
  const r = expandPlan({ actorId: 'falk', steps: [{ type: 'moveTo', target: 'over_there' }, { type: 'moveTo', target: 'entrance', style: 'sadly' }] }, s);
  assert.ok(r.errors.some((e) => e.includes('over_there')));
  assert.ok(r.errors.some((e) => e.includes('sadly') && e.includes('slowly')));
  const n = expandPlan({ actorId: 'falk', steps: [{ type: 'moveTo', target: 'entrance', style: 'nervously' }] }, s);
  assert.ok(n.warnings.some((w) => w.includes('no nervous walk cycle')));
});

import { sceneHealth } from '../../js/core/health.js';

test('Scene Health: base Scene 90 has no errors', () => {
  const s = scene90();
  const errs = sceneHealth(s, compileSchedule(s, cd, {})).filter((f) => f.severity === 'error');
  assert.deepEqual(errs.map((f) => f.text), []);
});

test('Scene Health flags a walk that cannot finish before the next step and offers resolutions', () => {
  const s = scene90();
  const p = { actorId: 'bierpriegl', id: 'bp_late', anchor: { lineId: 'l12', edge: 'end' },
    steps: [{ type: 'standUp' }, { type: 'moveTo', target: 'entrance', style: 'slowly' }, { type: 'wait', until: { lineId: 'l12', edge: 'end', offsetMs: 3000 } }, { type: 'faceTo', target: 'lackner' }] };
  const res = validateDirection({ note: { text: 'late' }, blocking: p }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const f = sceneHealth(res.nextScene, compileSchedule(res.nextScene, cd, {})).find((x) => x.title === 'Movement cannot finish in time');
  assert.ok(f, 'flagged');
  assert.equal(f.actorId, 'bierpriegl');
  assert.ok(f.resolutions.length >= 1);
});

test('Scene Health flags an occupied seat and a destination inside an obstacle', () => {
  const s = scene90();
  const occupied = sceneHealth(s, compileSchedule(s, cd, {})).length;
  const res = validateDirection({ note: { text: 'sit' }, blocking: { actorId: 'technician', anchor: { lineId: 'l04', edge: 'end' }, steps: [{ type: 'sitDown', target: 'chair_r1' }] },
    actions: [{ id: 'into_table', actorId: 'rothier', type: 'walk', to: [-1, 0, -3.2], anchor: { lineId: 'l06', edge: 'end' } }] }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const f = sceneHealth(res.nextScene, compileSchedule(res.nextScene, cd, {}));
  assert.ok(f.length > occupied);
  assert.ok(f.some((x) => x.title === 'Seat already occupied'), JSON.stringify(f.map((x) => x.title)));
  assert.ok(f.some((x) => x.title === 'Destination inside an obstacle' || x.title === 'Blocked path'), JSON.stringify(f.map((x) => x.text)));
});

test('walk while briefly looking at Lackner: head look runs during the walk', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Falk, walk toward the window end of the screen while looking briefly at Lackner.' },
    blocking: { actorId: 'falk', id: 'falk_glance', anchor: { lineId: 'l06', edge: 'end' }, steps: [{ type: 'moveTo', target: 'screen_pace_north', style: 'slowly' }, { type: 'lookAt', target: 'lackner', parallel: true, durationMs: 1200 }] } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const walk = sch.segments.find((x) => x.id === 'falk_glance_1_moveTo');
  const look = sch.segments.find((x) => x.id === 'falk_glance_2_lookAt');
  assert.ok(Math.abs(look.start - walk.start) < 1e-6 && look.end < walk.end, 'look overlaps the walk');
  const mid = evaluateSceneAt(sch, res.nextScene, look.start + 0.6).actors.falk;
  assert.equal(mid.lookAt?.targetActorId, 'lackner');
  assert.ok(mid.walking, 'still walking while looking');
  assert.equal(res.blocking[0].steps[1].capability.fidelity, 'procedural');
});

test('ambiguous direction without a destination changes nothing', () => {
  const s = scene90();
  const res = validateDirection({ notes: ['Where should Falk go? Candidates: in_front_of_screen, at_the_glass, entrance.'] }, ctx(s));
  assert.ok(!res.ok);
  assert.ok(res.errors.some((e) => e.includes('no changes')));
});

test('custom named locations are usable as destinations and survive serialization', async () => {
  const { serialize } = await import('../../js/core/scene.js');
  const { validateScene } = await import('../../js/core/validate.js');
  const s = scene90();
  s.locations = [{ id: 'loc_mark', label: 'Mark', position: [2, 0, 2], facing: null }];
  const r = expandPlan({ actorId: 'lackner', steps: [{ type: 'moveTo', target: 'loc_mark' }] }, s);
  assert.deepEqual(r.errors, []);
  const back = validateScene(JSON.parse(JSON.stringify(serialize(s))), cd);
  assert.ok(back.ok, (back.errors || []).join('\n'));
  assert.deepEqual(back.scene.locations?.[0]?.position, [2, 0, 2]);
});

test('faceTo aims at where the other actor is when the turn starts, not where it ends up', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Kleinkirchner turns to Lackner at 2 s.' },
    blocking: { actorId: 'kleinkirchner', id: 'kk_face', start: 2, steps: [{ type: 'faceTo', target: 'lackner' }] } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const turn = sch.segments.find((x) => x.id === 'kk_face_1_faceTo');
  assert.ok(Math.abs(turn.start - 2) < 1e-6, 'fixed start kept');
  const st = evaluateSceneAt(sch, res.nextScene, turn.end + 0.01).actors;
  const kk = st.kleinkirchner; const la = evaluateSceneAt(sch, res.nextScene, turn.start).actors.lackner;
  const want = Math.atan2(la.position[0] - kk.position[0], la.position[2] - kk.position[2]);
  assert.ok(Math.abs(Math.atan2(Math.sin(want - kk.facing), Math.cos(want - kk.facing))) < 0.02);
});

test('fixed plan start applies to a first hesitant move and a first lookAt', () => {
  const s = scene90();
  for (const step of [{ type: 'moveTo', target: 'entrance', style: 'hesitantly' }, { type: 'lookAt', target: 'lackner' }]) {
    const r = expandPlan({ actorId: 'falk', start: 5, steps: [step] }, s);
    assert.deepEqual(r.errors, []);
    assert.equal(r.actions[0].start, 5);
    assert.ok(!('anchor' in r.actions[0]) || r.actions[0].anchor);
  }
});

test('a turn after a faceTo starts from the evaluated heading (no jump)', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Kleinkirchner faces Lackner, then turns to the glass.' },
    blocking: { actorId: 'kleinkirchner', id: 'kk_two', start: 2, steps: [{ type: 'faceTo', target: 'lackner' }, { type: 'faceTo', target: 'at_the_glass' }] } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const t2 = sch.segments.find((x) => x.id === 'kk_two_2_faceTo');
  const f = (t) => evaluateSceneAt(sch, res.nextScene, t).actors.kleinkirchner.facing;
  const d = f(t2.start + 0.001) - f(t2.start - 0.001);
  assert.ok(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.02, `jump ${d}`);
});
