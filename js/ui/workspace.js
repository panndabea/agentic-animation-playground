// Rehearsal-stage workspace: first-run landing, workspace switcher and the
// Script drawer. Every view edits the one project + canonical scene.
import { h, fill } from './dom.js';
import { demoScene, blankScene } from '../core/scene.js';
import { createProject, listProjects, loadProject, deleteProject, addRevision, currentRevision, sceneOf } from '../core/project.js';
import { validateScene } from '../core/validate.js';
import { parseScreenplay } from '../core/screenplay.js';
import { SCRIPT90, SCRIPT90_TITLE } from '../core/script90.js';
import { initBreakdown } from './breakdown.js';
import { initLibrary } from './library.js';

const $ = (id) => document.getElementById(id);

export function initWorkspace(app) {
  const landing = $('landing');
  const drawers = { script: $('script-drawer'), breakdown: $('breakdown-drawer'), takes: $('takes-drawer'), health: $('health-drawer'), shots: $('shots-drawer'), voices: $('voices-drawer'), motion: $('motion-drawer'), ai: $('ai-drawer') };
  let open = null;

  // ---- projects -----------------------------------------------------------
  app.openExample = ({ assembled = true } = {}) => {
    const scene = assembled ? demoScene('scene90') : blankScene();
    const p = createProject({ title: SCRIPT90_TITLE, kind: 'example', text: SCRIPT90, template: 'scene90', scene });
    app.openProject(p, scene, assembled ? 'Loaded Scene 90 as a new project — press ▶ or jump to a dialogue line in the timeline.' : 'Scene 90 screenplay loaded as a new project. Review it, then analyse.');
  };
  const startBlank = () => { app.newProject({ title: 'Empty stage', kind: 'blank' }, blankScene(), 'Empty stage — add a room, actors and props from the Library.'); closeLanding(); app.workflow?.setStep('stage'); app.library.show('library'); };
  const startExample = () => { app.openExample({ assembled: false }); closeLanding(); show('script'); };
  const rehearseExample = () => { app.openExample(); closeLanding(); app.workflow?.setStep('scene'); $('overview-open-stage')?.focus(); };
  const startGroupDemo = () => {
    const scene = demoScene('group');
    app.newProject({ title: scene.meta.title, kind: 'example' }, scene, 'Demo B geladen — mit ▶ abspielen und die Reaktionen erkunden.');
    closeLanding(); app.workflow?.setStep('stage'); $('tab-stage').focus();
  };
  const startImport = (text, name) => {
    const p = createProject({ title: name || 'Imported screenplay', kind: 'import', text, scene: blankScene() });
    app.openProject(p, blankScene(), `Imported ${name || 'screenplay'} (${parseScreenplay(text).scenes.length} scene(s)).`);
    closeLanding(); show('script');
  };
  const continueProject = (id) => {
    const p = loadProject(id);
    const r = p?.scene && validateScene(p.scene, app.clipDuration);
    if (!r?.ok) return app.toast('This project could not be restored.', true);
    app.openProject(p, r.scene, `Opened ${p.title}`);
    closeLanding();
    app.workflow?.setStep('scene');
  };

  function renderLanding() {
    const recent = listProjects();
    const fileIn = h('input', { type: 'file', accept: '.txt,.fountain,text/plain', hidden: true, id: 'landing-file', onchange: async (e) => { const f = e.target.files[0]; if (f) startImport(await f.text(), f.name.replace(/\.[^.]+$/, '')); } });
    const paste = h('textarea', { id: 'landing-paste', rows: 6, placeholder: 'Or paste screenplay text here…', 'aria-label': 'Paste screenplay text' });
    fill(landing, h('div', { class: 'landing-inner' },
      h('p', { class: 'landing-brand' }, 'AGENTIC PREVIS'),
      h('h1', { id: 'landing-title' }, 'Eine Szene. Ein klarer Anfang.'),
      h('p', { class: 'landing-sub' }, 'Vom Drehbuch auf die Bühne. Von der Inszenierung zum Bild.'),
      h('section', { class: 'landing-feature', 'aria-label': 'Szene 90' },
        h('div', {}, h('p', { class: 'eyebrow' }, 'KREUZZUG / SZENE 90'), h('h2', {}, 'Eibsee · Krisenraum'),
          h('p', {}, 'Zehn Figuren. Ein Raum. Ein Tischschlag, der alles unterbricht.'),
          h('p', { class: 'muted' }, 'Mit vorbereiteter Bühne, Bewegungen und vier Kameras direkt loslegen.'),
          h('button', { type: 'button', class: 'accent', id: 'start-scene90', onclick: rehearseExample }, 'Szene 90 öffnen →')),
        h('div', { class: 'landing-sequence', 'aria-label': 'Ablauf' }, ['Szene', 'Bühne', 'Inszenierung', 'Kamera'].map((name, i) => h('div', {}, h('span', {}, `0${i + 1}`), name)))),
      h('p', {}, h('button', { type: 'button', class: 'ghost', id: 'start-group', onclick: startGroupDemo }, 'Demo B · Group Reaction öffnen →')),
      h('details', { class: 'landing-alternatives' }, h('summary', {}, 'Eigenes Drehbuch oder leere Bühne'),
      h('div', { class: 'landing-choices' },
        h('button', { type: 'button', class: 'choice', id: 'start-example', onclick: startExample },
          h('strong', {}, 'Drehbuch von Szene 90 vorbereiten'), h('span', {}, 'Den Weg über Drehbuch, Breakdown und Bühnenaufbau erkunden.')),
        h('div', { class: 'choice', role: 'group', 'aria-labelledby': 'imp-h' },
          h('strong', { id: 'imp-h' }, 'Import Screenplay'), h('span', {}, '.txt or .fountain. No API key needed until you ask for analysis.'),
          h('div', { class: 'btn-row' }, h('button', { type: 'button', id: 'start-import', onclick: () => fileIn.click() }, 'Choose file…'), fileIn),
          paste,
          h('button', { type: 'button', id: 'start-paste', onclick: () => { if (paste.value.trim()) startImport(paste.value, 'Pasted screenplay'); else paste.focus(); } }, 'Use pasted text')),
        h('button', { type: 'button', class: 'choice', id: 'start-blank', onclick: startBlank },
          h('strong', {}, 'Start with Empty Stage'), h('span', {}, 'A neutral stage with one camera. Build it by hand, no screenplay required.')))),
      recent.length ? h('section', { class: 'recent', 'aria-labelledby': 'recent-h' },
        h('h2', { id: 'recent-h' }, 'Recent projects'),
        h('ul', {}, recent.slice(0, 8).map((r) => h('li', {},
          h('button', { type: 'button', class: 'recent-open', onclick: () => continueProject(r.id) }, h('strong', {}, r.title), h('span', { class: 'muted' }, ` · ${r.actors} actor(s) · ${new Date(r.updatedAt).toLocaleString()}`)),
          h('button', { type: 'button', class: 'ghost danger', 'aria-label': `Delete ${r.title}`, onclick: () => { if (confirm(`Delete “${r.title}” from this browser?`)) { deleteProject(r.id); renderLanding(); } } }, '✕'))))) : null,
      h('p', { class: 'fineprint' }, 'Projects are stored in this browser. Export them as JSON from the top bar. An API key is only requested when you start an AI analysis.')));
  }
  function openLanding() { renderLanding(); landing.hidden = false; document.body.classList.add('landing-open'); (landing.querySelector('.recent-open') || $('start-scene90')).focus(); }
  function closeLanding() { landing.hidden = true; document.body.classList.remove('landing-open'); }
  $('btn-projects').onclick = openLanding;
  landing.addEventListener('keydown', (e) => { if (e.key === 'Escape' && listProjects().length) closeLanding(); });

  // ---- drawers --------------------------------------------------------------
  function show(name) {
    open = open === name ? null : name;
    for (const [k, el] of Object.entries(drawers)) { el.hidden = k !== open; $(`tab-${k}`).setAttribute('aria-pressed', String(k === open)); }
    if (open === 'script') renderScript();
    if (open === 'breakdown') app.breakdown.render();
    if (open === 'takes') app.takesUi?.render();
    if (open === 'health') app.healthUi?.render();
    if (open === 'shots') app.shotsUi?.render();
    if (open === 'ai') app.aiUi?.render();
    if (open === 'voices') app.voicesUi?.render();
    if (open === 'motion') app.motionUi?.render(); else app.motionUi?.close?.();
    if (open && open !== 'shots') app.studio.setMode('stage');
    app.emit('drawer', open);
  }
  app.showDrawer = (name) => { if (open !== name) show(name); };
  $('tab-script').onclick = () => show('script');
  $('tab-breakdown').onclick = () => show('breakdown');
  $('tab-takes').onclick = () => show('takes');
  $('tab-health').onclick = () => show('health');
  $('tab-shots').onclick = () => show('shots');
  $('tab-ai').onclick = () => show('ai');
  $('tab-voices').onclick = () => show('voices');
  $('tab-motion').onclick = () => show('motion');
  app.openAiProviders = () => { if (open !== 'ai') show('ai'); };
  $('tab-stage').addEventListener('click', () => { if (open) show(open); });
  $('tab-studio').addEventListener('click', () => { if (open) show(open); });
  for (const el of Object.values(drawers)) el.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(open); });

  // ---- script drawer ----------------------------------------------------------
  let editing = false;
  function renderScript() {
    const p = app.project; const rev = p && currentRevision(p);
    const body = $('script-body');
    $('script-title').textContent = p?.title || 'Script';
    if (!rev) {
      const ta = h('textarea', { id: 'script-new', rows: 14, placeholder: 'Paste screenplay text…' });
      fill(body, h('p', { class: 'note' }, 'This project has no screenplay yet. Paste one or import a .txt / .fountain file. The stage you built stays as it is.'), ta,
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'accent', onclick: () => { if (!ta.value.trim()) return; addRevision(p, ta.value, 'Original'); app.projectChanged(); renderScript(); } }, 'Save as screenplay'), importBtn()));
      return;
    }
    const scenes = parseScreenplay(rev.text).scenes;
    const sc = sceneOf(p);
    const bd = p.breakdown;
    const notice = bd?.outdated ? h('div', { class: 'notice warn', role: 'status', id: 'outdated-notice' }, `The breakdown was made from ${bd.revisionId}; the screenplay is now ${rev.id}. It is kept, marked outdated. `,
      h('button', { type: 'button', onclick: () => { show('breakdown'); app.breakdown.analyze(); } }, 'Re-analyse')) : null;
    const head = h('div', { class: 'script-meta' },
      h('label', { class: 'field-inline' }, 'Scene', h('select', { id: 'script-scene', onchange: (e) => { p.sceneId = e.target.value; app.projectChanged(); renderScript(); } },
        scenes.map((s) => h('option', { value: s.id, selected: s.id === sc?.id }, `${s.number ? `${s.number} ` : ''}${s.heading}`)))),
      h('label', { class: 'field-inline' }, 'Revision', h('select', { id: 'script-rev', onchange: (e) => { p.script.currentId = e.target.value; if (p.breakdown) p.breakdown.outdated = p.breakdown.revisionId !== e.target.value; app.projectChanged(); renderScript(); } },
        p.script.revisions.map((r) => h('option', { value: r.id, selected: r.id === rev.id }, `${r.id}${r.id === 'r1' ? ' · original (read-only)' : ''}${r.note && r.id !== 'r1' ? ` · ${r.note}` : ''}`)))));
    if (editing) {
      const ta = h('textarea', { id: 'script-edit', rows: 24, class: 'mono', value: rev.text });
      const noteIn = h('input', { type: 'text', id: 'script-rev-note', placeholder: 'What changed? (optional)', maxlength: 200 });
      fill(body, head, h('p', { class: 'note' }, `Saving creates a new revision; ${rev.id} stays unchanged.`), ta, noteIn,
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'accent', id: 'script-save', onclick: () => { const r = addRevision(p, ta.value, noteIn.value.trim()); editing = false; if (r) { app.projectChanged(); app.toast(`Saved ${r.id}. ${p.breakdown ? 'The breakdown is now marked outdated.' : ''}`); } else app.toast('No changes.'); renderScript(); } }, 'Save new revision'),
          h('button', { type: 'button', onclick: () => { editing = false; renderScript(); } }, 'Cancel')));
      ta.focus();
      return;
    }
    const lineMap = dialogueTimes(rev);
    fill(body, head, notice,
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'script-edit-btn', onclick: () => { editing = true; renderScript(); } }, 'Edit'),
        importBtn(),
        h('button', { type: 'button', class: 'accent', id: 'script-analyze', onclick: () => { show('breakdown'); if (!p.breakdown || p.breakdown.outdated) app.breakdown.analyze(); } }, p.breakdown && !p.breakdown.outdated ? 'Open breakdown' : 'Analyze Scene')),
      h('div', { class: 'script-page', id: 'script-page', role: 'document', 'aria-label': `Screenplay ${rev.id}` },
        (sc?.elements || []).map((e) => {
          const t = lineMap.get(e.id);
          return h('p', { class: `sp sp-${e.type}`, dataset: { el: e.id, start: e.start, end: e.end }, tabindex: '0',
            title: t !== undefined ? `Jump to ${t.toFixed(1)} s in the timeline` : 'Show related breakdown items',
            onclick: () => onScriptLine(e, t), onkeydown: (ev) => { if (ev.key === 'Enter') onScriptLine(e, t); } }, e.text, t !== undefined ? h('span', { class: 'sp-time mono' }, `${t.toFixed(1)} s`) : null);
        })),
      h('p', { class: 'fineprint' }, `${rev.id} · ${rev.text.length} characters · ${scenes.length} scene(s). Parsing is heuristic (scene headings, CHARACTER cues, parentheticals); check the result. PDF import is not supported — paste the extracted text instead.`));
  }
  function onScriptLine(e, t) {
    if (t !== undefined) app.seek(t + 0.05);
    const linked = app.breakdown.itemsAt(e.start, e.end);
    if (linked.length) app.toast(`Linked: ${linked.map((x) => x.name || x.title || x.id).slice(0, 4).join(', ')}`);
    const sp = app.scene.dialogue?.find((l) => l.sourceStart === e.start) || null;
    if (sp) app.select(sp.speaker);
  }
  /** Script element id → schedule time of the matching scene dialogue line (exact text match). */
  function dialogueTimes(rev) {
    const out = new Map(); const sc = sceneOf(app.project);
    if (!sc || !app.schedule?.lines) return out;
    const norm = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 40).toLowerCase();
    const lines = app.schedule.lines;
    for (const e of sc.elements.filter((x) => x.type === 'dialogue')) {
      const l = lines.find((x) => (x.sourceStart !== undefined && x.sourceStart === e.start) || (x.text && norm(x.text) === norm(e.text)) || (x.text && norm(e.text).startsWith(norm(x.text).slice(0, 25))));
      if (l) out.set(e.id, l.start);
    }
    return out;
  }
  function importBtn() {
    const f = h('input', { type: 'file', accept: '.txt,.fountain,text/plain', hidden: true, onchange: async (e) => { const file = e.target.files[0]; if (!file) return; const r = addRevision(app.project, await file.text(), `Imported ${file.name}`.slice(0, 200)); app.projectChanged(); app.toast(r ? `Imported ${file.name} as ${r.id}. Your stage is unchanged.` : 'Same text as the current revision.'); renderScript(); } });
    return h('span', {}, h('button', { type: 'button', onclick: () => f.click() }, 'Import .txt / .fountain'), f);
  }
  app.on('project', () => { $('project-title').textContent = app.project?.title || ''; if (open === 'script') renderScript(); if (open === 'breakdown') app.breakdown.render(); });
  app.on('scene', () => { if (open === 'script' && !editing) renderScript(); });
  $('project-title').textContent = app.project?.title || '';

  app.breakdown = initBreakdown(app, { show });
  app.library = initLibrary(app);

  const skip = new URLSearchParams(location.search).get('landing') === '0' || app.phoneMode;
  if (!skip) openLanding();
  return { get landingOpen() { return !landing.hidden; }, show, closeDrawers: () => { if (open) show(open); }, openLanding, closeLanding, renderScript };
}
