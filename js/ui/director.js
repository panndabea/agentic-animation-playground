// AI Director panel: natural language → structured direction (selected AI provider) or
// pasted JSON → validation → preview → explicit apply / edit / discard.
import { aiService, keys, parseModelJson, AIError, SCHEMAS, BROWSER_ACCESS } from '../core/ai.js';
import { buildMessages } from '../core/director.js';
import { diffScenes } from '../core/takes.js';
const diffEntities = (a, b) => diffScenes(a, b).map((o) => (o.coll ? `${o.coll}:${o.id}` : o.key || o.field));
import { validateDirection, sceneRevision } from '../core/validate.js';
import { buildActorQuestion } from '../core/actorqa.js';
import { directorExamples, directionForExample } from '../core/director-examples.js';
import { h, options } from './dom.js';
import { initVoice } from './voice.js';

export function initDirector(app) {
  const $ = (id) => document.getElementById(id);
  const panel = $('director'); const toggle = $('btn-director'); const body = $('director-body');
  let models = [];
  let proposal = null; // { res, raw, source }
  let busy = false;
  let requestStatus = { text: '', cls: '' };
  let draft = ''; // the Direction text box; voice transcripts land here and are never applied automatically
  let exampleId = null; // curated examples have reviewed, order-independent structured directions
  let mode = 'direct'; // direct | ask
  let useSelection = true;
  const withSelection = (text) => (useSelection && mode === 'direct' && app.actor(app.selectedId) ? `[Selected actor: ${app.actorName(app.selectedId)} (id ${app.selectedId}). Unless the direction names someone else, it is about this actor.]\n${text}` : text);
  let qaActor = null; let qaAnswer = null;
  const voice = initVoice(app, { getText: () => draft, setText: (t) => { exampleId = null; draft = t; const ta = $('ai-instruction'); if (ta) ta.value = t; } });

  const open = (on) => { panel.hidden = !on; toggle.setAttribute('aria-expanded', String(on)); if (on) render(); };
  toggle.onclick = () => open(panel.hidden);
  $('director-close').onclick = () => open(false);

  function contextChip() {
    if (mode !== 'direct' || !app.actor(app.selectedId)) return null;
    return h('label', { class: 'dir-context field-inline', id: 'dir-context' }, h('input', { type: 'checkbox', checked: useSelection, onchange: (e) => { useSelection = e.target.checked; } }),
      'About ', h('span', { class: 'chip', style: { borderColor: app.actorColor(app.selectedId) } }, app.actorName(app.selectedId)), ' (selected on stage)');
  }
  app.on('select', () => { const slot = $('dir-context-slot'); if (slot) slot.replaceChildren(...[contextChip()].filter(Boolean)); });
  function render() {
    const prof = aiService.active();
    const key = keys.get(prof.id);
    const model = aiService.modelFor('director_direction');
    const keyIn = h('input', { id: 'ai-key', type: 'password', autocomplete: 'off', placeholder: key ? '•••••• key set' : `${prof.label} API key`, 'aria-label': `${prof.label} API key` });
    const remember = h('input', { id: 'ai-remember', type: 'checkbox', checked: keys.persistent(prof.id) });
    const modelSel = h('select', { id: 'ai-model-select', 'aria-label': 'Available models', onchange: (e) => { modelIn.value = e.target.value; aiService.setModel(e.target.value); } },
      options([['', models.length ? 'choose a model…' : 'load models first'], ...models.map((m) => [m.id, m.structured === 'none' ? `${m.id} (no JSON mode)` : m.id])], model));
    const modelIn = h('input', { id: 'ai-model', type: 'text', value: model, 'aria-label': 'Model id', onchange: (e) => aiService.setModel(e.target.value.trim()) });
    const where = keys.where(prof.id);
    if (!app.actor(qaActor)) qaActor = app.selectedId && app.actor(app.selectedId) ? app.selectedId : app.scene.actors[0]?.id;
    const chosenExample = directorExamples(app.scene).find((x) => x.id === exampleId && !x.applied);
    const instr = h('textarea', { id: 'ai-instruction', rows: 4, value: draft, oninput: (e) => {
      draft = e.target.value;
      if (exampleId) {
        exampleId = null;
        const b = $('ai-generate'); if (b) { b.disabled = !key; b.textContent = 'Apply direction'; }
        const n = $('ai-direction-note'); if (n) n.textContent = `“Apply direction” sends the text to ${prof.label} for a proposal; you review and confirm it below before the scene changes.`;
      }
    },
      placeholder: mode === 'ask' ? `Ask ${app.actorName(qaActor)} about the performance…` : 'Describe how the actors should react — type or record…' });
    const modeRow = h('div', { class: 'btn-row', role: 'radiogroup', 'aria-label': 'Director input' },
      h('label', { class: 'field-inline' }, h('input', { type: 'radio', name: 'ai-mode', id: 'ai-mode-direct', checked: mode === 'direct', onchange: () => { mode = 'direct'; render(); } }), 'Direct the scene'),
      h('label', { class: 'field-inline' }, h('input', { type: 'radio', name: 'ai-mode', id: 'ai-mode-ask', checked: mode === 'ask', onchange: () => { mode = 'ask'; render(); } }), 'Ask an actor'),
      mode === 'ask' ? h('select', { id: 'qa-actor', 'aria-label': 'Actor to ask', onchange: (e) => { qaActor = e.target.value; } }, options(app.scene.actors.map((a) => [a.id, a.name]), qaActor)) : null);
    const pasteArea = h('textarea', { id: 'ai-json', rows: 4, class: 'mono', placeholder: '{ "rules": [ … ] }' });
    const status = h('div', { id: 'ai-status', class: `note ${requestStatus.cls}`, 'aria-live': 'polite' }, requestStatus.text);

    body.replaceChildren(
      h('p', { class: 'note' }, 'The model only proposes structured scene changes (actions, markers, rules, emotion tags). Every proposal is validated against the real actors and clips and shown below before anything changes. No model output is ever executed as code.'),
      h('section', {},
        h('h3', {}, 'AI provider'),
        h('div', { class: 'form' },
          h('label', { for: 'ai-profile' }, 'Provider'), h('div', { class: 'btn-row' },
            h('select', { id: 'ai-profile', 'aria-label': 'Provider profile', onchange: (e) => { models = []; aiService.select(e.target.value); } },
              options(aiService.profiles().map((p) => [p.id, `${p.label}${p.model ? ` · ${p.model}` : ''}`]), prof.id)),
            h('button', { type: 'button', class: 'ghost', id: 'ai-manage', onclick: () => app.openAiProviders?.() }, 'Manage providers…')),
          h('label', { for: 'ai-key' }, 'API key'), keyIn,
          h('span'), h('label', { class: 'field-inline', title: 'Anyone with access to this browser profile, and any script on this page, can read a remembered key.' }, remember, 'Remember on this device (localStorage — less safe)'),
          h('span'), h('div', { class: 'btn-row' },
            h('button', { type: 'button', onclick: () => { if (!keyIn.value.trim()) return app.toast('Enter a key first', true); keys.set(prof.id, keyIn.value.trim(), remember.checked); keyIn.value = ''; app.toast(`Key kept ${remember.checked ? 'on this device' : 'in memory until reload'}`); aiService.reload(); } }, 'Save key'),
            h('button', { type: 'button', class: 'danger', disabled: !key, onclick: () => { keys.forget(prof.id); app.toast('API key removed'); aiService.reload(); } }, 'Forget key'),
            h('button', { type: 'button', disabled: !key, onclick: loadModels }, 'Load models')),
          h('label', { for: 'ai-model-select' }, 'Model'), modelSel,
          h('label', { for: 'ai-model' }, 'Model id'), modelIn),
        h('p', { class: 'note', id: 'ai-key-note' }, key ? `Key ${where === 'device' ? 'remembered in localStorage on this device' : where === 'tab' ? 'from this tab’s session' : 'kept in memory until you reload'}. It is sent only to ${new URL(prof.baseUrl || 'https://invalid').host}, never exported and never sent to the viewfinder.${BROWSER_ACCESS[prof.provider] === 'live' ? '' : ' Browser access to this provider is not live-verified with a key.'}` : 'No key: you can still use the manual JSON workflow below.'),
        usageView()),
      h('section', {},
        h('h3', {}, 'Direction'),
        modeRow,
        instr,
        h('div', { id: 'dir-context-slot' }, contextChip()),
        voice.el,
        mode === 'direct' ? h('div', { class: 'examples' }, directorExamples(app.scene).map((ex) => h('button', {
          type: 'button', class: 'ghost', 'data-example-id': ex.id, disabled: ex.applied, onclick: () => {
            exampleId = ex.id; draft = ex.text; instr.value = ex.text;
            const b = $('ai-generate'); if (b) { b.disabled = false; b.textContent = 'Preview example'; }
            const n = $('ai-direction-note'); if (n) n.textContent = 'Prepared examples use a reviewed, deterministic proposal. You still review and confirm it before the scene changes.';
          }
        }, ex.applied ? `✓ “${ex.text}”` : `“${ex.text}”`))) : null,
        h('div', { class: 'btn-row' },
          mode === 'direct'
            ? h('button', { id: 'ai-generate', type: 'button', class: 'accent', disabled: (!key && !chosenExample) || busy, onclick: () => submitDirection(draft, modelIn.value.trim()) }, busy ? 'Thinking…' : chosenExample ? 'Preview example' : 'Apply direction')
            : h('button', { id: 'qa-ask', type: 'button', class: 'accent', disabled: !key || busy, onclick: () => ask(draft, modelIn.value.trim()) }, busy ? 'Thinking…' : `Ask ${app.actorName(qaActor)}`),
          mode === 'direct' ? h('button', { type: 'button', onclick: () => copyPrompt(draft) }, 'Copy prompt') : null),
        h('p', { class: 'note', id: 'ai-direction-note' }, mode === 'direct' ? chosenExample ? 'Prepared examples use a reviewed, deterministic proposal. You still review and confirm it before the scene changes.' : `“Apply direction” sends the text to ${prof.label} for a proposal; you review and confirm it below before the scene changes.` : 'Questions never change the scene. The answer comes from the actor’s scripted performance and director notes.'),
        status,
        mode === 'ask' && qaAnswer ? h('div', { id: 'qa-answer', class: 'preview' }, h('strong', {}, `${app.actorName(qaAnswer.actorId)}: `), qaAnswer.text) : null),
      h('section', {},
        h('h3', {}, 'Manual JSON (no key / CORS fallback)'),
        h('p', { class: 'note' }, '“Copy prompt”, run it in any chat model, paste the JSON answer here.'),
        pasteArea,
        h('div', { class: 'btn-row' }, h('button', { type: 'button', onclick: () => {
          try { preview(JSON.parse(pasteArea.value), pasteArea.value, 'json'); } catch (e) { app.toast(`Invalid JSON: ${e.message}`, true); }
        } }, 'Validate & preview'))),
      h('section', { id: 'ai-preview' }, previewView()),
    );
  }

  function setStatus(msg, cls = '') {
    requestStatus = { text: msg, cls };
    for (const id of ['ai-status', 'ai-proposal-status']) {
      const s = $(id); if (s) { s.textContent = msg; s.className = `note ${cls}`; }
    }
  }

  async function loadModels() {
    try {
      setStatus('Loading models…');
      models = await aiService.listModels();
      render();
      setStatus(`${models.length} models available.`, 'ok');
    } catch (e) { setStatus(errorText(e), 'err'); }
  }

  function errorText(e) {
    if (e instanceof AIError) {
      if (e.kind === 'network' || e.kind === 'timeout') return `${e.message} The scene is unchanged. Retry, or use “Copy prompt” and the manual JSON box.`;
      return `${e.message} The scene is unchanged.`;
    }
    return e.message;
  }

  function submitDirection(instruction, model) {
    const ex = directorExamples(app.scene).find((x) => x.id === exampleId && !x.applied && x.text === instruction);
    if (!ex) return generate(instruction, model);
    const obj = directionForExample(app.scene, ex.id);
    preview(obj, JSON.stringify(obj, null, 2), 'example', { instruction, exampleId: ex.id });
    setStatus('Prepared example ready — review it below.', 'ok');
  }

  async function ask(question, model) {
    if (!question.trim()) return app.toast('Write or record a question first', true);
    if (!model) return app.toast('Choose a model', true);
    const actorId = qaActor;
    busy = true; render(); setStatus(`Asking ${app.actorName(actorId)}…`);
    try {
      const r = await aiService.generate({ task: 'actor_qa', model, messages: buildActorQuestion(app.scene, app.schedule, actorId, question), json: false, temperature: 0.4 });
      qaAnswer = { actorId, text: String(r.text).trim().slice(0, 2000), ai: r.provenance };
      busy = false; render(); setStatus('Answer received. The scene was not changed.', 'ok');
    } catch (e) { busy = false; render(); setStatus(errorText(e), 'err'); }
  }

  async function generate(instruction, model, retryErrors = null) {
    if (busy) return;
    if (!instruction.trim()) return app.toast('Write a direction first', true);
    draft = instruction;
    if (!model) return app.toast('Choose a model', true);
    // Snapshot the failed answer before rendering; repair always gets a fresh
    // system prompt and current scene, rather than an ever-growing stale history.
    const repair = retryErrors ? { raw: proposal.raw, errors: [...retryErrors] } : null;
    aiService.setModel(model);
    setStatus(repair ? `Asking ${model} to fix the proposal…` : `Asking ${model}…`);
    busy = true; render(); $('ai-instruction').value = instruction;
    if (repair) $('ai-fix')?.parentElement.scrollIntoView({ block: 'nearest' });
    try {
      const baseRevision = sceneRevision(app.scene);
      const messages = buildMessages(app.scene, app.lib.clips.filter((c) => c.name !== 'A_TPose'), app.clipMarkers, withSelection(instruction), { events: app.schedule.events, take: app.take() && { id: app.take().id, label: app.take().label, name: app.take().name }, repair });
      const r = await aiService.generate({ task: 'director_direction', model, messages, schema: SCHEMAS.direction, temperature: 0 });
      const raw = r.text; const ai = r.provenance;
      busy = false; render(); $('ai-instruction').value = instruction;
      let parsed;
      try { parsed = parseModelJson(raw); } catch (e) { proposal = { res: { ok: false, errors: [`${e.message} Nothing was applied.`], warnings: [], changes: [] }, raw, source: 'ai', instruction, model, ai: { ...ai, status: 'invalid_output' } }; renderPreview(); setStatus('Model response rejected — review the errors in the proposal. Nothing was applied.', 'err'); return; }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsed.note ??= { text: instruction };
        parsed.baseRevision = baseRevision;
      }
      const res = preview(parsed, raw, 'ai', { instruction, model, ai });
      setStatus(res.ok ? 'Proposal ready — review it below.' : 'Proposal rejected — review the errors in the proposal. Nothing was applied.', res.ok ? 'ok' : 'err');
      if (repair) ($('ai-fix') || $('ai-apply'))?.parentElement.scrollIntoView({ block: 'nearest' });
    } catch (e) {
      busy = false; render(); $('ai-instruction').value = instruction;
      setStatus(errorText(e), 'err');
    }
  }

  function preview(obj0, raw, source, extra = {}) {
    const obj = obj0 && typeof obj0 === 'object' && !Array.isArray(obj0) && obj0.baseRevision === undefined ? { ...obj0, baseRevision: sceneRevision(app.scene) } : obj0;
    const res = validateDirection(obj, { model: extra.model, provider: extra.ai?.providerLabel, scene: app.scene, clipDuration: app.clipDuration, clipMarkers: app.clipMarkers, source, viewCamera: app.studio?.viewCamera(), heads: app.studio?.heads() });
    proposal = { res, raw, source, obj, takeId: app.take()?.id || null, ...extra };
    renderPreview();
    return res;
  }

  app.proposeDirection = (obj, source = 'json') => { open(true); preview(obj, JSON.stringify(obj, null, 2), source); $('ai-proposal')?.scrollIntoView({ block: 'nearest' }); };

  function scopeView(obj) {
    const t = app.take();
    const cur = proposal.scope || (obj?.newTake ? 'new' : obj?.scope === 'base' ? 'base' : 'take');
    const set = (v) => { proposal.scope = v; renderPreview(); };
    const opt = (v, label) => h('label', { class: 'scope-opt' }, h('input', { type: 'radio', name: 'ai-scope', value: v, checked: cur === v, disabled: busy, onchange: () => set(v) }), ` ${label}`);
    return h('div', { class: 'take-scope', id: 'ai-scope' },
      h('strong', {}, 'Applies to: '),
      h('span', { id: 'ai-scope-label' }, cur === 'base' ? 'Base scene — every take that does not override these values' : cur === 'new' ? `New take “${obj?.newTake?.name || 'Variation'}” from Take ${t.label}` : `Take ${t.label} — ${t.name} only`),
      h('div', { class: 'scope-opts' }, opt('take', `Take ${t.label}`), opt('new', 'New take'), opt('base', 'Base scene (all takes)')));
  }

  function renderPreview() { const p = $('ai-preview'); if (p) p.replaceChildren(previewView()); }

  function stepText(st) {
    const tgt = st.actorId ? app.scene.actors.find((a) => a.id === st.actorId)?.name || st.actorId : st.location || st.chair || st.propId || (st.point ? `[${st.point.join(', ')}]` : '');
    if (st.type === 'wait' && st.until) return `wait until ${st.until.lineId ? `line ${st.until.lineId} ${st.until.edge === 'end' ? 'ends' : 'starts'}` : st.until.actionId ? `${st.until.actionId} ${st.until.event || 'complete'}` : 'event'}`;
    if (st.type === 'speak') return `begins line ${st.lineId}`;
    return `${st.type}${tgt ? ` → ${tgt}` : ''}${st.parallel ? ' (while moving)' : ''}`;
  }
  function timingText(st, sch) {
    const seg = st.actionId && sch?.segments.find((x) => x.id === st.actionId);
    if (seg) return h('span', { class: 'note' }, ` ${seg.start.toFixed(1)}–${seg.end.toFixed(1)} s${seg.pathLength ? ` · ${seg.pathLength.toFixed(1)} m at ${seg.walkSpeed} m/s` : ''}`);
    const line = st.lineId && sch?.lines.find((l) => l.id === st.lineId);
    return line ? h('span', { class: 'note' }, ` at ${line.start.toFixed(1)} s`) : null;
  }

  function previewView() {
    if (!proposal) return h('p', { class: 'note' }, 'No proposal yet.');
    const { res, raw, source, obj } = proposal;
    return h('div', { class: 'preview', id: 'ai-proposal', 'aria-busy': String(busy) },
      h('h3', {}, `Proposal (${source === 'ai' ? `AI · ${proposal.ai?.providerLabel ? `${proposal.ai.providerLabel} · ` : ''}${proposal.model}` : source === 'example' ? 'prepared example' : source === 'blocking' ? 'Blocking tools' : source === 'health' ? 'Scene Health' : 'pasted JSON'}) — ${res.ok ? 'valid' : 'rejected'}`),
      obj?.summary ? h('p', {}, String(obj.summary)) : null,
      res.changes.length ? [h('strong', {}, 'Changes'), h('ul', { class: 'changes' }, res.changes.map((c) => h('li', {}, c.text)))] : null,
      res.blocking?.length ? [h('strong', {}, 'Blocking plan'), h('ol', { class: 'blocking-plan', id: 'ai-blocking' }, res.blocking.flatMap((p) => p.steps.map((st) => h('li', {},
        `${app.scene.actors.find((a) => a.id === p.actorId)?.name || p.actorId}: ${stepText(st)}`,
        st.capability ? h('span', { class: `cap cap-${st.capability.fidelity}`, title: st.capability.note || '' }, ` ${st.capability.clip || st.capability.fidelity}`) : null,
        timingText(st, res.schedule)))))] : null,
      res.health?.length ? [h('strong', {}, 'Scene Health (new findings)'), h('ul', { class: 'warns', id: 'ai-health' }, res.health.map((f) => h('li', {}, `${f.title}: ${f.text}`)))] : null,
      res.notes?.length ? [h('strong', {}, 'Model notes'), h('ul', {}, res.notes.map((n) => h('li', {}, n)))] : null,
      res.warnings.length ? [h('strong', {}, 'Warnings'), h('ul', { class: 'warns' }, res.warnings.map((w) => h('li', {}, w)))] : null,
      res.errors.length ? [h('strong', {}, 'Errors (nothing will be applied)'), h('ul', { class: 'errs' }, res.errors.map((e) => h('li', {}, e)))] : null,
      h('details', {}, h('summary', {}, 'Raw response'), h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap', maxHeight: '200px', overflow: 'auto' } }, raw)),
      app.take() ? scopeView(obj) : null,
      h('p', { id: 'ai-proposal-status', class: `note ${requestStatus.cls}`, role: 'status', 'aria-live': 'polite' }, requestStatus.text),
      h('div', { class: 'btn-row' },
        h('button', { id: 'ai-apply', type: 'button', class: 'accent', disabled: busy || !res.ok, onclick: () => {
          const scope = proposal.scope || (obj?.newTake ? 'new' : obj?.scope === 'base' ? 'base' : 'take');
          if (app.take() && proposal.takeId && proposal.takeId !== app.take().id) { app.toast('The active take changed since this proposal was made — re-validate it first.', true); return; }
          const takeNow = app.take();
          if (scope === 'new') app.createTake({ name: obj?.newTake?.name || proposal.instruction?.slice(0, 40) || '' });
          const target = app.take();
          app.commit(res.nextScene, { scope: scope === 'base' ? 'base' : 'take', label: (proposal.instruction || obj?.summary || 'Director proposal').slice(0, 200),
            provenance: { direction: proposal.instruction || null, source, ...(proposal.ai ? { ai: { provider: proposal.ai.provider, providerLabel: proposal.ai.providerLabel, model: proposal.ai.model, task: proposal.ai.task, at: proposal.ai.at, status: res.ok ? 'applied' : proposal.ai.status } } : {}), takeId: target?.id || null, fromTakeId: takeNow?.id || null, scope: scope === 'base' ? 'base' : 'take', at: new Date().toISOString(),
              entities: [...new Set(diffEntities(app.scene, res.nextScene))].slice(0, 40) } });
          const wasExample = proposal.exampleId;
          proposal = null; exampleId = null; render();
          app.seek(0); app.play();
          app.toast(`${wasExample ? 'Example' : 'Direction'} applied — replaying from 0 s. Undo reverts it.`);
        } }, 'Apply & replay'),
        h('button', { type: 'button', disabled: busy, onclick: () => { const ta = $('ai-json'); ta.value = JSON.stringify(obj ?? {}, null, 2); ta.focus(); } }, 'Edit JSON'),
        res.errors[0]?.startsWith('Stale proposal') ? h('button', { id: 'ai-rebase', type: 'button', disabled: busy, onclick: () => preview({ ...obj, baseRevision: sceneRevision(app.scene) }, raw, source, { instruction: proposal.instruction, model: proposal.model, ai: proposal.ai }) }, 'Re-validate on current scene') : null,
        !res.ok && source === 'ai' && proposal.instruction ? h('button', { id: 'ai-fix', type: 'button', disabled: busy, onclick: () => generate(proposal.instruction, proposal.model, res.errors) }, busy ? 'Fixing proposal…' : 'Ask model to fix') : null,
        h('button', { type: 'button', class: 'ghost', disabled: busy, onclick: () => { proposal = null; renderPreview(); } }, 'Discard')));
  }

  async function copyPrompt(instruction) {
    const msgs = buildMessages(app.scene, app.lib.clips.filter((c) => c.name !== 'A_TPose'), app.clipMarkers, instruction || '<describe the reactions here>', { events: app.schedule.events });
    const text = msgs.map((m) => `### ${m.role}\n${m.content}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); app.toast('Prompt copied to clipboard'); } catch { const ta = $('ai-json'); ta.value = text; app.toast('Clipboard blocked — prompt placed in the JSON box', true); }
  }

  app.on('scene', () => { if (proposal) preview(proposal.obj, proposal.raw, proposal.source, { instruction: proposal.instruction, model: proposal.model, scope: proposal.scope, ai: proposal.ai, exampleId: proposal.exampleId }); });
  aiService.on(() => { if (!panel.hidden && !busy) { const d = draft; render(); draft = d; } });

  function usageView() {
    const u = aiService.lastUsage();
    if (!u) return null;
    return h('p', { class: 'note', id: 'ai-usage' }, `Last request (${u.provider} · ${u.model}): ${u.input ?? '?'} in / ${u.output ?? '?'} out / ${u.total ?? '?'} tokens${u.cost != null ? ` · provider-reported cost ${u.cost}` : ''}.`);
  }
}
