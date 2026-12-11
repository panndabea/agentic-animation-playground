// App bootstrap: owns scene data, the compiled schedule, the scene clock and
// the per-frame evaluation of every actor from that schedule.
import * as THREE from 'three';
import { loadLibrary } from './engine/library.js';
import { ActorView } from './engine/actor.js';
import { Stage } from './engine/stage.js';
import { buildCrisisRoom, syncCrisisRoom, PropsView, applyGesture, propsKey } from './engine/crisisroom.js';
import { evaluateSceneAt } from './core/evaluate.js';
import { compileSchedule, actorStateAt, eventsBetween, FADE_S, MAX_ACTORS } from './core/schedule.js';
import { cloneScene, validateScene } from './core/validate.js';
import { EMOTIONS, isLoopClip } from './core/catalog.js';
import { demoScene, colorOf, addActor, removeActor, serialize, saveScene, loadSavedScene, loadFavorites, saveFavorites, clearSaved } from './core/scene.js';
import { createProject, saveProject, loadProject, activeProjectId, setActiveProject, exportProject, importProject } from './core/project.js';
import { applyOverlay, diffScenes, mergeOps, makeTake, ensureTakes, describeChanges, revertOps, takeTitle } from './core/takes.js';
import { SetPiecesView } from './engine/setpieces.js';
import { initWorkspace } from './ui/workspace.js';
import { initWorkflow } from './ui/workflow.js';
import { initViewfinderLink } from './ui/vflink.js';
import { initPhoneLink } from './ui/vfphone.js';
import { initGallery } from './ui/gallery.js';
import { initInspector } from './ui/inspector.js';
import { initTimeline } from './ui/timeline.js';
import { initDirector } from './ui/director.js';
import { initStudio } from './ui/studio.js';
import { initViewfinder } from './ui/viewfinder.js';
import { initBlocking } from './ui/blocking.js';
import { initBoard } from './ui/board.js';
import { initTakes } from './ui/takes.js';
import { initHealth } from './ui/health.js';
import { initShots } from './ui/shots.js';
import { initAiProviders } from './ui/aiproviders.js';
import { initDialogue } from './ui/dialogue.js';
import { initGeneratedVoice } from './ui/generated-voice.js';
import { initVoices } from './ui/voices.js';
import { initMotionStudio } from './ui/motionstudio.js';
import { loadLibraryInto } from './mocap/library.js';
import { processed } from './mocap/motion.js';
import { sampleTrajectory } from './core/trajectory.js';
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

  // ---- takes: one base scene + per-take overlays; app.scene is always the evaluated active take ----
  take: () => (app.phoneMode || !app.project?.takes ? null : app.project.takes.list.find((t) => t.id === app.project.takes.activeId) || null),
  takes: () => (app.phoneMode ? [] : app.project?.takes?.list || []),
  editScope: 'take', // 'take' | 'base'
  cameraScope: 'shared', // camera edits: 'shared' (base) | 'take'
  stale: [],
  snapshot() { const t = app.take(); return { base: cloneScene(app.base), ops: cloneScene(t?.operations || []), log: t?.log.length || 0, takeId: t?.id || null }; },
  restore(snap) {
    if (snap.touchedBase !== false) app.base = snap.base; // a take-local edit never rewinds the shared base
    const t = app.takes().find((x) => x.id === snap.takeId);
    if (t) { t.operations = snap.ops; t.log.length = Math.min(t.log.length, snap.log); t.rev = (t.rev || 0) + 1; t.updatedAt = new Date().toISOString(); }
  },
  checkpoint() {
    app.history.push(app.snapshot());
    if (app.history.length > 100) app.history.shift();
    app.future = [];
    $('btn-undo').disabled = false;
    $('btn-redo').disabled = true;
  },
  /** Commits the next effective scene. Edits land in the active take unless `scope: 'base'` (or the camera scope is shared). */
  commit(next, { record = true, scope, label, provenance } = {}) {
    if (app.phoneMode) return app.toast('Save edits through the connected Blocking Board.', true);
    if (record) app.checkpoint();
    const prev = app.scene;
    const t = app.take();
    const delta = diffScenes(prev, next);
    const target = !t || isRootTake(t) ? 'base' : scope || app.editScope;
    const toBase = target === 'base' ? delta : delta.filter((o) => o.coll === 'cameras' && app.cameraScope === 'shared');
    const toTake = target === 'base' ? [] : delta.filter((o) => !toBase.includes(o));
    if (record && app.history.length) app.history.at(-1).touchedBase = toBase.length > 0;
    if (toBase.length) {
      app.base = applyOverlay(app.base, toBase.map((o) => ({ ...o, before: forceBefore(app.base, o) }))).scene;
      app.base.meta = { ...(app.base.meta || {}), revision: (Number(app.base.meta?.revision) || 0) + 1 };
    }
    if (t && toTake.length) { t.operations = mergeOps(t.operations, toTake, app.base, next); t.rev = (t.rev || 0) + 1; }
    if (t && delta.length) {
      t.updatedAt = new Date().toISOString();
      const text = label || describeChanges(prev, next).slice(0, 3).map((c) => c.text).join('; ') || 'Scene edit';
      t.log.push({ id: `h${Date.now().toString(36)}${t.log.length}`, at: t.updatedAt, text: String(text).slice(0, 200), scope: toTake.length ? 'take' : 'base', ops: delta, ...(provenance ? { provenance } : {}) });
      if (t.log.length > 200) t.log.splice(0, t.log.length - 200);
    }
    app.scene = deriveScene();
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
    if (app.phoneMode) return;
    const prev = app.history.pop();
    if (!prev) return;
    app.future.push({ ...app.snapshot(), touchedBase: prev.touchedBase });
    app.restore(prev);
    app.scene = deriveScene();
    recompile();
    scheduleSave();
    $('btn-undo').disabled = !app.history.length;
    $('btn-redo').disabled = false;
    app.emit('scene');
    app.toast('Undone');
  },
  redo() {
    if (app.phoneMode) return;
    const next = app.future.pop();
    if (!next) return;
    app.history.push({ ...app.snapshot(), touchedBase: next.touchedBase });
    app.restore(next);
    app.scene = deriveScene();
    recompile();
    scheduleSave();
    $('btn-undo').disabled = false;
    $('btn-redo').disabled = !app.future.length;
    app.emit('scene');
    app.toast('Redone');
  },
  /** Activates a take: the evaluated scene, schedule, history and everything derived from them switch with it. */
  setActiveTake(id, { quiet = false } = {}) {
    const takes = app.project?.takes;
    if (!takes || !takes.list.some((t) => t.id === id)) return false;
    const cur = app.take();
    if (cur) takeHistories.set(cur.id, { history: app.history, future: app.future });
    takes.activeId = id;
    const hist = takeHistories.get(id) || { history: [], future: [] };
    app.history = hist.history; app.future = hist.future;
    $('btn-undo').disabled = !app.history.length; $('btn-redo').disabled = !app.future.length;
    app.scene = deriveScene();
    recompile();
    app.seek(app.time);
    app.saveProject();
    app.emit('scene'); app.emit('take');
    if (!quiet) app.toast(`Active: ${takeTitle(app.take())}`);
    return true;
  },
  /** New take from `fromId` (default: the active take). The source take is left exactly as it is. */
  createTake({ name, description = '', fromId } = {}) {
    const takes = app.project && ensureTakes(app.project, app.base);
    if (!takes) return null;
    const from = takes.list.find((t) => t.id === (fromId || takes.activeId));
    const t = makeTake(takes.list, { name, description, from, sceneRevision: Number(app.base.meta?.revision) || 0 });
    takes.list.push(t);
    app.setActiveTake(t.id, { quiet: true });
    app.toast(`Created ${takeTitle(t)} from Take ${from?.label || 'A'}; Take ${from?.label || 'A'} is unchanged.`);
    return t;
  },
  updateTake(id, patch) {
    const t = app.takes().find((x) => x.id === id);
    if (!t) return;
    Object.assign(t, patch, { updatedAt: new Date().toISOString() });
    if (id === app.take()?.id) app.scene.meta = { ...app.scene.meta, take: takeMeta(t) };
    app.saveProject(); app.emit('take');
  },
  deleteTake(id) {
    const takes = app.project?.takes;
    if (!takes || takes.list.length < 2) { app.toast('A project keeps at least one take.', true); return false; }
    const gone = takes.list.find((t) => t.id === id);
    if (!gone) return false;
    for (const t of takes.list) if (t.baseTakeId === id) t.baseTakeId = gone.baseTakeId || null;
    takes.list = takes.list.filter((t) => t.id !== id);
    takeHistories.delete(id);
    if (takes.activeId === id) {
      takes.activeId = null;
      app.setActiveTake((takes.list.find((t) => t.id === gone.baseTakeId) || takes.list[0]).id, { quiet: true });
    } else { app.saveProject(); app.emit('take'); }
    app.toast(`Deleted ${takeTitle(gone)}. The base scene, assets and other takes are unchanged.`);
    return true;
  },
  /** Re-anchors (or drops) overrides whose base value changed since the take was made. */
  resolveStale(takeId, mode) {
    const t = app.takes().find((x) => x.id === takeId);
    if (!t) return;
    app.checkpoint();
    const { stale } = applyOverlay(app.base, t.operations);
    const bad = new Set(stale.map((s) => s.op));
    t.operations = mode === 'drop' ? t.operations.filter((o) => !bad.has(o)) : t.operations.map((o) => (bad.has(o) ? { ...o, before: forceBefore(app.base, o) } : o)).filter((o) => !(o.op === 'add' && (app.base[o.coll] || []).some((x) => x.id === o.id)) && !((o.op === 'remove' || o.op === 'set' || o.op === 'unset') && !(app.base[o.coll] || []).some((x) => x.id === o.id)));
    t.rev = (t.rev || 0) + 1;
    t.log.push({ id: `h${Date.now().toString(36)}`, at: new Date().toISOString(), text: mode === 'drop' ? `Dropped ${bad.size} outdated override(s)` : `Re-applied ${bad.size} override(s) on the current base scene`, scope: 'take', ops: [] });
    t.sceneRevision = Number(app.base.meta?.revision) || 0;
    app.scene = deriveScene(); recompile(); scheduleSave(); app.emit('scene'); app.emit('take');
  },
  /** Compensating revert of one logged change in the active take (never a blind restore of old values). */
  revertEntry(entryId) {
    const t = app.take();
    const e = t?.log.find((x) => x.id === entryId);
    if (!e) return null;
    const res = revertOps(e.ops, app.scene);
    if (res.done.length) app.commit(res.scene, { label: `Reverted: ${e.text}`.slice(0, 200), scope: e.scope === 'base' ? 'base' : 'take' });
    return res;
  },
  /** Effective scene of any take (for comparison) without touching the live state. */
  sceneOfTake(id) {
    const t = app.takes().find((x) => x.id === id);
    if (!t) return null;
    if (t.id === app.take()?.id) return app.scene;
    const { scene, stale } = applyOverlay(app.base, t.operations);
    scene.meta = { ...(scene.meta || {}), revision: (Number(app.base.meta?.revision) || 0) + (t.rev || 0), take: takeMeta(t) };
    Object.defineProperty(scene, '__stale', { value: stale, enumerable: false });
    return scene;
  },
  selectPiece(id) {
    app.selectedPiece = id;
    app.emit('piece');
  },
  /** Switches the whole workspace to another project (scene, script, breakdown). */
  openProject(p, scene, message) {
    app.project = p;
    takeHistories.clear();
    ensureTakes(p, scene);
    setActiveProject(p.id);
    app.loadScene(scene, message);
    app.saveProject();
    app.emit('project');
  },
  newProject(opts, scene, message) { app.openProject(createProject({ ...opts, scene }), scene, message); },
  saveProject() {
    if (!app.project || app.phoneMode) return; // the phone only mirrors the desktop scene
    app.project.scene = serialize(app.base);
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
    // same normalisation a reload applies, so take overrides recorded against this base still match after reload
    const norm = validateScene(scene, app.clipDuration);
    app.base = norm.ok ? norm.scene : scene;
    app.scene = deriveScene();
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
  /** A companion mirrors the effective host scene without resetting its view or selection. */
  mirrorScene(scene) {
    if (!app.boardRemote) return;
    app.base = scene; app.scene = scene;
    recompile();
    if (!app.actor(app.selectedId)) app.select(scene.actors[0]?.id);
    app.seek(app.time);
    app.emit('scene');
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

const takeHistories = new Map();
const compareViews = new Map(); // actors that exist only in a compared (non-active) take
app.hideCompareViews = () => { for (const v of compareViews.values()) v.group.visible = false; };
/** The original take (no parent, no overrides) is the base scene itself: its edits are base edits that other takes inherit unless they override them. */
const isRootTake = (t) => !t.baseTakeId && !t.operations.length && !app.takes().some((o) => o !== t && !o.baseTakeId);
app.isRootTake = isRootTake;
const takeMeta = (t) => ({ id: t.id, label: t.label, name: t.name });
/** Value a forced (base-scope) operation must overwrite: whatever the base holds right now. */
function forceBefore(base, o) {
  if (o.op === 'setKey') return base[o.key];
  if (o.op === 'setMeta') return base.meta?.[o.field];
  const e = (base[o.coll] || []).find((x) => x.id === o.id);
  return o.op === 'remove' ? e : e?.[o.field];
}
/** Evaluated scene of the active take: base + overlay. Outdated overrides are reported, not applied. */
function deriveScene() {
  const t = app.take();
  if (!t) { app.stale = []; return app.base; }
  const { scene, stale } = applyOverlay(app.base, t.operations);
  app.stale = stale;
  scene.meta = { ...(scene.meta || {}), revision: (Number(app.base.meta?.revision) || 0) + (t.rev || 0), take: takeMeta(t) };
  return scene;
}
app.deriveScene = deriveScene;

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  if (app.phoneMode) return; // the phone mirrors the desktop scene and never stores it
  saveTimer = setTimeout(() => { saveScene(app.base); app.saveProject(); }, 300);
}

let stage;
Object.defineProperty(window, "__stage", { get: () => stage });
function recompile() {
  app.schedule = compileSchedule(app.scene, app.clipDuration, app.clipMarkers);
  if (app.selectedSeg && !app.schedule.segById.has(app.selectedSeg)) app.selectedSeg = null;
  for (const v of compareViews.values()) v.dispose(stage.scene);
  compareViews.clear();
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
  if (want) syncCrisisRoom(app.setView, app.scene);
  if (!want && app.setView) { stage.scene.remove(app.setView); app.setView.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); app.setView = null; }
  stage.setEnvironment(want ? 'set' : app.scene.setPieces?.some((p) => p.kind === 'banquet_hall') ? 'banquet_hall' : 'studio');
  const props = app.scene.props || [];
  const key = propsKey(props);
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
  const full = app.scene.dialogue || app.scene.props || isSet90() || app.schedule.segments.some((s) => s.type === 'walk' || s.type === 'turn' || s.type === 'visibility');
  app.sceneState = full ? evaluateSceneAt(app.schedule, app.scene, app.time) : null;
  for (const a0 of app.scene.actors) {
    const v = app.views.get(a0.id);
    if (!v) continue;
    const ss = app.sceneState?.actors[a0.id];
    const st = ss || actorStateAt(app.schedule, a0.id, app.time);
    app.states.set(a0.id, st);
    v.group.visible = ss?.visible ?? a0.visible !== false;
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

/**
 * Poses the shared actor/prop views from any take's evaluated state without touching live runtime state
 * (clocks, fades, contacts). Used by take comparison: both sides go through one renderer, each with its own
 * state, and the next frame's evaluateAll() re-poses the live take.
 */
const _pt = new THREE.Vector3();
app.poseAt = (scene, schedule, t) => {
  const state = evaluateSceneAt(schedule, scene, t);
  // live view when this take uses the same model; otherwise a compare-only view per (actor, model)
  const used = new Map();
  for (const a of scene.actors) {
    const kind = a.character || 'm';
    const live = app.views.get(a.id);
    if (live && live.kind === kind) { used.set(a.id, live); continue; }
    const key = `${a.id}|${kind}`;
    let v = compareViews.get(key);
    if (!v) { v = new ActorView(app.lib, a, colorOf(scene, a.id)); compareViews.set(key, v); stage.scene.add(v.group); }
    used.set(a.id, v);
  }
  const viewOf = (id) => used.get(id);
  for (const v of app.views.values()) v.group.visible = false;
  for (const v of compareViews.values()) v.group.visible = false;
  for (const v of used.values()) v.group.visible = true;
  const sts = new Map();
  for (const a0 of scene.actors) {
    const v = viewOf(a0.id); const ss = state.actors[a0.id];
    if (!v || !ss) continue;
    sts.set(a0.id, ss);
    v.group.visible = ss.visible !== false;
    v.group.position.fromArray(ss.position); v.group.rotation.set(0, ss.facing, 0);
    const a = ss.restClip && ss.restClip !== a0.currentAnimation ? { ...a0, currentAnimation: ss.restClip, loop: true } : a0;
    const base = { clip: a.currentAnimation, time: baseLocalTime(a, Math.max(0, baseClockAt(a, t))), weight: 1 };
    let layers = [base];
    if (ss.clip) {
      layers = [{ clip: ss.clip, time: ss.localTime, weight: 1 }];
      if (ss.fadeFrom?.weight > 0) { layers[0].weight = 1 - ss.fadeFrom.weight; layers.push({ clip: ss.fadeFrom.clip, time: ss.fadeFrom.localTime, weight: ss.fadeFrom.weight }); }
    } else if (ss.fadeFrom?.weight > 0) layers = [{ ...base, weight: 1 - ss.fadeFrom.weight }, { clip: ss.fadeFrom.clip, time: ss.fadeFrom.localTime, weight: ss.fadeFrom.weight }];
    v.evaluate(layers);
  }
  for (const a of scene.actors) {
    const v = viewOf(a.id); const st = sts.get(a.id);
    if (!v || !st) continue;
    const fixed = st.lookAt?.frozenPoint || (!st.lookAt?.targetActorId && st.lookAt?.point);
    const target = !fixed && st.lookAt && viewOf(st.lookAt.targetActorId);
    v.overlay({ emotion: schedule.emotions?.[a.id] ?? a.emotion, clock: st.frozenBy ? st.frozenAt : t, lookAtTarget: target ? target.headWorld(_pt) : fixed ? _pt.fromArray(fixed) : null, lookAtWeight: st.lookAt?.weight || 0 });
    if (st.gesture) applyGesture(v, st, st.gesture.propRest);
  }
  if (app.propsView) app.propsView.update(state, used);
  return state;
};
app.compileTake = (scene) => compileSchedule(scene, app.clipDuration, app.clipMarkers);

function updateSubtitles() {
  app.dialogue?.renderSubtitles($('subtitles'));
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
  app.studio.updateControls(dt);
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
  restoreMocapOverride();
  evaluateAll(dt); // once per frame; every camera view below renders this same state
  applyMocapOverride();
  app.dialogue?.update(app.time, app.playing);
  if (!app.board?.open) {
    if (app.studio.mode === 'stage' && !app.viewfinder.open && !app.compare?.open && !app.vflinkUi?.live.open) updateLabels();
    if (!app.vflinkUi?.live.render() && !app.compare?.render() && !app.viewfinder.render()) app.studio.render();
  }
  if (app.compare?.open) for (const v of app.views.values()) v.group.visible = true;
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
  window.addEventListener('pagehide', () => { if (app.phoneMode) return; clearTimeout(saveTimer); saveScene(app.base); app.saveProject(); });
  $('btn-redo').onclick = () => app.redo();
  $('btn-undo').onclick = () => app.undo();
  $('tl-prev-line').onclick = () => app.stepLine(-1);
  $('tl-next-line').onclick = () => app.stepLine(1);
  $('btn-macbeth').onclick = () => app.openMacbeth();
  $('demo-select').onchange = (e) => {
    const v = e.target.value;
    e.target.value = '';
    if (v === 'macbeth') app.openMacbeth();
    else if (v) app.newProject({ title: demoScene(v).meta.title, kind: 'example' }, demoScene(v), `Loaded ${demoScene(v).meta.title} as a new project`);
  };
  $('btn-export').onclick = () => {
    app.saveProject();
    const data = JSON.stringify(app.project ? exportProject(app.project, app.base) : serialize(app.base), null, 2);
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
    if (e.defaultPrevented) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if (typing) return;
    if (app.boardRemote) return;
    if (e.code === 'Space') {
      if (e.target.closest('button, summary, a[href], [role="button"], [role="tab"]')) return;
      e.preventDefault(); app.togglePlay();
    }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); app.redo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); app.undo(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && app.selectedSeg) {
      const seg = app.schedule.segById.get(app.selectedSeg);
      if (seg?.kind === 'source') { app.edit((s) => { s.actions = s.actions.filter((x) => x.id !== seg.id); }); app.toast(`Deleted action ${seg.id}`); }
    }
  });
}

/** Motion Studio live/preview pose: overrides the evaluated pose of one actor (never stored in the scene). */
app.mocapPreview = (m, { raw = false, actorId, path = null } = {}) => { app.mocapPlay = { p: processed(m, { raw }), actorId, path, t0: performance.now() }; };
// The mixer skips bones whose sampled value did not change (paused/held poses), so the evaluated
// values are put back before evaluation; otherwise a stopped capture would leave its pose behind.
let mocapSaved = null;
function restoreMocapOverride() {
  if (!mocapSaved) return;
  for (const [obj, q, p] of mocapSaved.bones) { obj.quaternion.copy(q); if (p) obj.position.copy(p); }
  if (mocapSaved.position) { mocapSaved.view.group.position.copy(mocapSaved.position); mocapSaved.view.group.rotation.y = mocapSaved.facing; }
  mocapSaved.view.group.updateMatrixWorld(true);
  mocapSaved = null;
}
function applyMocapOverride() {
  let src = app.mocapLive;
  if (app.mocapPlay) {
    const { p, actorId, path, t0 } = app.mocapPlay; const t = (performance.now() - t0) / 1000;
    if (t > p.duration) app.mocapPlay = null;
    else { let i = 0; while (i < p.times.length - 1 && p.times[i + 1] <= t) i++; src = { actorId, rotations: new Map(Object.entries(p.rot).map(([b, l]) => [b, { q: l[i] }])), ...(path ? { position: sampleTrajectory(path.points, t), facing: path.facing } : {}) }; }
  }
  const v = src && app.views.get(src.actorId); if (!v) return;
  const saved = { view: v, bones: [] };
  if (src.position) { saved.position = v.group.position.clone(); saved.facing = v.group.rotation.y; v.group.position.fromArray(src.position); v.group.rotation.y = src.facing; }
  for (const [bone, q] of src.rotations) {
    const b = v.model.getObjectByName(bone); if (!b) continue;
    const t = src.translations?.get(bone);
    saved.bones.push([b, b.quaternion.clone(), t ? b.position.clone() : null]);
    if (q.q) b.quaternion.fromArray(q.q); else b.quaternion.copy(q);
    if (t) b.position.copy(t);
  }
  mocapSaved = saved;
  v.group.updateMatrixWorld(true);
}

async function main() {
  app.boardRemote = new URLSearchParams(location.search).get('board') === 'companion';
  app.phoneMode = app.boardRemote || new URLSearchParams(location.search).get('viewfinder') === 'phone';
  document.body.classList.toggle('phone-mode', app.phoneMode);
  document.body.classList.toggle('viewfinder-phone', app.phoneMode && !app.boardRemote);
  stage = new Stage($('viewport'));
  app.stage = stage;
  try {
    const [lib, markers] = await Promise.all([
      loadLibrary((bytes, total, done) => { $('loading').textContent = `Loading mannequin and animation library… ${(bytes / 1048576).toFixed(1)} MB (${done}/${total} files)`; }),
      fetch(new URL('../data/clip-markers.json', import.meta.url)).then((r) => r.json()).catch(() => ({})),
    ]);
    app.lib = lib;
    app.clipMarkers = markers;
    await loadLibraryInto(app);
  } catch (err) {
    $('loading').textContent = `Failed to load assets: ${err.message}`;
    $('loading').classList.add('err');
    throw err;
  }
  $('loading').hidden = true;
  app.pieces = new SetPiecesView(stage.scene);
  let project = loadProject(activeProjectId());
  let scene = null;
  if (project?.scene) { const r = validateScene(project.scene, app.clipDuration); if (r.ok) scene = r.scene; }
  if (!scene) {
    const legacy = loadSavedScene(app.clipDuration); // pre-project autosave
    scene = legacy || demoScene('group');
    { const r = validateScene(scene, app.clipDuration); if (r.ok) scene = r.scene; } // same normalisation as a reload
    project = createProject({ title: legacy ? (legacy.meta?.title || 'Restored scene') : 'Demo B · Group reaction', kind: legacy ? 'import' : 'example', scene });
    if (legacy) { saveProject(project); setActiveProject(project.id); }
  }
  const saved = !!loadProject(project.id);
  app.project = project;
  app.base = scene;
  ensureTakes(project, scene);
  app.scene = deriveScene();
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
  app.takesUi = initTakes(app, { stage });
  app.shotsUi = initShots(app);
  app.aiUi = initAiProviders(app);
  app.generatedVoice = initGeneratedVoice(app);
  app.dialogue = initDialogue(app);
  app.voicesUi = initVoices(app);
  app.motionUi = initMotionStudio(app);
  app.healthUi = initHealth(app);
  if (app.phoneMode) stage.setQuality(0.6); // iPhone 7 class GPUs: fewer pixels, steadier frame rate
  if (app.boardRemote) document.body.classList.add('board-companion');
  else if (app.phoneMode) app.phone = initPhoneLink(app);
  else app.vflinkUi = initViewfinderLink(app);
  if (!app.phoneMode || app.boardRemote) app.board = initBoard(app);
  app.workflow = initWorkflow(app);
  app.seek(0);
  app.emit('scene');
  document.body.dataset.ready = 'true';
  if (!app.phoneMode && !saved && !app.workspace.landingOpen) app.toast('Demo B loaded — press ▶ (Space) to play the scene, or pick any clip on the left.');
  requestAnimationFrame(frame);
}

main();
