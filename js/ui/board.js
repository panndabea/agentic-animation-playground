// A touch-friendly top view onto the canonical scene. Authoring drafts stay local;
// Apply sends a narrow, reviewed command through the same host on every device.
import { h, options, fill, replaceKeepFocus } from './dom.js';
import { boardPlans, readBoardRoute, boardSignature, boardTarget, boardPointIssue, boardObject, prepareBoardEdit, newBoardId } from '../core/board.js';
import { locationsOf } from '../core/schedule.js';
import { evaluateSceneAt } from '../core/evaluate.js';
import { createNavigation } from '../core/nav.js';
import { spatialOf, STAGE_GROUND } from '../core/spatial.js';
import { STYLES } from '../core/blocking.js';
import { initBoardHost, initBoardCompanion, boardReviewedHealth } from '../net/board-session.js';
import { qrSvg } from './vflink.js';
import { loadQrDecoder } from '../net/vendor.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) el.setAttribute(key, String(value));
  for (const c of children.flat()) if (c) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
};
const round = (n) => Math.round(n * 100) / 100;
const poly = (points) => points.map((p) => `${p[0]},${p[2]}`).join(' ');
const coord = (p) => `${p[0].toFixed(1)}, ${p[2].toFixed(1)} m`;

export function initBoard(app) {
  const session = app.boardRemote ? initBoardCompanion(app) : initBoardHost(app);
  const drafts = new Map();
  let open = false; let actorId = app.selectedId; let chosenPlan = ''; let selectedPoint = -1;
  let tool = 'route'; let level = 0; let insertAfter = false; let locationDraft = null;
  let status = ''; let busy = false; let dialogOpen = !!app.boardRemote; let useStun = true; let paired = false;
  let zoom = { x: -13, z: -8, w: 26, h: 16 }; let gesture = null; let lastFrame = 0; let renderToken = 0;
  let lastSessionUI = '';
  let moveDrag = null;
  let spaceTag = app.scene.meta?.set || 'stage';
  function fitRoom() {
    const b = spatialOf(app.scene).bounds;
    zoom = { x: b.minX - 1, z: b.minZ - 1, w: b.maxX - b.minX + 2, h: b.maxZ - b.minZ + 2 };
  }
  fitRoom();
  const pointers = new Map();
  const root = h('section', { id: 'blocking-board', class: 'board', hidden: true, 'aria-label': 'Blocking Board' });
  const map = s('svg', { id: 'board-map', class: 'board-map', role: 'group', 'aria-label': 'Top view: actors, locations and editable waypoints', tabindex: 0 });
  const controls = h('aside', { class: 'board-controls', 'aria-label': 'Route settings' });
  const clock = h('input', { id: 'board-clock', type: 'range', min: 0, max: app.endTime(), step: .05, value: app.time, disabled: !!app.boardRemote, 'aria-label': 'Scene time', oninput: (e) => { app.pause(); app.seek(Number(e.target.value)); } });
  const clockLabel = h('output', { id: 'board-time', class: 'mono' });
  const play = h('button', { id: 'board-play', disabled: !!app.boardRemote, onclick: () => app.togglePlay(), 'aria-label': 'Play or pause scene' }, 'Play');
  const takeLabel = h('span', { id: 'board-take', class: 'board-take' });
  const presence = h('span', { id: 'board-presence', class: 'muted', role: 'status' });
  const sessionBody = h('div', { id: 'board-devices-body' });
  const sessionError = h('p', { class: 'err', role: 'alert' });
  const scanArea = h('div', { id: 'board-answer-scan' });
  let scanStop = null;
  const dialog = h('div', { id: 'board-devices', class: 'board-devices', hidden: true, role: 'dialog', 'aria-labelledby': 'board-devices-title' },
    h('div', { class: 'panel-head' }, h('h2', { id: 'board-devices-title' }, 'Connect board devices'), h('button', { id: 'board-devices-close', 'aria-label': 'Close device connections', onclick: () => { dialogOpen = false; scanStop?.(); renderSessions(); } }, '×')), sessionBody, sessionError, scanArea);
  const button = h('button', { id: 'btn-board', type: 'button', 'aria-pressed': 'false', onclick: () => setOpen(!open) }, 'Blocking Board');
  document.querySelector('.top-actions').prepend(button);
  const toolbar = h('div', { class: 'board-map-tools', role: 'toolbar', 'aria-label': 'Map navigation' },
    h('button', { 'aria-label': 'Zoom in', onclick: () => zoomBy(.8) }, '+'), h('button', { 'aria-label': 'Zoom out', onclick: () => zoomBy(1.25) }, '−'),
    h('button', { onclick: () => { fitRoom(); updateView(); } }, 'Fit scene'));
  fill(root,
    h('header', { class: 'board-head' }, h('div', {}, h('strong', {}, 'Blocking Board'), takeLabel), presence,
      h('div', { class: 'btn-row' }, h('button', { id: 'board-connect', onclick: () => { dialogOpen = !dialogOpen; renderSessions(); } }, app.boardRemote ? 'Connection' : 'Connect devices'),
        !app.boardRemote && h('button', { id: 'board-close', onclick: () => setOpen(false) }, 'Back to 3D'))),
    h('div', { class: 'board-workspace' }, h('div', { class: 'board-map-wrap' }, map, toolbar,
      h('div', { class: 'board-map-legend' }, 'Drag actors and furniture to place them · Drag numbered waypoints to change a walk')), controls),
    h('footer', { class: 'board-transport' }, play, clock, clockLabel, h('span', { class: 'muted' }, app.boardRemote ? 'Playback follows the desktop' : 'Shared scene clock'),
      !app.boardRemote && h('button', { id: 'board-undo', onclick: () => app.undo() }, 'Undo')), dialog);
  document.body.append(root);
  function draft() { return drafts.get(`${session.context}/${actorId}`); }
  const resource = () => `actor:${actorId}`;
  const owns = (r) => session.locks.some((l) => l.resource === r && l.owner === session.owner);
  const lockFor = (r) => session.locks.find((l) => l.resource === r && l.owner !== session.owner);
  const error = (e) => { status = e; if (dialogOpen) sessionError.textContent = e; renderControls(); };
  function startMove(g) {
    g.resource = g.actorId ? `actor:${g.actorId}` : 'set';
    if (busy || !session.connected || lockFor(g.resource)) {
      g.cancelled = true;
      return error(!session.connected ? 'Connect to the desktop before moving objects.' : 'This actor or furniture is being edited.');
    }
    moveDrag = g; busy = true;
    g.context = session.context; g.signature = boardSignature(app.scene, g.resource);
    g.hadReservation = owns(g.resource);
    g.ready = session.request('reserve', g.resource, { context: g.context });
    status = 'Moving scene layout. Releasing returns playback to 0 s; Undo is available on the desktop.';
    renderControls();
  }
  function cancelMove() {
    const g = moveDrag;
    if (!g || g.committing) return;
    g.cancelled = true; moveDrag = null;
    g.ready.then(async (res) => { if (res.ok && !g.hadReservation) await session.request('release', g.resource, { context: g.context }); })
      .finally(() => { if (!moveDrag) { busy = false; renderControls(); } });
    status = 'Move cancelled.'; renderControls(); renderMap();
  }
  async function finishMove(g) {
    if (g.cancelled || moveDrag !== g) return;
    const r = g.resource;
    let saved = false;
    try {
      const reserved = await g.ready;
      if (g.cancelled || moveDrag !== g) return;
      if (!reserved.ok) return error(reserved.error);
      if (g.context !== session.context || g.signature !== boardSignature(app.scene, r)) return error('The scene changed during the move. Try dragging again.');
      if (Math.hypot(g.position[0] - g.display[0], g.position[2] - g.display[2]) < .001) { status = ''; return; }
      const command = g.actorId ? { kind: 'actorPosition', actorId: g.actorId, position: g.position }
        : { kind: 'objectPosition', collection: g.collection, id: g.objectId, position: g.position };
      const prepared = prepareBoardEdit(command, app);
      if (!prepared.ok) return error(prepared.errors.join(' '));
      g.committing = true;
      const res = await session.request('edit', r, { context: g.context, signature: g.signature, command, reviewedHealth: boardReviewedHealth(prepared) });
      saved = res.ok;
      status = res.ok ? `${g.actorId ? 'Starting position' : 'Furniture position'} saved. Undo is available on the desktop.${prepared.health.length ? ` ${prepared.health.length} new Blocking findings; review them in Health.` : ''}` : res.error;
    } catch (e) { error(e.message); }
    finally {
      if (!g.cancelled && !saved && !g.hadReservation) await session.request('release', r, { context: g.context });
      if (moveDrag === g) {
        moveDrag = null; busy = false; renderControls(); renderMap();
        if (g.keyboard) map.querySelector(g.actorId ? `[data-actor="${g.actorId}"]` : `[data-move-collection="${g.collection}"][data-move-id="${g.objectId}"]`)?.focus();
      }
    }
  }
  function changed() { const d = draft(); if (d) { d.preview = null; d.dirty = true; } status = ''; renderMap(); renderControls(); }
  function blankRoute() {
    return { actorId, planId: newBoardId(), points: [], start: round(app.time), anchor: null,
      style: 'normal', standUp: evaluateSceneAt(app.schedule, app.scene, app.time).actors[actorId]?.posture === 'sitting', facingDeg: null, waitMs: 0 };
  }
  async function editRoute() {
    if (!actorId || busy) return;
    busy = true; renderControls();
    const actor = actorId; const ctx = session.context;
    const res = await session.request('reserve', `actor:${actor}`);
    busy = false;
    if (actor !== actorId || ctx !== session.context || !open) { if (res.ok) session.request('release', `actor:${actor}`); return; }
    if (!res.ok) return error(res.error);
    if (!draft()) {
      const route = chosenPlan ? readBoardRoute(app.scene, chosenPlan) : blankRoute();
      if (!route) { session.request('release', resource()); chosenPlan = ''; return error('This route changed. Select its current version before editing.'); }
      drafts.set(`${ctx}/${actor}`, { route, context: ctx, signature: boardSignature(app.scene, resource()), preview: null, dirty: false });
    }
    status = ''; renderControls(); renderMap();
  }
  function selectActor(id) {
    if (id === actorId || busy) return;
    if (actorId) session.request('release', resource());
    if (locationDraft) session.request('release', 'locations');
    actorId = id; chosenPlan = ''; selectedPoint = -1; locationDraft = null; status = ''; tool = 'route';
    app.select(id); renderControls(); renderMap();
  }
  function preview() {
    const d = draft(); if (!d) return;
    const res = prepareBoardEdit({ kind: 'route', route: d.route }, app);
    d.preview = res;
    d.signature = boardSignature(app.scene, resource());
    status = res.ok ? 'Preview ready. Review the route and findings, then apply.' : res.errors.join(' ');
    renderControls(); renderMap();
  }
  async function apply() {
    const d = draft(); if (!d?.preview?.ok || !owns(resource()) || busy) return;
    busy = true; renderControls();
    const ctx = session.context; const actor = actorId;
    const res = await session.request('edit', resource(), { signature: d.signature, command: { kind: 'route', route: d.route }, reviewedHealth: boardReviewedHealth(d.preview) });
    busy = false;
    if (res.ok) { drafts.delete(`${ctx}/${actor}`); chosenPlan = actor === actorId ? d.route.planId : chosenPlan; selectedPoint = -1; status = 'Route saved on the desktop. Undo is available there.'; }
    else { d.preview = null; status = res.error; }
    renderControls(); renderMap();
  }
  async function discard() {
    drafts.delete(`${session.context}/${actorId}`); selectedPoint = -1;
    await session.request('release', resource()); status = ''; renderControls(); renderMap();
  }
  async function editLocation(id, position) {
    if (busy) return;
    const res = await session.request('reserve', 'locations');
    if (!res.ok) return error(res.error);
    const existing = (app.scene.locations || []).find((l) => l.id === id);
    locationDraft = { location: existing ? structuredClone(existing) : { id: `loc_${newBoardId().slice(6)}`, label: '', position, facing: null },
      signature: boardSignature(app.scene, 'locations'), context: session.context };
    status = ''; renderControls(); renderMap();
  }
  async function saveLocation() {
    if (!locationDraft || busy || locationDraft.context !== session.context) return;
    const prepared = prepareBoardEdit({ kind: 'location', location: locationDraft.location }, app);
    if (!prepared.ok) return error(prepared.errors.join(' '));
    busy = true; renderControls();
    const res = await session.request('edit', 'locations', { signature: locationDraft.signature, command: { kind: 'location', location: locationDraft.location }, reviewedHealth: boardReviewedHealth(prepared) });
    busy = false;
    if (res.ok) { locationDraft = null; status = 'Named location saved. It can now be used by routes and the Director.'; }
    else status = res.error;
    renderControls(); renderMap();
  }
  function renderControls() {
    if (!open) return;
    const { bounds: ROOM, gallery: GALLERY } = spatialOf(app.scene);
    takeLabel.textContent = ` · Take ${app.scene.meta?.take?.label || app.take()?.label || 'A'}`;
    const other = lockFor(resource()); const d = draft(); const editable = !!d && owns(resource()) && session.connected && !busy;
    const route = d?.route; const locs = Object.entries(locationsOf(app.scene)).filter(([, l]) => !l.offstage);
    const field = (label, input) => h('label', { class: 'board-field' }, h('span', {}, label), input);
    const num = (id, value, attrs, fn) => h('input', { id, type: 'number', value, ...attrs, disabled: !editable, onchange: (e) => { fn(Number(e.target.value)); changed(); } });
    const p = route?.points[selectedPoint]; const pt = p && boardTarget(app.scene, p.target);
    const controlsNodes = [
      field('Actor', h('select', { id: 'board-actor', disabled: busy, onchange: (e) => selectActor(e.target.value) }, options(app.scene.actors.map((a) => [a.id, a.name]), actorId))),
      h('p', { id: 'board-reservation', class: other ? 'warn' : 'note', role: 'status' }, other ? `${other.name} is editing this actor.` : editable ? 'You are editing this actor. Your draft is local until Apply.' : d ? 'Draft kept. Reserve this actor again to continue.' : 'Choose an actor, then edit a route.'),
      h('p', { class: 'note' }, 'Drag actors and furniture to place them (playback returns to 0 s). Drag numbered waypoints to change a walk. Escape cancels a move. Use Pan to move the map.'),
      field('Route', h('select', { id: 'board-route', disabled: !!d || busy, onchange: (e) => { chosenPlan = e.target.value; renderMap(); } },
        options([['', 'New route'], ...boardPlans(app.scene, actorId).map((id, i) => [id, `Route ${i + 1}`])], chosenPlan))),
      !editable && h('button', { id: 'board-edit', class: 'accent', disabled: !actorId || !!other || busy || !session.connected, onclick: editRoute }, d ? 'Resume draft' : 'Edit route'),
      h('div', { class: 'board-tool-row', role: 'toolbar', 'aria-label': 'Board tools' }, ...[['route', 'Waypoints'], ['location', 'Locations'], ['set', 'Furniture'], ['pan', 'Pan']].map(([id, label]) =>
        h('button', { id: `board-tool-${id}`, disabled: busy, 'aria-pressed': String(tool === id), onclick: () => { tool = id; renderControls(); renderMap(); } }, label))),
      tool === 'set' && h('p', { class: 'note' }, 'Drag furniture to move it. Actors and route handles let touches pass through, so chairs beneath actors can be grabbed.'),
      field('Level for new points', h('select', { id: 'board-level', onchange: (e) => { level = Number(e.target.value); } }, options([['0', 'Main floor'], ...(GALLERY ? [[String(GALLERY.y), 'Upper gallery']] : [])], String(level)))),
      tool === 'location' && h('p', { class: 'note' }, 'Tap the map to name a location. Tap a blue location to edit it; drag its diamond to move it. Built-in locations stay fixed.'),
      route && [
        h('p', { class: 'note' }, 'Tap the map to add waypoints. Drag numbered handles to adjust. Select a point for precise coordinates.'),
        h('ol', { id: 'board-points', class: 'board-points' }, route.points.map((p, i) => h('li', {},
          h('button', { 'aria-pressed': String(selectedPoint === i), onclick: () => { selectedPoint = i; renderControls(); renderMap(); } }, `${i + 1}. ${Array.isArray(p.target) ? coord(p.target) : locationsOf(app.scene)[p.target]?.label || p.target}`),
          h('button', { 'aria-label': `Remove waypoint ${i + 1}`, disabled: !editable, onclick: () => { route.points.splice(i, 1); selectedPoint = Math.min(selectedPoint, route.points.length - 1); changed(); } }, '×')))),
        field('Add named destination', h('select', { id: 'board-destination', disabled: !editable, onchange: (e) => { if (e.target.value) { addPoint(e.target.value); } } }, options([['', 'Choose a location…'], ...locs.map(([id, l]) => [id, l.label])], ''))),
        pt && h('div', { class: 'board-coordinates' }, field('X (m)', num('board-point-x', pt[0], { min: ROOM.minX, max: ROOM.maxX, step: .1 }, (n) => { p.target = [n, pt[1], pt[2]]; })),
          field('Z (m)', num('board-point-z', pt[2], { min: ROOM.minZ, max: ROOM.maxZ, step: .1 }, (n) => { p.target = [pt[0], pt[1], n]; })),
          h('button', { id: 'board-insert', disabled: !editable, 'aria-pressed': String(insertAfter), onclick: () => { insertAfter = !insertAfter; renderControls(); } }, insertAfter ? 'Tap to insert after this point' : 'Insert after this point')),
        field('Starts', h('select', { id: 'board-start-cue', disabled: !editable, onchange: (e) => { route.anchor = e.target.value === 'time' ? null : { lineId: e.target.value, edge: 'end', offsetMs: 200 }; changed(); } },
          options([['time', 'At a fixed scene time'], ...app.schedule.lines.map((l) => [l.id, `After ${l.id} · ${app.actorName(l.speaker)}`])], route.anchor?.lineId || 'time'))),
        !route.anchor && field('Start (seconds)', num('board-start', route.start, { min: 0, max: 600, step: .1 }, (n) => { route.start = n; })),
        field('Walk speed', h('select', { id: 'board-speed', disabled: !editable, onchange: (e) => { route.style = e.target.value; changed(); } }, options(Object.entries(STYLES).filter(([, v]) => !v.approx && !v.pauseMs).map(([k, v]) => [k, `${k} · ${v.speedMps} m/s`]), route.style))),
        h('label', { class: 'field-inline' }, h('input', { id: 'board-stand', type: 'checkbox', checked: route.standUp, disabled: !editable, onchange: (e) => { route.standUp = e.target.checked; changed(); } }), 'Stand up before walking'),
        h('label', { class: 'field-inline' }, h('input', { id: 'board-face-enabled', type: 'checkbox', checked: route.facingDeg !== null, disabled: !editable, onchange: (e) => { route.facingDeg = e.target.checked ? 0 : null; changed(); } }), 'Set final body direction'),
        route.facingDeg !== null && field('Facing (degrees)', num('board-facing', route.facingDeg, { min: -360, max: 360, step: 5 }, (n) => { route.facingDeg = n; })),
        field('Wait at end (seconds)', num('board-wait', route.waitMs / 1000, { min: 0, max: 20, step: .5 }, (n) => { route.waitMs = n * 1000; })),
        h('div', { class: 'btn-row' }, h('button', { id: 'board-preview', disabled: !editable || busy || !route.points.length, onclick: preview }, 'Preview'),
          h('button', { id: 'board-apply', class: 'accent', disabled: !editable || busy || !d.preview?.ok, onclick: apply }, busy ? 'Saving…' : d.preview?.health.length ? 'Apply with findings' : 'Apply route'),
          h('button', { id: 'board-discard', disabled: busy, onclick: discard }, 'Discard draft')),
        d.preview?.ok && previewInfo(d),
      ],
      locationDraft && [h('h3', {}, 'Named location'),
        field('Name', h('input', { id: 'board-location-name', type: 'text', maxlength: 40, disabled: busy, value: locationDraft.location.label, oninput: (e) => { locationDraft.location.label = e.target.value; } })),
        h('p', { class: 'note' }, coord(locationDraft.location.position)),
        h('div', { class: 'btn-row' }, h('button', { id: 'board-location-save', disabled: busy || !owns('locations'), onclick: saveLocation }, 'Save location'),
          h('button', { onclick: () => { locationDraft = null; session.request('release', 'locations'); renderControls(); renderMap(); } }, 'Cancel location'))],
      h('p', { id: 'board-status', class: 'board-status', role: 'status' }, status),
    ];
    replaceKeepFocus(controls, controlsNodes.flat(Infinity).filter(Boolean));
  }
  function previewInfo(d) {
    const segs = d.preview.schedule.segments.filter((s) => s.blockingPlanId === d.route.planId || d.preview.nextScene.actions.some((a) => a.id === s.id && a.blockingPlanId === d.route.planId));
    const walks = segs.filter((s) => s.type === 'walk');
    const length = walks.reduce((n, s) => n + s.pathLength, 0);
    return h('div', { id: 'board-preview-info', class: 'board-preview-info' },
      h('p', {}, `Route ${length.toFixed(1)} m · ${walks.reduce((n, s) => n + s.duration, 0).toFixed(1)} s walking`),
      segs.length && h('p', {}, `${Math.min(...segs.map((s) => s.start)).toFixed(1)}–${Math.max(...segs.map((s) => s.end)).toFixed(1)} s`),
      d.preview.health.length ? h('ul', {}, d.preview.health.map((f) => h('li', { class: f.severity === 'error' ? 'err' : 'warn' }, h('strong', {}, f.title), ` — ${f.text}`))) : h('p', { class: 'ok' }, 'No new Blocking findings.'),
      d.preview.warnings.length ? h('details', {}, h('summary', {}, 'Schedule warnings'), h('ul', {}, d.preview.warnings.map((w) => h('li', {}, w)))) : null);
  }
  function addPoint(target) {
    if (busy) return;
    const d = draft(); if (!d || !owns(resource())) return error('Reserve this actor with “Edit route” before placing waypoints.');
    if (d.route.points.length >= 32) return error('A route supports up to 32 waypoints.');
    const index = insertAfter && selectedPoint >= 0 ? selectedPoint + 1 : d.route.points.length;
    d.route.points.splice(index, 0, { target }); selectedPoint = index; insertAfter = false; changed();
  }
  const hitRadius = () => Math.max(.3, 22 / (map.getScreenCTM()?.a || 40));
  function updateView() {
    map.setAttribute('viewBox', `${zoom.x} ${zoom.z} ${zoom.w} ${zoom.h}`);
    const scale = map.getScreenCTM()?.a || 40;
    map.classList.toggle('compact-labels', scale < 30);
    map.style.setProperty('--board-label-size', `${11 / scale}px`);
    map.style.setProperty('--board-number-size', `${12 / scale}px`);
    map.style.setProperty('--board-handle-radius', `${10 / scale}px`);
    for (const hit of map.querySelectorAll('.board-hit')) hit.setAttribute('r', hitRadius());
  }
  function zoomBy(scale, at = { x: zoom.x + zoom.w / 2, z: zoom.z + zoom.h / 2 }) {
    const next = Math.max(4, Math.min(52, zoom.w * scale)); const factor = next / zoom.w;
    zoom = { x: at.x - (at.x - zoom.x) * factor, z: at.z - (at.z - zoom.z) * factor, w: next, h: zoom.h * factor }; updateView();
  }
  function renderMap() {
    if (!open) return;
    map.dataset.tool = tool;
    const { geometry: space, planPath } = createNavigation(app.scene);
    const { bounds: ROOM, gallery: GALLERY } = space;
    updateView();
    const shape = (o, attrs = {}) => o.kind === 'rect' ? s('rect', { x: o.rect[0], y: o.rect[1], width: o.rect[2] - o.rect[0], height: o.rect[3] - o.rect[1], ...attrs })
      : o.kind === 'circle' ? s('circle', { cx: o.x, cy: o.z, r: o.r, ...attrs }) : s('polygon', { points: o.points.map((p) => p.join(',')).join(' '), ...attrs });
    const bg = s('g', { class: 'board-ground' }, ...space.floors.map((o) => shape(o, { class: 'board-room', 'data-floor': o.id })));
    const grid = space.bounded ? ROOM : { minX: -STAGE_GROUND.gridSize / 2, maxX: STAGE_GROUND.gridSize / 2, minZ: -STAGE_GROUND.gridSize / 2, maxZ: STAGE_GROUND.gridSize / 2 };
    for (let x = grid.minX; x <= grid.maxX; x++) bg.append(s('line', { x1: x, x2: x, y1: grid.minZ, y2: grid.maxZ, class: 'board-grid' }));
    for (let z = grid.minZ; z <= grid.maxZ; z++) bg.append(s('line', { x1: grid.minX, x2: grid.maxX, y1: z, y2: z, class: 'board-grid' }));
    const geometry = s('g', { class: 'board-furniture' });
    for (const o of space.display) {
      const collection = o.pieceId ? 'setPieces' : o.propId ? 'props' : o.presetId ? 'preset' : null;
      const id = o.pieceId || o.propId || o.presetId;
      const object = collection && boardObject(app.scene, collection, id);
      const moving = object && moveDrag?.collection === collection && moveDrag.objectId === id;
      const parent = object ? s('g', { 'data-move-collection': collection, 'data-move-id': id, class: `board-object${moving ? ' dragging' : ''}`,
        transform: moving ? `translate(${moveDrag.position[0] - object.position[0]} ${moveDrag.position[2] - object.position[2]})` : null,
        tabindex: 0, role: 'button', 'aria-label': `Move ${o.label || id}` }) : geometry;
      if (object) geometry.append(parent);
      const node = shape(o, { 'data-obstacle': o.id, 'data-piece': o.pieceId, 'data-prop': o.propId, class: o.placeholder ? 'board-placeholder' : null });
      node.append(s('title', {}, o.label)); parent.append(node);
      const center = o.kind === 'polygon' ? o.points.reduce((a, p) => [a[0] + p[0] / o.points.length, a[1] + p[1] / o.points.length], [0, 0]) : o.kind === 'rect' ? [(o.rect[0] + o.rect[2]) / 2, (o.rect[1] + o.rect[3]) / 2] : [o.x, o.z];
      if (object) parent.append(s('circle', { cx: center[0], cy: center[1], r: hitRadius(), class: 'board-hit' }));
      if (!o.chairId) parent.append(s('text', { x: center[0], y: center[1], class: 'board-furniture-label' },
        ({ table: 'CONFERENCE TABLE', stair_wall: 'STAIRS', side_table: 'SIDE TABLE', planter_front: 'PLANTER', planter_right: 'PLANTER' })[o.id] || o.label));
    }
    if (GALLERY) geometry.append(s('rect', { x: GALLERY.minX, y: GALLERY.minZ, width: GALLERY.maxX - GALLERY.minX, height: GALLERY.maxZ - GALLERY.minZ, class: 'board-gallery' }),
      s('text', { x: -10, y: -5.6, class: 'board-furniture-label' }, 'GALLERY +3.6 m'));
    const paths = s('g', { class: 'board-saved-paths' });
    for (const segment of app.schedule.segments.filter((x) => x.type === 'walk' && !x.suppressed)) paths.append(s('polyline', { points: poly(segment.path), stroke: app.actorColor(segment.actorId), opacity: segment.actorId === actorId ? .65 : .16, class: 'board-saved-path' }));
    const markers = s('g');
    for (const [id, l] of Object.entries(locationsOf(app.scene))) {
      if (l.offstage) continue;
      const p = locationDraft?.location.id === id ? locationDraft.location.position : l.position;
      const g = s('g', { transform: `translate(${p[0]} ${p[2]})`, class: `board-location ${l.custom ? 'custom' : ''}`, 'data-location': id, tabindex: 0, role: 'button', 'aria-label': `Location ${l.label}` },
        s('circle', { r: .42, class: 'board-hit' }), s('path', { d: 'M 0 -.16 L .16 0 L 0 .16 L -.16 0 Z' }), s('title', {}, l.label));
      markers.append(g);
    }
    if (locationDraft && !(app.scene.locations || []).some((l) => l.id === locationDraft.location.id)) markers.append(s('circle', { cx: locationDraft.location.position[0], cy: locationDraft.location.position[2], r: .25, class: 'board-location-pending' }));
    const routeLayer = s('g');
    const route = draft()?.route || (chosenPlan && readBoardRoute(app.scene, chosenPlan));
    if (route) {
      const startTime = route.anchor ? (app.schedule.lines.find((l) => l.id === route.anchor.lineId)?.[route.anchor.edge] || 0) + route.anchor.offsetMs / 1000 : route.start;
      let pos = evaluateSceneAt(app.schedule, app.scene, startTime).actors[actorId]?.position;
      let length = 0;
      route.points.forEach((p, i) => {
        const pt = boardTarget(app.scene, p.target); if (!pt) return;
        const issue = boardPointIssue(pt, app.scene);
        if (pos) { const path = planPath(pos, pt); length += path.length; routeLayer.append(s('polyline', { points: poly(path.points), class: issue || path.warnings.length ? 'board-draft-path invalid' : 'board-draft-path' })); }
        const g = s('g', { transform: `translate(${pt[0]} ${pt[2]})`, 'data-waypoint': i, class: `board-waypoint${i === selectedPoint ? ' selected' : ''}${issue ? ' invalid' : ''}`, role: 'button', tabindex: 0, 'aria-label': `Waypoint ${i + 1}${issue ? `: ${issue}` : ''}` },
          s('circle', { r: .48, class: 'board-hit' }), s('circle', { r: .25 }), s('text', { y: .01 }, String(i + 1)), s('title', {}, issue || `Waypoint ${i + 1}: ${coord(pt)}`));
        routeLayer.append(g); pos = pt;
      });
      if (pos && route.points.length && route.facingDeg !== null) {
        const rad = route.facingDeg * Math.PI / 180; const end = [pos[0] + Math.sin(rad) * 1.2, 0, pos[2] + Math.cos(rad) * 1.2];
        routeLayer.append(s('line', { x1: pos[0], y1: pos[2], x2: end[0], y2: end[2], class: 'board-facing-line' }),
          s('g', { 'data-facing': 'true', class: 'board-facing', tabindex: 0, role: 'button', 'aria-label': 'Drag final body direction' }, s('circle', { cx: end[0], cy: end[2], r: .45, class: 'board-hit' }), s('circle', { cx: end[0], cy: end[2], r: .17 })));
      }
      routeLayer.append(s('text', { x: ROOM.minX + .5, y: ROOM.maxZ - .4, class: 'board-route-summary' }, `${route.points.length} waypoint${route.points.length === 1 ? '' : 's'} · ${length.toFixed(1)} m · ≈ ${(length / STYLES[route.style].speedMps).toFixed(1)} s walking`));
    }
    map.replaceChildren(bg, geometry, paths, markers, s('g', { id: 'board-actors' }), routeLayer); drawActors(); updateView();
  }
  function drawActors() {
    const layer = map.querySelector('#board-actors'); if (!layer) return;
    const focused = layer.contains(document.activeElement) ? document.activeElement.closest('[data-actor]')?.dataset.actor : null;
    const state = evaluateSceneAt(app.schedule, app.scene, app.time);
    const actors = app.scene.actors.map((a) => {
      const st = state.actors[a.id]; if (!st) return null;
      const moving = moveDrag?.actorId === a.id && !moveDrag.cancelled;
      const [x, y, z] = moving ? moveDrag.position : st.position; const f = st.facing || 0;
      const rowIndex = Object.values(state.actors).filter((b) => Math.abs(b.position[2] - z) < .4 && b.position[0] < x).length;
      return s('g', { transform: `translate(${x} ${z})`, 'data-actor': a.id, class: `board-actor${a.id === actorId ? ' selected' : ''}${moving ? ' dragging' : ''}`, style: `--actor-color:${app.actorColor(a.id)}`, tabindex: 0, role: 'button', 'aria-label': `Select or move ${a.name}` },
        s('circle', { r: hitRadius(), class: 'board-hit' }), s('circle', { r: .27 }), s('line', { x1: 0, y1: 0, x2: Math.sin(f) * .55, y2: Math.cos(f) * .55 }),
        s('text', { x: 0, y: z < -3 ? -.55 - (rowIndex % 2) * .5 : .65 + (rowIndex % 2) * .5, 'text-anchor': 'middle' }, `${a.name}${y > 1 ? ' ↑' : ''}`));
    }).filter(Boolean);
    const d = draft();
    if (d?.preview?.ok) {
      const ghost = evaluateSceneAt(d.preview.schedule, d.preview.nextScene, app.time).actors[actorId];
      if (ghost) actors.push(s('circle', { cx: ghost.position[0], cy: ghost.position[2], r: .32, class: 'board-ghost' }, s('title', {}, 'Draft preview at the scene clock')));
    }
    layer.replaceChildren(...actors);
    if (focused) layer.querySelector(`[data-actor="${focused}"]`)?.focus({ preventScroll: true });
  }
  function pointAt(ev) {
    const pt = map.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(map.getScreenCTM().inverse()); return { x: p.x, z: p.y };
  }
  map.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault(); pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    map.focus({ preventScroll: true });
    map.setPointerCapture(ev.pointerId);
    if (pointers.size === 2) { cancelMove(); const [a, b] = [...pointers.values()]; gesture = { type: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
    const actor = ev.target.closest('[data-actor]');
    if (actor && tool !== 'pan') {
      if (busy) return;
      selectActor(actor.dataset.actor);
      const display = evaluateSceneAt(app.schedule, app.scene, app.time).actors[actor.dataset.actor]?.position;
      const initial = app.actor(actor.dataset.actor)?.position;
      if (!display || !initial) return;
      gesture = { type: 'actor', actorId: actor.dataset.actor, display: [...display], position: [...display], y: initial[1],
        start: { x: ev.clientX, y: ev.clientY }, origin: pointAt(ev), moved: false };
      return;
    }
    const waypoint = ev.target.closest('[data-waypoint]'); const facing = ev.target.closest('[data-facing]'); const loc = ev.target.closest('[data-location]');
    const furniture = ev.target.closest('[data-move-id]');
    if (furniture && !waypoint && !loc && tool !== 'pan') {
      if (busy) return;
      const collection = furniture.dataset.moveCollection; const id = furniture.dataset.moveId;
      const object = boardObject(app.scene, collection, id); if (!object) return;
      gesture = { type: 'object', collection, objectId: id, display: [...object.position], position: [...object.position], y: object.position[1],
        start: { x: ev.clientX, y: ev.clientY }, origin: pointAt(ev), moved: false };
      status = `${object.name || object.label || id}: drag to move.`; renderControls(); return;
    }
    if (waypoint && draft()) { selectedPoint = Number(waypoint.dataset.waypoint); renderControls(); }
    gesture = { type: tool === 'pan' ? 'pan' : waypoint ? 'waypoint' : facing ? 'facing' : loc ? 'location' : 'tap',
      index: waypoint ? Number(waypoint.dataset.waypoint) : null, locationId: loc?.dataset.location, start: { x: ev.clientX, y: ev.clientY }, last: pointAt(ev), moved: false };
  });
  map.addEventListener('pointermove', (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (!gesture) return;
    if (gesture.type === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()]; const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0) zoomBy(gesture.distance / distance, pointAt({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
      gesture.distance = distance; return;
    }
    if (Math.hypot(ev.clientX - gesture.start.x, ev.clientY - gesture.start.y) < 4 && !gesture.moved) return;
    gesture.moved = true; const pt = pointAt(ev); const d = draft();
    if (gesture.type === 'actor' || gesture.type === 'object') {
      if (gesture.cancelled) return;
      if (!gesture.ready) startMove(gesture);
      if (gesture.cancelled) return;
      gesture.position = [round(gesture.display[0] + pt.x - gesture.origin.x), gesture.y, round(gesture.display[2] + pt.z - gesture.origin.z)];
      if (gesture.type === 'object') renderMap(); else drawActors(); return;
    }
    if (gesture.type === 'pan') { zoom.x += gesture.last.x - pt.x; zoom.z += gesture.last.z - pt.z; updateView(); return; }
    if (gesture.type === 'waypoint' && d && owns(resource()) && !busy) {
      const old = boardTarget(app.scene, d.route.points[gesture.index].target);
      d.route.points[gesture.index].target = [round(pt.x), old[1], round(pt.z)]; changed();
    }
    if (gesture.type === 'facing' && d && owns(resource()) && !busy) {
      const end = boardTarget(app.scene, d.route.points.at(-1).target);
      d.route.facingDeg = Math.round(Math.atan2(pt.x - end[0], pt.z - end[2]) * 180 / Math.PI); changed();
    }
    if (gesture.type === 'location' && locationDraft?.location.id === gesture.locationId && owns('locations') && !busy) {
      locationDraft.location.position = [round(pt.x), locationDraft.location.position[1], round(pt.z)]; renderMap();
    }
  });
  map.addEventListener('pointerup', (ev) => {
    pointers.delete(ev.pointerId); const g = gesture; gesture = null;
    if (!g || pointers.size || g.type === 'pinch') return;
    const pt = pointAt(ev);
    if (g.type === 'actor' || g.type === 'object') {
      if (g.moved) finishMove(g);
      else if (g.type === 'object' && tool === 'route' && draft() && owns(resource())) addPoint([round(pt.x), level, round(pt.z)]);
      return;
    }
    if (!g.moved && g.type === 'location') {
      const loc = locationsOf(app.scene)[g.locationId];
      if (tool === 'location' && loc.custom) editLocation(g.locationId);
      else if (tool === 'route') addPoint(g.locationId);
    } else if (!g.moved && g.type === 'tap') {
      if (tool === 'location') editLocation(null, [round(pt.x), level, round(pt.z)]);
      else if (tool === 'route') addPoint([round(pt.x), level, round(pt.z)]);
    }
    renderControls(); renderMap();
  });
  map.addEventListener('pointercancel', (ev) => { pointers.delete(ev.pointerId); cancelMove(); gesture = null; });
  map.addEventListener('lostpointercapture', (ev) => { if (pointers.has(ev.pointerId)) { pointers.delete(ev.pointerId); cancelMove(); gesture = null; } });
  map.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomBy(ev.deltaY > 0 ? 1.12 : .88, pointAt(ev)); }, { passive: false });
  map.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && moveDrag && !moveDrag.committing) { ev.preventDefault(); ev.stopPropagation(); cancelMove(); gesture = null; return; }
    const actor = ev.target.closest('[data-actor]'); const wp = ev.target.closest('[data-waypoint]');
    const furniture = ev.target.closest('[data-move-id]');
    if (actor && ['Enter', ' '].includes(ev.key)) { ev.preventDefault(); ev.stopPropagation(); selectActor(actor.dataset.actor); }
    const delta = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[ev.key];
    if (furniture && delta && tool !== 'pan' && !busy) {
      ev.preventDefault(); ev.stopPropagation();
      const collection = furniture.dataset.moveCollection; const id = furniture.dataset.moveId;
      const object = boardObject(app.scene, collection, id);
      if (object) {
        const display = object.position;
        const g = { collection, objectId: id, display, position: [round(display[0] + delta[0]), display[1], round(display[2] + delta[1])], keyboard: true };
        startMove(g); if (!g.cancelled) finishMove(g);
      }
    }
    if (actor && delta && tool !== 'pan' && !busy) {
      ev.preventDefault(); ev.stopPropagation(); selectActor(actor.dataset.actor);
      const display = evaluateSceneAt(app.schedule, app.scene, app.time).actors[actor.dataset.actor]?.position;
      if (display) {
        const g = { actorId: actor.dataset.actor, display, position: [round(display[0] + delta[0]), app.actor(actor.dataset.actor).position[1], round(display[2] + delta[1])], keyboard: true };
        startMove(g); if (!g.cancelled) finishMove(g);
      }
    }
    if (wp && draft() && owns(resource()) && !busy) {
      const index = Number(wp.dataset.waypoint); const d = draft(); const pt = boardTarget(app.scene, d.route.points[index].target);
      const delta = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[ev.key];
      if (delta || ['Delete', 'Backspace'].includes(ev.key)) {
        ev.preventDefault(); ev.stopPropagation();
        if (delta) d.route.points[index].target = [round(pt[0] + delta[0]), pt[1], round(pt[2] + delta[1])]; else d.route.points.splice(index, 1);
        changed(); map.querySelector(`[data-waypoint="${Math.min(index, d.route.points.length - 1)}"]`)?.focus();
      }
    }
  });
  async function renderSessions() {
    dialog.hidden = !dialogOpen; if (!dialogOpen) { sessionError.textContent = ''; return; }
    const token = ++renderToken;
    if (app.boardRemote) {
      fill(sessionBody, h('p', { id: 'board-link-state', role: 'status' }, session.link.state === 'connected' ? 'Connected' : session.link.state === 'pairing' ? 'Pairing' : session.link.state === 'lost' ? 'Connection lost' : 'Not connected'),
        session.error && h('p', { class: 'err' }, session.error),
        session.answer && !session.connected && [h('p', {}, 'Copy this answer to the desktop, or show its QR code to the desktop webcam.'),
          h('div', { id: 'board-answer-qr', class: 'vf-link-qr' }), h('input', { id: 'board-answer', type: 'text', readonly: true, value: session.answer, 'aria-label': 'Board answer code', onfocus: (e) => e.target.select() }),
          h('button', { onclick: () => navigator.clipboard?.writeText(session.answer) }, 'Copy answer')],
        session.connected && h('button', { id: 'board-disconnect', onclick: () => session.disconnect() }, 'Disconnect'),
        !session.connected && [h('p', { class: 'note' }, 'To reconnect, create a new device link on the desktop and paste it here. Your drafts stay in this tab.'),
          h('input', { id: 'board-reconnect-link', type: 'text', placeholder: 'New board link or O1.…', 'aria-label': 'New board pairing link' }),
          h('button', { id: 'board-reconnect', onclick: async () => {
            sessionError.textContent = '';
            try { await session.reconnect(sessionBody.querySelector('#board-reconnect-link').value); } catch (e) { error(e.message); }
          } }, 'Use new pairing link')]);
      if (session.answer && !session.connected) {
        try { const svg = await qrSvg(session.answer); if (token === renderToken) sessionBody.querySelector('#board-answer-qr')?.insertAdjacentHTML('afterbegin', svg); } catch { /* copy-paste pairing remains available */ }
      }
      return;
    }
    fill(sessionBody, h('p', {}, 'Join from an iPad, iPhone or another computer. Use the same Wi-Fi and keep this desktop open. Each device gets its own pairing link.'),
      h('label', { class: 'field-inline' }, h('input', { id: 'board-stun', type: 'checkbox', checked: useStun, onchange: (e) => { useStun = e.target.checked; } }), 'Use public STUN for connection discovery'),
      h('p', { class: 'note' }, 'Direct WebRTC connection; networks with client isolation may block pairing. The desktop controls playback and Undo.'),
      h('div', { id: 'board-peer-list' }, session.peers.map((p) => {
        const url = `${location.origin}${location.pathname}?board=companion#${p.code}`;
        return h('section', { class: 'board-peer', 'data-peer': p.id }, h('div', { class: 'panel-head' }, h('strong', {}, p.name), h('span', { class: 'board-peer-state' }, p.link.state)),
          p.error && h('p', { class: 'err' }, p.error),
          p.code && p.link.state !== 'connected' && [h('div', { id: `board-qr-${p.id}`, class: 'vf-link-qr' }),
            h('input', { class: 'board-offer', type: 'text', readonly: true, value: url, 'aria-label': `${p.name} pairing link`, onfocus: (e) => e.target.select() }),
            h('div', { class: 'btn-row' }, h('button', { onclick: () => navigator.clipboard?.writeText(url) }, 'Copy link'),
              h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, 'Open board'),
              h('button', { onclick: () => scanAnswer(p.id) }, 'Scan answer with webcam')),
            h('label', { class: 'board-field' }, 'Answer code', h('input', { class: 'board-answer-input', type: 'text', placeholder: 'A1.…', onchange: async (e) => {
              try { await session.answer(p.id, e.target.value.trim()); } catch (err) { p.error = err.message; renderSessions(); }
            } }))],
          h('button', { class: 'board-peer-disconnect', onclick: () => session.disconnect(p.id) }, 'Disconnect device'));
      })), h('button', { id: 'board-add-device', class: 'accent', disabled: session.peers.length >= 4, onclick: async (ev) => {
        sessionError.textContent = '';
        ev.target.disabled = true;
        try { await session.addPeer(useStun); } catch (e) { error(e.message); }
        renderSessions();
      } }, 'Add device'));
    for (const p of session.peers.filter((p) => p.code && p.link.state !== 'connected')) {
      try { const svg = await qrSvg(`${location.origin}${location.pathname}?board=companion#${p.code}`); if (token === renderToken) sessionBody.querySelector(`#board-qr-${p.id}`)?.insertAdjacentHTML('afterbegin', svg); } catch { /* copy-paste pairing remains available */ }
    }
  }
  async function scanAnswer(id) {
    scanStop?.();
    sessionError.textContent = '';
    try {
      const decode = await loadQrDecoder();
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const video = h('video', { playsinline: true, muted: true, autoplay: true, class: 'vf-link-video' }); video.srcObject = stream;
      let alive = true;
      scanStop = () => { alive = false; stream.getTracks().forEach((t) => t.stop()); scanArea.replaceChildren(); scanStop = null; };
      fill(scanArea, video, h('button', { onclick: () => scanStop?.() }, 'Stop webcam'));
      const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
      function tick() {
        if (!alive) return;
        if (video.videoWidth) {
          canvas.width = video.videoWidth; canvas.height = video.videoHeight; ctx.drawImage(video, 0, 0);
          const result = decode(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (result?.data?.startsWith('A1.')) { scanStop?.(); session.answer(id, result.data).catch((e) => error(e.message)); return; }
        }
        requestAnimationFrame(tick);
      }
      tick();
    } catch (e) { error(`Webcam unavailable (${e.message}). Paste the answer code instead.`); }
  }
  function setOpen(on) {
    if (app.boardRemote && !on) return;
    if (on) app.vflinkUi?.live.setOpen(false);
    open = on; root.hidden = !on; button.setAttribute('aria-pressed', String(on));
    document.body.classList.toggle('board-open', on);
    if (on) { if (app.viewfinder.open) app.viewfinder.setOpen(false); app.blocking.setOn(false); renderControls(); renderMap(); renderSessions(); }
    else { cancelMove(); gesture = null; pointers.clear(); scanStop?.(); for (const l of session.locks.filter((l) => l.owner === session.owner)) session.request('release', l.resource); }
  }
  window.addEventListener('resize', () => { if (open) updateView(); });
  app.on('scene', () => {
    const tag = app.scene.meta?.set || 'stage';
    if (tag !== spaceTag) { spaceTag = tag; level = 0; fitRoom(); }
    if (!app.actor(actorId)) actorId = app.scene.actors[0]?.id;
    if (chosenPlan && !boardPlans(app.scene, actorId).includes(chosenPlan)) chosenPlan = '';
    if (locationDraft && locationDraft.context !== session.context) locationDraft = null;
    const d = draft(); if (d && d.signature !== boardSignature(app.scene, resource())) {
      d.preview = null; status = 'This actor or its cues changed. Your draft is kept; preview again before applying.';
    }
    renderControls(); renderMap();
  });
  app.on('mode', () => { if (open && !app.boardRemote) setOpen(false); });
  app.on('board-session', () => {
    const fingerprint = JSON.stringify([session.context, session.owner, session.connected, session.link?.state, session.answer, session.error,
      session.locks.map(({ resource, owner, name }) => ({ resource, owner, name })),
      session.peers?.map((p) => [p.id, p.link.state, p.code])]);
    if (lastSessionUI === fingerprint) return;
    lastSessionUI = fingerprint;
    if (!session.connected) for (const d of drafts.values()) d.preview = null;
    const oldPaired = paired; paired = session.connected;
    if (app.boardRemote && paired && !oldPaired) dialogOpen = false;
    if (app.boardRemote && !paired) dialogOpen = true;
    presence.textContent = app.boardRemote ? paired ? 'Connected · desktop leads playback' : 'Connect to desktop' : `${session.peers.filter((p) => p.link.state === 'connected').length} device(s) connected`;
    renderControls(); renderSessions();
  });
  app.on('frame', () => {
    if (!open || performance.now() - lastFrame < 100) return;
    lastFrame = performance.now(); drawActors(); clock.max = String(app.endTime()); clock.value = String(app.time); clockLabel.textContent = `${app.time.toFixed(1)} s`;
    play.textContent = app.playing ? 'Pause' : 'Play';
  });
  const renewal = setInterval(() => { if (open && session.connected) for (const l of session.locks.filter((l) => l.owner === session.owner)) session.request('reserve', l.resource); }, 10000);
  window.addEventListener('pagehide', () => clearInterval(renewal));
  if (app.boardRemote) setOpen(true);
  return { setOpen, session, get open() { return open; } };
}
