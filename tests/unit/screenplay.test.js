import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScreenplay, locate } from '../../js/core/screenplay.js';
import { SCRIPT90 } from '../../js/core/script90.js';

test('Scene 90 parses into one scene with speakers and exact offsets', () => {
  const { scenes } = parseScreenplay(SCRIPT90);
  assert.equal(scenes.length, 1);
  assert.equal(scenes[0].heading, 'INT. TECHNICAL REHEARSAL ROOM - DAY');
  const speakers = new Set(scenes[0].elements.filter((e) => e.type === 'character').map((e) => e.speaker));
  for (const s of ['LACKNER', 'FALK', 'BIERPRIEGL', 'ROTHIER']) assert.ok(speakers.has(s), s);
  for (const e of scenes[0].elements) assert.equal(SCRIPT90.slice(e.start, e.end).replace(/\s+/g, ' '), e.text);
  const slam = scenes[0].elements.find((e) => /palm on the table/.test(e.text));
  assert.equal(slam.type, 'action');
});

test('locate tolerates whitespace and quote differences, returns null when absent', () => {
  const r = locate(SCRIPT90, "Welcome to the equipment rehearsal. Please check the labels beside your seats.");
  assert.ok(r);
  assert.match(SCRIPT90.slice(r[0], r[1]), /^Welcome[\s\S]*seats\.$/);
  assert.equal(locate(SCRIPT90, 'A dragon enters the room.'), null);
});
