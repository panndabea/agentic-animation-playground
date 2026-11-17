// WebRTC data channel with manual (copy/QR) offer/answer signalling. Non-trickle:
// a code is produced only after ICE gathering finished, so one code per direction.
// States: idle → pairing → connecting → connected (only after a validated pong) → lost/failed.
import { makeMessage, parseMessage, encodePairing, decodePairing, newSessionId, estimateOffset } from '../core/link.js';

export const STUN = 'stun:stun.l.google.com:19302';

export class ViewfinderLink extends EventTarget {
  constructor({ role, useStun = true } = {}) {
    super();
    this.role = role; this.useStun = useStun;
    this.state = 'idle'; this.session = null; this.pc = null; this.dc = null;
    this.samples = []; this.offset = 0; this.rtt = Infinity; this.lastSeen = 0; this.timer = null;
  }
  setState(s, detail = '') { if (this.state === s && !detail) return; this.state = s; this.dispatchEvent(new CustomEvent('state', { detail: { state: s, detail } })); }
  newPc() {
    this.close(false);
    const pc = new RTCPeerConnection({ iceServers: this.useStun ? [{ urls: STUN }] : [] });
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'failed') this.setState('failed', 'No direct route between the devices (firewall/NAT). Both on the same Wi-Fi? Manual JSON transfer still works.');
      if (pc.connectionState === 'disconnected' && this.state === 'connected') this.setState('lost', 'Connection lost — waiting for it to come back.');
      if (pc.connectionState === 'connected' && this.state === 'lost') this.setState('connected');
    };
    this.pc = pc; return pc;
  }
  gathered(pc) {
    return new Promise((res) => {
      if (pc.iceGatheringState === 'complete') return res();
      const t = setTimeout(res, 4000);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }
  bindChannel(dc) {
    this.dc = dc;
    dc.onopen = () => { this.setState('connecting', 'Channel open, checking…'); this.ping(); this.timer = setInterval(() => this.heartbeat(), 1000); };
    dc.onclose = () => { if (this.state !== 'idle') this.setState('lost', 'Data channel closed.'); clearInterval(this.timer); };
    dc.onmessage = (e) => this.receive(e.data);
  }
  /** Desktop: create the offer code. */
  async createOffer() {
    this.session = newSessionId();
    const pc = this.newPc();
    this.bindChannel(pc.createDataChannel('viewfinder', { ordered: true }));
    this.setState('pairing', 'Waiting for the phone’s answer code.');
    await pc.setLocalDescription(await pc.createOffer());
    await this.gathered(pc);
    return encodePairing({ kind: 'offer', session: this.session, sdp: pc.localDescription.sdp });
  }
  /** Phone: accept an offer code, return the answer code. */
  async acceptOffer(code) {
    const p = decodePairing(code);
    if (!p || p.kind !== 'offer') throw new Error('This is not a viewfinder offer code.');
    this.session = p.session;
    const pc = this.newPc();
    pc.ondatachannel = (e) => this.bindChannel(e.channel);
    this.setState('pairing', 'Show this answer to the desktop.');
    await pc.setRemoteDescription({ type: 'offer', sdp: p.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await this.gathered(pc);
    return encodePairing({ kind: 'answer', session: this.session, sdp: pc.localDescription.sdp });
  }
  /** Desktop: complete pairing with the phone's answer code. */
  async acceptAnswer(code) {
    const p = decodePairing(code);
    if (!p || p.kind !== 'answer') throw new Error('This is not a viewfinder answer code.');
    if (p.session !== this.session) throw new Error('This answer belongs to a different (older) pairing. Create a new code.');
    this.setState('connecting', 'Connecting…');
    await this.pc.setRemoteDescription({ type: 'answer', sdp: p.sdp });
  }
  send(type, payload) { if (this.dc?.readyState !== 'open') return false; this.dc.send(JSON.stringify(makeMessage(this.session, type, payload))); return true; }
  ping() { this.send('ping', { t0: Date.now() }); }
  heartbeat() {
    this.ping();
    if (this.state === 'connected' && Date.now() - this.lastSeen > 4000) this.setState('lost', 'No reply for 4 s.');
  }
  receive(raw) {
    const r = parseMessage(raw, this.session);
    if (!r.ok) { this.dispatchEvent(new CustomEvent('reject', { detail: r.error })); return; }
    const m = r.msg; this.lastSeen = Date.now();
    if (m.type === 'ping') { this.send('pong', { t0: m.t0, t1: Date.now() }); return; }
    if (m.type === 'pong') {
      this.samples.push({ t0: m.t0, t1: m.t1, t2: Date.now() }); if (this.samples.length > 12) this.samples.shift();
      ({ offset: this.offset, rtt: this.rtt } = estimateOffset(this.samples));
      if (this.state !== 'connected') this.setState('connected');
      return;
    }
    if (m.type === 'bye') { this.setState('idle', 'The other device disconnected.'); this.close(false); return; }
    this.dispatchEvent(new CustomEvent('message', { detail: m }));
  }
  close(notify = true) {
    if (notify) this.send('bye', {});
    clearInterval(this.timer);
    try { this.dc?.close(); } catch { /* already closed */ }
    try { this.pc?.close(); } catch { /* already closed */ }
    this.dc = null; this.pc = null; this.samples = [];
    if (notify) this.setState('idle', 'Disconnected.');
  }
}
