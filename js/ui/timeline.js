// Bottom timeline ("cue sheet"): one track per actor, source actions (draggable),
// markers (draggable ◆), derived reactions (dashed) and cause→effect links.
import { dependentsOf, reactionId } from '../core/schedule.js';
import { h, fmt } from './dom.js';

const HEAD_W = 120;

export function initTimeline(app) {
  const $ = (id) => document.getElementById(id);
  const body = $('tl-body'); const tracks = $('tl-tracks'); const ruler = $('tl-ruler');
  const links = $('tl-links'); const playhead = $('tl-playhead'); const log = $('cue-log');
  let pps = 80;
  let drag = null;

  const x = (t) => HEAD_W + t * pps;

  app.timelineRender = () => render();
  function render() {
    const end = app.endTime();
    pps = Math.max(40, (body.clientWidth - HEAD_W - 20) / end);
    const width = end * pps;
    ruler.style.width = `${width}px`;
    const step = pps > 90 ? 0.5 : pps > 45 ? 1 : 2;
    const ticks = [];
    for (let t = 0; t <= end + 1e-6; t += step) ticks.push(h('span', { class: 'tick', style: { left: `${t * pps}px` } }, Number.isInteger(t) ? `${t}s` : ''));
    ruler.replaceChildren(...ticks, ...(app.shotRanges?.() || []).map((r) => h('span', { class: `shot-range${r.selected ? ' sel' : ''}`, dataset: { shot: r.id }, title: `Shot ${r.label}: ${r.start.toFixed(2)}–${r.end.toFixed(2)} s`, style: { left: `${r.start * pps}px`, width: `${Math.max(2, (r.end - r.start) * pps)}px` } }, r.label)));

    const segs = app.schedule.segments;
    const rows = app.scene.actors.map((a) => {
      const c = app.actorColor(a.id);
      const lane = h('div', { class: 'track-lane', style: { width: `${width}px` } });
      for (const s of segs.filter((s) => s.actorId === a.id)) lane.append(segEl(s, c));
      return h('div', { class: `track${a.id === app.selectedId ? ' sel' : ''}`, dataset: { actor: a.id }, style: { '--c': c } },
        h('div', { class: 'track-head', title: `Select ${a.name}`, onclick: () => app.select(a.id) },
          h('span', { class: 'sw' }), h('span', { class: 'tn' }, a.name)),
        lane);
    });
    tracks.replaceChildren(...rows);
    if (!app.scene.actions.length) {
      tracks.append(h('div', { class: 'empty-tl' }, 'No timed actions yet. Select an actor, pick a clip and press “+ Action at playhead” (or the + next to a clip).'));
    }
    links.setAttribute('width', HEAD_W + width + 20);
    links.setAttribute('height', tracks.offsetHeight + 22);
    drawLinks();
    const w = app.schedule.warnings;
    $('tl-warnings').textContent = w.length ? `⚠ ${w.length}: ${w[0]}` : '';
    $('tl-warnings').title = w.join('\n');
    frame();
  }

  function segEl(s, c) {
    const overlay = s.type !== 'playAnimation';
    const label = s.type === 'playAnimation' ? (s.semantic === 'stand_up' ? 'stand' : s.semantic === 'sit_down' ? 'sit' : s.clip) : s.type === 'lookAt' ? `look → ${s.lookAtActorId ? app.actorName(s.lookAtActorId) : 'point'}`
      : s.type === 'walk' ? (s.label || `walk → ${s.to?.location || s.to?.chair || 'point'}`) : s.type === 'propState' ? (s.label || (s.lit ? 'anzünden' : 'löschen')) : s.type === 'visibility' ? (s.label || (s.visible ? 'erscheint' : 'verschwindet')) : s.type === 'turn' ? (s.label || 'turn') : s.type === 'hold' ? (s.label || 'wait') : s.type === 'gesture' ? (s.label || s.gesture) : s.type === 'release' ? 'release' : 'freeze';
    const rule = s.ruleId && app.scene.rules.find((r) => r.id === s.ruleId);
    const el = h('div', {
      class: `seg ${s.kind} seg-${s.type}${overlay ? ' overlay' : ''}${s.id === app.selectedSeg ? ' sel' : ''}`,
      dataset: { seg: s.id }, tabindex: '0',
      style: { left: `${s.start * pps}px`, width: `${Math.max(6, s.duration * pps)}px`, '--c': c },
      title: s.kind === 'source'
        ? `${s.id}: ${s.clip || s.semantic || s.type}${s.noteId ? ` · note ${s.noteId}` : ''}${s.anchor ? ` · after ${s.anchor.lineId ? `line ${s.anchor.lineId} ${s.anchor.edge || 'start'}` : `${s.anchor.actionId || s.anchor.state} ${s.anchor.event || ''}`}` : ''} · start ${fmt(s.start)} s · ${fmt(s.duration)} s · drag to move`
        : `${s.ruleId} (derived): ${label} at ${fmt(s.start)} s, caused by ${s.cause}. Edit the rule in the inspector.`,
      onpointerdown: (e) => startSegDrag(e, s),
      onkeydown: (e) => {
        if (s.kind !== 'source') return;
        const d = e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowLeft' ? -0.05 : 0;
        if (d) { e.preventDefault(); app.edit((sc) => moveAction(sc.actions.find((x) => x.id === s.id), d)); }
      },
    }, rule?.source === 'ai' ? h('span', { class: 'ai-dot', title: 'Rule created by the AI Director' }, '✦ ') : null, label);
    if (s.type === 'playAnimation' || s.type === 'gesture') {
      for (const m of s.markers) {
        el.append(h('span', {
          class: 'mk', dataset: { event: `${s.id}@${m.id}`, time: s.start + m.normalizedTime * s.duration },
          style: { left: `${m.normalizedTime * 100}%` },
          title: `◆ ${m.label} at ${fmt(m.normalizedTime * 100, 1)}% (${fmt(s.start + m.normalizedTime * s.duration)} s)${s.kind === 'source' ? ' — drag to retime' : ''}`,
          onpointerdown: (e) => { if (s.kind === 'source' && s.type === 'playAnimation') startMarkerDrag(e, s, m); },
        }, '◆'));
      }
    }
    return el;
  }

  function trackY(actorId) {
    const row = tracks.querySelector(`.track[data-actor="${CSS.escape(actorId)}"]`);
    return row ? row.offsetTop + 22 : 0;
  }

  function drawLinks() {
    const paths = [];
    for (const s of app.schedule.segments) {
      if (s.kind !== 'reaction') continue;
      const ev = app.schedule.events.find((e) => e.id === s.cause);
      if (!ev) continue;
      const x1 = x(ev.time); const y1 = trackY(ev.actorId) + 15;
      const x2 = x(s.start); const y2 = trackY(s.actorId) + (s.type === 'playAnimation' ? 15 : 36);
      const mx = (x1 + x2) / 2;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', `M${x1},${y1} C${mx + 20},${y1} ${mx - 20},${y2} ${x2},${y2}`);
      p.dataset.cause = s.cause;
      p.dataset.seg = s.id;
      paths.push(p);
    }
    links.replaceChildren(...paths);
  }

  function startSegDrag(e, s) {
    e.stopPropagation();
    app.selectSeg(s.id);
    if (s.kind !== 'source') return;
    const a = app.scene.actions.find((x) => x.id === s.id);
    drag = { kind: 'seg', id: s.id, x0: e.clientX, start0: a?.start ?? s.start, offset0: a?.anchor ? Number(a.anchor.offsetMs) || 0 : null, moved: false };
  }
  function startMarkerDrag(e, s, m) {
    e.stopPropagation();
    app.selectSeg(s.id);
    drag = { kind: 'marker', id: s.id, marker: m.id, x0: e.clientX, n0: m.normalizedTime, dur: s.duration, moved: false };
  }
  function startSeek(e) {
    if (e.button !== 0) return;
    drag = { kind: 'seek' };
    seekTo(e);
  }
  function seekTo(e) {
    const r = ruler.getBoundingClientRect();
    app.seek((e.clientX - r.left) / pps);
  }
  ruler.addEventListener('pointerdown', startSeek);
  tracks.addEventListener('pointerdown', (e) => { if (e.target.classList.contains('track-lane')) startSeek(e); });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.kind === 'seek') return seekTo(e);
    const dx = (e.clientX - drag.x0) / pps;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 3) return;
    if (!drag.moved) { app.checkpoint(); drag.moved = true; }
    if (drag.kind === 'seg') {
      app.edit((sc) => { const a = sc.actions.find((x) => x.id === drag.id); if (a.anchor) a.anchor.offsetMs = drag.offset0; else a.start = drag.start0; moveAction(a, dx); }, { record: false });
    } else {
      const n = Math.min(1, Math.max(0, Math.round((drag.n0 + dx / drag.dur) * 1000) / 1000));
      app.edit((sc) => { sc.actions.find((a) => a.id === drag.id).markers.find((m) => m.id === drag.marker).normalizedTime = n; }, { record: false });
    }
  });
  window.addEventListener('pointerup', () => {
    if (drag?.moved) app.toast(drag.kind === 'seg' ? 'Action moved — dependent reactions followed.' : 'Marker retimed — dependent reactions followed.');
    drag = null;
  });

  function frame() {
    const t = app.time;
    playhead.style.left = `${x(t)}px`;
    $('tl-time').textContent = `${fmt(t)} s`;
    $('tl-play').textContent = app.playing ? '❚❚' : '▶';
    $('tl-play').setAttribute('aria-label', app.playing ? 'Pause scene (Space)' : 'Play scene (Space)');
    const active = new Set([...app.states.values()].flatMap((s) => s.active));
    for (const el of tracks.querySelectorAll('.seg')) el.classList.toggle('active', active.has(el.dataset.seg));
    for (const el of tracks.querySelectorAll('.mk')) el.classList.toggle('fired', t >= Number(el.dataset.time));
    for (const p of links.children) {
      const seg = app.schedule.segById.get(p.dataset.seg);
      p.classList.toggle('hot', !!seg && t >= seg.start - 0.05 && t < seg.end);
    }
  }

  $('tl-play').onclick = () => app.togglePlay();
  $('tl-stop').onclick = () => { app.pause(); app.seek(0); };
  $('tl-loop').onchange = (e) => { app.loopScene = e.target.checked; };
  $('tl-add-action').onclick = () => app.addActionAtPlayhead();

  app.on('cues', (events) => {
    for (const ev of events) {
      if (ev.kind === 'complete') continue;
      const seg = app.schedule.segById.get(ev.segmentId);
      const deps = dependentsOf(app.schedule, ev.id);
      const what = ev.kind === 'start' ? `${seg?.kind === 'reaction' ? '↳ ' : ''}${seg?.clip || seg?.type} starts` : `◆ ${ev.label}`;
      const effects = deps.length ? ` → ${deps.map((d) => app.actorName(d.actorId)).join(', ')}` : '';
      log.prepend(h('li', { class: 'new' }, `${fmt(ev.time)}s ${app.actorName(ev.actorId)}: ${what}${effects}`));
    }
    while (log.childElementCount > 40) log.lastChild.remove();
    setTimeout(() => { for (const li of log.querySelectorAll('.new')) li.classList.remove('new'); }, 1500);
  });
  app.on('seek', () => { if (app.time === 0) log.replaceChildren(); });
  app.on('scene', render);
  app.on('select', render);
  app.on('frame', frame);
  new ResizeObserver(render).observe(body);
  // reactionId is re-exported for tests that build expected ids
  app.reactionId = reactionId;
}

/** Move a source action by d seconds; anchored actions keep their cue and change its offset. */
function moveAction(a, d) {
  if (a.anchor) a.anchor.offsetMs = Math.round((Number(a.anchor.offsetMs) || 0) + d * 1000);
  else a.start = Math.max(0, Math.round(((Number(a.start) || 0) + d) * 100) / 100);
}
