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
