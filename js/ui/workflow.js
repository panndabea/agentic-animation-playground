// Workspace navigation and progressive disclosure. All times and moments are
// read from the compiled schedule; this module owns no scene or timing data.
import { h, fill } from './dom.js';
import { currentRevision, sceneOf } from '../core/project.js';

const $ = (id) => document.getElementById(id);
const STEPS = {
  scene: ['Die Szene', 'Drehbuch und Vorbereitung'],
  stage: ['Bühne einrichten', 'Figuren, Raum und Requisiten'],
  direct: ['Szene inszenieren', 'Bewegung, Dialog und Reaktionen'],
  camera: ['Kamera & Shots', 'Bild finden und Einstellung festhalten'],
};

export function initWorkflow(app) {
  if (app.phoneMode) return null;
  let step = 'stage';
  let previewEnd = null;
  let changing = false;
  let moments = [];
  let highlightedMoment;
  const menu = $('tools-menu');
  document.body.classList.add('workflow-ui');
  $('workflow-toolbar').hidden = false;
  $('moment-bar').hidden = false;
  // Keep the clean stage free of camera wireframes until explicitly requested.
  if ($('btn-gizmos').getAttribute('aria-pressed') === 'true') $('btn-gizmos').click();
  const scrub = h('input', { id: 'scene-scrub', type: 'range', min: 0, max: app.endTime(), step: '0.01', value: app.time,
    'aria-label': 'Szenenzeit', oninput: (e) => { app.pause(); app.seek(Number(e.target.value)); } });
  $('tl-time').after(scrub);

  function library(on, pane = 'scene') {
    document.body.classList.toggle('library-open', on);
    $('workflow-library').setAttribute('aria-expanded', String(on));
    if (on) app.library.show(pane);
  }
  function closeDrawers() { app.workspace.closeDrawers(); }
  function setStep(next, { keepDrawers = false } = {}) {
    if (!STEPS[next] || changing) return;
    app.vflinkUi?.live.setOpen(false);
    changing = true;
    step = next;
    menu.open = false;
    previewEnd = null;
    if (!keepDrawers) closeDrawers();
    app.studio.setMode(next === 'camera' ? 'studio' : 'stage');
    if (next === 'camera') {
      app.studio.showPanel('cameras');
      if (!app.selectedCameraId) app.studio.selectCamera(app.scene.cameras?.[0]?.id);
    } else app.studio.showPanel('actors');
    document.body.dataset.workspace = next;
    for (const [id, name] of [['workflow-scene', 'scene'], ['tab-stage', 'stage'], ['workflow-direct', 'direct'], ['tab-studio', 'camera']]) {
      $(id).setAttribute('aria-current', name === next ? 'step' : 'false');
      $(id).setAttribute('aria-selected', String(name === next));
      $(id).tabIndex = name === next ? 0 : -1;
    }
    $('workflow-title').textContent = STEPS[next][0];
    $('workflow-hint').textContent = STEPS[next][1];
    $('workflow-library').hidden = next === 'scene' || next === 'camera';
    $('workflow-board').hidden = next === 'scene' || next === 'camera';
    $('workflow-more').hidden = next === 'scene' || next === 'camera';
    $('workflow-next').textContent = next === 'scene' ? 'Bühne öffnen →' : next === 'stage' ? 'Szene inszenieren →' : next === 'direct' ? 'Kamera planen →' : 'Shotliste öffnen';
    if (app.project.template === 'macbeth') {
      if (!app.scene.actors.length && (next === 'scene' || next === 'stage')) $('workflow-next').textContent = '3D-Szene aufbauen →';
      else if ((next === 'stage' || next === 'direct') && !app.scene.notes?.some((n) => n.id === 'mb_direction')) $('workflow-next').textContent = 'Eigene Inszenierung anlegen →';
    }
    $('workflow-next').classList.toggle('accent', next === 'stage');
    $('scene-overview').hidden = next !== 'scene';
    $('scene-preview-caption').hidden = next !== 'scene';
    library(false);
    document.body.classList.remove('stage-options-open');
    $('workflow-more').setAttribute('aria-expanded', 'false');
    if (next === 'scene') { app.pause(); renderOverview(); }
    changing = false;
    app.emit('workspace', next);
  }

  function renderOverview() {
    const revision = currentRevision(app.project);
    const screenplay = sceneOf(app.project);
    const macbeth = app.project.template === 'macbeth';
    const title = macbeth ? 'Macbeth · Das Bankett' : app.scene.meta?.demo === 'scene90' || app.project.template === 'scene90' ? 'Eibsee · Krisenraum' : screenplay?.heading || app.project.title;
    const excerpt = screenplay?.elements?.slice(0, 5) || [];
    fill($('scene-overview'),
      h('p', { class: 'eyebrow' }, macbeth ? 'SHAKESPEARE · AKT III, SZENE 4' : app.project.template === 'scene90' || app.scene.meta?.demo === 'scene90' ? 'SZENE 90' : 'DEINE SZENE'),
      h('h1', {}, title),
      h('p', { class: 'overview-project' }, app.project.title),
      revision ? h('div', { class: 'overview-script', role: 'document', 'aria-label': 'Drehbuchauszug' },
        screenplay?.heading ? h('p', { class: 'sp sp-heading' }, screenplay.heading) : null,
        excerpt.length ? excerpt.map((e) => h('p', { class: `sp sp-${e.type}` }, e.text)) : h('p', {}, revision.text.slice(0, 600)))
        : h('div', { class: 'overview-script' }, h('p', {}, 'Diese Bühne hat noch kein Drehbuch. Du kannst direkt inszenieren oder einen Text hinzufügen.')),
      h('button', { type: 'button', class: 'ghost', onclick: () => app.showDrawer('script') }, revision ? 'Drehbuch ansehen' : 'Drehbuch hinzufügen'),
      h('p', { class: 'overview-meta' }, `${app.scene.actors.length} Figuren · ${app.scene.cameras?.length || 0} Kameras`),
      h('p', { class: 'note' }, macbeth ? '1 · Ungekürztes englisches Original lesen. 2 · 3D-Probenset aufbauen (Take A). 3 · Eigene Inszenierung anlegen (Take B). Der Originaltext bleibt erhalten.' : app.project.template === 'scene90' ? 'Vorbereitetes Beispiel · Details in der Szenenprüfung ansehen.' : 'Vor dem Inszenieren Besetzung und Bühne prüfen.'),
      h('button', { type: 'button', class: 'ghost', onclick: () => app.showDrawer('health') }, 'Szenenprüfung öffnen'),
      h('div', { class: 'overview-actions' }, h('button', { type: 'button', class: 'accent', id: 'overview-open-stage', onclick: () => macbeth && !app.scene.actors.length ? app.buildMacbeth() : setStep('stage') }, macbeth && !app.scene.actors.length ? '3D-Szene aus dem Original aufbauen →' : 'Bühne öffnen →'),
        h('button', { type: 'button', class: 'ghost', onclick: () => app.workspace.openLanding() }, 'Andere Szene wählen')));
    $('scene-preview-caption').textContent = 'DEINE BÜHNE · Live-Vorschau';
  }

  function rebuildMoments() {
    const schedule = app.schedule;
    // Reference-scene labels refer only to events/actions that actually exist.
    const refs = [
      ['mb_murderer_enter@start', 'Mörder an der Tür'],
      ['mb_ghost_appears@start', 'Banquo erscheint'],
      ['mb_recoil@start', 'Macbeth weicht zurück'],
      ['mb_ghost_returns@start', 'Banquo kehrt zurück'],
      ['mb_exit_ross@start', 'Gäste gehen'],
      ['falk_to_screen@complete', 'Falk am Screen'],
      ['line:l17', 'Rothiers Warnung'],
      ['lackner_table_slam@impact', 'Tischschlag'],
      ['room_looks_at_lackner', 'Blicke zu Lackner'],
      ['kk_leave@complete', 'Kleinkirchner geht'],
    ];
    moments = refs.flatMap(([id, label]) => {
      const line = id.startsWith('line:') ? schedule.lineById?.get(id.slice(5)) : null;
      const ev = schedule.events.find((e) => e.id === id || (id === 'room_looks_at_lackner' && e.kind === 'start' && schedule.segById.get(e.segmentId)?.ruleId === id));
      const time = line?.start ?? ev?.time;
      return Number.isFinite(time) ? [{ id, label, time, segmentId: ev?.segmentId, actorId: line?.speaker || ev?.actorId }] : [];
    });
    if (!moments.length) moments = (schedule.lines || []).filter((_, i) => i % Math.max(1, Math.ceil(schedule.lines.length / 4)) === 0).slice(0, 4)
      .map((l) => ({ id: `line:${l.id}`, label: `${app.actorName(l.speaker)} · ${l.id}`, time: l.start, actorId: l.speaker }));
    if (!moments.length) moments = schedule.segments.filter((s) => s.kind === 'source').slice(0, 4)
      .map((s) => ({ id: s.id, label: `${app.actorName(s.actorId)} · ${{ playAnimation: 'Animation', walk: 'Bewegung', turn: 'Drehen', hold: 'Warten', gesture: 'Geste', release: 'Loslassen' }[s.type] || s.label || 'Aktion'}`, time: s.start, segmentId: s.id, actorId: s.actorId }));
    moments.sort((a, b) => a.time - b.time);
    highlightedMoment = undefined;
    fill($('scene-moments'), h('span', { class: 'moment-caption' }, 'MOMENTE'),
      moments.length ? moments.map((m) => h('button', { type: 'button', dataset: { moment: m.id }, 'aria-pressed': 'false', onclick: () => {
        app.pause(); previewEnd = null;
        app.seek(m.time);
        if (m.segmentId) app.selectSeg(m.segmentId); else { app.selectedSeg = null; if (m.actorId) app.select(m.actorId); }
        if (step === 'stage') setStep('direct');
        frame();
      } }, m.label)) : h('span', { class: 'muted' }, 'Aktionen hinzufügen und die Szene abspielen.'));
    scrub.max = app.endTime();
    if (step === 'scene') renderOverview();
    frame();
  }

  function frame() {
    if (document.activeElement !== scrub) scrub.value = app.time;
    // A preview stop bounds playback only; scene semantics remain schedule-driven.
    if (previewEnd !== null && app.playing && app.time >= previewEnd) { app.pause(); previewEnd = null; }
    const active = [...moments].reverse().find((m) => m.time <= app.time + 0.001);
    const activeId = active?.id || null;
    if (activeId !== highlightedMoment) {
      for (const el of $('scene-moments').querySelectorAll('button')) el.setAttribute('aria-pressed', String(el.dataset.moment === activeId));
      highlightedMoment = activeId;
    }
  }
  function preview(start, end) {
    app.pause(); app.seek(Math.max(0, start)); previewEnd = Math.min(end, app.endTime()); app.play();
  }

  $('workflow-scene').onclick = () => setStep('scene');
  document.querySelector('.workflow-nav').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.workflow-nav button')];
    const i = tabs.indexOf(document.activeElement);
    const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (next !== null) { e.preventDefault(); tabs[next].click(); tabs[next].focus(); }
  });
  $('workflow-direct').onclick = () => setStep('direct');
  $('tab-stage').addEventListener('click', () => setStep('stage'));
  $('tab-studio').addEventListener('click', () => setStep('camera'));
  $('workflow-next').onclick = () => {
    if (app.project.template === 'macbeth') {
      if (!app.scene.actors.length && (step === 'scene' || step === 'stage')) return app.buildMacbeth();
      if ((step === 'stage' || step === 'direct') && !app.scene.notes?.some((n) => n.id === 'mb_direction')) return app.stageMacbeth();
    }
    return step === 'camera' ? app.showDrawer('shots') : setStep({ scene: 'stage', stage: 'direct', direct: 'camera' }[step]);
  };
  $('workflow-script').onclick = () => app.showDrawer('script');
  $('workflow-board').onclick = () => app.board?.setOpen(true);
  $('workflow-library').onclick = () => library(!document.body.classList.contains('library-open'));
  $('workflow-more').onclick = () => {
    const on = document.body.classList.toggle('stage-options-open'); $('workflow-more').setAttribute('aria-expanded', String(on));
  };
  $('timeline-expand').onclick = () => {
    const on = document.body.classList.toggle('timeline-expanded');
    $('timeline-expand').setAttribute('aria-expanded', String(on));
    $('timeline-expand').textContent = on ? 'Spuren einklappen' : 'Spuren aufklappen';
    app.timelineRender();
  };
  menu.addEventListener('click', (e) => {
    if (e.target.closest('button, a') && !e.target.closest('summary')) menu.open = false;
  });
  menu.addEventListener('change', (e) => { if (e.target.id === 'demo-select') menu.open = false; });
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
  });
  app.on('drawer', (name) => {
    if (!name) return;
    // A drawer must remain usable when opened from the preparation overview.
    if (step === 'scene') setStep('stage', { keepDrawers: true });
    menu.open = false;
  });
  app.on('mode', () => {
    if (!changing && app.studio.mode === 'studio' && step !== 'camera') setStep('camera');
    else if (!changing && app.studio.mode === 'stage' && step === 'camera') setStep('direct', { keepDrawers: true });
  });
  app.on('scene', rebuildMoments);
  app.on('project', () => { rebuildMoments(); });
  app.on('seek', () => { previewEnd = null; frame(); });
  app.on('frame', frame);
  setStep('stage');
  rebuildMoments();
  return { setStep, library, preview, get step() { return step; } };
}
