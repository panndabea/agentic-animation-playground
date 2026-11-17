// Phone side of the viewfinder link (?viewfinder=phone#O1.…): answers the desktop's
// offer, mirrors its scene and clock, and sends "Drop Camera" setups that only
// count as saved after the desktop's acknowledgment.
import { h, fill } from './dom.js';
import { ViewfinderLink } from '../net/peer.js';
import { sceneTimeAt } from '../core/link.js';
import { validateScene } from '../core/validate.js';
import { qrSvg } from './vflink.js';

const $ = (id) => document.getElementById(id);
const STATE_LABEL = { idle: 'Not connected', pairing: 'Pairing', connecting: 'Connecting', connected: 'Connected', lost: 'Connection lost', failed: 'Failed' };

export function initPhoneLink(app) {
  const link = new ViewfinderLink({ role: 'phone' });
  let remote = null; let revision = null; let pending = null; let answer = ''; let detail = '';
  const bar = h('div', { id: 'vfp', class: 'vfp', role: 'status' });
  document.body.append(bar);
  app.phoneLink = link;

  link.addEventListener('state', (e) => { detail = e.detail.detail; render(); });
  link.addEventListener('message', (e) => {
    const m = e.detail;
    if (m.type === 'scene') {
      let data; try { data = JSON.parse(m.sceneJson); } catch { return; }
      const r = validateScene(data, app.clipDuration);
      if (!r.ok) { detail = `Scene from desktop rejected: ${r.errors[0]}`; return render(); }
      revision = m.revision; app.loadScene(r.scene, `Scene ${m.revision} received from the desktop.`); if (!app.viewfinder.open) app.viewfinder.setOpen(true); render();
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

  async function render() {
    const st = link.state;
    fill(bar, h('span', { class: `vfp-state st-${st}`, id: 'vfp-state' }, STATE_LABEL[st] || st), detail ? h('span', { class: 'muted' }, ` ${detail}`) : null,
      st === 'connected' ? [
        h('button', { type: 'button', class: 'accent vfp-drop', id: 'vfp-drop', disabled: !!pending, onclick: drop }, pending ? 'Saving…' : 'Drop Camera'),
        h('button', { type: 'button', id: 'vfp-disconnect', onclick: () => link.close() }, 'Disconnect')] : null,
      answer && st !== 'connected' ? h('div', { class: 'vfp-answer' }, h('p', {}, 'Show this to the desktop webcam, or copy it into “Answer code”.'),
        h('div', { id: 'vfp-qr', class: 'vf-link-qr' }), h('input', { id: 'vfp-answer', type: 'text', readonly: true, value: answer, onfocus: (e) => e.target.select() }),
        h('button', { type: 'button', onclick: () => navigator.clipboard?.writeText(answer).then(() => app.toast('Answer copied.')) }, 'Copy answer')) : null);
    if (answer && st !== 'connected' && $('vfp-qr')) $('vfp-qr').innerHTML = await qrSvg(answer);
  }
  const code = decodeURIComponent(location.hash.slice(1));
  if (code.startsWith('O1.')) link.acceptOffer(code).then((a) => { answer = a; history.replaceState(null, '', location.pathname + location.search); render(); }).catch((err) => { detail = err.message; render(); });
  else { detail = 'Open this page from the desktop’s “Connect Viewfinder” code.'; render(); }
  return { link, drop };
}
