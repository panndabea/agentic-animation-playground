// A Home Screen launch is permanent; offers pasted/scanned into it are temporary.
// Parse only pairing data. Never navigate to scanned URLs or persist a session.
import { decodePairing } from './link.js';

export function viewfinderOfferCode(input) {
  if (typeof input !== 'string' || input.length > 64000) return null;
  let code = input.trim();
  if (!code.startsWith('O1.')) {
    try {
      const url = new URL(code);
      if (!['https:', 'http:'].includes(url.protocol) || url.searchParams.get('viewfinder') !== 'phone' || url.searchParams.get('board') === 'companion') return null;
      code = decodeURIComponent(url.hash.slice(1));
    } catch { return null; }
  }
  return decodePairing(code)?.kind === 'offer' ? code : null;
}
