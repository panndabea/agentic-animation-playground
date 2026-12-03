// Camera Studio: Stage/Studio workspace tabs, the camera inspector, Stage camera
// gizmos (TransformControls + picture-in-picture) and the 2×2 monitor wall.
// All views are drawn by the one shared renderer after the actors were evaluated
// once for the frame, so every monitor shows the same instant of the same scene.
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { CameraRig } from '../engine/cameras.js';
import { MAX_CAMERAS, MONITOR_SLOTS, LENS_PRESETS, SHOT_PRESETS, SENSOR, fovFromFocal, focalFromVerticalFov, cueTime, cameraLive, lookAtRotation, makeCamera, nextCameraId, presetCamera } from '../core/camera.js';
import { h, options, replaceKeepFocus, fmt } from './dom.js';
import { initCameraControls } from './camera-controls.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const ASPECT = SENSOR.width / SENSOR.height;
const CAPTURE = [1920, 1280];
const SHEET_TILE = [960, 640];
const QUALITY = [['1', 'High'], ['0.75', 'Balanced'], ['0.5', 'Low']];
const r3 = (v) => Math.round(v * 1000) / 1000 || 0;
const r4 = (v) => Math.round(v * 10000) / 10000 || 0;

export function initStudio(app) {
  const stage = app.stage;
  const canvas = stage.renderer.domElement;
  const rig = new CameraRig(stage.scene);
  const tc = new TransformControls(stage.camera, canvas);
  tc.setSize(0.75);
  const tcHelper = tc.getHelper();
  stage.scene.add(tcHelper);
  const inspector = $('camera-inspector');
  let mode = 'stage';
  let tool = null;
  let maximized = null;
  let quality = 1;
  let lastViews = [];
  let focusLayout = true;
  let navigation;
  app.selectedCameraId = null;

  const cams = () => app.scene.cameras || [];
  const camData = (id) => cams().find((c) => c.id === id);
  const indexOf = (id) => cams().findIndex((c) => c.id === id);
  const full = () => cams().length >= MAX_CAMERAS;
  /** The four monitored setups: the first four, with the selected setup taking the last slot when it is further down the list. */
  const monitored = () => {
    const list = cams(); const shown = list.slice(0, MONITOR_SLOTS);
    const sel = list.find((c) => c.id === app.selectedCameraId);
    if (sel && !shown.includes(sel)) shown[MONITOR_SLOTS - 1] = sel;
    return shown;
  };
  const editorObjects = () => [stage.grid, tcHelper, ...(app.editorExtras || []), ...rig.editorObjects(),
    ...[...app.views.values()].flatMap((v) => [v.ring, v.skeleton]).filter(Boolean)];
  const v3 = new THREE.Vector3();

  function heads() {
    return Object.fromEntries(app.scene.actors.map((a) => [a.id, app.views.get(a.id)?.headWorld(v3).y ?? 1.6]));
  }

  /** The Stage orbit view as camera data (keeps its vertical field of view). */
  function viewCamera() {
    const e = new THREE.Euler().setFromQuaternion(stage.camera.quaternion, 'YXZ');
    return { position: stage.camera.position.toArray().map(r3), rotation: [r4(e.x), r4(e.y), r4(e.z)],
      focalLengthMm: Math.round(focalFromVerticalFov(stage.camera.fov) * 10) / 10 };
  }

  // ---- data edits -------------------------------------------------------
  const setCam = (id, patch, record = true) => app.edit((s) => { Object.assign(s.cameras.find((c) => c.id === id), patch); }, { record });

  function addCamera(make, message) {
    if (full()) return app.toast(`At most ${MAX_CAMERAS} cameras — remove one first.`, true);
    let cam;
    app.edit((s) => { s.cameras ||= []; cam = make(nextCameraId(s.cameras), s); s.cameras.push(cam); });
    selectCamera(cam.id);
    showPanel('cameras');
    app.toast(message(cam));
  }
  const addFromView = () => addCamera((id, s) => makeCamera({ ...viewCamera(), id, name: `Camera ${s.cameras.length + 1}` }),
    (c) => `Created ${c.name} from the current Stage view (${c.focalLengthMm} mm).`);
  const addPreset = (kind) => addCamera((id, s) => presetCamera(kind, s, app.selectedId, { heads: heads(), id }),
    (c) => `Added ${c.name} — approximate framing, adjust as needed.`);

  function removeCamera(id) {
    const c = camData(id);
    if (!c) return;
    if (maximized === id) maximized = null;
    app.edit((s) => { s.cameras = s.cameras.filter((x) => x.id !== id); });
    app.toast(`Removed ${c.name}.`);
  }
  function aimAt(id) {
    const c = camData(id); const a = app.actor(app.selectedId);
    if (!c || !a) return;
    setCam(id, { rotation: lookAtRotation(c.position, [a.position[0], (heads()[a.id] || 1.6) - 0.25, a.position[2]]).map(r4) });
  }
  const matchView = (id) => { const v = viewCamera(); setCam(id, { position: v.position, rotation: v.rotation, focalLengthMm: v.focalLengthMm }); };

  // ---- selection, tabs and tools -----------------------------------------
  function selectCamera(id) {
    if (id !== app.selectedCameraId) navigation?.stop();
    app.selectedCameraId = camData(id) ? id : null;
    rig.sync(cams(), app.selectedCameraId);
    attachTc();
    renderAll();
    navigation?.sync();
  }

  function attachTc() {
    const g = rig.gizmo(app.selectedCameraId);
    if (mode === 'stage' && tool && g && rig.root.visible) { tc.attach(g); tc.setMode(tool); } else tc.detach();
  }

  function setMode(m) {
    if (m !== mode) navigation?.stop();
    mode = m;
    if (m === 'studio' && !camData(app.selectedCameraId) && cams().length) app.selectedCameraId = cams()[0].id;
    app.emit('mode');
    document.body.classList.toggle('mode-studio', m === 'studio');
    if (!document.body.classList.contains('workflow-ui')) {
      $('tab-stage').setAttribute('aria-selected', String(m === 'stage'));
      $('tab-studio').setAttribute('aria-selected', String(m === 'studio'));
    }
    $('studio').hidden = m !== 'studio';
    stage.controls.enabled = m === 'stage';
    stage.setQuality(m === 'studio' ? quality : 1);
    attachTc();
    renderAll();
    navigation?.sync();
  }

  function showPanel(p) {
    $('tab-actors').setAttribute('aria-selected', String(p === 'actors'));
    $('tab-cameras').setAttribute('aria-selected', String(p === 'cameras'));
    $('inspector').hidden = p !== 'actors';
    inspector.hidden = p !== 'cameras';
  }

  function toggleMax(id) {
    maximized = maximized === id ? null : id;
    if (maximized) selectCamera(id); else renderMonitors();
  }

  tc.addEventListener('dragging-changed', (e) => {
    stage.controls.enabled = !e.value && mode === 'stage';
    if (e.value) app.checkpoint();
  });
  tc.addEventListener('objectChange', () => {
    const g = tc.object; const id = app.selectedCameraId;
    if (!g || !camData(id)) return;
    const e = new THREE.Euler().setFromQuaternion(g.quaternion, 'YXZ');
    setCam(id, { position: g.position.toArray().map((v) => Math.max(-50, Math.min(50, r3(v)))), rotation: [r4(e.x), r4(e.y), r4(e.z)] }, false);
  });

  // ---- camera inspector --------------------------------------------------
  function cueFields(c, set) {
    const lines = app.scene.dialogue || [];
    const opts = (v) => options([['', '— none —'], ...lines.flatMap((l) => ['start', 'end'].map((edge) => [`${l.id}|${edge}`,
      `${l.id} ${edge} · ${app.actorName(l.speaker)}: ${String(l.text).slice(0, 28)}`]))], v && typeof v === 'object' ? `${v.lineId}|${v.edge || 'start'}` : '');
    const parse = (v) => { if (!v) return undefined; const [lineId, edge] = v.split('|'); return { lineId, edge }; };
    const when = (v) => { const t = v === undefined ? null : cueTime(v, app.schedule); return t === null ? '' : ` (${fmt(t, 2)} s)`; };
    if (!lines.length) return [];
    return [
      h('label', { for: 'cam-in' }, `In point${when(c.inPoint)}`),
      h('select', { id: 'cam-in', onchange: (e) => set({ inPoint: parse(e.target.value) }) }, opts(c.inPoint)),
      h('label', { for: 'cam-out' }, `Out point${when(c.outPoint)}`),
      h('select', { id: 'cam-out', onchange: (e) => set({ outPoint: parse(e.target.value) }) }, opts(c.outPoint)),
    ];
  }

  function numIn(id, value, min, max, step, onchange, label) {
    return h('input', { id, type: 'number', value: String(Math.round(value * 1000) / 1000), min, max, step, 'aria-label': label, title: label,
      onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onchange(Math.min(max, Math.max(min, v))); } });
  }

  function presetSelect(id) {
    const a = app.actor(app.selectedId);
    return h('select', { id, 'aria-label': 'Add camera from preset', disabled: full(),
      onchange: (e) => { const v = e.target.value; e.target.value = ''; if (v) addPreset(v); } },
    h('option', { value: '' }, `+ Preset${a ? ` · ${a.name}` : ''}…`),
    Object.entries(SHOT_PRESETS).map(([k, p]) => h('option', { value: k }, `${p.name} (${p.focal} mm)`)));
  }

  function cameraForm(c) {
    const fov = fovFromFocal(c.focalLengthMm);
    const set = (patch) => setCam(c.id, patch);
    const a = app.actor(app.selectedId);
    const advanced = [
      h('h3', {}, `CAM ${indexOf(c.id) + 1}${c.setupId ? ` · setup ${c.setupId}` : ''}`),
      h('div', { class: 'form' },
        h('label', { for: 'cam-setup' }, 'Setup ID'),
        h('input', { id: 'cam-setup', type: 'text', value: c.setupId || '', maxlength: 16, placeholder: 'e.g. 90A',
          onchange: (e) => { const v = e.target.value.trim(); set({ setupId: /^[A-Za-z0-9_-]{1,16}$/.test(v) ? v : undefined }); } }),
        ...cueFields(c, set),
        h('label', { for: 'cam-name' }, 'Name'),
        h('input', { id: 'cam-name', type: 'text', value: c.name, maxlength: 40, onchange: (e) => set({ name: e.target.value.trim() || c.id }) }),
        h('label', { for: 'cam-enabled' }, 'Enabled'),
        h('label', { class: 'field-inline' }, h('input', { id: 'cam-enabled', type: 'checkbox', checked: c.enabled, onchange: (e) => set({ enabled: e.target.checked }) }), 'shown in monitors'),
        h('label', {}, 'Position m'),
        h('div', { class: 'row' }, ['x', 'y', 'z'].map((ax, i) => numIn(`cam-p${ax}`, c.position[i], -50, 50, 0.05,
          (v) => set({ position: c.position.map((p, j) => (j === i ? v : p)) }), ax.toUpperCase()))),
        h('label', {}, 'Rotation °'),
        h('div', { class: 'row' }, ['pitch', 'yaw', 'roll'].map((nm, i) => numIn(`cam-r${nm}`, c.rotation[i] / DEG, -180, 180, 1,
          (v) => set({ rotation: c.rotation.map((r, j) => (j === i ? r4(v * DEG) : r)) }), nm[0].toUpperCase() + nm.slice(1)))),
        h('label', { for: 'cam-focal' }, 'Focal length'),
        h('div', { class: 'row' }, numIn('cam-focal', c.focalLengthMm, 8, 300, 1, (v) => set({ focalLengthMm: v }), 'Focal length (mm)'), h('span', { class: 'muted', style: { flex: '0' } }, 'mm')),
        h('span', {}),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'Lens presets' }, LENS_PRESETS.map((f) => h('button', { type: 'button', class: 'chip lens',
          'aria-pressed': String(c.focalLengthMm === f), onclick: () => set({ focalLengthMm: f }) }, `${f} mm`))),
        h('label', {}, 'Field of view'),
        h('span', { id: 'cam-fov', class: 'mono' }, `${fmt(fov.horizontal, 1)}° H × ${fmt(fov.vertical, 1)}° V`),
        h('label', {}, 'Near / far m'),
        h('div', { class: 'row' },
          numIn('cam-near', c.near, 0.01, 10, 0.01, (v) => set({ near: v, far: Math.max(c.far, v + 0.1) }), 'Near clipping plane'),
          numIn('cam-far', c.far, 0.2, 5000, 1, (v) => set({ far: Math.max(v, c.near + 0.1) }), 'Far clipping plane')),
      ),
      h('label', { for: 'cam-note', class: 'block' }, 'Director note'),
      h('textarea', { id: 'cam-note', rows: 2, maxlength: 400, value: c.note || '', placeholder: 'What this setup is for',
        onchange: (e) => set({ note: e.target.value.trim() || undefined }) }),
      h('p', { class: 'note' }, `Full-frame sensor ${SENSOR.width} × ${SENSOR.height} mm (3:2). FOV = 2·atan(sensor ÷ 2·focal). Rotation is pitch / yaw / roll. On the Stage, select Move or Rotate and drag the gizmo handles.`),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', disabled: !a, onclick: () => aimAt(c.id) }, `Aim at ${a?.name || 'actor'}`),
        h('button', { type: 'button', onclick: () => matchView(c.id), title: 'Copy the current Stage orbit view into this camera' }, 'Match Stage view'),
        h('button', { type: 'button', onclick: () => captureOne(c.id) }, 'Capture PNG'),
        h('button', { type: 'button', class: 'danger', onclick: () => removeCamera(c.id) }, `Remove ${c.name}`)),
    ];
    return [
      h('p', { class: 'eyebrow' }, 'AKTUELLE KAMERA'),
      h('h2', {}, c.name),
      h('label', { for: 'camera-lens', class: 'block' }, 'Brennweite'),
      h('div', { class: 'camera-focal' }, numIn('camera-lens', c.focalLengthMm, 8, 300, 1, (v) => set({ focalLengthMm: v }), 'Brennweite in mm'), h('span', { class: 'muted' }, 'mm')),
      h('div', { class: 'chips' }, [24, 35, 50, 85].map((f) => h('button', { type: 'button', class: 'chip lens', 'aria-pressed': String(c.focalLengthMm === f), onclick: () => set({ focalLengthMm: f }) }, `${f} mm`))),
      h('p', { class: 'camera-sensor muted' }, `Sensor · ${c.sensorWidthMm} × ${c.sensorHeightMm} mm`),
      c.note ? h('p', { class: 'camera-purpose' }, c.note) : null,
      h('div', { class: 'camera-actions' },
        h('button', { type: 'button', class: 'ghost', onclick: () => document.getElementById('btn-vf-link').click() }, 'iPhone verbinden'),
        h('button', { type: 'button', class: 'accent', id: 'cam-create-shot', title: 'New shot with this camera, the active take and the playhead (also for iPhone-dropped cameras)', onclick: () => app.shotsUi?.create({ cameraSetupId: c.id, name: `${c.setupId || c.name}`, source: 'camera' }) }, 'Shot anlegen')),
      h('details', { id: 'camera-properties' }, h('summary', {}, 'Kamera im Detail'), advanced),
    ];
  }

  function renderInspector() {
    const list = cams();
    const c = camData(app.selectedCameraId);
    $('cam-count').textContent = `${list.length}/${MAX_CAMERAS}`;
    replaceKeepFocus(inspector, [
      h('details', { id: 'camera-library' }, h('summary', {}, `Kameras verwalten · ${list.length}`),
      h('div', { class: 'panel-head' }, h('h3', {}, 'Cameras'), h('span', { class: 'muted' }, `${list.length}/${MAX_CAMERAS}`)),
      list.length > 0 && h('div', { class: 'actor-tabs', role: 'tablist', 'aria-label': 'Cameras' }, list.map((x, i) => h('button', { type: 'button', role: 'tab',
        class: `cam-tab${x.enabled ? '' : ' off'}`, 'aria-selected': String(x.id === app.selectedCameraId), onclick: () => selectCamera(x.id) }, `${i + 1} · ${x.name}`))),
      h('div', { class: 'btn-row' },
        h('button', { id: 'cam-from-view', type: 'button', class: 'accent', disabled: full(), onclick: addFromView, title: 'New camera at the current Stage orbit view' }, '+ Camera from current view'),
        presetSelect('cam-preset')),
      list.length > MONITOR_SLOTS ? h('p', { class: 'note', id: 'cam-monitored' }, `${list.length} saved setups · the monitors show ${MONITOR_SLOTS} (the selected setup takes the last monitor).`) : null,
      h('p', { class: 'note' }, full() ? `At most ${MAX_CAMERAS} cameras — remove one to add another.` : 'Presets are approximate, actor-relative starting points (selected actor), not exact compositions.')),
      c ? cameraForm(c) : h('p', { class: 'note' }, list.length ? 'Select a camera above, or click a camera gizmo on the Stage.' : 'No cameras yet. Orbit the Stage view to a framing you like and press “Camera from current view”.'),
    ]);
  }

  // ---- stage tools, labels and picture-in-picture ------------------------
  function renderStageTools() {
    const sel = camData(app.selectedCameraId);
    $('btn-cam-add').disabled = full();
    for (const [id, t] of [['btn-cam-move', 'translate'], ['btn-cam-rotate', 'rotate']]) {
      $(id).disabled = !sel || !rig.root.visible;
      $(id).setAttribute('aria-pressed', String(!!sel && tool === t));
    }
    const pip = $('pip');
    pip.hidden = !sel || !sel.enabled || mode !== 'stage';
    if (sel) $('pip-label').textContent = `CAM ${indexOf(sel.id) + 1} · ${sel.name} · ${Math.round(sel.focalLengthMm)} mm`;
    const box = $('cam-labels');
    box.replaceChildren(...cams().map((c, i) => h('button', { type: 'button', class: `cam-label${c.id === app.selectedCameraId ? ' sel' : ''}${c.enabled ? '' : ' off'}`,
      dataset: { id: c.id }, title: c.name, onclick: () => { selectCamera(c.id); showPanel('cameras'); } }, `CAM ${i + 1}`)));
  }

  function updateCamLabels() {
    const box = $('cam-labels');
    box.hidden = !rig.root.visible;
    if (box.hidden) return;
    for (const el of box.children) {
      const g = rig.gizmo(el.dataset.id);
      if (!g) continue;
      const p = stage.project(v3.copy(g.position).add({ x: 0, y: 0.24, z: 0 }));
      el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
      el.style.display = p.visible ? '' : 'none';
    }
  }

  /** Fits a 3:2 frame into `viewEl` and returns its rect relative to the canvas. */
  function fitView(viewEl, frameEl, origin, aspect = ASPECT) {
    const r = viewEl.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    const w = Math.floor(Math.min(r.width, r.height * aspect)); const hh = Math.floor(w / aspect);
    const x = Math.round((r.width - w) / 2); const y = Math.round((r.height - hh) / 2);
    if (frameEl) Object.assign(frameEl.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` });
    return { x: Math.round(r.left - origin.left) + x, y: Math.round(r.top - origin.top) + y, w, h: hh };
  }

  // ---- monitor wall ------------------------------------------------------
  function lensOptions(f) {
    const vals = LENS_PRESETS.includes(f) ? LENS_PRESETS : [...LENS_PRESETS, f].sort((a, b) => a - b);
    return options(vals.map((v) => [String(v), `${Math.round(v * 10) / 10} mm`]), String(f));
  }

  function monitorCell(c, i) {
    const sel = c.id === app.selectedCameraId; const max = maximized === c.id;
    const stop = (e) => e.stopPropagation();
    return h('div', { class: `mon${sel ? ' sel' : ''}${c.enabled ? '' : ' off'}${max ? ' max' : ''}`, dataset: { id: c.id }, role: 'group',
      'aria-label': `CAM ${i + 1} ${c.name}`, tabindex: 0, onkeydown: (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectCamera(c.id); navigation?.start(); } }, onclick: () => { if (!sel) selectCamera(c.id); } },
    h('div', { class: 'mon-head' },
      h('span', { class: 'mon-num' }, c.setupId || `CAM ${i + 1}`),
      h('span', { class: 'mon-live', title: 'Inside this setup\'s in/out range' }, ''),
      h('span', { class: 'mon-name' }, c.name),
      h('select', { class: 'mon-lens', 'aria-label': `Lens for ${c.name}`, onclick: stop, onchange: (e) => setCam(c.id, { focalLengthMm: Number(e.target.value) }) }, lensOptions(c.focalLengthMm)),
      h('button', { type: 'button', class: 'ghost mon-cap', title: 'Capture frame (PNG)', 'aria-label': `Capture frame from ${c.name}`, onclick: (e) => { stop(e); captureOne(c.id); } }, '◉'),
      h('button', { type: 'button', class: 'ghost mon-max', 'aria-pressed': String(max), title: max ? 'Back to 2×2' : 'Maximize',
        'aria-label': max ? 'Back to 2×2 layout' : `Maximize ${c.name}`, onclick: (e) => { stop(e); toggleMax(c.id); } }, max ? '⊟' : '⛶')),
    h('div', { class: 'mon-view', title: 'Klicken & ziehen: umsehen · W/A/S/D: bewegen · Esc: beenden', ondblclick: () => toggleMax(c.id) },
      h('div', { class: 'mon-frame' },
        h('span', { class: 'mon-tc mono' }),
        !c.enabled && h('span', { class: 'mon-off' }, 'Camera disabled'))));
  }

  function emptyCell(i) {
    const first = i === cams().length;
    return h('div', { class: 'mon empty' }, first
      ? h('div', { class: 'mon-add' },
        h('span', { class: 'muted' }, `CAM ${i + 1} — empty`),
        h('button', { type: 'button', class: 'accent', onclick: addFromView }, '+ From Stage view'),
        presetSelect('mon-preset'))
      : h('span', { class: 'muted' }, `CAM ${i + 1}`));
  }

  let lastTc = '';
  function renderMonitors() {
    if (mode !== 'studio') return;
    const list = cams();
    if (maximized && !camData(maximized)) maximized = null;
    const grid = $('monitors');
    grid.classList.toggle('maxed', !!maximized);
    const shown = monitored();
    const focused = focusLayout && !maximized;
    grid.classList.toggle('focus-layout', focused);
    const selected = camData(app.selectedCameraId) || shown[0];
    const main = focused && selected ? monitorCell(selected, list.indexOf(selected)) : null;
    if (main) { main.classList.remove('mon'); main.classList.add('focus-preview', 'focus-main'); }
    grid.replaceChildren(...[main, ...Array.from({ length: MONITOR_SLOTS }, (_, i) => (shown[i] ? monitorCell(shown[i], list.indexOf(shown[i])) : emptyCell(i)))].filter(Boolean));
    if (navigation?.active) grid.querySelector('.focus-main, .mon.sel')?.focus({ preventScroll: true });
    $('st-focus-layout').setAttribute('aria-pressed', String(!focusLayout));
    $('st-focus-layout').textContent = focusLayout ? 'Vier Kameras' : 'Einzelbild';
    lastTc = ''; // new cells start with empty timecodes
    $('st-capture-all').disabled = !list.some((c) => c.enabled);
    $('st-contact').disabled = !list.some((c) => c.enabled);
  }

  function monitorViews() {
    const origin = canvas.getBoundingClientRect();
    const views = [];
    for (const el of $('monitors').children) {
      const c = camData(el.dataset.id);
      if (!c || !c.enabled) continue;
      const rect = fitView(el.querySelector('.mon-view'), el.querySelector('.mon-frame'), origin, c.sensorWidthMm / c.sensorHeightMm);
      if (rect) views.push({ id: c.id, camera: rig.camera(c.id), ...rect });
    }
    return views;
  }

  function render() {
    if (mode === 'studio') {
      lastViews = monitorViews();
      stage.render({ main: false, views: lastViews, hide: editorObjects() });
      const tcText = `t ${app.time.toFixed(2)} s`;
      if (tcText !== lastTc) {
        for (const el of document.querySelectorAll('.mon-tc')) el.textContent = tcText;
        $('st-clock').textContent = tcText; lastTc = tcText;
        for (const el of $('monitors').children) {
          const c = camData(el.dataset.id); const live = c ? cameraLive(c, app.schedule, app.time) : null;
          el.classList.toggle('live', live === true);
          const tag = el.querySelector('.mon-live'); if (tag) tag.textContent = live === null ? '' : live ? '● IN' : 'out';
        }
      }
      return;
    }
    const views = [];
    const sel = camData(app.selectedCameraId);
    if (sel?.enabled && !$('pip').hidden) {
      const rect = fitView($('pip-view'), null, canvas.getBoundingClientRect(), sel.sensorWidthMm / sel.sensorHeightMm);
      if (rect) views.push({ id: sel.id, camera: rig.camera(sel.id), ...rect });
    }
    lastViews = views;
    stage.render({ main: true, views, hide: editorObjects() });
    updateCamLabels();
  }

  // ---- capture -----------------------------------------------------------
  const timeTag = () => ($('st-time').checked ? `_t${app.time.toFixed(2)}s` : '');
  function fileName(c) {
    const slug = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || c.id;
    const t = app.take?.(); const sc = (app.scene.meta?.title || '').match(/Scene\s*\d+/i)?.[0].replace(/\s+/g, '').toLowerCase();
    return `${sc ? `${sc}_` : ''}${t ? `take-${t.label.toLowerCase()}_` : ''}cam${indexOf(c.id) + 1}_${c.setupId ? `${c.setupId.toLowerCase()}_` : ''}${slug}${timeTag()}.png`;
  }
  const captureCanvas = (id, [w, hh] = CAPTURE) => { // largest frame of the camera's sensor aspect inside w × hh
    const c = camData(id); const a = c ? c.sensorWidthMm / c.sensorHeightMm : ASPECT; const cw = Math.min(w, Math.round(hh * a));
    return stage.capture(rig.camera(id), cw, Math.round(cw / a), editorObjects());
  };
  async function download(cv, name) {
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000); // slow runners start downloads late
    return name;
  }
  async function captureOne(id) {
    const c = camData(id);
    if (!c) return null;
    const name = await download(captureCanvas(id), fileName(c));
    app.toast(`Saved ${name}`);
    return name;
  }
  async function captureAll() {
    // render every camera at the same instant first, then save
    const shots = cams().filter((c) => c.enabled).map((c) => [captureCanvas(c.id), fileName(c)]);
    const names = [];
    for (const [cv, name] of shots) { names.push(await download(cv, name)); await new Promise((r) => setTimeout(r, 400)); }
    app.toast(`Saved ${names.length} PNG(s): ${names.join(', ')}`);
    return names;
  }
  async function contactSheet() {
    const [W, H] = SHEET_TILE;
    const sheet = document.createElement('canvas');
    sheet.width = W * 2; sheet.height = H * 2;
    const g = sheet.getContext('2d');
    g.fillStyle = '#090b0f'; g.fillRect(0, 0, sheet.width, sheet.height);
    const t = app.time.toFixed(2);
    monitored().forEach((c, i) => {
      const x = (i % 2) * W; const y = Math.floor(i / 2) * H;
      if (c.enabled) g.drawImage(captureCanvas(c.id, SHEET_TILE), x, y);
      g.fillStyle = '#000000b0'; g.fillRect(x, y + H - 34, W, 34);
      g.fillStyle = '#f2b13c'; g.font = '600 18px system-ui, sans-serif';
      g.fillText(`CAM ${i + 1} · ${c.name} · ${Math.round(c.focalLengthMm)} mm · t ${t} s${c.enabled ? '' : ' · disabled'}`, x + 12, y + H - 11);
      g.strokeStyle = '#2a323d'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, W - 2, H - 2);
    });
    const name = await download(sheet, `contact-sheet${timeTag()}.png`);
    app.toast(`Saved ${name}`);
    return name;
  }

  // ---- wiring ------------------------------------------------------------
  function renderAll() { renderInspector(); renderStageTools(); renderMonitors(); }

  $('tab-stage').onclick = () => setMode('stage');
  $('tab-studio').onclick = () => setMode('studio');
  $('tab-actors').onclick = () => showPanel('actors');
  $('tab-cameras').onclick = () => showPanel('cameras');
  $('btn-cam-add').onclick = addFromView;
  $('btn-gizmos').onclick = (e) => {
    rig.setVisible(!rig.root.visible);
    e.currentTarget.setAttribute('aria-pressed', String(rig.root.visible));
    attachTc(); renderStageTools();
  };
  $('btn-cam-move').onclick = () => { tool = tool === 'translate' ? null : 'translate'; attachTc(); renderStageTools(); };
  $('btn-cam-rotate').onclick = () => { tool = tool === 'rotate' ? null : 'rotate'; attachTc(); renderStageTools(); };
  $('pip-open').onclick = () => { maximized = app.selectedCameraId; setMode('studio'); };
  $('st-add-view').onclick = addFromView;
  const layoutToggle = h('button', { id: 'st-focus-layout', type: 'button', 'aria-pressed': 'false', onclick: () => { focusLayout = !focusLayout; maximized = null; renderMonitors(); } }, 'Vier Kameras');
  document.querySelector('.studio-bar').prepend(layoutToggle);
  $('st-capture-all').onclick = () => captureAll();
  $('st-contact').onclick = () => contactSheet();
  $('st-quality').replaceChildren(...options(QUALITY, '1'));
  $('st-quality').onchange = (e) => { quality = Number(e.target.value); if (mode === 'studio') stage.setQuality(quality); };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mode === 'studio' && maximized) { maximized = null; renderMonitors(); }
  });
  app.on('scene', () => {
    if (app.selectedCameraId && !camData(app.selectedCameraId)) app.selectedCameraId = null;
    rig.sync(cams(), app.selectedCameraId);
    attachTc();
    if (!navigation?.committing) renderAll();
  });
  app.on('select', () => { renderInspector(); });

  navigation = initCameraControls(app, {
    camera: () => camData(app.selectedCameraId),
    select: selectCamera,
    available: () => mode === 'studio' && !app.phoneMode && !app.board?.open && !app.viewfinder?.open && !app.vflinkUi?.live.open && !app.compare?.open && !app.workspace?.landingOpen,
    preview: (draft) => rig.sync(cams().map((c) => c.id === draft?.id ? draft : c), app.selectedCameraId),
    commit: (id, patch) => setCam(id, patch),
    refresh: () => {
      // Keep controls and monitor nodes stable across release and focus changes.
      const c = camData(app.selectedCameraId);
      if (c) {
        const values = { 'camera-lens': c.focalLengthMm, 'cam-focal': c.focalLengthMm };
        ['x', 'y', 'z'].forEach((ax, i) => { values[`cam-p${ax}`] = c.position[i]; });
        ['pitch', 'yaw', 'roll'].forEach((ax, i) => { values[`cam-r${ax}`] = c.rotation[i] / DEG; });
        for (const [id, value] of Object.entries(values)) if ($(id)) $(id).value = String(Math.round(value * 1000) / 1000);
        const fov = fovFromFocal(c.focalLengthMm);
        if ($('cam-fov')) $('cam-fov').textContent = `${fmt(fov.horizontal, 1)}° H × ${fmt(fov.vertical, 1)}° V`;
        for (const chip of inspector.querySelectorAll('.chip.lens')) chip.setAttribute('aria-pressed', String(Number(chip.textContent.split(' ')[0]) === c.focalLengthMm));
      }
      if (c) for (const cell of $('monitors').children) {
        if (cell.dataset.id === c.id) cell.querySelector('.mon-lens')?.replaceChildren(...lensOptions(c.focalLengthMm));
      }
    },
    focus: () => ($('monitors').querySelector('.focus-main, .mon.sel'))?.focus({ preventScroll: true }),
  });

  rig.sync(cams(), null);
  return {
    updateControls: (dt) => navigation.update(dt),
    get mode() { return mode; },
    get maximized() { return maximized; },
    rig, render, pointerDown, editorObjects, viewCamera, heads, setMode, selectCamera, showPanel,
    views: () => lastViews.map(({ id, x, y, w, h: hh }) => ({ id, x, y, w, h: hh })),
    captureCanvas, captureOne, captureAll, contactSheet,
  };

  function pointerDown(ev) {
    if (tc.dragging || (tc.object && tc.axis)) return true;
    if (!rig.root.visible) return false;
    const id = stage.pick(ev, rig.pickables(), 'cameraId');
    if (!id) return false;
    selectCamera(id);
    showPanel('cameras');
    return true;
  }
}
