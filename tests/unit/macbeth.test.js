import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MACBETH_SOURCE } from '../../js/core/macbeth-source.js';
import { macbethScene, stageMacbeth } from '../../js/core/macbeth.js';
import { parseScreenplay } from '../../js/core/screenplay.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { evaluateSceneAt } from '../../js/core/evaluate.js';
import { serialize } from '../../js/core/scene.js';
import { validateScene, validateDirection } from '../../js/core/validate.js';
import { applyOverlay, diffScenes, ensureTakes, makeTake } from '../../js/core/takes.js';
import { createProject, exportProject, importProject } from '../../js/core/project.js';

const duration = () => 1;

test('a play heading quoted in modern screenplay dialogue does not change parser mode', () => {
  const parsed = parseScreenplay('INT. REHEARSAL - DAY\n\nALICE\nSCENE IV. is where we start.\n');
  assert.equal(parsed.scenes[0].heading, 'INT. REHEARSAL - DAY');
  assert.equal(parsed.scenes[0].elements.at(-1).type, 'dialogue');
  assert.equal(parsed.scenes[0].elements.at(-1).speaker, 'ALICE');
});

test('complete Macbeth source is shipped verbatim and parser preserves every speech and direction', () => {
  assert.equal(MACBETH_SOURCE, readFileSync(new URL('../../data/scripts/macbeth-act-3-scene-4.txt', import.meta.url), 'utf8'));
  const { scenes } = parseScreenplay(MACBETH_SOURCE);
  assert.equal(scenes.length, 1);
  const elements = scenes[0].elements;
  assert.equal(elements.filter((e) => e.type === 'dialogue').length, 56);
  for (const e of elements) assert.equal(e.text, MACBETH_SOURCE.slice(e.start, e.end));
  assert.equal(elements.filter((e) => e.type === 'action' && e.text.includes('Ghost disappears')).length, 2);
  const continuation = elements.find((e) => e.text.startsWith('To all, and him'));
  assert.equal(continuation.type, 'dialogue');
  assert.equal(continuation.speaker, 'MACBETH');
  assert.equal(elements.find((e) => e.text.startsWith('Why, so;')).speaker, 'MACBETH');
  assert.ok(elements.at(-1).text.includes('Exeunt'));
});

test('staging preserves original dialogue, source offsets, and the base Take A', () => {
  const base = macbethScene(); const before = structuredClone(base); const directed = stageMacbeth(base);
  assert.deepEqual(base, before);
  assert.equal(base.actions.length, 0);
  assert.deepEqual(directed.dialogue, base.dialogue);
  for (const l of directed.dialogue) assert.equal(l.text, MACBETH_SOURCE.slice(l.sourceStart, l.sourceEnd));
  const { scene, stale } = applyOverlay(base, diffScenes(base, directed));
  assert.deepEqual(stale, []); assert.deepEqual(scene, directed);
  assert.ok(directed.actions.every((a) => directed.notes.some((n) => n.id === a.noteId && n.source === 'manual')));
  assert.ok(directed.actions.filter((a) => base.groups.guests.includes(a.actorId)).every((a) => a.lookAtActorId !== 'banquo_ghost'));
});

test('both ghost appearances and disappearances survive direct seek, backwards seek and retiming', () => {
  const scene = stageMacbeth(macbethScene()); const schedule = compileSchedule(scene, duration);
  assert.deepEqual(schedule.warnings, []);
  const boundaries = ['mb_ghost_appears', 'mb_ghost_disappears', 'mb_ghost_returns', 'mb_ghost_leaves'];
  for (const [i, id] of boundaries.entries()) {
    const t = schedule.segById.get(id).start;
    const before = evaluateSceneAt(schedule, scene, t - .001).actors.banquo_ghost.visible;
    const after = evaluateSceneAt(schedule, scene, t).actors.banquo_ghost.visible;
    assert.equal(before, i % 2 !== 0); assert.equal(after, !before);
    evaluateSceneAt(schedule, scene, schedule.duration);
    assert.deepEqual(evaluateSceneAt(schedule, scene, t), evaluateSceneAt(compileSchedule(scene, duration), scene, t));
  }
  const event = scene.actions.find((a) => a.id === boundaries[0]);
  const old = schedule.segById.get(event.id).start;
  event.anchor.offsetMs += 2000;
  assert.equal(compileSchedule(scene, duration).segById.get(event.id).start, old + 2);
  assert.equal(evaluateSceneAt(compileSchedule(scene, duration), scene, old + 1).actors.banquo_ghost.visible, false);
});

test('Macbeth project round trip retains immutable source, both takes and visibility semantics', () => {
  const base = macbethScene(); const directed = stageMacbeth(base);
  const p = createProject({ title: 'Macbeth', template: 'macbeth', kind: 'example', text: MACBETH_SOURCE, scene: base });
  const takes = ensureTakes(p, base);
  const b = makeTake(takes.list, { name: 'Inszenierung', from: takes.list[0] });
  b.operations = diffScenes(base, directed); takes.list.push(b); takes.activeId = b.id;
  const restored = importProject(JSON.parse(JSON.stringify(exportProject(p, base))), duration);
  assert.equal(restored.ok, true); assert.deepEqual(restored.warnings, []);
  assert.equal(restored.project.template, 'macbeth');
  assert.equal(restored.project.script.revisions[0].text, MACBETH_SOURCE);
  const effective = applyOverlay(restored.scene, restored.project.takes.list[1].operations).scene;
  const checked = validateScene(serialize(effective), duration);
  assert.equal(checked.ok, true); assert.deepEqual(checked.warnings, []);
  assert.deepEqual(checked.scene.actions, directed.actions);
  assert.equal(checked.scene.actors.find((a) => a.id === 'banquo_ghost').visible, false);
});

test('visibility rejects malformed external actions and does not replace the animation body', () => {
  const scene = macbethScene();
  const result = validateDirection({ actions: [{ id: 'bad', actorId: 'macbeth', type: 'visibility', visible: 'yes', start: 0 }] }, { scene, clipDuration: duration });
  assert.equal(result.ok, false);
  scene.actions = [{ id: 'walk', actorId: 'macbeth', type: 'walk', to: [0, 0, 5], start: 0 },
    { id: 'hide', actorId: 'macbeth', type: 'visibility', visible: false, start: 1 }];
  const state = evaluateSceneAt(compileSchedule(scene, duration), scene, 1.1).actors.macbeth;
  assert.equal(state.visible, false); assert.ok(state.walking);
});

test('scheduled presence remains independent of a frozen body', () => {
  const scene = macbethScene();
  scene.actions = [{ id: 'hide', actorId: 'macbeth', type: 'visibility', visible: false, start: 2 }];
  scene.rules = [{ id: 'frozen', trigger: { lineId: scene.dialogue[0].id, edge: 'start' }, targetActorId: 'macbeth',
    reaction: { type: 'freeze', durationMs: 10000 }, source: 'manual' }];
  const schedule = compileSchedule(scene, duration);
  assert.deepEqual(schedule.warnings, []);
  const state = evaluateSceneAt(schedule, scene, 3).actors.macbeth;
  assert.equal(state.visible, false); assert.ok(state.frozenBy);
});
