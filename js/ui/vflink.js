// Desktop side of the phone viewfinder: pairing dialog, scene/time sync and
// validated "Drop Camera" setups. The desktop stays the authoritative editor.
import * as THREE from 'three';
import { h, fill } from './dom.js';
import { ViewfinderLink } from '../net/peer.js';
import { loadQrEncoder, loadQrDecoder } from '../net/vendor.js';
import { serialize } from '../core/scene.js';
import { sceneRevision } from '../core/validate.js';
import { MAX_CAMERAS, makeCamera, nextCameraId, nextSetupId, sanitizeCamera } from '../core/camera.js';
import { initLiveViewfinder } from './vflive.js';

const $ = (id) => document.getElementById(id);
const STATE_LABEL = { idle: 'Not connected', pairing: 'Pairing', connecting: 'Connecting', connected: 'Connected', lost: 'Connection lost', reconnecting: 'Reconnecting', failed: 'Failed' };

export async function qrSvg(text) {
  const qrcode = await loadQrEncoder();
  const q = qrcode(0, 'L'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
}
export const phoneUrl = (code = '') => `${location.origin}${location.pathname}?viewfinder=phone${code ? `#${code}` : ''}`;
export const revisionOf = (scene) => `${scene.meta?.demo || 'scene'}@${sceneRevision(scene)}`;

export function initViewfinderLink(app) {
  const link = new ViewfinderLink({ role: 'desktop' });
  const dlg = $('vf-link');
  let detail = ''; let offerCode = ''; let scanStop = null; let setupOpen = true; let renderToken = 0;
  let sceneGeneration = 0; let sentRevision = '';
  app.vfLink = link;
  const live = initLiveViewfinder(app, { link, revision: () => sentRevision, connect: () => open(true) });

  const sendScene = () => {
    live.reset();
    // Two Takes can have the same numeric revision. Bind poses/drops to this
    // exact transmitted snapshot, including after undo or a project switch.
    sentRevision = `${revisionOf(app.scene)}:${++sceneGeneration}`;
    return link.send('scene', { revision: sentRevision, sceneJson: JSON.stringify(serialize(app.scene)) });
  };
  const sendTime = () => link.send('time', { t: app.time, playing: app.playing, at: Date.now() });
  link.addEventListener('state', (e) => {
    detail = e.detail.detail;
    if (e.detail.state === 'connected') { sendScene(); sendTime(); app.toast('Viewfinder connected.'); }
    render();
    $('btn-vf-link')?.setAttribute('data-state', e.detail.state);
  });
  link.addEventListener('reject', (e) => console.warn('viewfinder message rejected:', e.detail));
  link.addEventListener('message', (e) => onMessage(e.detail));
  app.on('play', sendTime); app.on('seek', sendTime);
  app.on('scene', () => { if (link.state === 'connected') sendScene(); });
  setInterval(() => { if (link.state === 'connected') sendTime(); }, 2000);

  function onMessage(m) {
    if (m.type === 'pose') return live.receive(m);
    if (m.type === 'control') { if (m.action === 'play') app.play(); if (m.action === 'pause') app.pause(); if (m.action === 'seek') app.seek(m.t); return; }
    if (m.type === 'drop') return link.send('ack', saveDrop(m));
  }
  /** Validates a dropped setup and stores it. The same dropId never creates a second camera. */
  function saveDrop(m) {
    const cams = app.scene.cameras || [];
    const dup = cams.find((c) => c.dropId === m.dropId);
    if (dup) return { dropId: m.dropId, ok: true, setupId: dup.setupId, cameraId: dup.id, duplicate: true };
    if (link.state !== 'connected' || !sentRevision || m.revision !== sentRevision) return { dropId: m.dropId, ok: false, error: 'The scene changed on the desktop. The phone has been updated — drop the camera again.' };
    if (cams.length >= MAX_CAMERAS) return { dropId: m.dropId, ok: false, error: `This scene already has ${MAX_CAMERAS} saved cameras. Remove one in Camera Studio.` };
    const eu = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().fromArray(m.setup.quaternion).normalize(), 'YXZ');
    const prefix = app.scene.meta?.demo === 'scene90' ? '90' : '';
    const setupId = nextSetupId(cams, prefix);
    const id = nextCameraId(cams);
    const name = String(m.setup.name || '').trim().slice(0, 40) || `${setupId} — Viewfinder ${m.setup.focalLengthMm} mm`;
    const cam = sanitizeCamera({ ...makeCamera({ id, name, position: m.setup.position, rotation: [eu.x, eu.y, eu.z], focalLengthMm: m.setup.focalLengthMm,
      sensorWidthMm: m.setup.sensorWidthMm, sensorHeightMm: m.setup.sensorHeightMm }), setupId, dropId: m.dropId, source: 'viewfinder', trackingMode: m.setup.trackingMode,
      sceneTime: m.setup.sceneTime, note: `Dropped from the phone viewfinder at t ${m.setup.sceneTime.toFixed(2)} s (${m.setup.trackingMode || 'gyro'}).` });
    if (!cam) return { dropId: m.dropId, ok: false, error: 'Invalid camera data.' };
    app.edit((s) => { s.cameras ||= []; s.cameras.push(cam); });
    app.studio.selectCamera(id);
    app.toast(`Camera ${setupId} saved from the phone.`);
    return { dropId: m.dropId, ok: true, setupId, cameraId: id };
  }

  async function startPairing() {
    link.useStun = $('vf-link-stun')?.checked !== false;
    setupOpen = false; offerCode = ''; render();
    try { offerCode = await link.createOffer(); } catch (err) { detail = err.message; }
    render();
  }
  async function copyAppLink() {
    try { await navigator.clipboard.writeText(phoneUrl()); app.toast('App link copied. Open it in Safari on the iPhone.'); }
    catch { const input = $('vf-install-url'); input?.focus(); input?.select(); app.toast('Copy the selected link and open it in Safari on the iPhone.'); }
  }
  async function renderQr(id, value, token) {
    try {
      const svg = await qrSvg(value);
      const target = $(id); if (token === renderToken && !dlg.hidden && target) target.innerHTML = svg;
    } catch {
      const target = $(id); if (token === renderToken && !dlg.hidden && target) target.textContent = 'QR unavailable. Copy the link instead.';
    }
  }
  async function useAnswer(code) {
    try { await link.acceptAnswer(code); } catch (err) { detail = err.message; render(); }
  }
  async function scanAnswer() {
    if (scanStop) { scanStop(); return; }
    const jsQR = await loadQrDecoder();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: true }); } catch (err) { detail = `Webcam unavailable (${err.message}). Paste the answer code instead.`; return render(); }
    const video = h('video', { playsinline: true, muted: true, autoplay: true, class: 'vf-link-video' }); video.srcObject = stream;
    $('vf-link-scan').replaceChildren(video);
    const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
    let alive = true;
    scanStop = () => { alive = false; stream.getTracks().forEach((t) => t.stop()); scanStop = null; $('vf-link-scan')?.replaceChildren(); };
    const tick = () => {
      if (!alive) return;
      if (video.videoWidth) {
        c.width = video.videoWidth; c.height = video.videoHeight; ctx.drawImage(video, 0, 0);
        const r = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (r?.data?.startsWith('A1.')) { scanStop(); return useAnswer(r.data); }
      }
      requestAnimationFrame(tick);
    };
    tick();
  }

  async function render() {
    if (dlg.hidden) return;
    const token = ++renderToken;
    const st = link.state; const connected = st === 'connected';
    const url = offerCode && phoneUrl(offerCode);
    fill($('vf-link-body'),
      h('p', { class: `vf-link-state st-${st}`, id: 'vf-link-state', role: 'status' }, STATE_LABEL[st] || st, detail ? h('span', { class: 'muted' }, ` — ${detail}`) : null,
        connected ? h('span', { class: 'muted mono' }, ` · RTT ${Math.round(link.rtt)} ms`) : null),
      !connected ? [
        h('details', { id: 'vf-install', class: 'vf-install', open: setupOpen, ontoggle: (e) => {
          if (!e.currentTarget.isConnected) return;
          setupOpen = e.currentTarget.open;
          if (setupOpen) renderQr('vf-install-qr', phoneUrl(), renderToken);
        } },
          h('summary', {}, '1. First time on this iPhone?', h('span', {}, 'Add Viewfinder to the Home Screen — once, for more camera space.')),
          h('div', { class: 'vf-install-grid' },
            h('div', { class: 'vf-install-code' }, h('div', { id: 'vf-install-qr', class: 'vf-link-qr', 'aria-label': 'Permanent iPhone app QR code' }),
              h('p', { class: 'fineprint' }, 'App setup link')),
            h('div', {},
              h('ol', { class: 'vf-install-steps' },
                h('li', {}, 'On your iPhone, scan this QR with Camera and open the page in Safari.'),
                h('li', {}, 'Tap Share → Add to Home Screen.'),
                h('li', {}, 'Open the new Viewfinder icon, then continue with step 2 here.')),
              h('input', { id: 'vf-install-url', type: 'text', readonly: true, value: phoneUrl(), 'aria-label': 'Permanent iPhone app link', onfocus: (e) => e.target.select() }),
              h('button', { type: 'button', id: 'vf-copy-app-link', onclick: copyAppLink }, 'Copy app link')))),
        h('h3', { class: 'vf-link-phase' }, '2. Connect to this desktop'),
        h('p', { class: 'vf-link-intro' }, 'Already installed? Start here. Keep the iPhone and this computer on the same Wi-Fi.'),
        h('button', { type: 'button', class: 'accent', id: 'vf-link-new', onclick: startPairing }, offerCode ? 'New code' : 'Create pairing code'),
        h('ol', { class: 'vf-link-steps' },
          h('li', {}, 'In the iPhone Viewfinder app, tap Scan desktop QR and scan the connection code below, or paste its link into the app.'),
          h('li', {}, 'On the phone, tap Copy answer. Paste it into Answer code here, or scan the phone’s answer with this computer’s webcam.'),
          h('li', {}, 'Connected on both screens means you are ready to frame.')),
        offerCode ? h('div', { class: 'vf-link-offer' }, h('div', { id: 'vf-link-qr', class: 'vf-link-qr', 'aria-label': 'Pairing QR code' }),
          h('div', {}, h('input', { id: 'vf-link-offer', type: 'text', readonly: true, value: url, 'aria-label': 'Viewfinder link with pairing code', onfocus: (e) => e.target.select() }),
            h('button', { type: 'button', onclick: () => navigator.clipboard?.writeText(url).then(() => app.toast('Link copied.')) }, 'Copy link'),
            h('p', { class: 'fineprint' }, `${offerCode.length} characters. The code contains network addresses for this pairing only — no scene data, no API key.`)))
          : h('p', { class: 'muted' }, st === 'pairing' ? 'Collecting network candidates…' : ''),
        h('label', { class: 'field-inline' }, 'Answer code', h('input', { id: 'vf-link-answer', type: 'text', placeholder: 'A1.…', onchange: (e) => useAnswer(e.target.value.trim()) })),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', id: 'vf-link-scanbtn', onclick: scanAnswer }, scanStop ? 'Stop webcam' : 'Scan answer with webcam')),
        h('div', { id: 'vf-link-scan' }),
        h('label', { class: 'field-inline fineprint' }, h('input', { type: 'checkbox', id: 'vf-link-stun', checked: link.useStun }), `Use public STUN server (${'stun.l.google.com'}) to find a route; off = local network only.`),
      ] : h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'danger', id: 'vf-link-disconnect', onclick: () => link.close() }, 'Disconnect')));
    await Promise.all([
      url ? renderQr('vf-link-qr', url, token) : null,
      !connected && setupOpen ? renderQr('vf-install-qr', phoneUrl(), token) : null,
    ]);
  }
  const open = (on) => { dlg.hidden = !on; if (on) render(); else scanStop?.(); };
  $('btn-vf-link').onclick = () => open(dlg.hidden);
  $('vf-link-close').onclick = () => open(false);
  return { link, open, saveDrop, render, live };
}
