// Desktop monitor for the phone's transient camera. Never writes scene or Take data.
import * as THREE from 'three';
import { fovFromFocal } from '../core/camera.js';

const $ = (id) => document.getElementById(id);

export function initLiveViewfinder(app, { link, revision, connect }) {
  const stage = app.stage;
  const root = $('vf-live');
  const button = $('workflow-viewfinder');
  const camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 1000);
  const targetPosition = new THREE.Vector3();
  const targetRotation = new THREE.Quaternion();
  let open = false; let sample = null; let receivedAt = 0; let renderedAt = 0;
  let controlsEnabled = true;

  function paint() {
    const connected = link.state === 'connected';
    const fresh = connected && sample && performance.now() - receivedAt < 2000;
    const state = fresh ? 'live' : sample ? 'stale' : 'waiting';
    root.dataset.state = state;
    const text = fresh ? '● Live' : sample ? 'Keine Live-Daten · letzte Perspektive' : connected ? 'Warte auf iPhone-Perspektive …' : 'Kein iPhone verbunden';
    if ($('vf-live-status').textContent !== text) $('vf-live-status').textContent = text;
    $('vf-live-empty').hidden = !!sample;
    $('vf-live-connect').hidden = connected;
    $('vf-live-message').textContent = connected ? 'Öffne den Viewfinder auf deinem iPhone.' : 'Verbinde dein iPhone, um seine Perspektive hier live zu sehen.';
    $('vf-live-lens').textContent = sample ? `${sample.focalLengthMm} mm · ${sample.sensorWidthMm} × ${sample.sensorHeightMm} mm` : '';
  }

  function setOpen(on) {
    if (on === open) return;
    if (on) {
      app.viewfinder.setOpen(false);
      app.board?.setOpen(false);
      if (app.compare?.open) app.compare.hide();
      app.blocking?.setOn(false);
      controlsEnabled = stage.controls.enabled;
      stage.controls.enabled = false;
      renderedAt = 0;
    } else stage.controls.enabled = controlsEnabled;
    open = on;
    root.hidden = !on;
    document.body.classList.toggle('vf-live-open', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Zurück zur Ansicht' : 'Switch to Viewfinder';
    paint();
  }

  function reset() { sample = null; receivedAt = 0; paint(); }

  function receive(message) {
    // Transport has validated the schema; reject poses for other scene revisions.
    if (link.state !== 'connected' || message.revision !== revision()) return;
    const first = !sample;
    sample = message;
    receivedAt = performance.now();
    targetPosition.fromArray(message.position);
    targetRotation.fromArray(message.quaternion).normalize();
    if (first || !open) {
      camera.position.copy(targetPosition);
      camera.quaternion.copy(targetRotation);
    }
    camera.aspect = message.sensorWidthMm / message.sensorHeightMm;
    camera.fov = fovFromFocal(message.focalLengthMm, { height: message.sensorHeightMm, width: message.sensorWidthMm }).vertical;
    camera.updateProjectionMatrix();
  }

  function render() {
    if (!open) return false;
    const now = performance.now();
    // Smooth only while samples are arriving; a lost connection holds its pose.
    if (sample && link.state === 'connected' && now - receivedAt < 2000) {
      const blend = renderedAt ? 1 - Math.exp(-Math.min(now - renderedAt, 100) / 45) : 1;
      camera.position.lerp(targetPosition, blend);
      camera.quaternion.slerp(targetRotation, blend);
    }
    renderedAt = now;
    const W = stage.container.clientWidth; const H = stage.container.clientHeight;
    const w = Math.round(Math.min(W, H * camera.aspect)); const h = Math.round(w / camera.aspect);
    const x = Math.round((W - w) / 2); const y = Math.round((H - h) / 2);
    Object.assign($('vf-live-frame').style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    stage.render({ main: false, views: sample ? [{ id: 'iphone-live', camera, x, y, w, h }] : [], hide: app.studio.editorObjects() });
    paint();
    return true;
  }

  button.onclick = () => setOpen(!open);
  $('vf-live-connect').onclick = connect;
  document.addEventListener('keydown', (e) => {
    if (open && e.key === 'Escape' && $('vf-link').hidden) { setOpen(false); button.focus(); }
  });
  app.on('scene', reset);
  link.addEventListener('state', () => {
    if (['pairing', 'idle', 'failed'].includes(link.state)) reset();
    paint();
  });
  return { setOpen, reset, receive, render, camera, get open() { return open; } };
}
