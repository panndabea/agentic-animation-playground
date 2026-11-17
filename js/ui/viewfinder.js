// Virtual viewfinder: look through a hand-held virtual camera at the live scene.
// On a phone the orientation sensors aim it (after the iOS permission prompt);
// everywhere else dragging the view aims it. The move pad walks the camera, the
// lens chips pick the focal length, and "Save setup" stores it as a scene camera
// that shows up in Camera Studio. The frame is the 3:2 full-frame sensor.
import * as THREE from 'three';
import { LENS_PRESETS, MAX_CAMERAS, fovFromFocal, makeCamera, nextCameraId } from '../core/camera.js';
import { h } from './dom.js';

const $ = (id) => document.getElementById(id);
const ASPECT = 3 / 2;
const DEG = Math.PI / 180;
const MOVE_SPEED = 1.2; // m/s while a pad button is held
const r4 = (v) => Math.round(v * 10000) / 10000 || 0;

export function initViewfinder(app, { stage, studio }) {
  const cam = new THREE.PerspectiveCamera(40, ASPECT, 0.1, 1000);
  cam.rotation.order = 'YXZ';
  let open = false; let focal = 35; let yaw = 0; let pitch = 0;
  let sensors = false; let sensorQ = null; let yawOffset = null; let screenAngle = 0;
  const held = new Map(); // pad key → time of the last integration step
  const root = $('vf');

  // device orientation → camera quaternion (same convention as three.js DeviceOrientationControls)
  const zee = new THREE.Vector3(0, 0, 1);
  const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const qScreen = new THREE.Quaternion(); const e = new THREE.Euler(); const qTmp = new THREE.Quaternion();
  const onOrient = (ev) => {
    if (ev.alpha === null || ev.beta === null) return;
    e.set(ev.beta * DEG, ev.alpha * DEG, -ev.gamma * DEG, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(e).multiply(q1).multiply(qScreen.setFromAxisAngle(zee, -screenAngle * DEG));
    if (yawOffset === null) yawOffset = yaw - new THREE.Euler().setFromQuaternion(q, 'YXZ').y; // keep the current heading
    sensorQ = q;
  };
  const onScreen = () => { screenAngle = screen.orientation?.angle ?? window.orientation ?? 0; };

  async function enableSensors() {
    if (sensors) { disableSensors(); return; }
    if (typeof DeviceOrientationEvent === 'undefined') return status('No orientation sensors in this browser — drag the view to aim.');
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const res = await DeviceOrientationEvent.requestPermission(); // iOS: must run inside the tap
        if (res !== 'granted') return status('Motion permission denied — drag the view to aim.');
      }
    } catch (err) { return status(`Motion permission failed (${err.message}) — drag the view to aim.`); }
    onScreen(); yawOffset = null; sensorQ = null; sensors = true;
    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('orientationchange', onScreen);
    setTimeout(() => { if (sensors && !sensorQ) status('No sensor data arrived (desktop or insecure page?) — drag the view to aim.'); }, 1500);
    status('Sensors on — move the phone to aim. Drag still adjusts the heading.');
    paint();
  }
  function disableSensors() {
    sensors = false; sensorQ = null;
    window.removeEventListener('deviceorientation', onOrient);
    window.removeEventListener('orientationchange', onScreen);
    status('Sensors off — drag the view to aim.');
    paint();
  }

  function startFrom() {
    const sel = (app.scene.cameras || []).find((c) => c.id === app.selectedCameraId);
    if (sel) {
      cam.position.fromArray(sel.position); [pitch, yaw] = sel.rotation; focal = sel.focalLengthMm;
    } else {
      cam.position.copy(stage.camera.position);
      const eu = new THREE.Euler().setFromQuaternion(stage.camera.quaternion, 'YXZ');
      pitch = eu.x; yaw = eu.y; focal = 35;
    }
  }

  function setOpen(v) {
    open = v;
    root.hidden = !v;
    document.body.classList.toggle('vf-open', v);
    $('btn-viewfinder').setAttribute('aria-pressed', String(v));
    if (v) { if (app.studio.mode !== 'stage') app.studio.setMode('stage'); startFrom(); paint(); status(sensors ? 'Sensors on.' : 'Drag to aim · pad to move · “Sensors” on a phone.'); }
    else { if (sensors) disableSensors(); held.clear(); }
    window.dispatchEvent(new Event('resize'));
  }

  function status(t) { const el = $('vf-status'); if (el) el.textContent = t; }

  function pose() {
    const eu = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    return { position: cam.position.toArray().map(r4), rotation: [r4(eu.x), r4(eu.y), r4(eu.z)], focalLengthMm: focal };
  }

  function save() {
    const list = app.scene.cameras || [];
    const sel = list.find((c) => c.id === app.selectedCameraId);
    if (list.length >= MAX_CAMERAS && !(sel && window.confirm(`All ${MAX_CAMERAS} camera slots are used. Replace “${sel.name}” with this setup?`))) {
      return app.toast(`At most ${MAX_CAMERAS} cameras — select one to replace, or remove one in Camera Studio.`, true);
    }
    const n = list.filter((c) => /^VF\d+$/.test(c.setupId || '')).length + 1;
    let id;
    app.edit((s) => {
      s.cameras ||= [];
      const replace = s.cameras.length >= MAX_CAMERAS ? s.cameras.findIndex((c) => c.id === sel.id) : -1;
      id = replace >= 0 ? s.cameras[replace].id : nextCameraId(s.cameras);
      const c = { ...makeCamera({ id, name: `VF${n} — Viewfinder ${focal} mm`, ...pose() }), setupId: `VF${n}`, note: `Framed in the virtual viewfinder at t ${app.time.toFixed(2)} s.`, source: 'viewfinder' };
      if (replace >= 0) s.cameras[replace] = c; else s.cameras.push(c);
    });
    app.studio.selectCamera(id);
    app.toast(`Saved setup VF${n} (${focal} mm) — it is in Camera Studio now.`);
    paint();
  }

  async function copyJson() {
    const p = pose();
    const json = JSON.stringify({ summary: 'Viewfinder camera setup', cameras: [{ op: 'add', name: `Viewfinder ${focal} mm`, position: p.position,
      rotationDeg: p.rotation.map((r) => Math.round(r / DEG * 10) / 10), focalLengthMm: focal }] }, null, 1);
    try { await navigator.clipboard.writeText(json); app.toast('Setup JSON copied — paste it into AI Director → Manual JSON on the other device.'); }
    catch { window.prompt('Copy this setup JSON:', json); }
  }

  // ---- drag to aim -----------------------------------------------------------
  let drag = null;
  const view = $('vf-view');
  view.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY }; view.setPointerCapture(ev.pointerId); });
  view.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const k = 0.15 * DEG * (35 / focal);
    yaw += (ev.clientX - drag.x) * k;
    if (sensors && yawOffset !== null) yawOffset += (ev.clientX - drag.x) * k;
    if (!sensors) pitch = Math.max(-1.45, Math.min(1.45, pitch + (ev.clientY - drag.y) * k));
    drag = { x: ev.clientX, y: ev.clientY };
  });
  const end = () => { drag = null; };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);

  // ---- UI -------------------------------------------------------------------
  const PAD = [['fwd', '▲', 'Forward'], ['left', '◀', 'Left'], ['back', '▼', 'Back'], ['right', '▶', 'Right'], ['up', '⤒', 'Up'], ['down', '⤓', 'Down']];
  function paint() {
    $('vf-lenses').replaceChildren(...LENS_PRESETS.map((f) => h('button', { type: 'button', class: 'chip lens', 'aria-pressed': String(f === focal), onclick: () => { focal = f; paint(); } }, `${f}`)));
    $('vf-sensors').setAttribute('aria-pressed', String(sensors));
    $('vf-sensors').textContent = sensors ? 'Sensors on' : 'Sensors';
    $('vf-pad').replaceChildren(...PAD.map(([k, icon, label]) => h('button', { type: 'button', class: `pad-${k}`, 'aria-label': `Move ${label.toLowerCase()}`, title: label,
      onpointerdown: (ev) => { ev.preventDefault(); held.set(k, performance.now()); }, onpointerup: () => release(k), onpointerleave: () => release(k), onpointercancel: () => release(k) }, icon)));
    $('vf-info').textContent = `${focal} mm · ${fovFromFocal(focal).horizontal.toFixed(1)}° H · t ${app.time.toFixed(1)} s`;
  }

  const fwd = new THREE.Vector3(); const right = new THREE.Vector3();
  // movement is integrated over wall-clock time, so a short tap moves the same on slow and fast devices
  function step(now = performance.now()) {
    const hd = sensors && sensorQ ? new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y : yaw;
    fwd.set(-Math.sin(hd), 0, -Math.cos(hd)); right.set(Math.cos(hd), 0, -Math.sin(hd));
    for (const [k, t0] of held) {
      const d = MOVE_SPEED * Math.min(0.5, (now - t0) / 1000);
      held.set(k, now);
      if (k === 'fwd') cam.position.addScaledVector(fwd, d);
      if (k === 'back') cam.position.addScaledVector(fwd, -d);
      if (k === 'right') cam.position.addScaledVector(right, d);
      if (k === 'left') cam.position.addScaledVector(right, -d);
      if (k === 'up') cam.position.y = Math.min(12, cam.position.y + d);
      if (k === 'down') cam.position.y = Math.max(0.2, cam.position.y - d);
    }
  }
  function release(k) { if (held.has(k)) { step(); held.delete(k); } }
  function render() {
    if (!open) return false;
    if (sensors && sensorQ) {
      cam.quaternion.copy(qTmp.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yawOffset || 0).multiply(sensorQ));
      const eu = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); pitch = eu.x;
    } else cam.rotation.set(pitch, yaw, 0, 'YXZ');
    if (held.size) step();
    cam.fov = fovFromFocal(focal).vertical; cam.aspect = ASPECT; cam.updateProjectionMatrix();
    const W = stage.container.clientWidth; const H = stage.container.clientHeight;
    const w = Math.min(W, H * ASPECT); const hh = w / ASPECT;
    const x = Math.round((W - w) / 2); const y = Math.round((H - hh) / 2);
    const fr = $('vf-frame'); fr.style.left = `${x}px`; fr.style.top = `${y}px`; fr.style.width = `${Math.round(w)}px`; fr.style.height = `${Math.round(hh)}px`;
    stage.render({ main: false, views: [{ id: 'viewfinder', camera: cam, x, y, w: Math.round(w), h: Math.round(hh) }], hide: studio.editorObjects() });
    $('vf-info').textContent = `${focal} mm · ${fovFromFocal(focal).horizontal.toFixed(1)}° H · t ${app.time.toFixed(1)} s`;
    return true;
  }

  $('btn-viewfinder').onclick = () => setOpen(!open);
  $('vf-close').onclick = () => setOpen(false);
  $('vf-sensors').onclick = enableSensors;
  $('vf-save').onclick = save;
  $('vf-copy').onclick = copyJson;
  $('vf-play').onclick = () => app.togglePlay();
  if (new URLSearchParams(location.search).has('viewfinder')) setOpen(true);
  return { render, setOpen, get open() { return open; }, camera: cam, pose };
}
