import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createProject, addRevision, currentRevision, saveProject, loadProject, listProjects, exportProject, importProject, diffBreakdowns } from '../../js/core/project.js';
import { assemble } from '../../js/core/assemble.js';
import { validateBreakdown } from '../../js/core/breakdown.js';
import { BREAKDOWN90_RAW } from '../../js/core/breakdown90.js';
import { SCRIPT90 } from '../../js/core/script90.js';
import { blankScene, serialize } from '../../js/core/scene.js';
import { validateScene } from '../../js/core/validate.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { parseScreenplay } from '../../js/core/screenplay.js';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
beforeEach(() => mem.clear());
const dur = () => 2;

test('revisions never overwrite the original and mark the breakdown outdated', () => {
  const p = createProject({ title: 'S90', kind: 'example', text: SCRIPT90, template: 'scene90' });
  p.breakdown = { revisionId: 'r1' };
  assert.equal(addRevision(p, SCRIPT90), null);
  const r2 = addRevision(p, SCRIPT90.replace('SEVEN officials', 'EIGHT officials'), 'edit');
  assert.equal(r2.id, 'r2'); assert.equal(p.script.revisions[0].text, SCRIPT90);
  assert.equal(currentRevision(p).id, 'r2'); assert.equal(p.breakdown.outdated, true);
});

test('projects persist per id; export contains no credentials and round-trips', () => {
  localStorage.setItem('aap.nebius.key', 'sk-test-SHOULD-NOT-LEAK');
  const p = createProject({ title: 'Blank', scene: blankScene() });
  saveProject(p);
  assert.equal(listProjects()[0].id, p.id);
  assert.equal(loadProject(p.id).title, 'Blank');
  const json = JSON.stringify(exportProject(p, blankScene()));
  assert.ok(!json.includes('sk-test'));
  const back = importProject(JSON.parse(json), dur);
  assert.ok(back.ok, back.errors?.join());
  assert.equal(back.scene.actors.length, 0);
  assert.notEqual(back.project.id, p.id);
});

test('Scene 90 assembly uses the template, keeps the group grouped and flags the missing remote', () => {
  const p = createProject({ title: 'S90', kind: 'example', text: SCRIPT90, template: 'scene90' });
  const { breakdown } = validateBreakdown(BREAKDOWN90_RAW, { text: SCRIPT90, revisionId: 'r1' });
  const r = assemble({ project: p, breakdown, mappings: {}, baseScene: blankScene() });
  assert.equal(r.scene.actors.length, 10);
  assert.ok(r.scene.actions.some((a) => a.id === 'lackner_table_slam'));
  const g = r.report.find((x) => x.id === 'officials');
  assert.equal(g.status, 'template-group');
  assert.ok(!r.scene.actors.some((a) => /official \d/i.test(a.name)));
  assert.equal(r.report.find((x) => x.id === 'remote').status, 'placeholder');
  assert.deepEqual(r.links.laser_pointer, ['prop:laser_pointer']);
  assert.ok(r.scene.setPieces.some((s) => s.kind === 'placeholder' && s.sourceId === 'remote'));
  assert.ok(validateScene(serialize(r.scene), dur).ok);
});

test('generic assembly is additive: manual actors stay, dialogue comes verbatim from the script', () => {
  const p = createProject({ title: 'Other', kind: 'import', text: SCRIPT90 });
  const { breakdown } = validateBreakdown(BREAKDOWN90_RAW, { text: SCRIPT90, revisionId: 'r1' });
  const base = blankScene();
  base.actors.push({ id: 'falk', name: 'Falk', personality: '', emotion: 'neutral', character: 'm', currentAnimation: 'Idle_Loop', speed: 1, loop: true, position: [3, 0, 3], rotation: [0, 0, 0] });
  const r = assemble({ project: p, breakdown, mappings: {}, baseScene: base, parsedScene: parseScreenplay(SCRIPT90).scenes[0] });
  assert.deepEqual(r.scene.actors.find((a) => a.id === 'falk').position, [3, 0, 3]);
  assert.equal(r.report.find((x) => x.id === 'falk').status, 'linked');
  assert.equal(r.report.find((x) => x.id === 'officials').status, 'group-placeholder');
  assert.ok(r.scene.dialogue.length > 10);
  assert.ok(r.scene.dialogue.every((l) => SCRIPT90.slice(l.sourceStart, l.sourceEnd).replace(/\s+/g, ' ') === l.text));
  const res = validateScene(serialize(r.scene), dur);
  assert.ok(res.ok, res.errors?.join());
  assert.ok(compileSchedule(res.scene, dur).lines.length > 10);
});

test('breakdown diff lists added, changed and removed elements', () => {
  const a = { characters: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }] };
  const b = { characters: [{ id: 'x', name: 'X2' }, { id: 'z', name: 'Z' }] };
  assert.deepEqual(diffBreakdowns(a, b).map((d) => `${d.id}:${d.change}`).sort(), ['x:changed', 'y:removed', 'z:added']);
});
