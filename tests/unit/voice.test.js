import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, estimateWords, timingFor, progressAt, wordTime, findPhrase, textHash, audioKey } from '../../js/core/voice.js';

test('tokenize keeps source offsets, punctuation and repeated words distinct', () => {
  const t = tokenize('„Wir müssen handeln“ — jetzt, jetzt!');
  assert.deepEqual(t.map((x) => x.word), ['Wir', 'müssen', 'handeln', '—', 'jetzt', 'jetzt']);
  assert.equal(t[0].text, '„Wir');
  assert.equal(t[5].start, 'Wir müssen handeln“ — jetzt, '.length + 1);
  assert.notEqual(t[4].start, t[5].start);
});

test('estimated timing is monotonic, covers the duration and pauses at punctuation', () => {
  const w = estimateWords('Gentlemen. Sit. Name tags are prepped.', 4);
  assert.equal(w.length, 6);
  for (let k = 1; k < w.length; k++) assert.ok(w[k].start >= w[k - 1].end - 1e-9);
  assert.ok(w.at(-1).end <= 4 + 1e-9);
  assert.ok(w[1].start - w[0].end > 0); // pause after "Gentlemen."
});

test('alignment is used only for the exact text, else estimated', () => {
  const text = 'Wir müssen handeln';
  const al = { textHash: textHash(text), quality: 'word', source: 'whisper', words: [{ start: 0, end: 0.2 }, { start: 0.22, end: 0.69 }, { start: 0.7, end: 1.3 }] };
  assert.equal(timingFor(text, 2, al).quality, 'word');
  assert.equal(timingFor(`${text}!`, 2, al).quality, 'estimated');
  assert.equal(timingFor(text, 2, { ...al, words: al.words.slice(0, 2) }).quality, 'estimated');
  assert.equal(timingFor('', 2, null).quality, 'unavailable');
});

test('progress forwards and backwards is a pure function of the offset', () => {
  const tm = timingFor('one two three', 3, null);
  const p1 = progressAt(tm, tm.words[1].start + 0.01);
  assert.deepEqual([p1.spoken, p1.current], [1, 1]);
  assert.deepEqual(progressAt(tm, 10).spoken, 3);
  assert.deepEqual(progressAt(tm, 0.0).spoken, 0);
  assert.deepEqual(progressAt(tm, tm.words[1].start + 0.01), p1);
});

test('word references and phrase lookup', () => {
  const line = { id: 'l1', text: 'We must act. We must act now.', start: 10, duration: 3 };
  assert.equal(findPhrase(line.text, 'act now'), 5);
  assert.equal(findPhrase(line.text, 'we must', 1), 3);
  assert.equal(findPhrase(line.text, 'missing'), -1);
  const r = wordTime(line, 5, null);
  assert.equal(r.quality, 'estimated');
  assert.ok(r.time > 10 && r.time < 13);
  assert.match(wordTime(line, 99, null).error, /not in line/);
  assert.notEqual(audioKey({ text: 'a', provider: 'openai', model: 'm', voice: 'v', lang: 'de' }), audioKey({ text: 'a', provider: 'openai', model: 'm', voice: 'w', lang: 'de' }));
});

import { scene90 } from '../../js/core/scene90.js';
import { compileSchedule } from '../../js/core/schedule.js';
import { runChecks } from '../../js/core/checks.js';

const cd = (n) => (n ? 1.5 : undefined);
const sched = (s) => compileSchedule(s, cd, {});

test('H: a dialogue cue on a word lands inside the line and is marked approximate without alignment; Table Slam untouched', () => {
  const s = scene90();
  const base = sched(s);
  const slam = base.events.find((e) => e.name === 'lackner.table_slam.impact').time;
  s.actions.push({ id: 'falk_look_word', actorId: 'falk', clip: 'Idle_Loop', anchor: { lineId: 'l04', word: 4 } });
  const sc = sched(s);
  const l04 = sc.lines.find((l) => l.id === 'l04');
  const seg = sc.segById.get('falk_look_word');
  assert.ok(seg.start > l04.start && seg.start < l04.end, `${seg.start} in ${l04.start}..${l04.end}`);
  assert.equal(sc.events.find((e) => e.name === 'lackner.table_slam.impact').time, slam);
  s.dialogue.find((l) => l.id === 'l04').text = 'I know.';
  const r = runChecks({ scene: s, schedule: sched(s), clipDuration: cd, full: false });
  assert.ok(r.findings.some((f) => f.checkId === 'dialogue.voices' && /word missing/.test(f.title)));
});

test('dialogue health: generated-mode findings for missing/outdated/duration conflicts; not checked without runtime', () => {
  const s = scene90(); const schedule = sched(s);
  const none = runChecks({ scene: s, schedule, clipDuration: cd, full: false });
  assert.notEqual(none.checks.find((c) => c.id === 'dialogue.voices').status, 'error');
  const voice = { mode: 'generated', browserVoices: [], status: (l) => (l.id === 'l01' ? 'ready' : l.id === 'l02' ? 'outdated' : 'none'), clip: (l) => (l.id === 'l01' ? { duration: l.duration + 2, alignment: null } : null) };
  const r = runChecks({ scene: s, schedule, clipDuration: cd, full: false, voice });
  const titles = r.findings.filter((f) => f.checkId === 'dialogue.voices').map((f) => f.title);
  for (const t of ['Generated audio missing', 'Generated audio outdated', 'Audio longer than the dialogue slot', 'Word timing estimated']) assert.ok(titles.includes(t), t);
});

import { validateScene } from '../../js/core/validate.js';
import { serialize } from '../../js/core/scene.js';

test('voice casting, alignments and word-triggered rules survive save & reload', () => {
  const s = scene90();
  s.alignments = { l04: { textHash: 'x', words: [] } };
  s.rules.push({ id: 'word_rule', trigger: { lineId: 'l04', word: 2 }, targetActorId: 'falk', reaction: { type: 'freeze' } });
  const r = validateScene(JSON.parse(JSON.stringify(serialize(s))), cd);
  assert.ok(r.ok, r.errors?.join(';'));
  assert.deepEqual(r.scene.voices, s.voices);
  assert.deepEqual(r.scene.alignments, s.alignments);
  assert.deepEqual(r.scene.rules.find((x) => x.id === 'word_rule').trigger, { lineId: 'l04', word: 2 });
});

test('a word-triggered group reaction excludes the speaker', () => {
  const s = scene90();
  const speaker = s.dialogue.find((l) => l.id === 'l04').speaker;
  s.rules.push({ id: 'word_all', trigger: { lineId: 'l04', word: 2 }, targetGroup: 'all', reaction: { type: 'playAnimation', animation: 'Idle_Loop', durationMs: 500 } });
  const sc = sched(s);
  const segs = sc.segments.filter((g) => g.ruleId === 'word_all' || g.id?.startsWith?.('word_all'));
  assert.ok(segs.length > 1, `segments ${segs.length}`);
  assert.ok(!segs.some((g) => g.actorId === speaker));
});
