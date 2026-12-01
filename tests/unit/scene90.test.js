import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { validateDirection, validateScene, cloneScene } from '../../js/core/validate.js';
import { TABLE } from '../../js/core/set90.js';
import { serialize } from '../../js/core/scene.js';

const cd = () => 2;
const compile = (s) => compileSchedule(s, cd, {});
const impactOf = (sch) => sch.events.find((e) => e.name === 'lackner.table_slam.impact');
const ctx = (s) => ({ scene: s, clipDuration: cd, clipMarkers: {}, source: 'json' });

test('scene 90 emits lackner.table_slam.impact exactly once, on the tabletop', () => {
  const sch = compile(scene90());
  const hits = sch.events.filter((e) => e.name === 'lackner.table_slam.impact');
  assert.equal(hits.length, 1);
  const seg = sch.segById.get(hits[0].segmentId);
  assert.ok(Math.abs(seg.target[1] - TABLE.topY) < 0.05, `target y ${seg.target[1]}`);
  assert.ok(seg.target[0] >= TABLE.minX && seg.target[0] <= TABLE.maxX && seg.target[2] >= TABLE.minZ && seg.target[2] <= TABLE.maxZ);
});

test('the impact freezes technician, paper sorter and reaching officials; non-reaching actors keep going', () => {
  const s = scene90(); const sch = compile(s); const t = impactOf(sch).time;
  const st = evaluateSceneAt(sch, s, t + 0.5);
  for (const id of ['technician', 'coordinator']) assert.ok(st.actors[id].frozenBy, `${id} frozen`);
  const reaching = ['police', 'redcross', 'rothier', 'fire'].filter((id) => st.actors[id].frozenBy);
  assert.ok(reaching.length >= 2, `frozen reachers: ${reaching}`);
  assert.equal(st.actors.lackner.frozenBy, null);
});

test('evaluateSceneAt is path-independent (forward, backward, fresh compile)', () => {
  const s = scene90(); const a = compile(s); const b = compile(cloneScene(s));
  const t0 = impactOf(a).time;
  const times = [0, 30, t0 - 1, t0, t0 + 0.3, t0 + 5, 120, 10, t0 + 0.3];
  const snap = (sch, t) => JSON.stringify(evaluateSceneAt(sch, s, t));
  const fwd = times.map((t) => snap(a, t));
  const back = [...times].reverse().map((t) => snap(b, t)).reverse();
  assert.deepEqual(fwd, back);
});

test('event ids are stable across recompiles and unrelated edits', () => {
  const s = scene90(); const ids = compile(s).events.map((e) => e.id);
  assert.deepEqual(compile(cloneScene(s)).events.map((e) => e.id), ids);
  assert.equal(new Set(ids).size, ids.length, 'event ids are unique');
});

test('retiming before contact moves the impact; after contact it does not', () => {
  const s = scene90(); const t0 = impactOf(compile(s)).time;
  const slam = (x) => x.actions.find((a) => a.id === 'lackner_table_slam');
  const pre = cloneScene(s); slam(pre).phases = [{ id: 'raise', duration: 1.6 }];
  assert.ok(Math.abs(impactOf(compile(pre)).time - (t0 + 1.0)) < 1e-6);
  const post = cloneScene(s); slam(post).phases = [{ id: 'settle', duration: 4 }];
  assert.ok(Math.abs(impactOf(compile(post)).time - t0) < 1e-6);
});

test('prop ownership is reconstructed identically when seeking', () => {
  const s = scene90(); const sch = compile(s);
  for (const t of [5, 60, impactOf(sch).time + 1, sch.duration - 1]) {
    const own = (st) => Object.values(st.props).map((p) => `${p.id}:${p.owner}`).sort().join();
    assert.equal(own(evaluateSceneAt(sch, s, t)), own(evaluateSceneAt(compile(s), s, t)));
    const owners = Object.values(evaluateSceneAt(sch, s, t).props).filter((p) => p.owner);
    for (const p of owners) assert.ok(s.actors.some((a) => a.id === p.owner));
  }
});

test('persistent note: validated, tagged, disabled removes its effect, survives export/import', () => {
  const s = scene90(); s.meta.revision = 7;
  const res = validateDirection({ baseRevision: 7, note: { text: 'Falk, hesitate before picking up the laser pointer.', scope: { actors: ['falk'] } },
    patches: [{ actionId: 'falk_take_laser', set: { phases: [{ id: 'reach', duration: 2.4 }] } }] }, ctx(s));
  assert.ok(res.ok, res.errors.join('; '));
  const n = res.nextScene.notes.at(-1);
  assert.equal(n.text, 'Falk, hesitate before picking up the laser pointer.');
  const contact = (sc) => compile(sc).events.find((e) => e.id === 'falk_take_laser@contact')?.time;
  assert.ok(Math.abs(contact(res.nextScene) - contact(s) - 1.5) < 1e-6, 'lengthening the pre-contact phase moves contact');
  const off = cloneScene(res.nextScene); off.notes.find((x) => x.id === n.id).enabled = false;
  assert.equal(contact(off), contact(s));
  const back = validateScene(JSON.parse(JSON.stringify(serialize(res.nextScene))), cd);
  assert.ok(back.ok, (back.errors || []).join('; '));
  assert.ok(back.scene.notes.some((x) => x.id === n.id && x.text === n.text));
  assert.equal(contact(back.scene), contact(res.nextScene));
});

test('stale proposals and unknown anchors/groups are rejected without applying anything', () => {
  const s = scene90(); s.meta.revision = 3;
  const stale = validateDirection({ baseRevision: 2, rules: [] }, ctx(s));
  assert.equal(stale.ok, false); assert.match(stale.errors[0], /Stale proposal/);
  const bad = validateDirection({ rules: [{ trigger: { lineId: 'nope' }, targetGroup: 'xx', reaction: { type: 'freeze' } }] }, ctx(s));
  assert.equal(bad.ok, false); assert.equal(bad.errors.length, 2);
  assert.ok(!bad.nextScene);
});

test('group note "everyone stop reaching on impact" freezes only actors that are reaching', () => {
  const s = scene90();
  const res = validateDirection({ note: { text: 'Everyone, stop reaching for your phones when Lackner hits the table.', scope: { group: 'all' } },
    rules: [{ id: 'all_stop', trigger: { actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact' }, targetGroup: 'all', onlyIf: 'reaching', reaction: { type: 'freeze' } }] }, ctx(s));
  assert.ok(res.ok, res.errors.join('; '));
  const sch = compile(res.nextScene); const st = evaluateSceneAt(sch, res.nextScene, impactOf(sch).time + 0.3);
  assert.equal(st.actors.lackner.frozenBy, null);
  assert.equal(st.actors.kleinkirchner?.frozenBy ?? null, null);
});

test('walking actors never pass through a chair, and get in and out of their own chair sideways', async () => {
  const { placementAt } = await import('../../js/core/evaluate.js');
  const { CHAIRS, chairFootprint } = await import('../../js/core/set90.js');
  const s = scene90(); const sch = compile(s);
  for (const w of sch.segments.filter((x) => x.type === 'walk')) {
    const a = s.actors.find((x) => x.id === w.actorId);
    for (let t = w.start; t <= w.end; t += 0.02) {
      const [x, , z] = placementAt(sch, a, t).position;
      for (const c of CHAIRS) {
        const [x0, z0, x1, z1] = chairFootprint(c);
        if (x < x0 - 0.1 || x > x1 + 0.1 || z < z0 - 0.1 || z > z1 + 0.1) continue;
        // only the chair the walk starts or ends in, and only level with the seat (beside it, not through the back)
        const own = [w.path[0], w.path.at(-1)].some((p) => Math.hypot(p[0] - c.position[0], p[2] - c.position[2]) < 1e-3);
        assert.ok(own && Math.abs(z - c.position[2]) < 1e-3, `${w.id} at ${t.toFixed(2)} s crosses ${c.id} (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
  }
});

test('sitting down never jumps the actor into the chair', async () => {
  const { placementAt } = await import('../../js/core/evaluate.js');
  const s = scene90(); const sch = compile(s);
  const sits = sch.segments.filter((x) => x.placeAt);
  assert.ok(sits.length >= 2);
  for (const seg of sits) {
    const before = placementAt(sch, s.actors.find((x) => x.id === seg.actorId), seg.start - 1e-6).position;
    assert.ok(Math.hypot(before[0] - seg.placeAt[0], before[2] - seg.placeAt[2]) < 0.05, `${seg.id} jumps from ${before}`);
  }
  assert.ok(!sch.warnings.some((w) => /jump into/.test(w)), sch.warnings.join('; '));
});

test('an actor standing behind a chair walks away without crossing its back', async () => {
  const { createNavigation } = await import('../../js/core/nav.js');
  const { planPath } = createNavigation(scene90());
  const { CHAIRS, chairFootprint, LOCATIONS } = await import('../../js/core/set90.js');
  const { points } = planPath([-2.4, 0, -1.5], LOCATIONS.entrance.position);
  for (let k = 1; k < points.length; k++) {
    const [ax, , az] = points[k - 1]; const [bx, , bz] = points[k];
    for (let s = 0; s <= 50; s++) {
      const x = ax + ((bx - ax) * s) / 50; const z = az + ((bz - az) * s) / 50;
      for (const c of CHAIRS) {
        const [x0, z0, x1, z1] = chairFootprint(c);
        assert.ok(!(x > x0 && x < x1 && z > z0 && z < z1), `crosses ${c.id} at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
  }
});

test('a note can delay one actor of a group rule; the delayed reaction still follows the trigger', async () => {
  const { validateDirection } = await import('../../js/core/validate.js');
  const { scene90: make } = await import('../../js/core/scene90.js');
  const s = make(); const base = compile(s);
  const rule = s.rules.find((r) => r.id === 'room_looks_at_lackner');
  const before = base.segments.find((x) => x.ruleId === rule.id && x.actorId === 'rothier');
  const other = base.segments.find((x) => x.ruleId === rule.id && x.actorId === 'bierpriegl');
  const res = validateDirection({ note: { text: 'Rothier should react half a second later.' },
    patches: [{ ruleId: rule.id, actorId: 'rothier', set: { delayMs: (rule.offsetMs ?? rule.delayMs ?? 0) + 500 } }] },
  { scene: s, clipDuration: (n) => (n ? 1.5 : undefined), source: 'json' });
  assert.ok(res.ok, res.errors.join('; '));
  const sch = compile(res.nextScene);
  const after = sch.segments.find((x) => x.ruleId === rule.id && x.actorId === 'rothier');
  assert.ok(Math.abs(after.start - before.start - 0.5) < 1e-6, `${before.start} → ${after.start}`);
  assert.equal(sch.segments.find((x) => x.ruleId === rule.id && x.actorId === 'bierpriegl').start, other.start);
  assert.ok(!validateDirection({ patches: [{ ruleId: rule.id, set: { delayMs: 500 } }] }, { scene: s, clipDuration: () => 1.5 }).ok, 'needs a note');
  const notTarget = validateDirection({ note: { text: 'x' }, patches: [{ ruleId: rule.id, actorId: 'lackner', set: { delayMs: 500 } }] }, { scene: s, clipDuration: () => 1.5 });
  assert.ok(!notTarget.ok && /not a target/.test(notTarget.errors.join(' ')), 'the trigger actor is not a target');
  assert.ok(!validateDirection({ note: { text: 'x' }, patches: [{ ruleId: rule.id, set: { reaction: {} } }] }, { scene: s, clipDuration: () => 1.5 }).ok);
});

test('actor Q&A prompt is grounded in Falk’s performance, rules and notes and changes nothing', async () => {
  const { buildActorQuestion } = await import('../../js/core/actorqa.js');
  const s = scene90(); const sch = compile(s); const before = JSON.stringify(s);
  const msgs = buildActorQuestion(s, sch, 'falk', 'What are you doing when Lackner hits the table?');
  assert.equal(msgs.length, 2);
  const sys = msgs[0].content;
  assert.match(sys, /You are Falk/);
  assert.match(sys, /room_looks_at_lackner/);
  assert.match(sys, /falk_back_to_seat/);
  assert.match(sys, /cannot change the scene/);
  assert.ok(!/apiKey|sk-/.test(sys));
  assert.equal(JSON.stringify(s), before);
});

test('actor Q&A context: scripted lines, playback delays, no disabled notes', async () => {
  const { actorContext } = await import('../../js/core/actorqa.js');
  const s = scene90();
  const speaker = s.dialogue[0].speaker;
  assert.ok(actorContext(s, compile(s), speaker).lines.length > 0, `${speaker} has lines`);
  s.notes.push({ id: 'note_late', text: 'Rothier later', enabled: true, patches: [{ ruleId: 'room_looks_at_lackner', actorId: 'rothier', set: { delayMs: 750 } }] });
  const ctx = actorContext(s, compile(s), 'rothier');
  assert.equal(ctx.reactionRules.find((r) => r.id === 'room_looks_at_lackner').delayMs, 750);
  s.notes.find((n) => n.id === 'note_all_freeze').enabled = false;
  const off = actorContext(s, compile(s), 'rothier');
  assert.ok(!off.reactionRules.some((r) => r.id === 'room_stops_reaching'));
  assert.ok(!off.directorNotes.some((n) => /stop reaching/.test(n.text)));
});
