// Blocking mode: direct 3D staging on the same scene model. Tools add semantic steps
// (Move To, Face To, Look At, Wait, Stand up, Sit down) to a draft plan for the selected
// actor; the draft is shown as an overlay and becomes a normal direction proposal
// (validated, previewed, applied with undo). Overlays are editor objects: camera
// monitors and captures never show them.
import * as THREE from 'three';
import { createNavigation } from '../core/nav.js';
import { locationsOf } from '../core/schedule.js';
import { evaluateSceneAt } from '../core/evaluate.js';
import { STYLES } from '../core/blocking.js';
import { sceneHealth, resolutionDirection } from '../core/health.js';
import { spatialOf } from '../core/spatial.js';
import { h, options } from './dom.js';

const SNAP_M = 0.7;

export function initBlocking(app) {
  const $ = (id) => document.getElementById(id);
  const stage = app.stage;
  const btn = $('btn-blocking'); const panel = $('blocking-panel');
  const group = new THREE.Group(); group.name = 'blocking-overlays'; group.visible = false;
  const live = new THREE.Group(); group.add(live);
  stage.scene.add(group);
  (app.editorExtras ||= []).push(group);

  // Scene Health of the active take: its own findings plus overrides that no longer match the base scene.
  const healthNow = () => [
    ...(app.stale || []).map((x, i) => ({ id: `stale${i + 1}`, severity: 'warning', title: `Outdated override in Take ${app.take()?.label || ''}`.trim(), text: `${x.target}: ${x.reason}. Not applied — resolve it in the Takes drawer.`, resolutions: [], actorId: null, actionId: null })),
    ...sceneHealth(app.scene, app.schedule),
  ];
  const st = { on: false, tool: null, draft: [], style: 'normal', start: 'line', lineId: null, allPaths: false, health: [] };
  const mat = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthTest: false });
  const dash = (c) => new THREE.LineDashedMaterial({ color: c, dashSize: 0.18, gapSize: 0.12, depthTest: false });
  const lift = (p) => new THREE.Vector3(p[0], (p[1] || 0) + 0.04, p[2]);
  function line(points, m) { const g = new THREE.BufferGeometry().setFromPoints(points.map(lift)); const l = new THREE.Line(g, m); l.computeLineDistances?.(); l.renderOrder = 10; return l; }
  function ring(p, c, r = 0.32) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.75, r, 32), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(lift(p)); m.renderOrder = 10; return m;
  }
  const clear = (g) => { for (const c of [...g.children]) { if (c === live) continue; g.remove(c); c.geometry?.dispose(); c.material?.dispose(); } };

  const actorName = (id) => app.actor(id)?.name || id;
  const stateAt = (t) => evaluateSceneAt(app.schedule, app.scene, t);
  const locs = () => locationsOf(app.scene);

  // ------------------------------------------------------------ draft geometry
  function draftStart() {
    const id = app.selectedId;
    const t = startTime();
    const s = stateAt(Math.max(0, t)).actors[id];
    return s ? { position: s.position, facing: s.facing, posture: s.posture } : null;
  }
  function startTime() {
    if (st.start === 'playhead') return app.time;
    const l = app.schedule.lines.find((x) => x.id === st.lineId);
    return l ? l.end : app.time;
  }
  function resolvePoint(target) {
    if (Array.isArray(target)) return target;
    const l = locs()[target]; if (l) return l.position;
    const c = spatialOf(app.scene).chairs.find((x) => x.id === target); if (c) return c.position;
    return null;
  }
  function draftPaths() {
    const { planPath, planApproach } = createNavigation(app.scene);
    const s0 = draftStart(); if (!s0) return [];
    let pos = s0.position; const out = [];
    for (const step of st.draft) {
      if (step.type === 'approachActor') {
        const target = stateAt(startTime()).actors[step.target]?.position;
        if (!target) continue;
        const plan = planApproach(pos, target, { distanceM: step.distanceM });
        if (!plan.position) { out.push({ step, points: plan.points, length: plan.length, warnings: plan.warnings }); continue; }
        out.push({ step, points: plan.points, length: plan.length, warnings: plan.warnings });
        pos = plan.points[plan.points.length - 1];
        continue;
      }
      if (step.type !== 'moveTo' && step.type !== 'sitDown') continue;
      const to = resolvePoint(step.target); if (!to) continue;
      const plan = planPath(pos, to);
      out.push({ step, points: plan.points, length: plan.length, warnings: plan.warnings });
      pos = plan.points[plan.points.length - 1];
    }
    return out;
  }

  function rebuild() {
    clear(group);
    group.visible = st.on;
    if (!st.on) return;
    const ids = st.allPaths ? app.scene.actors.map((a) => a.id) : [app.selectedId].filter(Boolean);
    for (const id of ids) {
      const color = new THREE.Color(app.actorColor(id));
      for (const s of app.schedule.segments.filter((x) => x.actorId === id && x.type === 'walk' && !x.suppressed)) {
        group.add(line(s.path, mat(color, 0.85)));
        group.add(ring(s.path[s.path.length - 1], color));
      }
      for (const s of app.schedule.segments.filter((x) => x.actorId === id && x.type === 'hold')) {
        const p = stateAt(s.start).actors[id]?.position; if (p) group.add(ring(p, 0xffffff, 0.2));
      }
    }
    for (const d of draftPaths()) { group.add(line(d.points, dash(0xffd166))); group.add(ring(d.points[d.points.length - 1], 0xffd166, 0.4)); }
    for (const l of Object.values(locs())) if (!l.offstage) group.add(ring(l.position, l.custom ? 0x7bdff2 : 0x8892a6, 0.14));
  }

  // per-frame: facing arrow and look-at line of the selected actor
  function frame() {
    if (!st.on) return;
    clear(live);
    const id = app.selectedId; const ss = app.sceneState?.actors?.[id] || stateAt(app.time).actors[id];
    if (!ss) return;
    const p = ss.position; const f = ss.facing;
    live.add(line([p, [p[0] + Math.sin(f) * 0.8, p[1], p[2] + Math.cos(f) * 0.8]], mat(0xffffff)));
    const tgt = ss.lookAt?.targetActorId ? (app.sceneState?.actors?.[ss.lookAt.targetActorId] || stateAt(app.time).actors[ss.lookAt.targetActorId])?.position : ss.lookAt?.point || null;
    if (tgt) live.add(line([[p[0], p[1] + 1.6, p[2]], [tgt[0], (tgt[1] || 0) + 1.5, tgt[2]]], dash(0x06d6a0)));
    const now = $('blk-now'); if (now) now.replaceChildren(...nowInfo(id, ss));
  }
  function nowInfo(id, ss) {
    const segs = app.schedule.segments.filter((s) => s.actorId === id && !s.suppressed);
    const cur = segs.find((s) => s.start <= app.time && app.time < s.end && s.type !== 'lookAt');
    const next = segs.filter((s) => s.start > app.time).sort((a, b) => a.start - b.start)[0];
    const dest = cur?.type === 'walk' ? (cur.to?.location || cur.to?.chair || cur.path.at(-1).map((v) => v.toFixed(1)).join(', ')) : '—';
    const cue = app.schedule.events.filter((e) => e.time <= app.time).sort((a, b) => b.time - a.time)[0];
    const look = ss.lookAt?.targetActorId ? actorName(ss.lookAt.targetActorId) : ss.lookAt ? 'point' : '—';
    const row = (k, v) => h('div', {}, h('span', { class: 'muted' }, `${k} `), v);
    return [row('Action', cur ? `${cur.semantic || cur.type} · ${cur.id}` : ss.frozenBy ? `frozen (${ss.frozenBy})` : 'idle'), row('Destination', dest), row('Look', look),
      row('Last cue', cue ? `${cue.name || cue.id} @ ${cue.time.toFixed(1)} s` : '—'), row('Next', next ? `${next.semantic || next.type} @ ${next.start.toFixed(1)} s` : '—'),
      row('Posture', ss.posture || 'standing')];
  }

  // ------------------------------------------------------------ viewport tools
  function pointerDown(ev) {
    if (!st.on || !st.tool) return false;
    const id = app.selectedId;
    if (!id) { app.toast('Select an actor first.', true); return true; }
    if (st.tool === 'lookAt' || st.tool === 'faceTo' || st.tool === 'approachActor') {
      const other = stage.pick(ev, [...app.views.values()].map((v) => v.model));
      const verb = st.tool === 'lookAt' ? 'look at' : st.tool === 'faceTo' ? 'face' : 'approach';
      if (!other || other === id) { app.toast(`Click another actor to ${verb}.`, true); return true; }
      st.draft.push({ type: st.tool, target: other, ...(st.tool === 'lookAt' ? { parallel: ['moveTo', 'approachActor'].includes(st.draft.at(-1)?.type), durationMs: 2000 } : {}),
        ...(st.tool === 'approachActor' ? { distanceM: 1, faceTarget: true } : {}) });
      st.tool = null; render(); rebuild(); return true;
    }
    const p = stage.groundPoint(ev); if (!p) return true;
    const pt = [Math.round(p.x * 100) / 100, 0, Math.round(p.z * 100) / 100];
    if (st.tool === 'addLocation') {
      const name = window.prompt('Name for this location:', 'Mark');
      if (name && name.trim()) {
        const lid = `loc_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}`;
        app.edit((s) => { s.locations = (s.locations || []).filter((l) => l.id !== lid).concat([{ id: lid, label: name.trim().slice(0, 40), position: pt, facing: null }]); });
        app.toast(`Location “${name.trim()}” saved as ${lid}.`);
      }
      st.tool = null; render(); return true;
    }
    // moveTo: snap to a named location when close, else a free point
    const near = Object.entries(locs()).filter(([, l]) => !l.offstage).map(([k, l]) => [k, Math.hypot(l.position[0] - pt[0], l.position[2] - pt[2])]).sort((a, b) => a[1] - b[1])[0];
    st.draft.push({ type: 'moveTo', target: near && near[1] < SNAP_M ? near[0] : pt });
    render(); rebuild(); return true;
  }

  // ------------------------------------------------------------ proposal
  function planObject() {
    const id = app.selectedId;
    const anchor = st.start === 'line' && st.lineId ? { lineId: st.lineId, edge: 'end', offsetMs: 200 } : null;
    const steps = st.draft.map((s) => (s.type === 'moveTo' && st.style !== 'normal' ? { ...s, style: st.style } : s));
    const text = `${actorName(id)}: ${steps.map(stepLabel).join(', then ')}.`;
    return { summary: text, note: { text, scope: { actors: [id] } },
      blocking: [{ actorId: id, id: `${id}_blk${Date.now().toString(36).slice(-4)}`, ...(anchor ? { anchor } : { start: Math.round(app.time * 100) / 100 }), steps }] };
  }
  function stepLabel(s) {
    const t = Array.isArray(s.target) ? `[${s.target.join(', ')}]` : s.target ? (app.actor(s.target)?.name || locs()[s.target]?.label || s.target) : '';
    if (s.type === 'wait') return s.until ? `wait until line ${s.until.lineId} ends` : `wait ${(s.durationMs / 1000).toFixed(1)} s`;
    return `${{ moveTo: 'move to', approachActor: 'move near', faceTo: 'face', lookAt: 'look at', standUp: 'stand up', sitDown: 'sit down in', takeProp: 'take' }[s.type] || s.type} ${t}${s.type === 'approachActor' ? ` (${Number(s.distanceM) || 1} m)` : ''}${s.parallel ? ' while walking' : ''}`.trim();
  }

  // ------------------------------------------------------------ panel
  function render() {
    if (!panel) return;
    panel.hidden = !st.on;
    if (!st.on) return;
    const a = app.actor(app.selectedId);
    const lines = app.schedule.lines;
    if (!st.lineId || !lines.some((l) => l.id === st.lineId)) st.lineId = (app.sceneState?.lastLineId) || lines.filter((l) => l.end <= app.time).at(-1)?.id || lines[0]?.id || null;
    const tool = (id, label, title) => h('button', { type: 'button', id: `blk-${id}`, 'aria-pressed': String(st.tool === id), title, onclick: () => { st.tool = st.tool === id ? null : id; render(); } }, label);
    const add = (step) => { st.draft.push(step); render(); rebuild(); };
    const plans = a ? [...new Set(app.scene.actions.filter((x) => x.actorId === a.id && x.blockingPlanId).map((x) => x.blockingPlanId))] : [];
    const health = st.health;
    panel.replaceChildren(...[
      h('div', { class: 'panel-head' }, h('h2', {}, 'Blocking'), h('span', { class: 'muted', id: 'blk-actor' }, a ? a.name : 'no actor selected')),
      a ? h('div', { class: 'blk-now', id: 'blk-now', 'aria-live': 'off' }) : h('p', { class: 'note' }, 'Click an actor in the viewport or the Scene list.'),
      a ? [
        h('div', { class: 'btn-row blk-tools', role: 'toolbar', 'aria-label': 'Blocking tools' },
          tool('moveTo', 'Move To', 'Click the floor or a named location (snaps within 0.7 m)'),
          tool('approachActor', 'Move near', 'Click another actor to walk to a free point nearby'),
          tool('faceTo', 'Face', 'Click another actor to turn the body toward'),
          tool('lookAt', 'Look At', 'Click another actor to look at (head only, runs while walking)'),
          h('button', { type: 'button', id: 'blk-stand', onclick: () => add({ type: 'standUp' }) }, 'Stand up'),
          h('button', { type: 'button', id: 'blk-wait', onclick: () => add({ type: 'wait', durationMs: 1000 }) }, 'Wait 1 s')),
        h('div', { class: 'row' },
          h('select', { id: 'blk-loc', 'aria-label': 'Move to a named location', onchange: (e) => { if (e.target.value) add({ type: 'moveTo', target: e.target.value }); } },
            options([['', 'Move to location…'], ...Object.entries(locs()).map(([k, l]) => [k, l.label])], '')),
          h('select', { id: 'blk-approach', 'aria-label': 'Move near an actor', onchange: (e) => { if (e.target.value) add({ type: 'approachActor', target: e.target.value, distanceM: 1, faceTarget: true }); } },
            options([['', 'Move near…'], ...app.scene.actors.filter((x) => x.id !== a.id).map((x) => [x.id, x.name])], '')),
          h('select', { id: 'blk-seat', 'aria-label': 'Sit down in a chair', onchange: (e) => { if (e.target.value) add({ type: 'sitDown', target: e.target.value }); } },
            options([['', 'Sit down in…'], ...spatialOf(app.scene).chairs.map((c) => [c.id, c.id])], '')),
          h('select', { id: 'blk-face', 'aria-label': 'Turn toward an actor', onchange: (e) => { if (e.target.value) add({ type: 'faceTo', target: e.target.value }); } },
            options([['', 'Face…'], ...app.scene.actors.filter((x) => x.id !== a.id).map((x) => [x.id, x.name])], '')),
          h('select', { id: 'blk-look', 'aria-label': 'Look at an actor', onchange: (e) => { if (e.target.value) add({ type: 'lookAt', target: e.target.value, parallel: ['moveTo', 'approachActor'].includes(st.draft.at(-1)?.type), durationMs: 2000 }); } },
            options([['', 'Look at…'], ...app.scene.actors.filter((x) => x.id !== a.id).map((x) => [x.id, x.name])], '')),
          h('select', { id: 'blk-wait-line', 'aria-label': 'Wait until a line ends', onchange: (e) => { if (e.target.value) add({ type: 'wait', until: { lineId: e.target.value, edge: 'end' } }); } },
            options([['', 'Wait until line ends…'], ...lines.map((l) => [l.id, `${l.id} · ${actorName(l.speaker)}`])], ''))),
        h('ol', { class: 'blk-draft', id: 'blk-draft' }, st.draft.map((s, i) => h('li', {}, stepLabel(s), ' ', h('button', { type: 'button', class: 'ghost', title: 'Remove step', onclick: () => { st.draft.splice(i, 1); render(); rebuild(); } }, '×')))),
        st.draft.length ? draftInfo() : h('p', { class: 'note' }, 'Add steps with the tools. The dashed yellow path is the planned route.'),
        h('div', { class: 'form' },
          h('label', { for: 'blk-style' }, 'Walk style'),
          h('select', { id: 'blk-style', onchange: (e) => { st.style = e.target.value; } }, options(Object.keys(STYLES).map((k) => [k, `${k} · ${STYLES[k].speedMps} m/s${STYLES[k].approx ? ' (approx.)' : ''}`]), st.style)),
          h('label', { for: 'blk-start' }, 'Starts'),
          h('select', { id: 'blk-start', onchange: (e) => { st.start = e.target.value === 'playhead' ? 'playhead' : 'line'; st.lineId = st.start === 'line' ? e.target.value : st.lineId; rebuild(); } },
            options([...lines.map((l) => [l.id, `after line ${l.id} (${actorName(l.speaker)})`]), ['playhead', `at playhead (${app.time.toFixed(1)} s, fixed time)`]], st.start === 'playhead' ? 'playhead' : st.lineId))),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', id: 'blk-propose', class: 'accent', disabled: !st.draft.length, onclick: () => app.proposeDirection(planObject(), 'blocking') }, 'Propose…'),
          h('button', { type: 'button', class: 'ghost', disabled: !st.draft.length, onclick: () => { st.draft = []; render(); rebuild(); } }, 'Clear')),
        plans.length ? [h('h3', {}, `Blocking of ${a.name}`), h('ul', { class: 'blk-plans' }, plans.map((pid) => h('li', {}, pid, ' ',
          h('button', { type: 'button', class: 'ghost', onclick: () => { app.checkpoint(); app.edit((s) => {
            const gone = new Set(s.actions.filter((x) => x.blockingPlanId === pid).map((x) => x.id));
            s.actions = s.actions.filter((x) => x.blockingPlanId !== pid);
            for (const n of s.notes || []) if (n.patches) n.patches = n.patches.filter((pt) => !gone.has(pt.set?.anchor?.actionId));
          }, { record: false }); app.toast(`Removed blocking ${pid}. Undo restores it.`); } }, 'Remove'))))] : null,
      ] : null,
      h('div', { class: 'btn-row' },
        tool('addLocation', '+ Location', 'Click the floor to save a named location'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'blk-all', checked: st.allPaths, onchange: (e) => { st.allPaths = e.target.checked; rebuild(); } }), ' all paths')),
      h('h3', {}, `Scene Health · ${health.length}`),
      health.length ? h('ul', { class: 'blk-health', id: 'blk-health' }, health.slice(0, 20).map((f) => h('li', { class: `sev-${f.severity}` },
        h('strong', {}, f.title), ` — ${f.text}`,
        f.actorId ? h('button', { type: 'button', class: 'ghost', onclick: () => app.select(f.actorId) }, 'Select') : null,
        ...f.resolutions.map((r) => h('button', { type: 'button', onclick: () => app.proposeDirection(resolutionDirection(app.scene, f, r), 'health') }, r.label)))))
        : h('p', { class: 'note', id: 'blk-health' }, 'No findings.'),
      h('h3', {}, 'Rehearse'),
      h('div', { class: 'btn-row' },
        h('select', { id: 'blk-run-line', 'aria-label': 'Run from line', onchange: (e) => { const l = lines.find((x) => x.id === e.target.value); if (l) { app.seek(Math.max(0, l.start - 0.5)); app.play(); } } },
          options([['', 'Run from line…'], ...lines.map((l) => [l.id, `${l.id} · ${actorName(l.speaker)}`])], '')),
        h('button', { type: 'button', id: 'blk-next-event', title: 'Jump to the next event of the selected actor (or any actor)', onclick: nextEvent }, 'Next event ⏭'),
        h('button', { type: 'button', onclick: () => { app.seek(0); app.play(); } }, 'Restart')),
    ].flat(Infinity).filter(Boolean));
  }
  function draftInfo() {
    const paths = draftPaths();
    const total = paths.reduce((s, p) => s + p.length, 0);
    const v = STYLES[st.style]?.speedMps || 1.25;
    return h('p', { class: 'note', id: 'blk-draft-info' }, `Route ${total.toFixed(1)} m ≈ ${(total / v).toFixed(1)} s at ${v} m/s.`,
      ...paths.flatMap((p) => p.warnings).map((w) => h('span', { class: 'warn' }, ` ${w}`)));
  }
  function nextEvent() {
    const id = app.selectedId;
    const evs = app.schedule.events.filter((e) => e.time > app.time + 1e-3 && (!id || e.actorId === id)).sort((a, b) => a.time - b.time);
    const e = evs[0] || app.schedule.events.filter((x) => x.time > app.time + 1e-3).sort((a, b) => a.time - b.time)[0];
    if (e) { app.pause?.(); app.seek(e.time); app.toast(`${e.name || e.id} @ ${e.time.toFixed(2)} s`); }
  }

  function setOn(on) {
    st.on = on; st.tool = null;
    btn.setAttribute('aria-pressed', String(on));
    document.body.classList.toggle('blocking-mode', on);
    if (on) st.health = healthNow();
    render(); rebuild();
  }
  btn.onclick = () => setOn(!st.on);
  app.on('scene', () => { if (st.on) { st.health = healthNow(); render(); rebuild(); } });
  app.on('select', () => { if (st.on) { st.draft = []; render(); rebuild(); } });
  app.on('frame', frame);
  return { pointerDown, setOn, get state() { return st; }, health: () => healthNow() };
}
