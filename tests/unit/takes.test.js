import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt, propsAt } from '../../js/core/evaluate.js';
import { diffScenes, applyOverlay, mergeOps, makeTake, ensureTakes, validateTakes, describeChanges, derivedChanges, eventSync, revertOps, deepEqual } from '../../js/core/takes.js';

const cd = (n) => (n ? 1.5 : undefined);
const clone = (v) => JSON.parse(JSON.stringify(v));
const impactOf = (sch) => sch.events.find((e) => e.name === 'lackner.table_slam.impact').time;
/** Commits `edit` into `take` the way the app does: diff effective → next, merge into the overlay. */
function editTake(base, take, edit) {
  const cur = applyOverlay(base, take.operations).scene;
  const next = clone(cur); edit(next);
  take.operations = mergeOps(take.operations, diffScenes(cur, next), base, next);
  return applyOverlay(base, take.operations).scene;
}
const delaySlam = (s) => { s.actions.find((a) => a.id === 'lackner_table_slam').phases = [{ id: 'raise', duration: 2.6 }]; };

test('A: a new take starts identical to its parent and leaves it untouched', () => {
  const base = scene90(); const project = {}; const takes = ensureTakes(project, base);
  const a = takes.list[0]; const b = makeTake(takes.list, { name: 'Delayed Tension', from: a });
  takes.list.push(b);
  assert.equal(b.label, 'B'); assert.equal(b.baseTakeId, a.id);
  const sa = applyOverlay(base, a.operations).scene; const sb = applyOverlay(base, b.operations).scene;
  assert.ok(deepEqual(sa, sb));
  const schA = compileSchedule(sa, cd, {}); const schB = compileSchedule(sb, cd, {});
  assert.deepEqual(evaluateSceneAt(schA, sa, 0), evaluateSceneAt(schB, sb, 0));
});

test('B: delaying the pre-impact phase in Take B shifts the impact and its reactions; Take A is unchanged', () => {
  const base = scene90(); const a = makeTake([], {}); const b = makeTake([a], { from: a });
  const before = clone(base);
  const sb = editTake(base, b, delaySlam);
  assert.equal(a.operations.length, 0); assert.ok(deepEqual(base, before), 'base untouched');
  assert.deepEqual(b.operations.map((o) => [o.op, o.coll, o.id, o.field]), [['set', 'actions', 'lackner_table_slam', 'phases']]);
  const schA = compileSchedule(applyOverlay(base, a.operations).scene, cd, {}); const schB = compileSchedule(sb, cd, {});
  assert.ok(Math.abs(impactOf(schB) - impactOf(schA) - 2) < 1e-6);
  const derived = derivedChanges(schA, schB, sb, describeChanges(applyOverlay(base, []).scene, sb));
  assert.ok(derived.some((d) => d.kind === 'derived' && d.category === 'Reactions' && /2\.0 s later/.test(d.text)), 'dependent reactions follow');
  const authored = describeChanges(base, sb);
  assert.equal(authored.length, 1); assert.equal(authored[0].category, 'Timing'); assert.match(authored[0].text, /raise phase \+2\.0 s/);
});

test('C: changing Falk\'s gesture target only in Take B', () => {
  const base = scene90(); const a = makeTake([], {}); const b = makeTake([a], { from: a });
  const sb = editTake(base, b, (s) => { s.actions.find((x) => x.id === 'falk_point_map').target = [5, 1.6, -3.6]; });
  const sa = applyOverlay(base, a.operations).scene;
  assert.deepEqual(sa.actions.find((x) => x.id === 'falk_point_map').target, [6.25, 1.75, -3.6]);
  assert.deepEqual(sb.actions.find((x) => x.id === 'falk_point_map').target, [5, 1.6, -3.6]);
});

test('D/E: each take freezes at its own impact; Event Sync aligns both impacts, absolute times differ', () => {
  const base = scene90(); const a = makeTake([], {}); const b = makeTake([a], { from: a });
  const sa = applyOverlay(base, []).scene; const sb = editTake(base, b, delaySlam);
  const schA = compileSchedule(sa, cd, {}); const schB = compileSchedule(sb, cd, {});
  const sync = eventSync(schA, schB, 'lackner_table_slam@impact');
  assert.ok(sync.ok); assert.ok(Math.abs(sync.timeB - sync.timeA - 2) < 1e-6);
  for (const [sch, sc, t0] of [[schA, sa, sync.timeA], [schB, sb, sync.timeB]]) {
    const st = evaluateSceneAt(sch, sc, t0 + 1);
    const frozen = Object.values(st.actors).filter((x) => x.frozenBy);
    assert.ok(frozen.length >= 1, 'room freezes after its own impact');
    assert.ok(frozen.every((x) => x.frozenBy), 'frozen poses hold');
    for (const p of Object.values(st.props)) if (p.owner) assert.ok(sc.actors.some((x) => x.id === p.owner));
  }
  const miss = eventSync(schA, schB, 'does_not_exist@impact');
  assert.equal(miss.ok, false); assert.deepEqual(miss.missing, ['A', 'B']);
});

test('F: timecode sync — evaluating A then B at the same time does not contaminate either state', () => {
  const base = scene90(); const b = makeTake([], {}); const sb = editTake(base, b, delaySlam);
  const sa = applyOverlay(base, []).scene;
  const schA = compileSchedule(sa, cd, {}); const schB = compileSchedule(sb, cd, {});
  const t = impactOf(schA) + 0.5;
  const a1 = JSON.stringify(evaluateSceneAt(schA, sa, t)); const b1 = JSON.stringify(evaluateSceneAt(schB, sb, t));
  const a2 = JSON.stringify(evaluateSceneAt(schA, sa, t));
  assert.equal(a1, a2); assert.notEqual(a1, b1);
});

test('G: a take-only laser put-down changes ownership in B only and survives backward scrubbing', () => {
  const base = scene90(); const b = makeTake([], {});
  const sb = editTake(base, b, (s) => {
    s.actions.push({ id: 'falk_put_laser', actorId: 'falk', type: 'gesture', gesture: 'putDown', propId: 'laser_pointer', target: s.props.find((p) => p.id === 'laser_pointer').position,
      anchor: { lineId: 'l05a', edge: 'start', offsetMs: 0 } });
  });
  assert.equal(b.operations[0].op, 'add');
  const sa = applyOverlay(base, []).scene;
  const schA = compileSchedule(sa, cd, {}); const schB = compileSchedule(sb, cd, {});
  const rel = schB.events.find((e) => e.id === 'falk_put_laser@released');
  assert.ok(rel, 'put-down released marker exists in B');
  assert.equal(propsAt(schB, sb, rel.time + 0.1).get('laser_pointer').owner, null);
  assert.equal(propsAt(schA, sa, rel.time + 0.1).get('laser_pointer').owner, 'falk');
  assert.equal(propsAt(schB, sb, rel.time - 0.5).get('laser_pointer').owner, 'falk', 'scrubbing back reattaches');
});

test('H/I: takes validate after a JSON round trip; deleting B leaves A intact; stale and circular data are reported', () => {
  const base = scene90(); const project = {}; const takes = ensureTakes(project, base);
  const b = makeTake(takes.list, { name: 'Delayed', from: takes.list[0] }); takes.list.push(b); takes.activeId = b.id;
  editTake(base, b, delaySlam);
  const back = JSON.parse(JSON.stringify(project.takes));
  assert.deepEqual(validateTakes(back, base).errors, []);
  assert.ok(deepEqual(applyOverlay(base, back.list[1].operations).scene, applyOverlay(base, b.operations).scene));
  back.list = back.list.filter((t) => t.id !== b.id);
  ensureTakes({ takes: back }, base);
  assert.equal(back.activeId, 'take_a');
  const changedBase = clone(base); changedBase.actions.find((a) => a.id === 'lackner_table_slam').phases = [{ id: 'raise', duration: 1 }];
  const { stale } = applyOverlay(changedBase, b.operations);
  assert.equal(stale.length, 1, 'an override authored against an older base is not applied silently');
  assert.ok(validateTakes(project.takes, changedBase).warnings.some((w) => /no longer match/.test(w)));
  const loop = { activeId: 'take_a', list: [{ id: 'take_a', label: 'A', name: 'a', baseTakeId: 'take_b', operations: [] }, { id: 'take_b', label: 'B', name: 'b', baseTakeId: 'take_a', operations: [] }] };
  assert.ok(validateTakes(loop, base).errors.some((e) => /circular/.test(e)));
});

test('history: reverting an old edit compensates later numeric changes instead of restoring absolute values', () => {
  const base = scene90();
  const cur = clone(base); const rule = cur.rules[0];
  const entry = [{ op: 'set', coll: 'rules', id: rule.id, field: 'delayMs', before: 0, value: 500 }];
  rule.delayMs = 800; // changed again after the logged edit
  const { scene, done, conflicts } = revertOps(entry, cur);
  assert.equal(conflicts.length, 0); assert.ok(done[0].compensated);
  assert.equal(scene.rules[0].delayMs, 300);
});

test('merge keeps the overlay minimal: editing back to the base value removes the override', () => {
  const base = scene90(); const b = makeTake([], {});
  editTake(base, b, (s) => { s.actors[0].position = [1, 0, 1]; });
  assert.equal(b.operations.length, 1);
  editTake(base, b, (s) => { s.actors[0].position = clone(base.actors[0].position); });
  assert.equal(b.operations.length, 0);
});
