import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePairing } from '../../js/core/link.js';
import { viewfinderOfferCode } from '../../js/core/viewfinder-entry.js';

const offer = encodePairing({ kind: 'offer', session: 'session_test', sdp: 'v=0\r\ns=-\r\nt=0 0\r\n' });
const link = `https://example.test/agentic-animation-playground/?viewfinder=phone#${offer}`;

test('phone entry accepts a copied viewfinder link or raw offer without navigating', () => {
  assert.equal(viewfinderOfferCode(link), offer);
  assert.equal(viewfinderOfferCode(`  ${offer}\n`), offer);
  assert.equal(viewfinderOfferCode(link.replace(offer, encodeURIComponent(offer))), offer);
});

test('phone entry rejects answers, board links, unsafe URLs and malformed input', () => {
  for (const input of [null, {}, '', 'O1.bad', offer.replace(/^O/, 'A'), link.replace('viewfinder=phone', 'board=companion'),
    link.replace('viewfinder=phone', 'viewfinder=phone&board=companion'), link.replace('https:', 'javascript:'),
    'https://example.test/?viewfinder=phone#%ZZ', 'x'.repeat(64001)]) {
    assert.equal(viewfinderOfferCode(input), null, String(input).slice(0, 60));
  }
});
