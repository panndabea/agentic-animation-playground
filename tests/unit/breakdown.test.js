import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBreakdown, assetFindings } from '../../js/core/breakdown.js';
import { BREAKDOWN90_RAW } from '../../js/core/breakdown90.js';
import { SCRIPT90 } from '../../js/core/script90.js';

test('prepared Scene 90 breakdown validates and every excerpt is found verbatim', () => {
  const r = validateBreakdown(BREAKDOWN90_RAW, { text: SCRIPT90, revisionId: 'r1', origin: 'curated' });
  assert.ok(r.ok, r.errors.join());
  assert.deepEqual(r.warnings, []);
  const g = r.breakdown.characters.find((c) => c.id === 'officials');
  assert.equal(g.kind, 'group'); assert.equal(g.count, 7);
  const f = r.breakdown.findings.find((x) => x.id === 'cast_count');
  assert.equal(f.type, 'count_ambiguity'); assert.equal(f.evidenceStatus, 'verified');
  for (const ev of f.evidence) assert.ok(SCRIPT90.slice(ev.start, ev.end).length > 5);
});

test('fabricated excerpts are flagged, missing classifications become unresolved, junk is rejected', () => {
  const r = validateBreakdown({ characters: [{ name: 'Dragon', evidence: [{ excerpt: 'A dragon bursts through the window' }] }] }, { text: SCRIPT90, revisionId: 'r1' });
  assert.ok(r.ok);
  const c = r.breakdown.characters[0];
  assert.equal(c.classification, 'unresolved');
  assert.equal(c.evidenceStatus, 'not-found');
  assert.ok(r.warnings.some((w) => /not found/.test(w)));
  assert.equal(validateBreakdown('hello', { text: SCRIPT90 }).ok, false);
  assert.equal(validateBreakdown({ foo: 1 }, { text: SCRIPT90 }).ok, false);
});

test('asset availability is computed locally: remote and name tags have no asset', () => {
  const { breakdown } = validateBreakdown(BREAKDOWN90_RAW, { text: SCRIPT90, revisionId: 'r1' });
  const ids = assetFindings(breakdown).map((f) => f.affected[0]);
  assert.ok(ids.includes('remote'));
  assert.ok(!ids.includes('laser_pointer'));
  assert.ok(!ids.includes('laptop'));
  assert.ok(!ids.includes('chairs'), 'plural names match singular asset keywords');
});
