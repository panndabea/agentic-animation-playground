import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMessage, parseMessage, estimateOffset, sceneTimeAt, encodePairing, decodePairing, minifySdp, newSessionId } from '../../js/core/link.js';

const S = 'sess1234';
test('messages are validated by version, session and schema', () => {
  assert.equal(parseMessage(JSON.stringify(makeMessage(S, 'ping', { t0: 1 })), S).ok, true);
  assert.match(parseMessage(makeMessage('other123', 'ping', { t0: 1 }), S).error, /session/);
  assert.equal(parseMessage({ v: 2, session: S, type: 'ping', t0: 1 }, S).ok, false);
  assert.equal(parseMessage(makeMessage(S, 'evil'), S).ok, false);
  assert.equal(parseMessage('{nope', S).ok, false);
  const setup = { position: [0, 1.6, 3], quaternion: [0, 0, 0, 1], focalLengthMm: 85, sensorWidthMm: 36, sensorHeightMm: 24, sceneTime: 188.2 };
  assert.equal(parseMessage(makeMessage(S, 'drop', { dropId: 'drop_abcd', revision: 'r1', setup }), S).ok, true);
  assert.equal(parseMessage(makeMessage(S, 'drop', { dropId: 'drop_abcd', revision: 'r1', setup: { ...setup, focalLengthMm: 2 } }), S).ok, false);
  assert.equal(parseMessage(makeMessage(S, 'control', { action: 'seek' }), S).ok, false);
});
test('clock offset uses the fastest round trips', () => {
  const r = estimateOffset([{ t0: 0, t1: 1005, t2: 10 }, { t0: 100, t1: 1300, t2: 400 }, { t0: 500, t1: 1502, t2: 504 }]);
  assert.ok(Math.abs(r.offset - 1000) < 2, String(r.offset));
  assert.equal(r.rtt, 4);
  assert.equal(sceneTimeAt({ t: 10, playing: true, at: 2000 }, 1500, 1000), 10.5);
  assert.equal(sceneTimeAt({ t: 10, playing: false, at: 2000 }, 9999, 0), 10);
});
test('live viewfinder poses require a revision, usable lens/sensor and nonzero orientation', () => {
  const pose = { revision: 'scene@1', position: [1, 1.6, -2], quaternion: [0, 0, 0, 1], focalLengthMm: 35, sensorWidthMm: 36, sensorHeightMm: 24 };
  const valid = (payload) => parseMessage(makeMessage(S, 'pose', payload), S).ok;
  assert.equal(valid(pose), true);
  for (const patch of [{ revision: undefined }, { position: [0, Infinity, 0] }, { position: [0, 10001, 0] },
    { quaternion: [0, 0, 0, 0] }, { quaternion: [0, 0, 0, 100] }, { focalLengthMm: 0 }, { focalLengthMm: 301 },
    { sensorWidthMm: 0 }, { sensorHeightMm: -1 }, { sensorHeightMm: 101 }, { sensorWidthMm: NaN }]) {
    assert.equal(valid({ ...pose, ...patch }), false, JSON.stringify(patch));
  }
});
test('board requests require a Take context, bounded command and reviewed findings', () => {
  const edit = { requestId: 'req_abcd', action: 'edit', context: 'project/take_a', resource: 'actor:falk', signature: '{}', command: { kind: 'route' }, reviewedHealth: [] };
  const valid = (payload) => parseMessage(makeMessage(S, 'boardRequest', payload), S).ok;
  assert.equal(valid(edit), true);
  assert.equal(valid({ ...edit, resource: 'set', command: { kind: 'objectPosition', collection: 'preset', id: 'table', position: [1, 0, 0] } }), true);
  assert.equal(valid({ ...edit, reviewedHealth: {} }), false);
  assert.equal(valid({ ...edit, command: { text: 'x'.repeat(16001) } }), false);
  assert.equal(valid({ ...edit, resource: 'cameras' }), false);
  assert.equal(valid({ ...edit, action: 'reserve', command: undefined, signature: undefined, reviewedHealth: undefined }), true);
  assert.equal(parseMessage(makeMessage(S, 'boardState', { context: 'p/t', sceneJson: '{}', locks: [], you: 'device_1' }), S).ok, true);
  assert.equal(parseMessage(makeMessage(S, 'boardState', { context: 'p/t', sceneJson: '{}', locks: [{}], you: 'device_1' }), S).ok, false);
});
test('pairing codes round-trip and drop media lines', () => {
  const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host\r\na=ice-ufrag:abcd\r\na=ice-pwd:xyz\r\na=fingerprint:sha-256 AA:BB\r\na=setup:actpass\r\na=mid:0\r\na=sctp-port:5000\r\na=extmap:1 foo\r\n';
  const id = newSessionId();
  const code = encodePairing({ kind: 'offer', session: id, sdp });
  const back = decodePairing(code);
  assert.equal(back.kind, 'offer'); assert.equal(back.session, id);
  assert.equal(back.sdp, minifySdp(sdp));
  assert.ok(!back.sdp.includes('extmap'));
  assert.equal(decodePairing('garbage'), null);
});
