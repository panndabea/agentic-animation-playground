// Explicit desktop camera operation. A held key chord / mouse drag previews a
// pose on the rig and commits once on release through the existing edit route.
import { navigateCamera, lookCamera, smoothLookInput } from '../core/camera-navigation.js';
import { h } from './dom.js';

const AXES = {
  KeyW: ['forward', 1], KeyS: ['forward', -1],
  KeyD: ['right', 1], KeyA: ['right', -1],
  KeyR: ['up', 1], KeyF: ['up', -1],
  ArrowUp: ['pitch', 1], ArrowDown: ['pitch', -1],
  ArrowLeft: ['yaw', 1], ArrowRight: ['yaw', -1],
  KeyQ: ['roll', 1], KeyE: ['roll', -1],
};
const editing = (target) => target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');

export function initCameraControls(app, { camera, select, available, preview, commit, refresh, focus }) {
  const studio = document.getElementById('studio');
  const monitors = document.getElementById('monitors');
  const keys = new Map();
  let active = false; let draft = null; let drag = null;
  let fine = false; let fast = false; let committing = false;
  let speed = 1; let flight = false;
  let lookVelocity = {};
  const turning = () => !!(lookVelocity.pitch || lookVelocity.yaw);

  const toggle = h('button', { id: 'camera-drive', type: 'button', 'aria-pressed': 'false',
    onclick: () => { if (active) stop(); else start(); } }, 'Kamera steuern');
  const helpToggle = h('button', { id: 'camera-drive-help-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'camera-drive-help',
    onclick: () => showHelp(help.hidden) }, 'Tasten & Hilfe');
  const status = h('span', { id: 'camera-drive-status', role: 'status' });
  const help = h('section', { id: 'camera-drive-help', class: 'camera-drive-help', 'aria-labelledby': 'camera-drive-help-title', hidden: true },
    h('div', { class: 'camera-drive-help-head' }, h('h3', { id: 'camera-drive-help-title' }, 'Kamera steuern'),
      h('button', { type: 'button', class: 'ghost', 'aria-label': 'Kamerahilfe schließen', onclick: () => { showHelp(false); helpToggle.focus(); } }, '✕')),
    status,
    h('div', { class: 'camera-drive-settings' },
      h('label', {}, 'Bewegung ', h('select', { id: 'camera-drive-mode', 'aria-label': 'Kamerabewegung', onchange: (e) => { flight = e.target.value === 'flight'; focus(); } },
        h('option', { value: 'ground' }, 'Bodenfahrt'), h('option', { value: 'flight' }, 'Freier Flug'))),
      h('label', {}, 'Tempo ', h('select', { id: 'camera-drive-speed', 'aria-label': 'Kameratempo', onchange: (e) => { speed = Number(e.target.value); focus(); } },
        [0.25, 1, 3].map((v) => h('option', { value: String(v), selected: v === 1 }, `${v} m/s`)))),
      h('button', { type: 'button', id: 'camera-drive-level', onclick: () => {
        finish(); const c = camera(); if (!c || !c.rotation[2]) return;
        save({ rotation: [c.rotation[0], c.rotation[1], 0] }); focus();
      } }, 'Horizont gerade')),
    h('dl', { class: 'camera-drive-keys' }, [
      ['W / S', 'Vor / zurück'], ['A / D', 'Seitlich bewegen'], ['R / F', 'Hoch / runter'],
      ['↑ ↓ ← →', 'Neigen / schwenken'], ['Q / E', 'Rollen'], ['+ / −', 'Brennweite'],
    ].map(([key, label]) => h('div', {}, h('dt', {}, h('kbd', {}, key)), h('dd', {}, label)))),
    h('p', {}, 'Maus im Bild ziehen: umsehen · Shift: schnell · ⌥ Option: fein · ⌘ Z: Undo · Esc: Hilfe schließen. ',
      'Eine Bewegung = ein Undo-Schritt. Position wird gespeichert; keine Fahrtaufnahme.'));
  const bar = document.querySelector('.studio-bar');
  bar.insertBefore(h('div', { class: 'camera-drive-tools' }, toggle, helpToggle), document.getElementById('st-clock'));
  bar.append(help);

  function fitHelp() {
    if (help.hidden) return;
    const room = studio.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom - 14;
    help.style.maxHeight = `${Math.max(0, Math.min(420, room))}px`;
  }
  new ResizeObserver(fitHelp).observe(studio);

  function showHelp(show) {
    help.hidden = !show;
    helpToggle.setAttribute('aria-expanded', String(show));
    if (show) {
      keys.clear(); releaseDrag(); finish();
      document.getElementById('studio-options').open = false; fitHelp();
    }
  }

  function sync() {
    const c = camera();
    toggle.disabled = !available() || !c?.enabled;
    helpToggle.disabled = toggle.disabled;
    toggle.setAttribute('aria-pressed', String(active));
    toggle.textContent = active ? 'Steuerung aktiv · Esc' : 'Kamera steuern';
    status.textContent = c ? `${c.setupId || c.name} · ${active ? 'Steuerung aktiv' : 'Zum Steuern ins Kamerabild klicken'}` : '';
    studio.classList.toggle('camera-driving', active);
  }

  function save(patch) {
    committing = true;
    try { commit(camera().id, patch); } finally { committing = false; }
    refresh();
  }

  function finish(saveDraft = true) {
    lookVelocity = {};
    const next = draft;
    draft = null;
    if (next && saveDraft && camera()?.id === next.id) {
      save({ position: next.position, rotation: next.rotation, focalLengthMm: next.focalLengthMm });
    } else if (next) preview(null);
  }

  function releaseDrag() {
    if (!drag) return;
    const { el, pointerId } = drag; drag = null;
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
  }

  function stop(saveDraft = true) {
    keys.clear(); fine = false; fast = false; releaseDrag();
    finish(saveDraft); active = false; showHelp(false); sync();
  }

  function start() {
    if (!available() || !camera()?.enabled) return;
    active = true; showHelp(false); sync(); focus();
  }

  function change(patch) {
    const c = draft || camera();
    if (!c) return;
    if (Object.entries(patch).every(([key, value]) => JSON.stringify(c[key]) === JSON.stringify(value))) return;
    draft = { ...c, ...patch }; preview(draft);
  }

  function update(dt) {
    if (!active) return;
    if (!available() || !camera()?.enabled) { stop(); return; }
    if (!keys.size && !turning()) return;
    const input = {};
    for (const [axis, sign] of keys.values()) input[axis] = (input[axis] || 0) + sign;
    const smooth = smoothLookInput(lookVelocity, input, dt);
    lookVelocity = smooth.velocity;
    change(navigateCamera(draft || camera(), { ...input, ...smooth.input }, dt, { speed, flight, fine, fast }));
    if (!keys.size && !drag && !turning()) finish();
  }

  function selectedView(target) {
    const el = target instanceof Element ? target.closest('.mon-view') : null;
    return el?.parentElement.dataset.id === camera()?.id ? el : null;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !help.hidden) {
      e.preventDefault(); e.stopImmediatePropagation(); showHelp(false); helpToggle.focus(); return;
    }
    if (!active) return;
    if (e.metaKey || e.ctrlKey) {
      keys.clear(); releaseDrag(); finish(); return; // let native/app shortcuts run
    }
    if (!studio.contains(e.target) || editing(e.target) || !available()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); toggle.focus(); return; }
    if (!help.hidden) return;
    fine = e.altKey; fast = e.shiftKey;
    const axis = AXES[e.code] || (['+', '='].includes(e.key) ? ['zoom', 1] : ['-', '−'].includes(e.key) ? ['zoom', -1] : null);
    if (!axis) return;
    e.preventDefault(); e.stopImmediatePropagation();
    keys.set(e.code, axis);
  }, true);
  window.addEventListener('keyup', (e) => {
    if (!active) return;
    fine = e.altKey; fast = e.shiftKey;
    if (!keys.delete(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!keys.size && !drag && !turning()) finish();
  }, true);

  monitors.addEventListener('pointerdown', (e) => {
    const view = e.target instanceof Element ? e.target.closest('.mon-view') : null;
    const id = view?.parentElement.dataset.id;
    if (!available() || !id || ![0, 2].includes(e.button)) return;
    if (id !== camera()?.id) select(id);
    if (!camera()?.enabled) return;
    e.preventDefault(); start();
    // Selection may rebuild monitor cells. Capture on the stable grid so the
    // very first drag also works when it starts in a different camera's image.
    drag = { el: monitors, pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    monitors.setPointerCapture(e.pointerId);
  });
  monitors.addEventListener('pointermove', (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    change(lookCamera(draft || camera(), dx, dy, e.altKey));
  });
  const endDrag = (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    releaseDrag(); if (!keys.size && !turning()) finish();
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) monitors.addEventListener(name, endDrag);
  monitors.addEventListener('contextmenu', (e) => { if (active && (drag || selectedView(e.target))) e.preventDefault(); });
  monitors.addEventListener('dblclick', (e) => {
    if (active && selectedView(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('focusin', (e) => {
    if (!help.hidden && !studio.contains(e.target)) showHelp(false);
    if (!active || committing) return;
    if (!studio.contains(e.target)) stop();
    else if (editing(e.target)) { keys.clear(); releaseDrag(); finish(); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!help.hidden && !help.contains(e.target) && e.target !== helpToggle) showHelp(false);
    if (!active || committing || selectedView(e.target)) return;
    keys.clear(); releaseDrag(); finish();
    if (!studio.contains(e.target)) stop();
  }, true);
  window.addEventListener('blur', () => stop());
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  app.on('drawer', (name) => { if (name) stop(); });
  // External scene edits/undo, imports and Take changes invalidate a live preview.
  app.on('scene', () => { if (!committing) stop(false); });
  sync();
  return { update, sync, start, stop, get active() { return active; }, get committing() { return committing; } };
}
