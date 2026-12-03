// Desktop ↔ phone viewfinder protocol. Pure data: message validation, compact
// SDP codes for manual pairing, clock-offset estimation. No DOM, unit-tested.
export const LINK_VERSION = 1;
const ID = /^[A-Za-z0-9_-]{4,64}$/;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(isNum);
const MAX_SCENE_BYTES = 2_000_000;

/** type → checker for the payload (extra fields are dropped by `clean`). */
const SCHEMA = {
  hello: (m) => typeof m.role === 'string' && ['desktop', 'phone'].includes(m.role),
  ping: (m) => isNum(m.t0),
  pong: (m) => isNum(m.t0) && isNum(m.t1),
  scene: (m) => typeof m.revision === 'string' && typeof m.sceneJson === 'string' && m.sceneJson.length <= MAX_SCENE_BYTES,
  time: (m) => isNum(m.t) && m.t >= 0 && typeof m.playing === 'boolean' && isNum(m.at),
  control: (m) => ['play', 'pause', 'seek'].includes(m.action) && (m.action !== 'seek' || (isNum(m.t) && m.t >= 0)),
  pose: (m) => typeof m.revision === 'string' && m.revision.length <= 200
    && vec(m.position, 3) && m.position.every((v) => Math.abs(v) <= 10000)
    && vec(m.quaternion, 4) && Math.hypot(...m.quaternion) > 0.000001 && Math.hypot(...m.quaternion) <= 2
    && isNum(m.focalLengthMm) && m.focalLengthMm >= 8 && m.focalLengthMm <= 300
    && isNum(m.sensorWidthMm) && m.sensorWidthMm >= 1 && m.sensorWidthMm <= 100
    && isNum(m.sensorHeightMm) && m.sensorHeightMm >= 1 && m.sensorHeightMm <= 100,
  drop: (m) => typeof m.dropId === 'string' && ID.test(m.dropId) && typeof m.revision === 'string' && m.setup && vec(m.setup.position, 3) && vec(m.setup.quaternion, 4)
    && isNum(m.setup.focalLengthMm) && m.setup.focalLengthMm >= 8 && m.setup.focalLengthMm <= 300
    && isNum(m.setup.sensorWidthMm) && isNum(m.setup.sensorHeightMm) && isNum(m.setup.sceneTime),
  ack: (m) => typeof m.dropId === 'string' && typeof m.ok === 'boolean',
  boardRequest: (m) => typeof m.requestId === 'string' && ID.test(m.requestId)
    && ['reserve', 'release', 'edit'].includes(m.action) && typeof m.context === 'string' && m.context.length <= 200
    && typeof m.resource === 'string' && /^(actor:[A-Za-z0-9_-]{1,64}|locations|set)$/.test(m.resource)
    && (m.action !== 'edit' || (typeof m.signature === 'string' && m.signature.length <= MAX_SCENE_BYTES
      && m.command && typeof m.command === 'object' && JSON.stringify(m.command).length <= 16000
      && Array.isArray(m.reviewedHealth) && m.reviewedHealth.length <= 200 && m.reviewedHealth.every((f) => typeof f === 'string' && f.length <= 4000))),
  boardReply: (m) => typeof m.requestId === 'string' && ID.test(m.requestId) && typeof m.ok === 'boolean',
  boardState: (m) => typeof m.context === 'string' && m.context.length <= 200 && typeof m.you === 'string' && ID.test(m.you)
    && typeof m.sceneJson === 'string' && m.sceneJson.length <= MAX_SCENE_BYTES
    && Array.isArray(m.locks) && m.locks.length <= 20 && m.locks.every((l) => l && typeof l.resource === 'string' && l.resource.length <= 80
      && typeof l.owner === 'string' && l.owner.length <= 64 && typeof l.name === 'string' && l.name.length <= 80 && isNum(l.expires)),
  bye: () => true,
};
export const MESSAGE_TYPES = Object.keys(SCHEMA);

export function makeMessage(session, type, payload = {}) { return { v: LINK_VERSION, session, type, ...payload }; }

/** Parses and validates an incoming message. Returns { ok, msg } or { ok: false, error }. */
export function parseMessage(raw, session) {
  let m;
  try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { ok: false, error: 'not JSON' }; }
  if (!m || typeof m !== 'object') return { ok: false, error: 'not an object' };
  if (m.v !== LINK_VERSION) return { ok: false, error: `protocol version ${m.v} not supported` };
  if (m.session !== session) return { ok: false, error: 'session mismatch (stale or foreign pairing)' };
  const check = SCHEMA[m.type];
  if (!check) return { ok: false, error: `unknown type ${m.type}` };
  if (!check(m)) return { ok: false, error: `invalid ${m.type} message` };
  return { ok: true, msg: m };
}

/** Clock offset (remote − local, ms) from ping/pong samples, using the lowest-RTT half. */
export function estimateOffset(samples) {
  if (!samples.length) return { offset: 0, rtt: Infinity };
  const s = samples.map(({ t0, t1, t2 }) => ({ rtt: t2 - t0, offset: t1 - (t0 + t2) / 2 })).sort((a, b) => a.rtt - b.rtt);
  const best = s.slice(0, Math.max(1, Math.ceil(s.length / 2)));
  return { offset: best.reduce((a, b) => a + b.offset, 0) / best.length, rtt: best[0].rtt };
}

/** Remote playback state → local scene time at local clock `now`. */
export function sceneTimeAt(state, now, offset) {
  if (!state) return 0;
  return state.playing ? state.t + Math.max(0, (now + offset - state.at) / 1000) : state.t;
}

// ---- compact pairing codes -------------------------------------------------------
const B64 = { enc: (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))) };
/** Keeps only the SDP lines a data channel needs (no audio/video, no extmap etc.). */
export function minifySdp(sdp) {
  const keep = /^(v=|o=|s=|t=|a=group|a=msid-semantic|m=application|c=|a=ice-ufrag|a=ice-pwd|a=ice-options|a=fingerprint|a=setup|a=mid|a=sctp-port|a=max-message-size|a=candidate)/;
  return sdp.split(/\r?\n/).filter((l) => keep.test(l)).join('\r\n') + '\r\n';
}
export function encodePairing({ kind, session, sdp }) { return `${kind === 'offer' ? 'O' : 'A'}1.${session}.${B64.enc(minifySdp(sdp))}`; }
export function decodePairing(code) {
  const m = /^([OA])1\.([A-Za-z0-9_-]{4,64})\.([A-Za-z0-9_-]+)$/.exec(String(code || '').trim());
  if (!m) return null;
  try { return { kind: m[1] === 'O' ? 'offer' : 'answer', session: m[2], sdp: B64.dec(m[3]) }; } catch { return null; }
}
export function newSessionId() {
  const b = new Uint8Array(9); crypto.getRandomValues(b);
  return Array.from(b, (x) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[x & 63]).join('');
}
