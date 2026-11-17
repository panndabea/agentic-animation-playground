import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt, propsAt } from '../../js/core/evaluate.js';
import { validateDirection } from '../../js/core/validate.js';
import { surfaceAt, can, pointTargetOf } from '../../js/core/props.js';

const cd = (n) => (n ? 1.5 : undefined);
const ctx = (s) => ({ scene: s, clipDuration: cd, markers: {} });
const ev = (sch, id) => sch.events.find((e) => e.id === id);

test('A: Falk owns the laser pointer from its secured marker, not at contact', () => {
  const s = scene90(); const sch = compileSchedule(s, cd, {});
  const contact = ev(sch, 'falk_take_laser@contact'); const secured = ev(sch, 'falk_take_laser@secured');
  assert.ok(contact && secured && secured.time > contact.time);
  assert.equal(propsAt(sch, s, (contact.time + secured.time) / 2).get('laser_pointer').owner, null);
  assert.equal(propsAt(sch, s, secured.time + 0.01).get('laser_pointer').owner, 'falk');
  assert.equal(secured.name, 'falk.reach.secured');
});

test('D: officials still reaching when the table is hit never own their phone', () => {
  const s = scene90(); const sch = compileSchedule(s, cd, {});
  const impact = sch.events.find((e) => e.name === 'lackner.table_slam.impact').time;
  const props = propsAt(sch, s, impact + 2);
  for (const id of ['police_reach_phone', 'redcross_reach_phone', 'rothier_reach_radio', 'fire_reach_phone']) {
    const sec = ev(sch, `${id}@secured`); const seg = sch.segById.get(id);
    const propId = s.actions.find((a) => a.id === id).propId;
    if (!sec || sec.time > impact) assert.equal(props.get(propId).owner, null, `${id} was cut before secured`);
    if (seg?.interruptedAt !== undefined) assert.ok(!sec || sec.time <= seg.interruptedAt + 1e-9);
  }
});

test('E/F: retiming the slam 2 s later moves dependents; seeking back restores resting props', () => {
  const s = scene90(); const sch = compileSchedule(s, cd, {});
  const s2 = scene90(); const slam = s2.actions.find((a) => a.id === 'lackner_table_slam'); slam.anchor = { ...slam.anchor, offsetMs: slam.anchor.offsetMs + 2000 };
  const sch2 = compileSchedule(s2, cd, {});
  const t1 = sch.events.find((e) => e.name === 'lackner.table_slam.impact').time; const t2 = sch2.events.find((e) => e.name === 'lackner.table_slam.impact').time;
  assert.ok(Math.abs(t2 - t1 - 2) < 1e-6);
  const early = Math.min(...['police_reach_phone', 'fire_reach_phone'].map((id) => sch2.segById.get(id).start)) - 0.5;
  const after = evaluateSceneAt(sch2, s2, t2 + 3); void after;
  const back = evaluateSceneAt(sch2, s2, early).props;
  for (const p of s2.props) if (['phone', 'radio'].includes(p.kind)) { assert.equal(back[p.id].owner, null); assert.deepEqual(back[p.id].position, p.position); }
});

test('failed pickups are reported: owned by someone else, occupied hand, out of reach, unsupported', () => {
  const s = scene90();
  const r1 = validateDirection({ note: { text: 'Bierpriegl grabs the laptop.' }, blocking: { actorId: 'bierpriegl', start: 1, steps: [{ type: 'pickUp', target: 'laptop' }] } }, ctx(s));
  assert.ok(!r1.ok && r1.errors.some((e) => e.includes('cannot be picked up')));
  const sch = compileSchedule({ ...s, actions: [...s.actions, { id: 'x_far', actorId: 'lackner', type: 'gesture', gesture: 'reach', propId: 'cable_reel', start: 1 }] }, cd, {});
  assert.ok(sch.warnings.some((w) => w.includes('x_far')));
  const s3 = scene90(); const sec = compileSchedule(s3, cd, {}).events.find((e) => e.id === 'falk_take_laser@secured').time;
  const sch3 = compileSchedule({ ...s3, actions: [...s3.actions, { id: 'x_second', actorId: 'falk', type: 'gesture', gesture: 'reach', propId: 'papers', target: [0, 0.76, -3], start: sec + 0.5 }] }, cd, {});
  void sch3; // falk is far from the papers: either out of reach or occupied hand is reported
  assert.ok(sch3.warnings.some((w) => w.includes('x_second')));
});

test('G: papers can be dropped on the floor and collected again', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Coordinator drops the papers, then picks them up.' },
    blocking: { actorId: 'coordinator', id: 'pp', anchor: { actionId: 'coordinator_papers', event: 'complete' }, steps: [{ type: 'putDown', target: 'papers', surface: 'floor' }, { type: 'pickUp', target: 'papers', approach: false }] } }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const rel = ev(sch, 'pp_1_putDown@released'); const sec = ev(sch, 'pp_2_pickUp@secured');
  assert.ok(rel && sec, sch.warnings.join('\n'));
  const mid = propsAt(sch, res.nextScene, (rel.time + sec.time) / 2).get('papers');
  assert.equal(mid.owner, null); assert.equal(mid.position[1], 0);
  assert.equal(propsAt(sch, res.nextScene, sec.time + 0.01).get('papers').owner, 'coordinator');
});

test('H/I: cable work loops until a line; Falk points at the screen and puts the pointer down after Lackner interrupts', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Technician keeps working on the cables until l06 ends; Falk points at the screen, then puts the pointer down after l10.' },
    blocking: [
      { actorId: 'technician', id: 'tc', start: 0.5, steps: [{ type: 'business', business: 'cableWork', until: { lineId: 'l06', edge: 'end' } }] },
      { actorId: 'falk', id: 'fp', anchor: { actionId: 'falk_take_laser', event: 'complete' }, steps: [{ type: 'pointAt', target: 'screen', durationMs: 1500 }, { type: 'wait', until: { lineId: 'l10', edge: 'start' } }, { type: 'putDown', target: 'laser_pointer' }] },
    ] }, ctx(s));
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  const tc = sch.segById.get('tc_1_business'); const l06 = sch.lines.find((l) => l.id === 'l06');
  assert.ok(tc && Math.abs(tc.end - l06.end) < 1e-6, sch.warnings.join('\n'));
  const pt = sch.segById.get('fp_1_pointAt'); assert.deepEqual(pt.target, pointTargetOf(s, 'screen'));
  const put = sch.segById.get('fp_3_putDown'); const l07 = sch.lines.find((l) => l.id === 'l10');
  assert.ok(put && Math.abs(put.start - l07.start) < 1e-6, sch.warnings.join('\n'));
  const rel = ev(sch, 'fp_3_putDown@released');
  const p = propsAt(sch, res.nextScene, rel.time + 0.01).get('laser_pointer');
  assert.equal(p.owner, null); assert.ok(surfaceAt(p.position));
});

test('registry and surfaces', () => {
  assert.ok(can({ kind: 'laser' }, 'point')); assert.ok(!can({ kind: 'laptop' }, 'pickUp'));
  assert.equal(surfaceAt([0, 0.76, -3])?.id, 'table'); assert.equal(surfaceAt([0, 0.5, -3]), null); assert.equal(surfaceAt([5, 0, 3])?.id, 'floor');
});
