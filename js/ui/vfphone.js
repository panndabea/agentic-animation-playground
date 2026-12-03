// Phone side of the viewfinder link (?viewfinder=phone#O1.…): answers the desktop's
// offer, mirrors its scene and clock, and sends "Drop Camera" setups that only
// count as saved after the desktop's acknowledgment.
import { h, fill } from './dom.js';
import { ViewfinderLink } from '../net/peer.js';
import { sceneTimeAt } from '../core/link.js';
import { validateScene } from '../core/validate.js';
import { qrSvg } from './vflink.js';
import { loadQrDecoder } from '../net/vendor.js';
import { viewfinderOfferCode } from '../core/viewfinder-entry.js';

const $ = (id) => document.getElementById(id);
const STATE_LABEL = { idle: 'Not connected', pairing: 'Pairing', connecting: 'Connecting', connected: 'Connected', lost: 'Connection lost', failed: 'Failed' };

export function initPhoneLink(app) {
  const link = new ViewfinderLink({ role: 'phone' });
  let remote = null; let revision = null; let pending = null; let answer = ''; let detail = '';
  let pairOpen = true; let dialogWasOpen = false; let answering = false; let offerText = ''; let pairToken = 0; let renderToken = 0;
  let scanStop = null; let scanVideo = null; let scanToken = 0;
  const stateEl = h('span', { id: 'vfp-state', role: 'status' });
  const bar = h('div', { id: 'vfp', class: 'vfp' }, h('button', { type: 'button', id: 'vfp-open-pair', 'aria-haspopup': 'dialog', 'aria-controls': 'vfp-pairing', onclick: () => openPairing(true) }, stateEl));
  const dialog = h('section', { id: 'vfp-pairing', class: 'vfp-pairing', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'vfp-title' });
  const card = h('div', { class: 'vfp-card' }); dialog.append(card);
  const dropBtn = h('button', { type: 'button', class: 'accent vfp-drop', id: 'vfp-drop', disabled: true, onclick: drop }, 'Drop Camera');
  $('vf-phone-actions').append(dropBtn);
  document.body.append(bar, dialog);
  app.phoneLink = link;
  app.on('viewfinderpose', (pose) => {
    // Do not queue old camera samples behind a congested reliable channel.
    if (link.state === 'connected' && revision && link.dc.bufferedAmount < 16384) link.send('pose', { ...pose, revision });
  });

  link.addEventListener('state', (e) => {
    detail = answering && link.state === 'pairing' ? 'Preparing your answer…' : e.detail.detail;
    if (link.state === 'connected') { pairOpen = false; answer = ''; offerText = ''; stopScan(); }
    if (['lost', 'failed'].includes(link.state)) { pairOpen = true; remote = null; app.pause(); }
    if (link.state === 'idle') {
      pairToken++; answering = false; remote = null; revision = null; answer = ''; pairOpen = true;
      clearTimeout(pending?.timer); pending = null; stopScan(); app.pause();
    }
    render();
  });
  link.addEventListener('message', (e) => {
    const m = e.detail;
    if (m.type === 'scene') {
      let data; try { data = JSON.parse(m.sceneJson); } catch { return; }
      const r = validateScene(data, app.clipDuration);
      if (!r.ok) { detail = `Scene from desktop rejected: ${r.errors[0]}`; pairOpen = true; return render(); }
      revision = m.revision; app.loadScene(r.scene); if (!app.viewfinder.open) app.viewfinder.setOpen(true); render();
    }
    if (m.type === 'time') { remote = m; follow(); }
    if (m.type === 'ack' && pending?.dropId === m.dropId) {
      clearTimeout(pending.timer); pending = null;
      app.toast(m.ok ? `Camera ${m.setupId} saved.` : `Not saved: ${m.error}`, !m.ok);
      render();
    }
  });
  function follow() {
    if (!remote) return;
    const t = sceneTimeAt(remote, Date.now(), link.offset);
    if (remote.playing !== app.playing) { if (remote.playing) app.play(); else app.pause(); }
    if (Math.abs(app.time - t) > 0.05) app.seek(t);
  }
  setInterval(() => { if (remote?.playing) follow(); }, 250);

  function drop() {
    if (link.state !== 'connected' || !revision) return app.toast('Not connected — the setup cannot be saved on the desktop. Use “Copy JSON” instead.', true);
    if (pending) return;
    const vf = app.viewfinder; const p = vf.pose();
    const dropId = `drop_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const setup = { position: p.position, quaternion: vf.camera.quaternion.toArray().map((v) => Math.round(v * 1e5) / 1e5), focalLengthMm: p.focalLengthMm,
      sensorWidthMm: vf.sensor().width, sensorHeightMm: vf.sensor().height, sceneTime: app.time, trackingMode: vf.trackingMode() };
    pending = { dropId, timer: setTimeout(() => { pending = null; app.toast('No answer from the desktop — the camera may not be saved. Try again.', true); render(); }, 5000) };
    link.send('drop', { dropId, revision, setup });
    render();
  }
  app.dropCamera = drop;
  app.phoneControl = (action) => (link.state === 'connected' ? link.send('control', { action }) : false);

  function stopScan() { scanStop?.(); }
  function openPairing(on) {
    pairOpen = on;
    if (!on) stopScan();
    render();
    if (on) $('vfp-title')?.focus(); else $('vfp-open-pair').focus();
  }
  async function useOffer(input) {
    if (answering) return;
    const code = viewfinderOfferCode(input);
    if (!code) { detail = 'Use the Viewfinder link or offer code from the desktop’s “Connect Viewfinder” panel.'; pairOpen = true; render(); return; }
    stopScan();
    const token = ++pairToken;
    clearTimeout(pending?.timer); pending = null; remote = null; revision = null;
    answer = ''; answering = true; pairOpen = true; detail = 'Preparing your answer…';
    // Keep temporary session/network data out of the Home Screen launch URL.
    history.replaceState(null, '', location.pathname + location.search);
    render();
    try {
      const value = await link.acceptOffer(code);
      if (token !== pairToken) return;
      answer = value; offerText = ''; detail = ''; answering = false; render();
    } catch (err) {
      if (token !== pairToken) return;
      answering = false; detail = `Could not prepare an answer: ${err.message}`; render();
    }
  }
  async function copyAnswer() {
    try { await navigator.clipboard.writeText(answer); app.toast('Answer copied. Paste it on the desktop.'); }
    catch { const input = $('vfp-answer'); input?.focus(); input?.select(); app.toast('Select and copy the answer, then paste it on the desktop.'); }
  }
  async function scanOffer() {
    if (scanStop) { stopScan(); render(); return; }
    const token = ++scanToken; let stream = null; let frame = null;
    scanStop = () => {
      scanToken++; cancelAnimationFrame(frame); stream?.getTracks().forEach((t) => t.stop());
      if (scanVideo) scanVideo.srcObject = null;
      scanVideo = null; scanStop = null;
    };
    detail = 'Allow the rear camera, then point it at the desktop’s QR code.'; render();
    try {
      if (app.viewfinder.trackingMode() === 'marker') await app.viewfinder.setMode('manual');
      const jsQR = await loadQrDecoder();
      if (token !== scanToken) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (token !== scanToken) { stream.getTracks().forEach((t) => t.stop()); return; }
      scanVideo = h('video', { playsinline: true, muted: true, autoplay: true, class: 'vfp-scan-video', 'aria-label': 'Scan the desktop Viewfinder QR code' });
      const video = scanVideo; video.srcObject = stream; render(); await video.play();
      if (token !== scanToken) return;
      const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('QR scanner unavailable');
      let last = 0;
      const tick = (now) => {
        if (token !== scanToken) return;
        if (video.videoWidth && video.videoHeight && now - last > 150) {
          last = now;
          const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
          const width = Math.round(video.videoWidth * scale); const height = Math.round(video.videoHeight * scale);
          if (canvas.width !== width) canvas.width = width;
          if (canvas.height !== height) canvas.height = height;
          let result;
          try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            result = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          } catch {
            stopScan(); detail = 'Could not read the camera. Paste the desktop link below instead.'; render(); return;
          }
          if (result?.data) {
            if (viewfinderOfferCode(result.data)) { useOffer(result.data); return; }
            const notice = $('vfp-detail'); if (notice) notice.textContent = 'That QR is not a desktop Viewfinder link. Try “Connect Viewfinder” on the desktop.';
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } catch (err) {
      if (token !== scanToken) return;
      stopScan(); detail = `Camera unavailable (${err.message}). Paste the desktop link below instead.`; render();
    }
  }

  async function render() {
    const token = ++renderToken; const st = link.state; const connected = st === 'connected';
    const opening = pairOpen && !dialogWasOpen; const hadFocus = dialog.contains(document.activeElement);
    dialogWasOpen = pairOpen;
    stateEl.className = `vfp-state st-${st}`; stateEl.textContent = STATE_LABEL[st] || st;
    $('vfp-open-pair').setAttribute('aria-expanded', String(pairOpen));
    dropBtn.disabled = !connected || !revision || !!pending;
    dropBtn.textContent = pending ? 'Saving…' : 'Drop Camera';
    dialog.hidden = !pairOpen;
    if (!pairOpen) { if (hadFocus) $('vfp-open-pair').focus(); return; }
    const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    fill(card,
      h('div', { class: 'vfp-card-head' }, h('span', { class: 'vfp-eyebrow' }, 'AGENTIC VIEWFINDER'),
        h('button', { type: 'button', id: 'vfp-pair-close', class: 'ghost', 'aria-label': 'Close connection panel', onclick: () => openPairing(false) }, '✕')),
      h('h1', { id: 'vfp-title', tabindex: -1 }, connected ? 'Desktop connected' : answer ? 'Return this answer' : 'Connect your desktop'),
      h('p', { class: 'vfp-intro' }, connected ? 'Your camera is following the desktop scene.' : answer ? 'Scan this with the desktop webcam, or paste the answer into “Answer code” on the desktop.' : 'On your computer, open “Connect Viewfinder” and create a pairing code. Scan it here, or paste its link.'),
      h('p', { id: 'vfp-detail', class: 'vfp-detail', role: 'status' }, detail),
      connected ? h('button', { type: 'button', id: 'vfp-disconnect', class: 'danger', onclick: () => link.close() }, 'Disconnect') : answer ?
        h('div', { class: 'vfp-answer' }, h('div', { id: 'vfp-qr', class: 'vf-link-qr' }),
          h('input', { id: 'vfp-answer', 'aria-label': 'Answer code', type: 'text', readonly: true, value: answer, onfocus: (e) => e.target.select() }),
          h('button', { type: 'button', class: 'accent', id: 'vfp-copy-answer', onclick: copyAnswer }, 'Copy answer'),
          h('button', { type: 'button', class: 'ghost', onclick: () => link.close() }, 'Use a new desktop code')) :
        h('form', { class: 'vfp-offer-form', onsubmit: (e) => { e.preventDefault(); useOffer(offerText); } },
          h('button', { type: 'button', id: 'vfp-scan', disabled: answering, onclick: scanOffer }, scanStop ? 'Stop camera' : 'Scan desktop QR'),
          scanVideo ? h('div', { id: 'vfp-scan-view' }, scanVideo) : null,
          h('label', { for: 'vfp-offer' }, 'Desktop link or offer code'),
          h('textarea', { id: 'vfp-offer', rows: 2, maxlength: 64000, spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', autocomplete: 'off', value: offerText, disabled: answering, placeholder: 'Paste the Viewfinder link or O1.…', oninput: (e) => { offerText = e.target.value; } }),
          h('button', { type: 'submit', id: 'vfp-use-offer', class: 'accent', disabled: answering }, answering ? 'Preparing answer…' : 'Use desktop link')),
      !installed ? h('details', { class: 'vfp-install' }, h('summary', {}, 'Add to Home Screen'), h('p', {}, 'In Safari, tap Share → Add to Home Screen. Open the new Viewfinder icon, then scan a fresh desktop QR inside this app.')) : null,
      h('p', { class: 'vfp-footnote' }, 'Use the same Wi-Fi. Landscape gives the widest camera view.'));
    if (opening || hadFocus) $('vfp-title').focus();
    if (answer && !connected) {
      try { const svg = await qrSvg(answer); if (token === renderToken) { const qr = $('vfp-qr'); if (qr) qr.innerHTML = svg; } }
      catch { if (token === renderToken) $('vfp-detail').textContent = 'QR unavailable. Copy the answer code instead.'; }
    }
  }
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); openPairing(false); }
    if (e.key === 'Tab') {
      const items = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary')];
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === $('vfp-title'))) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }
  });
  window.addEventListener('pagehide', stopScan);
  document.addEventListener('visibilitychange', () => { if (document.hidden && scanStop) { stopScan(); render(); } });
  if (location.hash) useOffer(location.href); else render();
  return { link, drop, useOffer, openPairing };
}
