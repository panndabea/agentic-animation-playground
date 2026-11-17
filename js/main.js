// App bootstrap: owns scene data, the compiled schedule, the scene clock and
// the per-frame evaluation of every actor from that schedule.
import * as THREE from 'three';
import { loadLibrary } from './engine/library.js';
import { ActorView } from './engine/actor.js';
import { Stage } from './engine/stage.js';
import { buildCrisisRoom, PropsView, applyGesture } from './engine/crisisroom.js';
import { evaluateSceneAt } from './core/evaluate.js';
import { compileSchedule, actorStateAt, eventsBetween, FADE_S, MAX_ACTORS } from './core/schedule.js';
import { cloneScene, validateScene } from './core/validate.js';
import { EMOTIONS, isLoopClip } from './core/catalog.js';
import { demoScene, colorOf, addActor, removeActor, serialize, saveScene, loadSavedScene, loadFavorites, saveFavorites, clearSaved } from './core/scene.js';
import { createProject, saveProject, loadProject, activeProjectId, setActiveProject, exportProject, importProject } from './core/project.js';
import { SetPiecesView } from './engine/setpieces.js';
import { initWorkspace } from './ui/workspace.js';
import { initViewfinderLink } from './ui/vflink.js';
import { initPhoneLink } from './ui/vfphone.js';
import { initGallery } from './ui/gallery.js';
import { initInspector } from './ui/inspector.js';
import { initTimeline } from './ui/timeline.js';
import { initDirector } from './ui/director.js';
import { initStudio } from './ui/studio.js';
import { initViewfinder } from './ui/viewfinder.js';
import { initBlocking } from './ui/blocking.js';
import { h } from './ui/dom.js';

const $ = (id) => document.getElementById(id);
const listeners = {};

const app = {
  lib: null, scene: null, schedule: null, clipMarkers: {}, views: new Map(), rt: new Map(), states: new Map(),
  selectedId: null, selectedSeg: null, contacts: new Map(), sceneState: null, setView: null, propsView: null, time: 0, playing: false, loopScene: false, history: [], future: [], project: null, selectedPiece: null, favorites: loadFavorites(),
  showSkeleton: false,
  on(evt, fn) { (listeners[evt] ||= []).push(fn); return () => { listeners[evt] = listeners[evt].filter((f) => f !== fn); }; },
  emit(evt, ...args) { for (const fn of listeners[evt] || []) fn(...args); },
  clipDuration: (name) => app.lib?.clipMap.get(name)?.duration,
  actor: (id) => app.scene.actors.find((a) => a.id === id),
  actorName: (id) => app.actor(id)?.name || id,
  actorColor: (id) => colorOf(app.scene, id),
  endTime: () => Math.max(5, (app.schedule?.duration || 0) + 1.5),

  checkpoint() {
    app.history.push(cloneScene(app.scene));
    if (app.history.length > 100) app.history.shift();
    app.future = [];
    $('btn-undo').disabled = false;
    $('btn-redo').disabled = true;
  },
  commit(next, { record = true } = {}) {
    if (record) app.checkpoint();
    next.meta = { ...(next.meta || {}), revision: (Number(app.scene?.meta?.revision) || 0) + 1 };
    app.scene = next;
    recompile();
    scheduleSave();
    app.emit('scene');
  },
  edit(fn, opts) {
    const next = cloneScene(app.scene);
    fn(next);
    app.commit(next, opts);
  },
  undo() {
    const prev = app.history.pop();
    if (!prev) return;
    app.future.push(app.scene);
    app.scene = prev;
    recompile();
    scheduleSave();
    $('btn-undo').disabled = !app.history.length;
    $('btn-redo').disabled = false;
    app.emit('scene');
    app.toast('Undone');
  },
  redo() {
    const next = app.future.pop();
    if (!next) return;
    app.history.push(app.scene);
    app.scene = next;
    recompile();
    scheduleSave();
    $('btn-undo').disabled = false;
    $('btn-redo').disabled = !app.future.length;
    app.emit('scene');
    app.toast('Redone');
  },
  selectPiece(id) {
    app.selectedPiece = id;
    app.emit('piece');
  },
  /** Switches the whole workspace to another project (scene, script, breakdown). */
  openProject(p, scene, message) {
    app.project = p;
    setActiveProject(p.id);
    app.loadScene(scene, message);
    app.saveProject();
    app.emit('project');
  },
  newProject(opts, scene, message) { app.openProject(createProject({ ...opts, scene }), scene, message); },
  saveProject() {
    if (!app.project || app.phoneMode) return; // the phone only mirrors the desktop scene
    app.project.scene = serialize(app.scene);
    if (!saveProject(app.project)) app.toast('Could not save the project (browser storage full or blocked). Export it as a file.', true);
  },
  projectChanged() { app.saveProject(); app.emit('project'); },
  select(id) {
    if (!app.actor(id)) {
      if (!app.scene.actors.length && app.selectedId !== null) { app.selectedId = null; app.emit('select'); }
      return;
    }
    app.selectedId = id;
    for (const [vid, v] of app.views) v.setSelected(vid === id);
    app.emit('select');
  },
  selectSeg(segId) {
    app.selectedSeg = segId;
    const seg = app.schedule.segById.get(segId);
    if (seg) app.select(seg.actorId); else app.emit('select');
  },

  seek(t) {
    app.time = Math.min(Math.max(0, t), app.endTime());
    for (const a of app.scene.actors) Object.assign(runtime(a.id), { offset: 0, fade: null });
    evaluateAll(0);
    app.emit('seek');
  },
  play() {
    if (app.time >= app.endTime() - 1e-3) app.seek(0);
    else for (const a of app.scene.actors) runtime(a.id).offset = 0; // scene playback is authoritative
    app.playing = true;
    app.emit('play');
  },
  pause() { app.playing = false; app.emit('play'); },
  /** Jump to the previous/next dialogue line start (beat stepping). */
  stepLine(dir) {
    const starts = (app.schedule.lines || []).map((l) => l.start).sort((a, b) => a - b);
    const t = app.time;
    const to = dir > 0 ? starts.find((s) => s > t + 0.01) : [...starts].reverse().find((s) => s < t - 0.05);
    if (to !== undefined) app.seek(to);
  },
  togglePlay() { app.playing ? app.pause() : app.play(); },

  setBaseClip(actorId, clip) {
    if (!app.clipDuration(clip)) return;
    const prev = app.actor(actorId);
    if (prev && prev.currentAnimation !== clip) runtime(actorId).fade = { clip: prev.currentAnimation, time: app.baseLocalTime(actorId), age: 0 };
    const loop = isLoopClip(clip);
    app.edit((s) => { const a = s.actors.find((x) => x.id === actorId); a.currentAnimation = clip; a.loop = loop; });
    app.setBaseClock(actorId, 0);
    runtime(actorId).paused = false;
  },
  addActionAtPlayhead(clip) {
    const a = app.actor(app.selectedId);
    if (!a) return;
    clip ||= a.currentAnimation;
    if (!app.clipDuration(clip)) return;
    let n = 1;
    const base = `${a.id}_${clip.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`.slice(0, 48);
    while (app.scene.actions.some((x) => x.id === `${base}_${n}`)) n++;
    const id = `${base}_${n}`;
    const markers = (app.clipMarkers[clip] || []).map(({ id: mid, label, normalizedTime }) => ({ id: mid, label, normalizedTime }));
    app.edit((s) => s.actions.push({ id, actorId: a.id, clip, start: Math.round(app.time * 100) / 100, speed: 1, repeats: 1, markers }));
    app.selectSeg(id);
    app.toast(`Added ${clip} for ${a.name} at ${app.time.toFixed(2)} s${markers.length ? ` with marker ${markers.map((m) => m.id).join(', ')}` : ''}`);
  },
  addActor() {
    if (app.scene.actors.length >= MAX_ACTORS) return app.toast(`At most ${MAX_ACTORS} actors.`, true);
    let added;
    app.edit((s) => { added = addActor(s); });
    app.select(added.id);
  },
  removeActor(id) {
        let res;
    app.edit((s) => { res = removeActor(s, id); });
    if (app.selectedId === id) app.select(app.scene.actors[0]?.id);
    app.toast(`Removed actor${res.actions || res.rules ? ` plus ${res.actions} action(s) and ${res.rules} dependent rule(s)` : ''}.`);
  },
  loadScene(scene, message) {
    app.history = [];
    app.future = [];
    $('btn-undo').disabled = true;
    $('btn-redo').disabled = true;
    app.selectedPiece = null;
    app.scene = scene;
    app.rt.clear();
    recompile();
    app.selectedSeg = null;
    app.selectedId = null;
    app.select(scene.actors[0]?.id);
    app.seek(0);
    app.pause();
    scheduleSave();
    app.emit('scene');
    if (message) app.toast(message);
  },
  toggleFavorite(name) {
    app.favorites.has(name) ? app.favorites.delete(name) : app.favorites.add(name);
    saveFavorites(app.favorites);
    app.emit('favorites');
  },
  toast(msg, error = false) {
    const t = $('toast');
    t.textContent = msg;
    t.className = `toast show${error ? ' error' : ''}`;
    clearTimeout(app._toastT);
    app._toastT = setTimeout(() => { t.className = 'toast'; }, error ? 5000 : 2600);
  },
};
app.runtime = (id) => runtime(id);
window.__app = app; // for debugging and end-to-end tests

// Base-layer clock = deterministic function of scene time + an offset that only
// gallery interactions (restart, scrub, free preview while the scene is paused) change.
function runtime(id) {
  if (!app.rt.has(id)) app.rt.set(id, { clock: 0, offset: 0, paused: false });
  return app.rt.get(id);
}
app.setBaseClock = (id, clock) => {
  const a = app.actor(id);
  if (a) runtime(id).offset = clock - baseClockAt(a, app.time);
};

function baseRate(a) {
  return (a.speed || 1) * (EMOTIONS[app.schedule?.emotions?.[a.id] ?? a.emotion]?.speed || 1);
}

/** Deterministic base-layer clock for actor a at scene time t (pauses while frozen). */
function baseClockAt(a, t) {
  const spans = app.schedule.segments.filter((s) => s.actorId === a.id && s.type === 'freeze' && s.start < t)
    .map((s) => [s.start, Math.min(t, s.end)]).sort((x, y) => x[0] - y[0]);
  let frozen = 0; let reach = -Infinity;
  for (const [s, e] of spans) { // union, so overlapping freezes are not counted twice
    if (e > reach) { frozen += e - Math.max(s, reach); reach = e; }
  }
  return Math.max(0, t - frozen) * baseRate(a);
}

export function baseLocalTime(a, clock) {
  const d = app.clipDuration(a.currentAnimation) || 1;
  return a.loop ? clock % d : Math.min(clock, d);
}
app.baseLocalTime = (id) => { const a = app.actor(id); return a ? baseLocalTime(a, runtime(id).clock) : 0; };

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  if (app.phoneMode) return; // the phone mirrors the desktop scene and never stores it
  saveTimer = setTimeout(() => { saveScene(app.scene); app.saveProject(); }, 300);
}

let stage;
Object.defineProperty(window, "__stage", { get: () => stage });
function recompile() {
  app.schedule = compileSchedule(app.scene, app.clipDuration, app.clipMarkers);
  if (app.selectedSeg && !app.schedule.segById.has(app.selectedSeg)) app.selectedSeg = null;
  // sync views
  for (const [id, v] of app.views) {
    if (!app.actor(id)) { v.dispose(stage.scene); app.views.delete(id); app.rt.delete(id); }
  }
  for (const a of app.scene.actors) {
    const r = runtime(a.id);
    // a speed/emotion edit keeps the current base frame instead of rescaling the elapsed time
    if (r.rate !== undefined && r.rate !== baseRate(a)) r.offset = r.clock - baseClockAt(a, app.time);
    r.rate = baseRate(a);
    let v = app.views.get(a.id);
    const color = colorOf(app.scene, a.id);
    if (v && v.color.getHexString() !== new THREE.Color(color).getHexString()) { v.dispose(stage.scene); app.views.delete(a.id); v = null; }
    if (!v) {
      v = new ActorView(app.lib, a, color);
      app.views.set(a.id, v);
      stage.scene.add(v.group);
      runtime(a.id).offset = 0;
    }
    v.setCharacter(a.character);
    v.group.position.fromArray(a.position);
    v.group.rotation.set(0, a.rotation?.[1] || 0, 0);
    v.setSelected(a.id === app.selectedId);
    v.setSkeletonVisible(app.showSkeleton, stage.scene);
  }
  if (!app.actor(app.selectedId)) app.selectedId = app.scene.actors[0]?.id;
  syncSet();
}

const isSet90 = () => app.scene?.meta?.set === 'eibsee_crisis_room';
function syncSet() {
  const want = isSet90();
  if (want && !app.setView) { app.setView = buildCrisisRoom(); stage.scene.add(app.setView); }
  if (!want && app.setView) { stage.scene.remove(app.setView); app.setView.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); app.setView = null; }
  stage.setEnvironment(want ? 'set' : 'studio');
  const props = app.scene.props || [];
  const key = props.map((p) => `${p.id}:${p.kind}`).join('|');
  if (app.propsView && (app.propsView.key !== key || !props.length)) { app.propsView.dispose(); app.propsView = null; }
  if (props.length && !app.propsView) app.propsView = new PropsView(stage.scene, props);
  app.pieces.sync(app.scene.setPieces || []);
}

function restActor(a, ss, r) {
  const rest = ss?.restClip;
  if (!rest || rest === a.currentAnimation) { r.rest = a.currentAnimation; return a; }
  const b = { ...a, currentAnimation: rest, loop: true };
  if (app.playing && r.rest && r.rest !== rest && app.clipDuration(r.rest)) r.fade = { clip: r.rest, time: baseLocalTime({ ...a, currentAnimation: r.rest, loop: true }, r.clock), age: 0 };
  r.rest = rest;
  return b;
}

function layersFor(a, st, r) {
  const base = { clip: a.currentAnimation, time: baseLocalTime(a, r.clock), weight: 1 };
  if (st.clip) {
    const layers = [{ clip: st.clip, time: st.localTime, weight: 1 }];
    const seg = app.schedule.segById.get(st.segmentId);
    let w = 0; let from = null;
    if (st.fadeFrom) { from = st.fadeFrom; w = st.fadeFrom.weight; }
    else if (seg && app.time - seg.start < FADE_S && !st.frozenBy) { from = base; w = 1 - (app.time - seg.start) / FADE_S; }
    if (from && w > 0) { layers[0].weight = 1 - w; layers.push({ clip: from.clip, time: from.localTime ?? from.time, weight: w }); }
    return layers;
  }
  if (st.fadeFrom) {
    return [{ ...base, weight: 1 - st.fadeFrom.weight }, { clip: st.fadeFrom.clip, time: st.fadeFrom.localTime, weight: st.fadeFrom.weight }];
  }
  const fw = r.fade ? 1 - r.fade.age / FADE_S : 0;
  if (fw > 0) return [{ ...base, weight: 1 - fw }, { clip: r.fade.clip, time: r.fade.time, weight: fw }];
  r.fade = null;
  return [base];
}

const _tgt = new THREE.Vector3();
function evaluateAll(dt) {
  const full = app.scene.dialogue || app.scene.props || isSet90() || app.schedule.segments.some((s) => s.type === 'walk' || s.type === 'turn');
  app.sceneState = full ? evaluateSceneAt(app.schedule, app.scene, app.time) : null;
  for (const a0 of app.scene.actors) {
    const v = app.views.get(a0.id);
    if (!v) continue;
    const ss = app.sceneState?.actors[a0.id];
    const st = ss || actorStateAt(app.schedule, a0.id, app.time);
    app.states.set(a0.id, st);
    if (ss) { v.group.position.fromArray(ss.position); v.group.rotation.set(0, ss.facing, 0); }
    const a = ss ? restActor(a0, ss, runtime(a0.id)) : a0;
    const r = runtime(a.id);
    if (dt && !st.frozenBy && (app.playing || !full)) { // a paused canonical scene stands still
      if (app.playing && r.paused) r.offset -= dt * baseRate(a);
      else if (!app.playing && !r.paused) r.offset += dt * baseRate(a);
    }
    r.clock = Math.max(0, baseClockAt(a, app.time) + r.offset);
    if (r.fade) r.fade.age += dt; // frame-driven, so even slow frames show the blend
    v.evaluate(layersFor(a, st, r));
  }
  // look-at needs every body pose first
  for (const a of app.scene.actors) {
    const v = app.views.get(a.id);
    const st = app.states.get(a.id);
    if (!v || !st) continue;
    const fixed = st.lookAt?.frozenPoint || (!st.lookAt?.targetActorId && st.lookAt?.point);
    const target = !fixed && st.lookAt && app.views.get(st.lookAt.targetActorId);
    const point = fixed ? _tgt.fromArray(fixed) : null;
    v.overlay({ emotion: app.schedule.emotions?.[a.id] ?? a.emotion, clock: st.frozenBy ? st.frozenAt : app.time, lookAtTarget: target ? target.headWorld(_tgt) : point, lookAtWeight: st.lookAt?.weight || 0 });
    if (st.gesture) app.contacts.set(a.id, applyGesture(v, st, st.gesture.propRest));
    else app.contacts.delete(a.id);
  }
  if (app.propsView && app.sceneState) app.propsView.update(app.sceneState, app.views);
  updateSubtitles();
}

function updateSubtitles() {
  const box = $('subtitles');
  const lines = app.sceneState?.lines || [];
  const key = lines.map((l) => l.id).join(',');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.hidden = !lines.length;
  box.replaceChildren(...lines.map((l) => h('div', { 'data-line': l.id, style: `--c:${colorOf(app.scene, l.speaker)}` },
    h('span', { class: 'who' }, app.actorName(l.speaker)), l.parenthetical ? h('span', { class: 'par' }, `(${l.parenthetical})`) : null, l.text)));
}

function updateLabels() {
  const box = $('labels');
  if (box.childElementCount !== app.scene.actors.length) box.replaceChildren(...app.scene.actors.map(() => h('div', { class: 'actor-label' }, h('span', { class: 'nm' }), h('span', { class: 'st' }))));
  app.scene.actors.forEach((a, i) => {
    const el = box.children[i];
    const v = app.views.get(a.id);
    const st = app.states.get(a.id);
    const p = stage.project(v.headWorld(_tgt).add(new THREE.Vector3(0, 0.32, 0)));
    el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    el.style.display = p.visible ? '' : 'none';
    el.style.setProperty('--c', colorOf(app.scene, a.id));
    el.classList.toggle('sel', a.id === app.selectedId);
    el.children[0].textContent = a.name;
    let s = '';
    if (st?.frozenBy) s = 'frozen';
    else if (st?.clip) s = st.clip;
    if (st?.lookAt) s += `${s ? ' · ' : ''}→ ${app.actorName(st.lookAt.targetActorId)}`;
    el.children[1].textContent = s;
  });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (app.playing) {
    const prev = app.time;
    app.time += dt;
    const end = app.endTime();
    if (app.time >= end) {
      if (app.loopScene) { app.emit('cues', eventsBetween(app.schedule, prev, end)); app.seek(0); }
      else { app.time = end; app.pause(); }
    }
    const evs = eventsBetween(app.schedule, prev, app.time);
    if (evs.length) app.emit('cues', evs);
  }
  evaluateAll(dt); // once per frame; every camera view below renders this same state
  if (app.studio.mode === 'stage' && !app.viewfinder.open) updateLabels();
  if (!app.viewfinder.render()) app.studio.render();
  app.emit('frame');
  requestAnimationFrame(frame);
}

function setupViewportInput() {
  const canvas = stage.renderer.domElement;
  let drag = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (app.studio.pointerDown(ev)) return;
    if (app.blocking?.pointerDown(ev)) return;
    if (app.library?.gizmoBusy()) return;
    const id = stage.pick(ev, [...app.views.values()].map((v) => v.model));
    if (!id) {
      const pid = stage.pick(ev, app.pieces.pickables(), 'pieceId') || (app.propsView && stage.pick(ev, [app.propsView.root], 'propId'));
      if (pid || app.selectedPiece) app.selectPiece(pid || null);
      return;
    }
    app.select(id);
    const a = app.actor(id);
    const p = stage.groundPoint(ev);
    drag = { id, start: p, pos: [...a.position], moved: false };
    stage.controls.enabled = false;
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const p = stage.groundPoint(ev);
    if (!p || !drag.start) return;
    if (!drag.moved) { app.checkpoint(); drag.moved = true; }
    const x = Math.round((drag.pos[0] + p.x - drag.start.x) * 100) / 100;
    const z = Math.round((drag.pos[2] + p.z - drag.start.z) * 100) / 100;
    app.edit((s) => { s.actors.find((a) => a.id === drag.id).position = [Math.max(-8, Math.min(8, x)), 0, Math.max(-8, Math.min(8, z))]; }, { record: false });
  });
  const end = () => { drag = null; stage.controls.enabled = true; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function setupTopbar() {
  $('btn-add-actor').onclick = () => app.addActor();
  app.on('scene', () => { $('btn-add-actor').disabled = app.scene.actors.length >= MAX_ACTORS; });
  window.addEventListener('pagehide', () => { if (app.phoneMode) return; clearTimeout(saveTimer); saveScene(app.scene); app.saveProject(); });
  $('btn-redo').onclick = () => app.redo();
  $('btn-undo').onclick = () => app.undo();
  $('tl-prev-line').onclick = () => app.stepLine(-1);
  $('tl-next-line').onclick = () => app.stepLine(1);
  $('btn-scene90').onclick = () => app.openExample();
  $('demo-select').onchange = (e) => {
    const v = e.target.value;
    e.target.value = '';
    if (v === 'scene90') app.openExample();
    else if (v) app.newProject({ title: demoScene(v).meta.title, kind: 'example' }, demoScene(v), `Loaded ${demoScene(v).meta.title} as a new project`);
  };
  $('btn-export').onclick = () => {
    app.saveProject();
    const data = JSON.stringify(app.project ? exportProject(app.project, app.scene) : serialize(app.scene), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const a = h('a', { href: url, download: `project-${(app.project?.title || app.scene.meta?.demo || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    app.toast('Project exported: script revisions, breakdown, review, mappings and scene (no API key or settings).');
  };
  $('btn-import-label').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file-import').click(); } };
  $('file-import').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const res = importProject(JSON.parse(await f.text()), app.clipDuration);
      if (!res.ok) return app.toast(`Import failed: ${res.errors.join(' ')}`, true);
      app.openProject(res.project, res.scene, `Imported ${f.name} as a new project${res.warnings.length ? ` — ${res.warnings.length} warning(s)` : ''}`);
    } catch (err) { app.toast(`Import failed: ${err.message}`, true); }
  };
  $('btn-reset').onclick = () => {
    if (!confirm('Reset the playground? This clears the saved scene, undo history and favourites. A stored API key is kept (use “Forget key” in the AI Director).')) return;
    clearSaved();
    app.favorites.clear();
    app.emit('favorites');
    app.newProject({ title: 'Demo B · Group reaction', kind: 'example' }, demoScene('group'), 'Playground reset');
  };
  $('btn-camera').onclick = () => stage.resetCamera();
  $('btn-skeleton').onclick = (e) => {
    app.showSkeleton = !app.showSkeleton;
    e.currentTarget.setAttribute('aria-pressed', app.showSkeleton);
    for (const v of app.views.values()) v.setSkeletonVisible(app.showSkeleton, stage.scene);
  };
  $('btn-grid').onclick = (e) => {
    stage.grid.visible = !stage.grid.visible;
    e.currentTarget.setAttribute('aria-pressed', stage.grid.visible);
  };
  window.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (typing) return;
    if (e.code === 'Space') { e.preventDefault(); app.togglePlay(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); app.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); app.undo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && app.selectedSeg) {
      const seg = app.schedule.segById.get(app.selectedSeg);
      if (seg?.kind === 'source') { app.edit((s) => { s.actions = s.actions.filter((x) => x.id !== seg.id); }); app.toast(`Deleted action ${seg.id}`); }
    }
  });
}

async function main() {
  stage = new Stage($('viewport'));
  app.stage = stage;
  try {
    const [lib, markers] = await Promise.all([
      loadLibrary((bytes, total, done) => { $('loading').textContent = `Loading mannequin and animation library… ${(bytes / 1048576).toFixed(1)} MB (${done}/${total} files)`; }),
      fetch(new URL('../data/clip-markers.json', import.meta.url)).then((r) => r.json()).catch(() => ({})),
    ]);
    app.lib = lib;
    app.clipMarkers = markers;
  } catch (err) {
    $('loading').textContent = `Failed to load assets: ${err.message}`;
    $('loading').classList.add('err');
    throw err;
  }
  $('loading').hidden = true;
  app.phoneMode = new URLSearchParams(location.search).get('viewfinder') === 'phone';
  document.body.classList.toggle('phone-mode', app.phoneMode);
  app.pieces = new SetPiecesView(stage.scene);
  let project = loadProject(activeProjectId());
  let scene = null;
  if (project?.scene) { const r = validateScene(project.scene, app.clipDuration); if (r.ok) scene = r.scene; }
  if (!scene) {
    const legacy = loadSavedScene(app.clipDuration); // pre-project autosave
    scene = legacy || demoScene('group');
    project = createProject({ title: legacy ? (legacy.meta?.title || 'Restored scene') : 'Demo B · Group reaction', kind: legacy ? 'import' : 'example', scene });
    if (legacy) { saveProject(project); setActiveProject(project.id); }
  }
  const saved = !!loadProject(project.id);
  app.project = project;
  app.scene = scene;
  recompile();
  app.select(app.scene.actors[0]?.id);
  setupTopbar();
  setupViewportInput();
  initGallery(app);
  initInspector(app);
  initTimeline(app);
  initDirector(app);
  app.studio = initStudio(app);
  app.blocking = initBlocking(app);
  app.viewfinder = initViewfinder(app, { stage, studio: app.studio });
  app.workspace = initWorkspace(app);
  if (app.phoneMode) stage.setQuality(0.6); // iPhone 7 class GPUs: fewer pixels, steadier frame rate
  if (app.phoneMode) app.phone = initPhoneLink(app); else app.vflinkUi = initViewfinderLink(app);
  app.seek(0);
  app.emit('scene');
  document.body.dataset.ready = 'true';
  if (!saved && !app.workspace.landingOpen) app.toast('Demo B loaded — press ▶ (Space) to play the scene, or pick any clip on the left.');
  requestAnimationFrame(frame);
}

main();
