// Virtual viewfinder: a hand-held virtual camera looking at the live scene.
// Tracking modes (one TrackingProvider each):
//  - manual: drag to aim, pad to move;
//  - gyro:   "3DoF Orientation + Virtual Position" — the phone's orientation aims,
//            the pad moves the camera (translation is never measured);
//  - marker: a printed ArUco marker gives approximate 6DoF after calibration.
// The frame matches the chosen sensor; lens maths follow verticalFOV = 2·atan(h / 2f).
import * as THREE from 'three';
import { LENS_PRESETS, SENSORS, MAX_CAMERAS, fovFromFocal, makeCamera, nextCameraId } from '../core/camera.js';
import { calibrate, applyCalibration } from '../core/tracking.js';
import { locationsOf } from '../core/schedule.js';
import { GyroTrackingProvider, MarkerTrackingProvider, printableMarkerHtml } from '../tracking/providers.js';
import { loadAruco } from '../net/vendor.js';
import { h, fill } from './dom.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const SPEEDS = { fine: 0.3, normal: 1.2, fast: 3 }; // m/s while a pad button is held
const GUIDES = [['16:9', 16 / 9], ['2.39:1', 2.39], ['1.85:1', 1.85]];
const r4 = (v) => Math.round(v * 10000) / 10000 || 0;
const TRACK_LABEL = { tracking: 'Tracking', limited: 'Limited', lost: 'Marker lost', calibrate: 'Calibration required' };

export function initViewfinder(app, { stage, studio }) {
  const cam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 1000);
  cam.rotation.order = 'YXZ';
  const root = $('vf');
  const phoneOnly = app.phoneMode && !app.boardRemote;
  const phoneControls = phoneOnly ? root.querySelector('.vf-bottom') : null;
  let open = false; let focal = 35; let yaw = 0; let pitch = 0; let sensorKey = 'ff';
  let mode = 'manual'; let speed = 'normal'; let scale = 1; let markerMm = 150; let hfovDeg = 63;
  let yawOffset = null; let cal = null; let markerState = 'lost'; let home = null; let panelOpen = false;
  const guides = new Set(['thirds', 'crosshair']);
  const gyro = new GyroTrackingProvider(); let marker = null;
  const held = new Map(); // pad key → time of the last integration step
  let movementOpen = false; let statusTimer = null;
  const qTmp = new THREE.Quaternion(); const target = new THREE.Vector3(); const qTarget = new THREE.Quaternion();
  const sensor = () => SENSORS[sensorKey];
  const aspect = () => sensor().width / sensor().height;
  const heading = (q) => new THREE.Euler().setFromQuaternion(q, 'YXZ').y;

  function status(t) {
    const el = $('vf-status'); if (!el) return;
    el.textContent = t;
    if (phoneOnly) {
      clearTimeout(statusTimer); el.hidden = !t;
      if (t) statusTimer = setTimeout(() => { el.hidden = true; }, 5000);
    }
  }

  function setPanel(on) {
    panelOpen = on; paint();
    if (!on) $('vf-settings').focus();
  }
  function configurePhoneUi() {
    if (!phoneOnly) return;
    root.append(
      h('div', { class: 'vf-phone-top' },
        h('select', { id: 'vf-phone-lens', 'aria-label': 'Focal length', onchange: (e) => { focal = Number(e.target.value); paint(); } }),
        $('vf-settings')),
      h('div', { id: 'vf-phone-warning', class: 'vf-phone-warning', role: 'status', hidden: true }),
      h('div', { id: 'vf-phone-actions', class: 'vf-phone-actions' },
        h('button', { type: 'button', id: 'vf-movement', 'aria-label': 'Show camera movement controls', 'aria-expanded': 'false', 'aria-controls': 'vf-pad', onclick: () => {
          movementOpen = !movementOpen; if (!movementOpen) held.clear(); paint();
        } }, 'Move')),
      $('vf-status'));
    // Keep the existing controls and handlers; reveal them only in settings.
    $('vf-panel').append(phoneControls);
    $('vf-panel').setAttribute('role', 'dialog');
    $('vf-panel').setAttribute('aria-label', 'Viewfinder settings');
    $('vf-panel').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') setPanel(false); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) held.clear(); });
    window.addEventListener('blur', () => held.clear());
  }

  // ---- tracking modes -------------------------------------------------------
  async function setMode(m) {
    if (m === mode) return paint();
    if (mode === 'marker' && marker) { await marker.stop(); marker = null; cal = null; }
    if (m === 'manual') { if (gyro.on) await gyro.stop(); mode = 'manual'; status('Drag to aim · pad to move.'); return paint(); }
    if (!(await gyro.isSupported()) && m === 'gyro') { status('No orientation sensors in this browser — drag the view to aim.'); return paint(); }
    try {
      if (m === 'gyro' || (m === 'marker' && (await gyro.isSupported()))) {
        await gyro.requestPermissions(); if (!gyro.on) await gyro.start(); yawOffset = null;
      }
    } catch (err) { if (m === 'gyro') { status(`${err.message} Drag the view to aim.`); return paint(); } }
    if (m === 'marker') {
      marker = new MarkerTrackingProvider({ markerMm, hfovDeg });
      if (!(await marker.isSupported())) { marker = null; status('No camera access in this browser — marker tracking unavailable.'); return paint(); }
      try { await marker.start(); } catch (err) { marker = null; status(`Camera unavailable (${err.message}). Marker tracking needs the rear camera and HTTPS.`); return paint(); }
      cal = null; markerState = 'calibrate';
      status('Point the camera at the printed marker, then tap “Set origin” in ⚙ to calibrate.');
    } else status(`${gyro.label}: move the phone to aim, the pad moves the camera.`);
    mode = m;
    if (m === 'gyro') setTimeout(() => { if (mode === 'gyro' && !gyro.getPose()) status('No sensor data arrived (desktop or insecure page?) — drag the view to aim.'); }, 1500);
    paint();
  }
  /** Gyro quaternion with the heading offset that keeps the current view direction. */
  function gyroQuat() {
    const p = gyro.getPose(); if (!p) return null;
    const q = new THREE.Quaternion().fromArray(p.rotation);
    if (yawOffset === null) yawOffset = yaw - heading(q);
    return qTmp.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yawOffset).multiply(q);
  }
  function trackedPose() {
    const p = marker?.getPose();
    return p?.position ? { position: p.position, quaternion: p.rotation, state: p.trackingState, diag: p.diagnostics } : { state: 'lost', diag: p?.diagnostics || {} };
  }
  /** Calibrates so the current physical pose maps onto the current virtual camera. Saved cameras are not touched. */
  function setOrigin() {
    const t = trackedPose();
    if (t.state === 'lost') return status('Marker not visible — point the camera at the marker to calibrate.');
    cal = calibrate(t, { position: cam.position.toArray(), quaternion: cam.quaternion.toArray() }, scale);
    status(`Calibrated: marker pose mapped to the current camera position (scale ${scale}×). Reprojection error ${t.diag.reprojErrorPx} px.`);
    paint();
  }
  function goTo(key) {
    const l = locationsOf(app.scene)[key]; if (!l) return;
    cam.position.set(l.position[0], l.position[1] + 1.6, l.position[2]);
    yaw = l.facing + Math.PI; pitch = 0; yawOffset = null;
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    if (mode === 'marker' && cal) setOrigin();
    status(`Camera at “${l.label}”.`);
  }
  function recenter() { yaw = home?.yaw ?? yaw; pitch = 0; yawOffset = null; status('Orientation recentred.'); }
  function resetPosition() { if (home) cam.position.copy(home.position); status('Virtual position reset.'); if (mode === 'marker' && cal) setOrigin(); }

  function startFrom() {
    const sel = (app.scene.cameras || []).find((c) => c.id === app.selectedCameraId);
    if (sel) {
      cam.position.fromArray(sel.position); [pitch, yaw] = sel.rotation; focal = sel.focalLengthMm;
      sensorKey = Object.values(SENSORS).find((s) => s.width === sel.sensorWidthMm)?.id || 'ff';
    } else {
      cam.position.copy(stage.camera.position);
      const eu = new THREE.Euler().setFromQuaternion(stage.camera.quaternion, 'YXZ');
      pitch = eu.x; yaw = eu.y; focal = 35;
    }
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    home = { position: cam.position.clone(), yaw };
  }

  function setOpen(v) {
    if (v) app.vflinkUi?.live.setOpen(false);
    open = v;
    root.hidden = !v;
    document.body.classList.toggle('vf-open', v);
    $('btn-viewfinder').setAttribute('aria-pressed', String(v));
    if (v) { if (app.studio.mode !== 'stage') app.studio.setMode('stage'); startFrom(); paint(); status(mode === 'manual' && !phoneOnly ? 'Drag to aim · pad to move · “Gyro” on a phone.' : ''); }
    else { setMode('manual'); held.clear(); }
    window.dispatchEvent(new Event('resize'));
  }

  const pose = () => {
    const eu = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    return { position: cam.position.toArray().map(r4), rotation: [r4(eu.x), r4(eu.y), r4(eu.z)], focalLengthMm: focal };
  };
  const trackingMode = () => mode;
  const setupLabel = () => {
    const sel = (app.scene.cameras || []).find((c) => c.id === app.selectedCameraId);
    return sel?.setupId || sel?.name || 'new';
  };

  function save() {
    if (app.phoneMode) return app.dropCamera(); // the desktop owns the scene: save there, confirmed by its ack
    const list = app.scene.cameras || [];
    if (list.length >= MAX_CAMERAS) return app.toast(`At most ${MAX_CAMERAS} saved cameras — remove one in Camera Studio.`, true);
    const n = Math.max(0, ...list.map((c) => Number(/^VF(\d+)$/.exec(c.setupId || '')?.[1] || 0))) + 1; // never reuses an id
    const sid = `VF${n}`;
    let id;
    app.edit((s) => {
      s.cameras ||= [];
      id = nextCameraId(s.cameras);
      s.cameras.push({ ...makeCamera({ id, name: `${sid} — Viewfinder ${focal} mm`, ...pose(), sensorWidthMm: sensor().width, sensorHeightMm: sensor().height }),
        setupId: sid, note: `Framed in the virtual viewfinder at t ${app.time.toFixed(2)} s (${mode}).`, source: 'viewfinder', sceneTime: app.time, trackingMode: mode });
    });
    app.studio.selectCamera(id);
    app.toast(`Saved setup ${sid} (${focal} mm) — it is in Camera Studio now.`);
    paint();
  }
  async function copyJson() {
    const p = pose();
    const json = JSON.stringify({ summary: 'Viewfinder camera setup', cameras: [{ op: 'add', name: `Viewfinder ${focal} mm`, position: p.position,
      rotationDeg: p.rotation.map((r) => Math.round(r / DEG * 10) / 10), focalLengthMm: focal, sensorWidthMm: sensor().width, sensorHeightMm: sensor().height }] }, null, 1);
    try { await navigator.clipboard.writeText(json); app.toast('Setup JSON copied — paste it into AI Director → Manual JSON on the other device.'); }
    catch { window.prompt('Copy this setup JSON:', json); }
  }
  async function still() {
    const W = 1920; const H = Math.round(W / aspect());
    cam.aspect = aspect(); cam.updateProjectionMatrix();
    const cv = stage.capture(cam, W, H, studio.editorObjects());
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const name = `${(app.scene.meta?.title || 'scene').replace(/[^\w-]+/g, '_').slice(0, 30)}_${setupLabel()}_${focal}mm_${sensorKey}_t${app.time.toFixed(2)}s.png`;
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    app.toast(`Still saved: ${name}`);
  }
  async function printMarker() {
    const { AR } = await loadAruco();
    const w = window.open('', '_blank');
    if (!w) return app.toast('Pop-up blocked — allow pop-ups to print the marker.', true);
    w.document.write(await printableMarkerHtml({ AR, markerMm })); w.document.close();
  }

  // ---- drag to aim -----------------------------------------------------------
  let drag = null;
  const view = $('vf-view');
  view.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY }; view.setPointerCapture(ev.pointerId); });
  view.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const k = 0.15 * DEG * (35 / focal);
    yaw += (ev.clientX - drag.x) * k;
    if (yawOffset !== null && mode !== 'manual') yawOffset += (ev.clientX - drag.x) * k;
    if (mode === 'manual') pitch = Math.max(-1.45, Math.min(1.45, pitch + (ev.clientY - drag.y) * k));
    drag = { x: ev.clientX, y: ev.clientY };
  });
  const end = () => { drag = null; };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  root.addEventListener('touchmove', (ev) => { if (!ev.target.closest('#vf-panel')) ev.preventDefault(); }, { passive: false }); // no page scroll while operating

  // ---- UI -------------------------------------------------------------------
  const PAD = [['fwd', '▲', 'Forward'], ['left', '◀', 'Left'], ['back', '▼', 'Back'], ['right', '▶', 'Right'], ['up', '⤒', 'Up'], ['down', '⤓', 'Down']];
  const chk = (label, on, fn) => h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), label);
  function paint() {
    $('vf-lenses').replaceChildren(...LENS_PRESETS.map((f) => h('button', { type: 'button', class: 'chip lens', 'aria-pressed': String(f === focal), onclick: () => { focal = f; paint(); } }, `${f}`)),
      h('input', { type: 'number', min: 8, max: 300, step: 1, value: focal, class: 'vf-focal', 'aria-label': 'Custom focal length (mm)', onchange: (e) => { const v = Number(e.target.value); if (v >= 8 && v <= 300) { focal = v; paint(); } } }));
    fill($('vf-sensor'), Object.values(SENSORS).map((s) => h('option', { value: s.id, selected: s.id === sensorKey, title: s.label }, s.short)));
    $('vf-mode').value = mode;
    $('vf-sensors').setAttribute('aria-pressed', String(mode === 'gyro'));
    $('vf-sensors').textContent = mode === 'gyro' ? 'Gyro on' : 'Gyro';
    $('vf-speed').replaceChildren(...Object.keys(SPEEDS).map((k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === speed), onclick: () => { speed = k; paint(); } }, k[0].toUpperCase() + k.slice(1))));
    $('vf-pad').replaceChildren(...PAD.map(([k, icon, label]) => h('button', { type: 'button', class: `pad-${k}`, 'aria-label': `Move ${label.toLowerCase()}`, title: label,
      onpointerdown: (ev) => { ev.preventDefault(); held.set(k, performance.now()); }, onpointerup: () => release(k), onpointerleave: () => release(k), onpointercancel: () => release(k) }, icon)));
    $('vf-settings').setAttribute('aria-expanded', String(panelOpen));
    $('vf-panel').hidden = !panelOpen;
    if (phoneOnly) {
      const lenses = LENS_PRESETS.includes(focal) ? LENS_PRESETS : [...LENS_PRESETS, focal].sort((a, b) => a - b);
      fill($('vf-phone-lens'), lenses.map((f) => h('option', { value: f, selected: f === focal }, `${f} mm`)));
      root.querySelector('.vf-right').hidden = !movementOpen;
      $('vf-movement').setAttribute('aria-expanded', String(movementOpen));
      $('vf-movement').setAttribute('aria-label', movementOpen ? 'Hide camera movement controls' : 'Show camera movement controls');
      $('vf-movement').textContent = movementOpen ? 'Hide move' : 'Move';
    }
    if (panelOpen) paintPanel();
  }
  function paintPanel() {
    const set = Object.keys(locationsOf(app.scene)).length > 0;
    fill($('vf-panel'),
      phoneOnly ? h('div', { class: 'vf-phone-panel-head' }, h('h2', {}, 'Camera settings'), h('button', { type: 'button', class: 'ghost', 'aria-label': 'Close camera settings', onclick: () => setPanel(false) }, '✕')) : null,
      phoneControls,
      phoneOnly ? h('button', { type: 'button', onclick: () => { setPanel(false); app.phone?.openPairing(true); } }, 'Desktop connection') : null,
      h('fieldset', {}, h('legend', {}, 'Guides'),
        ...GUIDES.map(([k]) => chk(k, guides.has(k), (on) => { on ? guides.add(k) : guides.delete(k); })),
        chk('Rule of thirds', guides.has('thirds'), (on) => { on ? guides.add('thirds') : guides.delete('thirds'); }),
        chk('Centre cross', guides.has('crosshair'), (on) => { on ? guides.add('crosshair') : guides.delete('crosshair'); }),
        chk('Safe frame (90 %)', guides.has('safe'), (on) => { on ? guides.add('safe') : guides.delete('safe'); }),
        chk('Horizon', !guides.has('nohorizon'), (on) => { on ? guides.delete('nohorizon') : guides.add('nohorizon'); })),
      h('fieldset', {}, h('legend', {}, 'Position'),
        set ? h('label', {}, 'Go to ', h('select', { id: 'vf-loc', onchange: (e) => goTo(e.target.value) }, h('option', { value: '' }, 'named location…'),
          Object.entries(locationsOf(app.scene)).filter(([, l]) => !l.offstage).map(([k, l]) => h('option', { value: k }, l.label)))) : null,
        h('div', { class: 'btn-row' }, h('button', { type: 'button', onclick: recenter }, 'Recenter orientation'), h('button', { type: 'button', onclick: resetPosition }, 'Reset position'))),
      h('fieldset', {}, h('legend', {}, 'Marker tracking (approximate)'),
        h('p', { class: 'fineprint' }, 'Print the ArUco marker at 100 %, mount it upright, then point the rear camera at it and tap “Set origin” to map it to the current virtual camera.'),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', id: 'vf-print', onclick: printMarker }, 'Print marker'),
          h('button', { type: 'button', id: 'vf-origin', disabled: mode !== 'marker', onclick: setOrigin }, 'Set origin'),
          h('button', { type: 'button', disabled: !cal, onclick: () => { cal = null; status('Physical calibration reset.'); paint(); } }, 'Reset calibration')),
        h('label', {}, 'Marker edge (mm) ', h('input', { type: 'number', min: 30, max: 1000, value: markerMm, onchange: (e) => { markerMm = Number(e.target.value) || 150; if (marker) { setMode('manual').then(() => setMode('marker')); } } })),
        h('label', {}, 'Camera h-FOV (°, assumed) ', h('input', { type: 'number', min: 30, max: 120, value: hfovDeg, onchange: (e) => { hfovDeg = Number(e.target.value) || 63; if (marker) marker.hfovDeg = hfovDeg; } })),
        h('label', {}, 'Translation scale ', h('select', { onchange: (e) => { scale = Number(e.target.value); if (cal) setOrigin(); } }, [0.5, 1, 2].map((v) => h('option', { value: v, selected: v === scale }, `${v}×`)))),
        h('pre', { id: 'vf-diag' })));
  }
  const fwd = new THREE.Vector3(); const right = new THREE.Vector3();
  // movement is integrated over wall-clock time, so a short tap moves the same on slow and fast devices
  function step(now = performance.now()) {
    const hd = heading(cam.quaternion);
    fwd.set(-Math.sin(hd), 0, -Math.cos(hd)); right.set(Math.cos(hd), 0, -Math.sin(hd));
    const before = cam.position.clone();
    for (const [k, t0] of held) {
      const d = SPEEDS[speed] * Math.min(0.5, (now - t0) / 1000);
      held.set(k, now);
      if (k === 'fwd') cam.position.addScaledVector(fwd, d);
      if (k === 'back') cam.position.addScaledVector(fwd, -d);
      if (k === 'right') cam.position.addScaledVector(right, d);
      if (k === 'left') cam.position.addScaledVector(right, -d);
      if (k === 'up') cam.position.y = Math.min(12, cam.position.y + d);
      if (k === 'down') cam.position.y = Math.max(0.2, cam.position.y - d);
    }
    if (cal) cal.origin = cal.origin.map((v, i) => v + cam.position.getComponent(i) - before.getComponent(i)); // manual repositioning on top of the marker
  }
  function release(k) { if (held.has(k)) { step(); held.delete(k); } }

  function updateOrientation() {
    if (mode === 'marker') {
      const t = trackedPose();
      markerState = !cal ? 'calibrate' : t.state;
      if (cal && t.state !== 'lost') {
        const w = applyCalibration(cal, t);
        target.fromArray(w.position); qTarget.fromArray(w.quaternion);
        cam.position.lerp(target, 0.35); cam.quaternion.slerp(qTarget, 0.35); // low-pass: no jump on reacquisition
        yaw = heading(cam.quaternion); yawOffset = null;
      } else if (gyro.on) { const q = gyroQuat(); if (q) cam.quaternion.copy(q); } // marker lost: keep position, gyro may keep aiming
      $('vf-diag') && ($('vf-diag').textContent = diagText(t));
      return;
    }
    const q = mode === 'gyro' ? gyroQuat() : null;
    if (q) { cam.quaternion.copy(q); pitch = new THREE.Euler().setFromQuaternion(q, 'YXZ').x; }
    else cam.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  function diagText(t) {
    const d = t.diag || {};
    return [`state: ${TRACK_LABEL[markerState]}`, `visible markers: ${d.visibleMarkers ?? 0}${d.ids?.length ? ` (ids ${d.ids.join(', ')})` : ''}`,
      `marker image size: ${d.markerPx ?? '–'} px`, `reprojection error: ${d.reprojErrorPx ?? '–'} px`, `last valid pose: ${d.lastPoseAgeMs == null ? 'none' : `${d.lastPoseAgeMs} ms ago`}`,
      `pose updates: ${d.updateHz ?? 0} /s · detect ${d.detectMs ?? '–'} ms · frame ${d.frame || '–'}`, `intrinsics: assumed ${d.hfovDeg ?? hfovDeg}° h-FOV (approximate)`].join('\n');
  }
  function drawGuides(w, hh) {
    const svg = $('vf-guides'); svg.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    const els = [];
    for (const [k, r] of GUIDES) {
      if (!guides.has(k)) continue;
      const gh = Math.min(hh, w / r); const gw = gh * r;
      els.push(`<rect x="${(w - gw) / 2}" y="${(hh - gh) / 2}" width="${gw}" height="${gh}"/><text x="${(w - gw) / 2 + 4}" y="${(hh - gh) / 2 + 12}" style="fill:#fff9;stroke:none;font:10px monospace">${k}</text>`);
    }
    if (guides.has('thirds')) els.push(`<path d="M${w / 3} 0V${hh}M${(2 * w) / 3} 0V${hh}M0 ${hh / 3}H${w}M0 ${(2 * hh) / 3}H${w}" style="stroke:#fff5"/>`);
    if (guides.has('crosshair')) els.push(`<path d="M${w / 2 - 12} ${hh / 2}H${w / 2 + 12}M${w / 2} ${hh / 2 - 12}V${hh / 2 + 12}"/>`);
    if (guides.has('safe')) els.push(`<rect x="${w * 0.05}" y="${hh * 0.05}" width="${w * 0.9}" height="${hh * 0.9}" style="stroke-dasharray:6 4"/>`);
    const html = els.join(''); if (svg.innerHTML !== html) svg.innerHTML = html;
  }
  /** Actor nearest to the frame centre (within the field of view). */
  function framingTarget() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); const p = new THREE.Vector3();
    let best = null; let bestA = (fovFromFocal(focal, sensor()).horizontal / 2) * DEG;
    for (const [id, v] of app.views || []) {
      const o = v.root || v.group || v.object; if (!o) continue;
      o.getWorldPosition(p); p.y += 1.5;
      const a = dir.angleTo(p.sub(cam.position)); if (a < bestA) { bestA = a; best = id; }
    }
    return best ? app.actorName(best) : '–';
  }
  let hudT = 0; let poseT = -Infinity;
  function render() {
    if (!open) return false;
    updateOrientation();
    if (held.size) step();
    const ar = aspect();
    cam.fov = fovFromFocal(focal, sensor()).vertical; cam.aspect = ar; cam.updateProjectionMatrix();
    const W = stage.container.clientWidth; const H = stage.container.clientHeight;
    const w = Math.min(W, H * ar); const hh = w / ar;
    const x = Math.round((W - w) / 2); const y = Math.round((H - hh) / 2);
    const fr = $('vf-frame'); fr.style.left = `${x}px`; fr.style.top = `${y}px`; fr.style.width = `${Math.round(w)}px`; fr.style.height = `${Math.round(hh)}px`;
    stage.render({ main: false, views: [{ id: 'viewfinder', camera: cam, x, y, w: Math.round(w), h: Math.round(hh) }], hide: studio.editorObjects() });
    const now = performance.now();
    // Sample the rendered camera after tracking and pad movement, at most 20 Hz.
    if (phoneOnly && !document.hidden && now - poseT >= 50) {
      poseT = now;
      app.emit('viewfinderpose', { position: cam.position.toArray(), quaternion: cam.quaternion.toArray(),
        focalLengthMm: focal, sensorWidthMm: sensor().width, sensorHeightMm: sensor().height });
    }
    if (now - hudT > 150) { hudT = now; hud(Math.round(w), Math.round(hh)); }
    return true;
  }
  function hud(w, hh) {
    drawGuides(w, hh);
    const roll = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').z / DEG;
    const hz = $('vf-horizon'); hz.hidden = guides.has('nohorizon');
    hz.style.transform = `rotate(${-roll}deg)`; hz.classList.toggle('level', Math.abs(roll) < 0.5);
    hz.querySelector('span').textContent = `${roll >= 0 ? '+' : ''}${roll.toFixed(1)}°`;
    const s = sensor();
    $('vf-setup').textContent = `${app.scene.meta?.title?.slice(0, 28) || 'Scene'} · ${setupLabel()}`;
    const tr = $('vf-track');
    if (mode === 'marker') { tr.textContent = `Marker 6DoF · ${TRACK_LABEL[markerState]}`; tr.className = `vf-track ${markerState}`; }
    else if (mode === 'gyro') { const ok = !!gyro.getPose(); tr.textContent = gyro.label; tr.className = `vf-track ${ok ? 'tracking' : 'lost'}`; }
    else { tr.textContent = 'Manual (drag + pad)'; tr.className = 'vf-track'; }
    if (phoneOnly) {
      const warning = $('vf-phone-warning');
      const text = mode === 'marker' && markerState !== 'tracking' ? `Marker: ${TRACK_LABEL[markerState]}` : mode === 'gyro' && !gyro.getPose() ? 'No motion data — drag to aim' : '';
      warning.hidden = !text; if (warning.textContent !== text) warning.textContent = text;
    }
    $('vf-info').textContent = `${focal} mm · ${s.width}×${s.height} mm · ${(s.width / s.height).toFixed(2)}:1 · ${fovFromFocal(focal, s).horizontal.toFixed(1)}° H · h ${cam.position.y.toFixed(2)} m · ${framingTarget()}`;
    $('vf-time').textContent = `t ${app.time.toFixed(2)} s${app.playing ? ' ▶' : ' ❚❚'}`;
  }
  $('btn-viewfinder').onclick = () => setOpen(!open);
  $('vf-close').onclick = () => setOpen(false);
  $('vf-sensors').onclick = () => setMode(mode === 'gyro' ? 'manual' : 'gyro');
  $('vf-mode').onchange = (e) => setMode(e.target.value);
  $('vf-sensor').onchange = (e) => { sensorKey = e.target.value; paint(); };
  $('vf-settings').onclick = () => setPanel(!panelOpen);
  $('vf-save').onclick = save;
  $('vf-copy').onclick = copyJson;
  $('vf-still').onclick = still;
  $('vf-play').onclick = () => { if (!app.phoneControl?.(app.playing ? 'pause' : 'play')) app.togglePlay(); };
  configurePhoneUi();
  if (new URLSearchParams(location.search).has('viewfinder')) setOpen(true);
  return { render, setOpen, get open() { return open; }, camera: cam, pose, trackingMode, sensor, setMode, setOrigin, goTo, get calibration() { return cal; }, get markerState() { return markerState; }, get tracker() { return marker; } };
}
