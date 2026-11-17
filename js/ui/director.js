// AI Director panel: natural language → structured direction (Nebius) or
// pasted JSON → validation → preview → explicit apply / edit / discard.
import { keyStore, settingsStore, listModels, chat, parseModelJson, NebiusError } from '../core/nebius.js';
import { buildMessages } from '../core/director.js';
import { validateDirection, sceneRevision } from '../core/validate.js';
import { h, options } from './dom.js';

const DEFAULT_MODEL = 'Qwen/Qwen3-235B-A22B-Instruct-2507';
const EXAMPLES = [
  'When Lena hits the impact moment, Tom should flinch immediately and then stare at her. Mara should calmly turn her head toward Lena and shake her head half a second later.',
  'Make Tom jump back in fear when Lena strikes, and have Mara give a slow approving nod after Tom recovers.',
  'Lena should strike twice. Tom freezes for a second at each impact, Mara looks at Tom.',
  'Put camera 1 on a 35 mm lens and replace camera 4 with a reaction shot of Tom.',
];

export function initDirector(app) {
  const $ = (id) => document.getElementById(id);
  const panel = $('director'); const toggle = $('btn-director'); const body = $('director-body');
  let models = [];
  let proposal = null; // { res, raw, source }
  let busy = false;
  let lastMessages = null;

  const open = (on) => { panel.hidden = !on; toggle.setAttribute('aria-expanded', String(on)); if (on) render(); };
  toggle.onclick = () => open(panel.hidden);
  $('director-close').onclick = () => open(false);

  function render() {
    const key = keyStore.get();
    const model = settingsStore.get().model || DEFAULT_MODEL;
    const keyIn = h('input', { id: 'ai-key', type: 'password', autocomplete: 'off', placeholder: key ? '•••••• key set' : 'Nebius API key', 'aria-label': 'Nebius API key' });
    const remember = h('input', { id: 'ai-remember', type: 'checkbox', checked: keyStore.persistent() });
    const modelSel = h('select', { id: 'ai-model-select', 'aria-label': 'Available models', onchange: (e) => { modelIn.value = e.target.value; settingsStore.set({ model: e.target.value }); } },
      options([['', models.length ? 'choose a model…' : 'load models first'], ...models], model));
    const modelIn = h('input', { id: 'ai-model', type: 'text', value: model, 'aria-label': 'Model id', onchange: (e) => settingsStore.set({ model: e.target.value.trim() }) });
    const instr = h('textarea', { id: 'ai-instruction', rows: 4, placeholder: 'Describe how the actors should react…' });
    const pasteArea = h('textarea', { id: 'ai-json', rows: 4, class: 'mono', placeholder: '{ "rules": [ … ] }' });
    const status = h('div', { id: 'ai-status', class: 'note', 'aria-live': 'polite' });

    body.replaceChildren(
      h('p', { class: 'note' }, 'The model only proposes structured scene changes (actions, markers, rules, emotion tags). Every proposal is validated against the real actors and clips and shown below before anything changes. No model output is ever executed as code.'),
      h('section', {},
        h('h3', {}, 'Nebius connection'),
        h('div', { class: 'form' },
          h('label', { for: 'ai-key' }, 'API key'), keyIn,
          h('span'), h('label', { class: 'field-inline' }, remember, 'Remember on this device (localStorage)'),
          h('span'), h('div', { class: 'btn-row' },
            h('button', { type: 'button', onclick: () => { if (!keyIn.value.trim()) return app.toast('Enter a key first', true); keyStore.set(keyIn.value.trim(), remember.checked); keyIn.value = ''; app.toast(`Key saved for ${remember.checked ? 'this device' : 'this browser session'}`); render(); } }, 'Save key'),
            h('button', { type: 'button', class: 'danger', disabled: !key, onclick: () => { keyStore.forget(); app.toast('API key forgotten'); render(); } }, 'Forget key'),
            h('button', { type: 'button', disabled: !key, onclick: loadModels }, 'Load models')),
          h('label', { for: 'ai-model-select' }, 'Model'), modelSel,
          h('label', { for: 'ai-model' }, 'Model id'), modelIn),
        h('p', { class: 'note' }, key ? `Key stored in ${keyStore.persistent() ? 'localStorage (this device)' : 'sessionStorage (cleared when the tab closes)'}. It is sent only to api.tokenfactory.nebius.com and never exported.` : 'No key: you can still use the manual JSON workflow below.')),
      h('section', {},
        h('h3', {}, 'Direction'),
        instr,
        h('div', { class: 'examples' }, EXAMPLES.map((ex) => h('button', { type: 'button', class: 'ghost', onclick: () => { instr.value = ex; } }, `“${ex}”`))),
        h('div', { class: 'btn-row' },
          h('button', { id: 'ai-generate', type: 'button', class: 'accent', disabled: !key || busy, onclick: () => generate(instr.value, modelIn.value.trim()) }, busy ? 'Thinking…' : 'Generate proposal'),
          h('button', { type: 'button', onclick: () => copyPrompt(instr.value) }, 'Copy prompt')),
        status),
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

  function setStatus(msg, cls = '') { const s = $('ai-status'); if (s) { s.textContent = msg; s.className = `note ${cls}`; } }

  async function loadModels() {
    try {
      setStatus('Loading models…');
      models = await listModels(keyStore.get());
      render();
      setStatus(`${models.length} models available.`, 'ok');
    } catch (e) { setStatus(errorText(e), 'err'); }
  }

  function errorText(e) {
    if (e instanceof NebiusError) {
      if (e.status === 401 || e.status === 403) return `${e.message} — the key was rejected.`;
      if (e.status === 0) return `${e.message}. If this keeps happening, use “Copy prompt” and the manual JSON box.`;
    }
    return e.message;
  }

  async function generate(instruction, model, retryErrors = null) {
    if (!instruction.trim()) return app.toast('Write a direction first', true);
    if (!model) return app.toast('Choose a model', true);
    settingsStore.set({ model });
    busy = true; render(); $('ai-instruction').value = instruction;
    setStatus(`Asking ${model}…`);
    try {
      const baseRevision = sceneRevision(app.scene);
      let messages = buildMessages(app.scene, app.lib.clips.filter((c) => c.name !== 'A_TPose'), app.clipMarkers, instruction, { events: app.schedule.events });
      if (retryErrors && lastMessages) {
        messages = [...lastMessages, { role: 'assistant', content: proposal.raw },
          { role: 'user', content: `Your JSON failed validation:\n- ${retryErrors.join('\n- ')}\nReturn a corrected JSON object only.` }];
      }
      lastMessages = messages;
      const raw = await chat(keyStore.get(), { model, messages });
      busy = false; render(); $('ai-instruction').value = instruction;
      let parsed;
      try { parsed = parseModelJson(raw); } catch (e) { proposal = { res: { ok: false, errors: [e.message], warnings: [], changes: [] }, raw, source: 'ai', instruction, model }; renderPreview(); return; }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsed.note ??= { text: instruction };
        parsed.baseRevision = baseRevision;
      }
      preview(parsed, raw, 'ai', { instruction, model });
      setStatus('Proposal ready — review it below.', 'ok');
    } catch (e) {
      busy = false; render(); $('ai-instruction').value = instruction;
      setStatus(errorText(e), 'err');
    }
  }

  function preview(obj0, raw, source, extra = {}) {
    const obj = obj0 && typeof obj0 === 'object' && !Array.isArray(obj0) && obj0.baseRevision === undefined ? { ...obj0, baseRevision: sceneRevision(app.scene) } : obj0;
    const res = validateDirection(obj, { model: extra.model, scene: app.scene, clipDuration: app.clipDuration, clipMarkers: app.clipMarkers, source, viewCamera: app.studio?.viewCamera(), heads: app.studio?.heads() });
    proposal = { res, raw, source, obj, ...extra };
    renderPreview();
  }

  function renderPreview() { const p = $('ai-preview'); if (p) p.replaceChildren(previewView()); }

  function previewView() {
    if (!proposal) return h('p', { class: 'note' }, 'No proposal yet.');
    const { res, raw, source, obj } = proposal;
    return h('div', { class: 'preview', id: 'ai-proposal' },
      h('h3', {}, `Proposal (${source === 'ai' ? `AI · ${proposal.model}` : 'pasted JSON'}) — ${res.ok ? 'valid' : 'rejected'}`),
      obj?.summary ? h('p', {}, String(obj.summary)) : null,
      res.changes.length ? [h('strong', {}, 'Changes'), h('ul', { class: 'changes' }, res.changes.map((c) => h('li', {}, c.text)))] : null,
      res.notes?.length ? [h('strong', {}, 'Model notes'), h('ul', {}, res.notes.map((n) => h('li', {}, n)))] : null,
      res.warnings.length ? [h('strong', {}, 'Warnings'), h('ul', { class: 'warns' }, res.warnings.map((w) => h('li', {}, w)))] : null,
      res.errors.length ? [h('strong', {}, 'Errors (nothing will be applied)'), h('ul', { class: 'errs' }, res.errors.map((e) => h('li', {}, e)))] : null,
      h('details', {}, h('summary', {}, 'Raw response'), h('pre', { class: 'mono', style: { whiteSpace: 'pre-wrap', maxHeight: '200px', overflow: 'auto' } }, raw)),
      h('div', { class: 'btn-row' },
        h('button', { id: 'ai-apply', type: 'button', class: 'accent', disabled: !res.ok, onclick: () => {
          app.commit(res.nextScene);
          proposal = null; renderPreview();
          app.seek(0); app.play();
          app.toast('Direction applied — replaying from 0 s. Undo reverts it.');
        } }, 'Apply & replay'),
        h('button', { type: 'button', onclick: () => { const ta = $('ai-json'); ta.value = JSON.stringify(obj ?? {}, null, 2); ta.focus(); } }, 'Edit JSON'),
        res.errors[0]?.startsWith('Stale proposal') ? h('button', { id: 'ai-rebase', type: 'button', onclick: () => preview({ ...obj, baseRevision: sceneRevision(app.scene) }, raw, source, { instruction: proposal.instruction, model: proposal.model }) }, 'Re-validate on current scene') : null,
        !res.ok && source === 'ai' && proposal.instruction ? h('button', { type: 'button', onclick: () => generate(proposal.instruction, proposal.model, res.errors) }, 'Ask model to fix') : null,
        h('button', { type: 'button', class: 'ghost', onclick: () => { proposal = null; renderPreview(); } }, 'Discard')));
  }

  async function copyPrompt(instruction) {
    const msgs = buildMessages(app.scene, app.lib.clips.filter((c) => c.name !== 'A_TPose'), app.clipMarkers, instruction || '<describe the reactions here>', { events: app.schedule.events });
    const text = msgs.map((m) => `### ${m.role}\n${m.content}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); app.toast('Prompt copied to clipboard'); } catch { const ta = $('ai-json'); ta.value = text; app.toast('Clipboard blocked — prompt placed in the JSON box', true); }
  }

  app.on('scene', () => { if (proposal) preview(proposal.obj, proposal.raw, proposal.source, { instruction: proposal.instruction, model: proposal.model }); });
}
