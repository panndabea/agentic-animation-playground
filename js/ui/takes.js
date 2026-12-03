// Takes drawer, active-take header and the side-by-side take comparison. Every take is evaluated from the
// one base scene + its overlay; comparison poses the shared actor/prop views from each take's own evaluated
// state in turn and renders both through the one renderer (no per-take simulation, no copied assets).
import * as THREE from 'three';
import { h, fill } from './dom.js';
import { takeTitle, describeChanges, derivedChanges, syncEvents, eventSync, deepEqual } from '../core/takes.js';
import { sceneHealth } from '../core/health.js';
import { fovFromFocal } from '../core/camera.js';

const $ = (id) => document.getElementById(id);
const CATEGORIES = ['Blocking', 'Timing', 'Reactions', 'Props', 'Cameras', 'Director Notes'];
const when = (iso) => { try { return new Date(iso).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }); } catch { return iso || ''; } };
const sceneLabel = (scene) => { const t = scene?.meta?.title || ''; return t.match(/Scene\s*\d+/i)?.[0] || t || 'Scene'; };
const rel = (s) => `${s > 0.005 ? '+' : s < -0.005 ? '−' : '±'}${Math.abs(s).toFixed(2)} s`;

export function initTakes(app, { stage }) {
  // ---- schedule cache: one compiled schedule per (take, base revision, take revision) -------------
  const cache = new Map();
  function evaluated(id) {
    const t = app.takes().find((x) => x.id === id);
    if (!t) return null;
    if (t.id === app.take()?.id) return { take: t, scene: app.scene, schedule: app.schedule, stale: app.stale };
    const key = `${t.id}|${app.base.meta?.revision || 0}|${t.rev || 0}|${JSON.stringify(t.operations).length}`;
    const hit = cache.get(t.id);
    if (hit?.key === key) return hit.value;
    const scene = app.sceneOfTake(id);
    const value = { take: t, scene, schedule: app.compileTake(scene), stale: scene.__stale || [] };
    cache.set(t.id, { key, value });
    return value;
  }
  const healthOf = (ev) => (ev ? sceneHealth(ev.scene, ev.schedule) : []);

  // ---- header ---------------------------------------------------------------------------------
  function renderIndicator() {
    const el = $('take-indicator');
    const t = app.take();
    el.hidden = !t;
    if (!t) return;
    el.textContent = `${sceneLabel(app.scene)} / ${takeTitle(t)}`;
    el.setAttribute('aria-label', el.textContent);
    el.dataset.short = `Take ${t.label}`;
    el.title = `Active take: ${takeTitle(t)}${app.takes().length > 1 ? ` · ${app.takes().length} takes` : ''} — open the Takes drawer`;
  }

  // ---- drawer -----------------------------------------------------------------------------------
  const body = $('takes-body');
  const isOpen = () => !$('takes-drawer').hidden;
  function render() {
    renderIndicator();
    if (!isOpen()) return;
    const t = app.take();
    if (!t) { fill(body, h('p', { class: 'note' }, 'Takes are available in projects on the desktop.')); return; }
    const list = app.takes();
    $('takes-count').textContent = String(list.length);
    fill(body,
      h('div', { class: 'take-tools' },
        h('button', { id: 'take-new', type: 'button', class: 'accent', onclick: () => newTake(t.id) }, '+ New take'),
        h('button', { id: 'take-compare', type: 'button', disabled: list.length < 2, onclick: () => compare.show() }, 'Compare takes…'),
        h('label', { class: 'field-inline' }, 'Edits go to',
          h('select', { id: 'take-scope', onchange: (e) => { app.editScope = e.target.value; render(); app.emit('take'); } },
            h('option', { value: 'take', selected: app.editScope === 'take' }, app.isRootTake(t) ? `Take ${t.label} (= base scene)` : `Take ${t.label} only`),
            h('option', { value: 'base', selected: app.editScope === 'base' }, 'Base scene (all takes)'))),
        h('label', { class: 'field-inline' }, 'Camera edits',
          h('select', { id: 'take-camscope', onchange: (e) => { app.cameraScope = e.target.value; render(); } },
            h('option', { value: 'shared', selected: app.cameraScope === 'shared' }, 'Shared by all takes'),
            h('option', { value: 'take', selected: app.cameraScope === 'take' }, `Take ${t.label} only`)))),
      app.editScope === 'base' ? h('p', { class: 'notice warn', id: 'take-base-warn' }, 'Base-scene mode: edits change every take that does not override the same value. Switch back to “Take only” for variations.') : null,
      h('ul', { class: 'take-list', id: 'take-list' }, list.map((x) => takeCard(x, x.id === t.id))),
      activeDetails(t));
  }

  function takeCard(t, active) {
    const parent = app.takes().find((x) => x.id === t.baseTakeId);
    const ev = evaluated(t.id);
    return h('li', { class: `take-card${active ? ' active' : ''}`, dataset: { take: t.id } },
      h('div', { class: 'take-head' },
        h('span', { class: 'take-label' }, t.label),
        h('strong', { class: 'take-name' }, t.name),
        active ? h('span', { class: 'chip chip-on' }, 'active') : null,
        ev?.stale.length ? h('span', { class: 'chip chip-warn', title: 'Overrides that no longer match the base scene are not applied' }, `${ev.stale.length} outdated`) : null),
      t.description ? h('p', { class: 'note' }, t.description) : null,
      h('p', { class: 'take-meta mono' }, `${t.id} · ${parent ? `from Take ${parent.label}` : 'base'} · base rev ${t.sceneRevision ?? 0} · ${t.operations.length} override(s) · created ${when(t.createdAt)} · edited ${when(t.updatedAt)}`),
      h('div', { class: 'btn-row' },
        active ? null : h('button', { type: 'button', class: 'take-activate', onclick: () => app.setActiveTake(t.id) }, 'Activate'),
        h('button', { type: 'button', class: 'take-dup', onclick: () => newTake(t.id, `${t.name} (copy)`) }, 'Duplicate'),
        h('button', { type: 'button', class: 'take-rename', onclick: () => {
          const name = prompt('Take name', t.name); if (name === null || !name.trim()) return;
          const description = prompt('Description (optional)', t.description || ''); app.updateTake(t.id, { name: name.trim().slice(0, 80), ...(description === null ? {} : { description: description.slice(0, 300) }) });
        } }, 'Rename'),
        h('button', { type: 'button', class: 'take-export', onclick: () => exportTake(t) }, 'Export'),
        h('button', { type: 'button', class: 'ghost take-delete', disabled: app.takes().length < 2, onclick: () => { if (confirm(`Delete ${takeTitle(t)}? The base scene, shared assets and other takes are kept.`)) app.deleteTake(t.id); } }, 'Delete')),
      h('label', { class: 'take-notes-l' }, 'Take notes',
        h('textarea', { class: 'take-notes', rows: 2, value: t.notes || '', placeholder: 'Director notes for this take…', onchange: (e) => app.updateTake(t.id, { notes: e.target.value.slice(0, 2000) }) })));
  }

  function activeDetails(t) {
    const parent = app.takes().find((x) => x.id === t.baseTakeId);
    const ref = parent ? evaluated(parent.id) : null;
    const me = evaluated(t.id);
    const stale = me.stale;
    return h('div', { class: 'take-details' },
      stale.length ? h('section', { id: 'take-stale' },
        h('h3', {}, `Outdated overrides · ${stale.length}`),
        h('p', { class: 'note' }, 'The base scene changed where this take overrides it. These overrides are not applied until you decide.'),
        h('ul', { class: 'warns' }, stale.map((s) => h('li', {}, `${s.target}: ${s.reason}`))),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', id: 'take-rebase', onclick: () => app.resolveStale(t.id, 'rebase') }, 'Re-apply on current base'),
          h('button', { type: 'button', class: 'ghost', onclick: () => app.resolveStale(t.id, 'drop') }, 'Drop outdated overrides'))) : null,
      ref ? h('section', { id: 'take-diff' }, h('h3', {}, `Differences to Take ${parent.label}`), diffView(ref, me, (c) => navigate(c, t.id))) : null,
      h('section', { id: 'take-history' },
        h('h3', {}, `History · Take ${t.label}`),
        t.log.length ? h('ol', { class: 'take-log' }, [...t.log].reverse().slice(0, 40).map((e) => h('li', {},
          h('span', { class: 'mono note' }, `${when(e.at)} `), e.scope === 'base' ? h('span', { class: 'chip' }, 'base') : null, ` ${e.text} `,
          e.provenance?.direction ? h('span', { class: 'note' }, `· from “${String(e.provenance.direction).slice(0, 60)}”`) : null,
          e.ops?.length ? h('button', { type: 'button', class: 'ghost take-revert', onclick: () => revert(e) }, 'Revert') : null)))
          : h('p', { class: 'note' }, 'No changes in this take yet. Undo (Ctrl+Z) steps back within the active take; a new take keeps the current one intact.')));
  }

  function revert(e) {
    const res = app.revertEntry(e.id);
    if (!res) return;
    app.toast(res.conflicts.length ? `Reverted ${res.done.length} change(s); ${res.conflicts.length} not reverted: ${res.conflicts.map((c) => c.reason).join('; ')}` : `Reverted: ${e.text}`, !!res.conflicts.length);
  }

  /** Authored vs derived differences between two evaluated takes, grouped by film category. */
  function diffView(a, b, onPick) {
    const authored = describeChanges(a.scene, b.scene);
    const derived = derivedChanges(a.schedule, b.schedule, b.scene, authored);
    if (!authored.length && !derived.length) return h('p', { class: 'note' }, 'No differences.');
    return h('div', { class: 'diff' }, CATEGORIES.map((cat) => {
      const au = authored.filter((c) => c.category === cat); const de = derived.filter((c) => c.category === cat);
      if (!au.length && !de.length) return null;
      const item = (c) => h('li', { class: `diff-${c.kind}` }, h('button', { type: 'button', class: 'linklike', onclick: () => onPick(c) }, h('span', { class: 'chip' }, c.kind), ` ${c.text}`));
      return h('div', { class: 'diff-cat', dataset: { cat } }, h('strong', {}, cat), h('ul', {}, au.map(item), de.slice(0, 12).map(item)));
    }));
  }

  function navigate(c, takeId) {
    if (takeId && takeId !== app.take()?.id) app.setActiveTake(takeId, { quiet: true });
    if (c.actionId && app.schedule.segById.has(c.actionId)) { app.selectSeg(c.actionId); app.seek(app.schedule.segById.get(c.actionId).start); return; }
    if (c.actorId) app.select(c.actorId);
    const ev = c.eventId && app.schedule.events.find((e) => e.id === c.eventId);
    if (ev) app.seek(ev.time);
    else if (c.ruleId) { const s = app.schedule.segments.find((x) => x.ruleId === c.ruleId || String(x.id).startsWith(`rx:${c.ruleId}`)); if (s) { app.selectSeg(s.id); app.seek(s.start); } }
  }

  function newTake(fromId, preset) {
    const name = prompt('Name for the new take (optional)', preset || '');
    if (name === null) return;
    app.createTake({ name, fromId });
  }

  async function exportTake(t) {
    const data = { format: 'agentic-animation-playground/take', version: 1, exportedAt: new Date().toISOString(), project: app.project?.title || null,
      baseRevision: Number(app.base.meta?.revision) || 0, take: JSON.parse(JSON.stringify({ ...t })) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: `${(app.project?.title || 'scene').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}_take-${t.label.toLowerCase()}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ---- comparison ----------------------------------------------------------------------------------
  const cmp = { open: false, a: null, b: null, sync: 'event', eventId: null, t: 0, playing: false, camId: 'stage', same: true, last: 0 };
  const own = new Map(); // per-take camera objects when "Same camera" is off
  function camFor(ev, id) {
    if (id === 'stage') return stage.camera;
    const live = app.studio.rig.camera?.(id);
    const data = (ev.scene.cameras || []).find((c) => c.id === id);
    if (cmp.same || ev.take.id === app.take()?.id || !data) return live || null;
    let cam = own.get(ev.take.id);
    if (!cam) { cam = new THREE.PerspectiveCamera(); cam.rotation.order = 'YXZ'; own.set(ev.take.id, cam); }
    cam.position.fromArray(data.position); cam.rotation.set(data.rotation[0], data.rotation[1], data.rotation[2], 'YXZ');
    cam.fov = fovFromFocal(data.focalLengthMm, { width: data.sensorWidthMm, height: data.sensorHeightMm }).vertical;
    cam.aspect = data.sensorWidthMm / data.sensorHeightMm; cam.near = data.near; cam.far = data.far;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    return cam;
  }
  function aspectOf(ev, id) { const c = (ev.scene.cameras || []).find((x) => x.id === id); return c ? c.sensorWidthMm / c.sensorHeightMm : null; }
  function rectIn(el, origin, aspect) {
    const r = el.getBoundingClientRect();
    let w = r.width; let hh = r.height;
    if (aspect) { if (w / hh > aspect) w = hh * aspect; else hh = w / aspect; }
    if (w < 4 || hh < 4) return null;
    return { x: Math.round(r.left - origin.left + (r.width - w) / 2), y: Math.round(r.top - origin.top + (r.height - hh) / 2), w: Math.round(w), h: Math.round(hh) };
  }

  /** Absolute scene times for both sides at the shared playhead (null = side cannot be shown, e.g. missing event). */
  function sideTimes(A, B) {
    if (cmp.sync === 'timecode') return { tA: cmp.t, tB: cmp.t, sync: null };
    const s = eventSync(A.schedule, B.schedule, cmp.eventId);
    return { tA: s.timeA === null ? null : s.timeA + cmp.t, tB: s.timeB === null ? null : s.timeB + cmp.t, sync: s };
  }

  const el = $('compare');
  const compare = {
    get open() { return cmp.open; },
    state: () => ({ ...cmp }),
    show(a, b) {
      const list = app.takes();
      if (list.length < 2) return app.toast('Create a second take first.', true);
      app.vflinkUi?.live.setOpen(false);
      const act = app.take();
      cmp.b = b || act.id;
      cmp.a = a || (act.baseTakeId && list.some((t) => t.id === act.baseTakeId) ? act.baseTakeId : list.find((t) => t.id !== cmp.b).id);
      if (cmp.a === cmp.b) cmp.a = list.find((t) => t.id !== cmp.b).id;
      const evs = syncEvents(evaluated(cmp.a).schedule);
      cmp.eventId = cmp.eventId && evs.some((e) => e.id === cmp.eventId) ? cmp.eventId : (evs.find((e) => e.name === 'lackner.table_slam.impact') || evs.find((e) => /impact|contact/.test(e.event)) || evs[0])?.id || null;
      if (!cmp.eventId) cmp.sync = 'timecode';
      cmp.t = cmp.sync === 'event' ? -2 : app.time;
      cmp.open = true; cmp.playing = false; el.hidden = false; document.body.classList.add('compare-open');
      app.pause();
      build();
    },
    hide() { app.hideCompareViews(); cmp.open = false; cmp.playing = false; el.hidden = true; document.body.classList.remove('compare-open'); },
    set(patch) { Object.assign(cmp, patch); build(); },
    render() {
      if (!cmp.open) return false;
      const A = evaluated(cmp.a); const B = evaluated(cmp.b);
      if (!A || !B) { compare.hide(); return false; }
      const now = performance.now();
      if (cmp.playing) { cmp.t += Math.min(0.1, (now - cmp.last) / 1000); if (cmp.t > range().max) { cmp.t = range().max; cmp.playing = false; updateControls(); } }
      cmp.last = now;
      const { tA, tB, sync } = sideTimes(A, B);
      const origin = stage.renderer.domElement.getBoundingClientRect();
      const hide = app.studio.editorObjects();
      let first = true;
      for (const [ev, t, side] of [[A, tA, 'a'], [B, tB, 'b']]) {
        const pane = el.querySelector(`.cmp-pane[data-side="${side}"] .cmp-view`);
        const cam = camFor(ev, cmp.camId);
        const rect = pane && rectIn(pane, origin, cmp.camId === 'stage' ? null : aspectOf(ev, cmp.camId));
        caption(side, ev, t, sync);
        if (t === null || !cam || !rect) { if (first) { stage.render({ main: false, views: [], clear: true }); first = false; } continue; }
        const st = app.poseAt(ev.scene, ev.schedule, Math.max(0, t));
        lines(side, st);
        let restore = null;
        if (cam === stage.camera) { restore = cam.aspect; cam.aspect = rect.w / rect.h; cam.updateProjectionMatrix(); }
        stage.render({ main: false, views: [{ camera: cam, ...rect }], hide, clear: first });
        if (restore !== null) { cam.aspect = restore; cam.updateProjectionMatrix(); }
        first = false;
      }
      const ph = el.querySelector('#cmp-scrub');
      if (ph && document.activeElement !== ph) ph.value = String(cmp.t);
      const clock = el.querySelector('#cmp-clock');
      if (clock) clock.textContent = cmp.sync === 'event' ? `${rel(cmp.t)} from event` : `t ${cmp.t.toFixed(2)} s`;
      return true;
    },
  };
  app.compare = compare;

  function range() {
    const A = evaluated(cmp.a); const B = evaluated(cmp.b);
    const end = Math.max(A.schedule.duration || 0, B.schedule.duration || 0) + 1.5;
    if (cmp.sync === 'timecode') return { min: 0, max: end };
    const s = eventSync(A.schedule, B.schedule, cmp.eventId);
    const t0 = Math.min(...[s.timeA, s.timeB].filter((x) => x !== null), 0);
    return { min: -Math.max(...[s.timeA, s.timeB].filter((x) => x !== null), 0), max: Math.max(1, end - t0) };
  }

  function caption(side, ev, t, sync) {
    const box = el.querySelector(`.cmp-pane[data-side="${side}"] .cmp-cap`);
    if (!box) return;
    const missing = sync && !sync.ok && sync.missing.includes(side.toUpperCase());
    const text = missing ? `Event “${sync.name}” does not occur in Take ${ev.take.label} — nothing to align, no substitute event is used.`
      : t === null ? '' : `Take ${ev.take.label} · scene time ${t.toFixed(2)} s${sync ? ` · event at ${(side === 'a' ? sync.timeA : sync.timeB).toFixed(2)} s` : ''}`;
    if (box.textContent !== text) { box.textContent = text; box.classList.toggle('miss', !!missing); }
  }
  function lines(side, st) {
    const box = el.querySelector(`.cmp-pane[data-side="${side}"] .cmp-lines`);
    const key = (st.lines || []).map((l) => l.id).join(',');
    if (!box || box.dataset.key === key) return;
    box.dataset.key = key;
    fill(box, (st.lines || []).map((l) => h('div', {}, h('strong', {}, `${app.actorName(l.speaker)}: `), l.text)));
  }
  function updateControls() { const b = el.querySelector('#cmp-play'); if (b) b.textContent = cmp.playing ? '❚❚' : '▶'; }

  function build() {
    const list = app.takes();
    const A = evaluated(cmp.a); const B = evaluated(cmp.b);
    const evs = [...new Map([...syncEvents(A.schedule), ...syncEvents(B.schedule)].map((e) => [e.id, e])).values()];
    const cams = [...new Map([...(A.scene.cameras || []), ...(B.scene.cameras || [])].map((c) => [c.id, c])).values()];
    const camDiff = (id) => !deepEqual((A.scene.cameras || []).find((c) => c.id === id), (B.scene.cameras || []).find((c) => c.id === id));
    const r = range();
    const takeSel = (side, val) => h('select', { id: `cmp-${side}`, 'aria-label': `Take ${side === 'a' ? 'left' : 'right'}`, onchange: (e) => compare.set({ [side]: e.target.value }) },
      list.map((t) => h('option', { value: t.id, selected: t.id === val }, takeTitle(t))));
    const hA = healthOf(A); const known = new Set(hA.map((f) => `${f.title}|${f.text}`));
    const fresh = healthOf(B).filter((f) => !known.has(`${f.title}|${f.text}`));
    const s = cmp.sync === 'event' ? eventSync(A.schedule, B.schedule, cmp.eventId) : null;
    fill(el,
      h('div', { class: 'cmp-bar' },
        h('strong', {}, 'Compare'), takeSel('a', cmp.a), h('span', { class: 'muted' }, 'vs'), takeSel('b', cmp.b),
        h('label', { class: 'field-inline' }, 'Sync',
          h('select', { id: 'cmp-sync', onchange: (e) => compare.set({ sync: e.target.value, t: e.target.value === 'event' ? -2 : 0 }) },
            h('option', { value: 'event', selected: cmp.sync === 'event', disabled: !evs.length }, 'Event'), h('option', { value: 'timecode', selected: cmp.sync === 'timecode' }, 'Timecode'))),
        cmp.sync === 'event' ? h('select', { id: 'cmp-event', 'aria-label': 'Sync event', onchange: (e) => compare.set({ eventId: e.target.value, t: -2 }) },
          evs.map((e) => h('option', { value: e.id, selected: e.id === cmp.eventId }, e.name))) : null,
        h('label', { class: 'field-inline' }, 'Camera',
          h('select', { id: 'cmp-cam', onchange: (e) => compare.set({ camId: e.target.value }) },
            h('option', { value: 'stage', selected: cmp.camId === 'stage' }, 'Stage view'),
            cams.map((c) => h('option', { value: c.id, selected: c.id === cmp.camId }, `${c.setupId || c.name}${camDiff(c.id) ? ' (take-specific)' : ' (shared)'}`)))),
        h('label', { class: 'field-inline', title: 'Use the active take’s camera for both sides' }, h('input', { id: 'cmp-same', type: 'checkbox', checked: cmp.same, onchange: (e) => compare.set({ same: e.target.checked }) }), ' Same camera'),
        h('button', { type: 'button', class: 'ghost', id: 'cmp-close', 'aria-label': 'Close comparison', onclick: () => compare.hide() }, '✕')),
      s && !s.ok ? h('p', { class: 'notice warn', id: 'cmp-missing' }, `Sync event “${s.name}” is missing in Take ${s.missing.map((x) => (x === 'A' ? A.take.label : B.take.label)).join(' and ')}. That side is not shown; no equivalent event is substituted.`) : null,
      h('div', { class: 'cmp-panes' }, [['a', A], ['b', B]].map(([side, ev]) => h('div', { class: 'cmp-pane', dataset: { side } },
        h('div', { class: 'cmp-label' }, h('span', { class: 'take-label' }, ev.take.label), ` ${ev.take.name}`),
        h('div', { class: 'cmp-view' }), h('div', { class: 'cmp-lines' }), h('div', { class: 'cmp-cap mono' })))),
      h('div', { class: 'cmp-transport' },
        h('button', { id: 'cmp-play', type: 'button', onclick: () => { if (!cmp.playing && cmp.t >= r.max - 1e-3) cmp.t = r.min; cmp.playing = !cmp.playing; updateControls(); } }, cmp.playing ? '❚❚' : '▶'),
        h('input', { id: 'cmp-scrub', type: 'range', min: String(r.min), max: String(r.max), step: '0.01', value: String(cmp.t), 'aria-label': 'Comparison playhead', oninput: (e) => { cmp.t = Number(e.target.value); cmp.playing = false; updateControls(); } }),
        cmp.sync === 'event' ? h('span', { class: 'cmp-ticks' }, [-2, -1, 0, 1, 2].map((d) => h('button', { type: 'button', class: 'ghost', dataset: { rel: String(d) }, onclick: () => { cmp.t = d; cmp.playing = false; updateControls(); } }, d === 0 ? 'Event' : `${d > 0 ? '+' : '−'}${Math.abs(d)} s`))) : null,
        h('span', { id: 'cmp-clock', class: 'mono' })),
      h('div', { class: 'cmp-diff', id: 'cmp-diff' },
        h('h3', {}, `What changes from Take ${A.take.label} to Take ${B.take.label}`),
        diffView(A, B, (c) => { if (c.time !== undefined && cmp.sync === 'timecode') cmp.t = c.time; else if (c.eventId) compare.set({ sync: 'event', eventId: c.eventId, t: -1 }); if (c.actorId) app.select(c.actorId); if (c.actionId && app.schedule.segById.has(c.actionId)) app.selectSeg(c.actionId); }),
        h('h3', {}, `Scene Health new in Take ${B.take.label} · ${fresh.length + B.stale.length}`),
        fresh.length || B.stale.length ? h('ul', { class: 'warns', id: 'cmp-health' }, B.stale.map((x) => h('li', {}, `Outdated override ${x.target}: ${x.reason}`)), fresh.slice(0, 20).map((f) => h('li', {}, `${f.title}: ${f.text}`))) : h('p', { class: 'note', id: 'cmp-health' }, 'No new conflicts.')));
  }

  $('tab-takes').addEventListener('click', () => setTimeout(render));
  $('take-indicator').onclick = () => app.showDrawer('takes');
  app.on('scene', () => { cache.delete(app.take()?.id); render(); if (cmp.open) build(); });
  app.on('take', () => { render(); if (cmp.open) build(); });
  app.on('project', () => { cache.clear(); if (cmp.open) compare.hide(); render(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') compare.hide(); });
  render();
  return { render, compare, evaluated };
}
