import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { validateDirection } from '../../js/core/validate.js';
import { buildMessages } from '../../js/core/director.js';

// v10.3 scene integration of recorded motions (clip `mocap:<id>`), tests G/H/K at schedule level.
const CLIP = 'mocap:mo_reach';
const cd = (n) => (n === CLIP ? 2.4 : n ? 1.5 : undefined);
const ctx = (s) => ({ scene: s, clipDuration: cd, clipMarkers: {}, source: 'json' });
const slam = { actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact' };
const impactOf = (sch) => sch.events.find((e) => e.actorId === 'lackner' && e.event === 'impact').time;

function direct(s) {
  return validateDirection({
    note: { text: 'Rothier, use my recorded hesitant phone reach, and stop when Lackner hits the table.' },
    actions: [{ id: 'rothier_reach', actorId: 'rothier', clip: CLIP, anchor: { lineId: 'l17', edge: 'end', offsetMs: 0 }, markers: [{ id: 'phone_contact', type: 'contact', normalizedTime: 0.5 }] }],
    rules: [{ id: 'rothier_stop', trigger: slam, targetActorId: 'rothier', reaction: { type: 'freeze' } }],
    baseRevision: s.meta?.revision || 0,
  }, ctx(s));
}

test('K/G: a Director note resolves to the recorded motion and freezes Rothier at the table-slam impact', () => {
  const s = scene90(); const impact = impactOf(compileSchedule(s, cd, {}));
  const res = direct(s);
  assert.ok(res.ok, res.errors.join('\n'));
  const sch = compileSchedule(res.nextScene, cd, {});
  assert.ok(Math.abs(impactOf(sch) - impact) < 1e-6, 'lackner.table_slam.impact stays authoritative');
  const seg = sch.segments.find((x) => x.id === 'rothier_reach');
  const contact = sch.events.find((e) => e.segmentId === 'rothier_reach' && e.event === 'phone_contact');
  assert.ok(Math.abs(contact.time - (seg.start + 1.2)) < 1e-6, 'action-scoped contact marker');
  const freeze = sch.segments.find((x) => x.type === 'freeze' && x.actorId === 'rothier' && x.ruleId === 'rothier_stop' || x.type === 'freeze' && x.actorId === 'rothier');
  assert.ok(freeze, 'freeze segment exists'); assert.ok(Math.abs(freeze.start - impact) < 1e-6);
});

test('H: moving the table slam moves the freeze but keeps the recorded action in place', () => {
  const s = scene90(); const impact = impactOf(compileSchedule(s, cd, {})); const reachStart = impact - 1.5;
  const res = direct(s); assert.ok(res.ok, res.errors.join('\n'));
  const next = res.nextScene; const slamAction = next.actions.find((a) => a.id === 'lackner_table_slam');
  const shift = (a) => { if (a.anchor) a.anchor.offsetMs = (a.anchor.offsetMs || 0) + 1000; else a.start += 1; };
  shift(slamAction);
  const sch = compileSchedule(next, cd, {});
  const moved = impactOf(sch);
  assert.ok(Math.abs(moved - impact - 1) < 0.05, `impact moved by 1 s (${impact} → ${moved})`);
  const freeze = sch.segments.find((x) => x.type === 'freeze' && x.actorId === 'rothier');
  assert.ok(Math.abs(freeze.start - moved) < 1e-6);
  assert.ok(Math.abs(sch.segments.find((x) => x.id === 'rothier_reach').start - reachStart) < 0.2);
});

test('K: the Director sees recorded motions by name and marker', () => {
  const s = scene90();
  const clips = [{ name: 'Idle_Loop', duration: 2, category: 'idle' }, { name: CLIP, label: 'Hesitant Phone Reach', duration: 2.4, category: 'mocap', mocap: true }];
  const msgs = buildMessages(s, clips, { [CLIP]: [{ id: 'phone_contact', normalizedTime: 0.5 }] }, 'Rothier, use my recorded hesitant phone reach');
  const text = msgs.map((m) => m.content).join('\n');
  assert.match(text, /mocap:mo_reach \\"?Hesitant Phone Reach\\"? \(2\.40s, recorded; markers: phone_contact\)/);
});
