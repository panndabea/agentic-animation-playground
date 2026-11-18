// AI Providers drawer (v10.1): provider profiles, keys (memory by default), model discovery,
// connection tests and verified capabilities. Profiles are non-secret; keys never leave the browser
// except as the Authorization header to the profile's own base URL.
import { h, fill, options } from './dom.js';
import { aiService, keys, PRESETS, BROWSER_ACCESS, STRUCTURED_MODES, SECRET_HEADER, validateBaseUrl, normalizeProfile } from '../core/ai.js';

const $ = (id) => document.getElementById(id);
const ACCESS_TEXT = { live: 'browser access verified live', cors: 'CORS allowed · not live-verified with a key', unknown: 'browser access unverified' };
const STRUCT_TEXT = { auto: 'Auto (best available)', json_schema: 'JSON Schema', json_object: 'JSON mode', text: 'Text → validated JSON' };

export function initAiProviders(app) {
  const st = { edit: null, models: [], filter: '', busy: '', status: '', error: false, showKey: false };
  aiService.on(() => { if (!$('ai-drawer').hidden && !st.busy) render(); });

  function keyText(p) {
    const w = keys.where(p.id);
    return w === 'memory' ? 'key in memory (cleared on reload)' : w === 'device' ? 'key remembered on this device' : w === 'tab' ? 'key in this tab’s session' : 'no key';
  }
  function testText(p) {
    if (!p.lastTest) return 'not tested';
    return `${p.lastTest.ok ? (p.lastTest.kind === 'structured_unreliable' ? 'connected · JSON unreliable' : 'connected') : `failed (${p.lastTest.kind || 'error'})`} · ${new Date(p.lastTest.at).toLocaleString()}`;
  }

  function row(p) {
    const active = p.id === aiService.active().id;
    return h('li', { class: `ai-prof${active ? ' on' : ''}`, 'data-profile': p.id },
      h('div', { class: 'ai-prof-head' },
        h('label', { class: 'field-inline' }, h('input', { type: 'radio', name: 'ai-active', checked: active, 'aria-label': `Use ${p.label}`, onchange: () => { aiService.select(p.id); st.models = []; app.toast(`AI provider: ${p.label}. Scene unchanged.`); } }), h('b', {}, p.label)),
        h('span', { class: 'badge' }, PRESETS[p.provider].label),
        active ? h('span', { class: 'badge ai' }, 'active') : null),
      h('div', { class: 'ai-prof-meta' },
        h('span', {}, p.baseUrl || '(no URL)'), h('span', {}, `model: ${p.model || aiService.modelFor('default', p) || '—'}`),
        h('span', { class: 'ai-key-status' }, keyText(p)), h('span', { class: 'ai-test-status' }, testText(p)),
        h('span', {}, ACCESS_TEXT[BROWSER_ACCESS[p.provider]])),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'ghost', onclick: () => startEdit(p) }, 'Edit'),
        h('button', { type: 'button', class: 'ghost', disabled: !keys.get(p.id) || !!st.busy, onclick: () => test(p) }, 'Test connection'),
        h('button', { type: 'button', class: 'danger ghost', disabled: aiService.profiles().length <= 1, onclick: () => { if (confirm(`Remove “${p.label}” and its key?`)) { aiService.remove(p.id); if (st.edit?.draft.id === p.id) st.edit = null; render(); } } }, 'Remove')));
  }

  function startEdit(p) {
    st.edit = { draft: structuredClone(p ?? normalizeProfile({ provider: 'openai' })), isNew: !p, key: '', remember: p ? keys.persistent(p.id) : false, headerSecrets: {} };
    st.models = []; st.filter = ''; st.status = ''; st.showKey = false; render();
  }

  function saveDraft() {
    const e = st.edit; const d = e.draft;
    if (d.provider === 'custom') { const err = validateBaseUrl(d.baseUrl); if (err) throw new Error(err); }
    for (const x of d.headers) if (x.value && (x.secret || SECRET_HEADER.test(x.name))) { e.headerSecrets[x.name] = x.value; x.value = ''; x.secret = true; }
    const cur = aiService.profile(d.id);
    if (cur && cur.provider === d.provider && cur.baseUrl === d.baseUrl) { d.modelCaps = cur.modelCaps; d.lastTest = cur.lastTest; }
    const saved = aiService.upsert(d);
    if (e.key) keys.set(saved.id, e.key.trim(), e.remember);
    else if (keys.get(saved.id) && keys.persistent(saved.id) !== e.remember && keys.where(saved.id) !== 'tab') keys.set(saved.id, keys.get(saved.id), e.remember);
    for (const [name, v] of Object.entries(e.headerSecrets)) keys.setHeader(saved.id, name, v);
    e.key = ''; e.headerSecrets = {}; e.draft = structuredClone(saved); e.isNew = false;
    return saved;
  }

  async function test(p) {
    st.busy = 'test'; st.status = `Testing ${p.label}…`; st.error = false; render();
    try {
      const r = await aiService.testConnection(p);
      st.status = r.steps.join(' '); st.error = !r.ok;
    } catch (e) { st.status = e.message; st.error = true; }
    st.busy = ''; render();
  }

  async function loadModels(p) {
    st.busy = 'models'; st.status = 'Loading models…'; st.error = false; render();
    try { st.models = await aiService.listModels(p); st.status = `${st.models.length} models available from ${p.label}.`; } catch (e) { st.status = e.kind === 'endpoint' ? 'This endpoint has no model list — enter the model ID manually.' : e.message; st.error = true; }
    st.busy = ''; render();
  }

  function editor() {
    const e = st.edit; const d = e.draft; const pre = PRESETS[d.provider];
    const saved = !e.isNew && aiService.profile(d.id);
    const hasKey = saved && keys.get(d.id);
    const cap = d.modelCaps?.[d.model];
    const shown = st.models.filter((m) => !st.filter || m.id.toLowerCase().includes(st.filter.toLowerCase())).slice(0, 200);
    const urlErr = d.provider === 'custom' ? validateBaseUrl(d.baseUrl) : null;
    const act = async (fn) => { try { const p = saveDraft(); await fn(p); } catch (err) { st.status = err.message; st.error = true; render(); } };
    return h('section', { class: 'ai-editor', 'aria-label': 'Edit provider profile' },
      h('h3', {}, e.isNew ? 'New provider profile' : `Edit · ${d.label}`),
      h('div', { class: 'form' },
        h('label', { for: 'aip-provider' }, 'Provider'),
        h('select', { id: 'aip-provider', onchange: (ev) => { const n = normalizeProfile({ ...d, provider: ev.target.value, label: PRESETS[ev.target.value].label, baseUrl: ev.target.value === 'custom' ? '' : undefined, model: '', protocol: undefined, modelCaps: {} }); n.id = d.id; e.draft = n; st.models = []; render(); } },
          options(Object.entries(PRESETS).map(([k, v]) => [k, v.label]), d.provider)),
        h('label', { for: 'aip-label' }, 'Name'), h('input', { id: 'aip-label', type: 'text', value: d.label, oninput: (ev) => { d.label = ev.target.value; } }),
        h('label', { for: 'aip-url' }, 'Base URL'),
        h('input', { id: 'aip-url', type: 'url', value: d.baseUrl, readonly: d.provider !== 'custom', placeholder: 'https://api.example.com/v1', oninput: (ev) => { d.baseUrl = ev.target.value.trim(); }, onchange: render }),
        urlErr && d.baseUrl ? [h('span'), h('p', { class: 'note warn', role: 'alert' }, urlErr)] : null,
        pre.protocols.length > 1 ? [h('label', { for: 'aip-protocol' }, 'Protocol'), h('select', { id: 'aip-protocol', onchange: (ev) => { d.protocol = ev.target.value; } }, options([['chat', 'Chat Completions (/chat/completions)'], ['responses', 'Responses (/responses)']].filter(([k]) => pre.protocols.includes(k)), d.protocol))] : null,
        h('label', { for: 'aip-structured' }, 'Structured output'),
        h('select', { id: 'aip-structured', onchange: (ev) => { d.structured = ev.target.value; } }, options(STRUCTURED_MODES.map((m) => [m, STRUCT_TEXT[m]]), d.structured)),
        h('label', { for: 'aip-key' }, 'API key'),
        h('div', { class: 'btn-row' },
          h('input', { id: 'aip-key', type: st.showKey ? 'text' : 'password', autocomplete: 'off', spellcheck: 'false', value: e.key, placeholder: hasKey ? `•••••• (${keyText(d)})` : 'paste key', oninput: (ev) => { e.key = ev.target.value; } }),
          h('button', { type: 'button', class: 'ghost', 'aria-pressed': String(st.showKey), onclick: () => { st.showKey = !st.showKey; render(); $('aip-key')?.focus(); } }, st.showKey ? 'Hide' : 'Show'),
          hasKey ? h('button', { type: 'button', class: 'danger ghost', onclick: () => { keys.forget(d.id); render(); } }, 'Forget key') : null),
        h('span'), h('label', { class: 'field-inline' }, h('input', { id: 'aip-remember', type: 'checkbox', checked: e.remember, onchange: (ev) => { e.remember = ev.target.checked; render(); } }), 'Remember key on this device'),
        e.remember ? [h('span'), h('p', { class: 'note warn', role: 'note' }, 'The key will be stored unencrypted in this browser’s localStorage. Anyone with access to this browser profile, and any script running on this page, can read it. Use a key with a small budget and forget it on shared machines.')] : null,
        d.provider === 'custom' ? [h('label', {}, 'Extra headers'), headersEditor(e)] : null,
        h('label', { for: 'aip-model-search' }, 'Model'),
        h('div', {},
          h('div', { class: 'btn-row' },
            h('input', { id: 'aip-model-search', type: 'search', placeholder: st.models.length ? `search ${st.models.length} models` : 'load models to search', value: st.filter, disabled: !st.models.length, oninput: (ev) => { st.filter = ev.target.value; render(); $('aip-model-search')?.focus(); } }),
            h('button', { type: 'button', disabled: !!st.busy || (!hasKey && !e.key), onclick: () => act(loadModels) }, 'Load models')),
          st.models.length ? h('select', { id: 'aip-models', size: 6, 'aria-label': 'Available models', onchange: (ev) => { d.model = ev.target.value; render(); } },
            options(shown.map((m) => [m.id, `${m.id}${m.structured === 'none' ? ' — no JSON mode' : m.structured ? ` — ${STRUCT_TEXT[m.structured]}` : ''}`]), d.model)) : null),
        h('label', { for: 'aip-model' }, 'Model ID'),
        h('input', { id: 'aip-model', type: 'text', value: d.model, placeholder: aiService.modelFor('default', { ...d, model: '' }) || 'e.g. provider/model-name', oninput: (ev) => { d.model = ev.target.value.trim(); } })),
      h('ul', { class: 'ai-caps', 'aria-label': 'Capabilities' },
        h('li', {}, `Endpoints: ${pre.protocols.map((x) => (x === 'chat' ? 'Chat Completions' : 'Responses')).join(', ')}; model list ${d.provider === 'custom' ? 'if the server provides /models' : 'yes'}.`),
        h('li', {}, `Browser access: ${ACCESS_TEXT[BROWSER_ACCESS[d.provider]]}.`),
        h('li', { id: 'aip-cap-model' }, d.model ? (cap ? `${d.model}: provider reports ${cap === 'none' ? 'no JSON mode — output is parsed from text and validated, may be unreliable' : STRUCT_TEXT[cap]}.` : `${d.model}: structured output unverified${d.lastTest?.structured ? `; last test used ${STRUCT_TEXT[d.lastTest.structured]}` : ''}.`) : 'No model selected.'),
        d.lastTest?.kind === 'structured_unreliable' ? h('li', { class: 'warn' }, 'Last test: this model did not return the requested JSON. Proposals may fail validation.') : null),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'primary', id: 'aip-save', disabled: !!st.busy, onclick: () => act(async (p) => { st.status = `Saved ${p.label}${e.isNew ? '' : ''}. Scene unchanged.`; st.error = false; render(); }) }, 'Save'),
        h('button', { type: 'button', disabled: !!st.busy || (!hasKey && !e.key), onclick: () => act(test) }, 'Save & test connection'),
        h('button', { type: 'button', disabled: !!st.busy, onclick: () => act(async (p) => { aiService.select(p.id); st.edit = null; app.toast(`AI provider: ${p.label}. Scene unchanged.`); render(); }) }, 'Save & use'),
        h('button', { type: 'button', class: 'ghost', onclick: () => { st.edit = null; st.status = ''; render(); } }, 'Close')));
  }

  function headersEditor(e) {
    const d = e.draft;
    return h('div', { class: 'ai-headers' },
      d.headers.map((x, i) => h('div', { class: 'btn-row' },
        h('input', { type: 'text', value: x.name, placeholder: 'Header-Name', 'aria-label': 'Header name', oninput: (ev) => { x.name = ev.target.value.trim(); } }),
        x.secret ? h('input', { type: 'password', autocomplete: 'off', placeholder: keys.header(d.id, x.name) ? '•••••• (memory)' : 'secret value (memory only)', 'aria-label': 'Header value', oninput: (ev) => { e.headerSecrets[x.name] = ev.target.value; } })
          : h('input', { type: 'text', value: x.value, placeholder: 'value', 'aria-label': 'Header value', oninput: (ev) => { x.value = ev.target.value; } }),
        h('label', { class: 'field-inline', title: 'Secret values are kept in memory only and never saved.' }, h('input', { type: 'checkbox', checked: x.secret, onchange: (ev) => { x.secret = ev.target.checked; x.value = ''; render(); } }), 'secret'),
        h('button', { type: 'button', class: 'ghost', 'aria-label': 'Remove header', onclick: () => { d.headers.splice(i, 1); render(); } }, '✕'))),
      h('button', { type: 'button', class: 'ghost', disabled: d.headers.length >= 8, onclick: () => { d.headers.push({ name: '', value: '', secret: false }); render(); } }, '+ Header'));
  }

  function render() {
    const body = $('ai-body'); if (!body) return;
    const u = aiService.lastUsage();
    fill(body,
      h('p', { class: 'note' }, 'All AI features (breakdown, direction, notes, blocking, props, takes, actor Q&A) use the active profile. Switching never changes the scene, and the app never switches providers or resends your screenplay on its own. Speech recognition stays local.'),
      h('p', { class: 'note warn' }, 'Keys stay in memory unless you tick “Remember”. They are sent only to the profile’s base URL — never exported, logged or sent to the viewfinder. A browser app cannot fully hide a key from scripts or people with access to this browser profile.'),
      h('ul', { class: 'ai-profiles', id: 'ai-profiles' }, aiService.profiles().map(row)),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', id: 'aip-add', onclick: () => startEdit(null) }, '+ Add provider')),
      st.status ? h('p', { class: `note${st.error ? ' warn' : ''}`, id: 'aip-status', role: 'status' }, st.status) : null,
      st.edit ? editor() : null,
      u ? h('p', { class: 'note', id: 'aip-usage' }, `Last request — ${u.provider} · ${u.model} · ${u.task}: ${u.input ?? '?'} input, ${u.output ?? '?'} output, ${u.total ?? '?'} total tokens (provider-reported)${u.cost != null ? `; provider-reported cost ${u.cost}` : ''}.`) : null);
  }

  return { render };
}
