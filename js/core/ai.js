import { STEP_TYPES } from './blocking.js';
import { REACTION_TYPES } from './schedule.js';

// Provider-independent AI service: one entry point (aiService.generate) for every
// LLM feature, provider adapters for OpenAI-compatible Chat Completions and the
// OpenAI Responses API, profiles (non-secret, localStorage) and keys (memory by
// default). A key is only ever sent to the base URL of its own profile.

export const PRESETS = {
  nebius: { label: 'Nebius Token Factory', baseUrl: 'https://api.tokenfactory.nebius.com/v1', protocols: ['chat'], maxTokensParam: 'max_tokens',
    defaultModels: { screenplay_breakdown: 'meta-llama/Llama-3.3-70B-Instruct', default: 'Qwen/Qwen3-235B-A22B-Instruct-2507' } },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', protocols: ['chat', 'responses'], maxTokensParam: 'max_completion_tokens', defaultModels: {} },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', protocols: ['chat'], maxTokensParam: 'max_tokens', headers: { 'X-Title': 'Agentic Previs' }, defaultModels: {} },
  custom: { label: 'Custom (OpenAI-compatible)', baseUrl: '', protocols: ['chat', 'responses'], maxTokensParam: 'max_tokens', defaultModels: {} },
};

// What was verified from the deployed GitHub Pages origin (see docs/ai-providers.md).
// "cors" = the browser can read the provider's responses (CORS allowed); "live" = a real
// keyed request succeeded from the deployed app. Custom endpoints are never pre-verified.
export const BROWSER_ACCESS = { nebius: 'live', openai: 'cors', openrouter: 'cors', custom: 'unknown' };

export const STRUCTURED_MODES = ['auto', 'json_schema', 'json_object', 'text'];
const PROFILES_KEY = 'aap.ai.profiles';
const KEY_PREFIX = 'aap.ai.key.';
const LEGACY_KEY = 'aap.nebius.key';
const LEGACY_SETTINGS = 'aap.nebius.settings';
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
const ss = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage);

export class AIError extends Error {
  constructor(kind, message, { status = 0, provider = '' } = {}) { super(message); this.name = 'AIError'; this.kind = kind; this.status = status; this.provider = provider; }
}
export const NebiusError = AIError;

// ---- keys -------------------------------------------------------------------
const mem = new Map();
export const keys = {
  get(id) {
    return mem.get(id) || ls()?.getItem(KEY_PREFIX + id) || (id === 'nebius' ? ss()?.getItem(LEGACY_KEY) || ls()?.getItem(LEGACY_KEY) || '' : '');
  },
  where(id) {
    if (mem.get(id)) return 'memory';
    if (ls()?.getItem(KEY_PREFIX + id) || (id === 'nebius' && ls()?.getItem(LEGACY_KEY))) return 'device';
    if (id === 'nebius' && ss()?.getItem(LEGACY_KEY)) return 'tab';
    return null;
  },
  persistent(id) { return this.where(id) === 'device'; },
  set(id, key, persist = false) {
    this.forgetKey(id);
    if (!key) return;
    if (persist) ls()?.setItem(KEY_PREFIX + id, key); else mem.set(id, key);
  },
  forgetKey(id) {
    mem.delete(id); ls()?.removeItem(KEY_PREFIX + id);
    if (id === 'nebius') { ss()?.removeItem(LEGACY_KEY); ls()?.removeItem(LEGACY_KEY); }
  },
  forget(id) {
    this.forgetKey(id);
    for (const k of [...mem.keys()]) if (k.startsWith(`${id}#h:`)) mem.delete(k);
    if (id === 'nebius') { ss()?.removeItem(LEGACY_KEY); ls()?.removeItem(LEGACY_KEY); }
  },
  header(id, name) { return mem.get(`${id}#h:${name.toLowerCase()}`) || ''; },
  setHeader(id, name, value) { const k = `${id}#h:${name.toLowerCase()}`; if (value) mem.set(k, value); else mem.delete(k); },
  /** Every secret known for a profile, for redaction. */
  secrets(id) { return [this.get(id), ...[...mem.entries()].filter(([k]) => k.startsWith(`${id}#h:`)).map(([, v]) => v)].filter(Boolean); },
};

// ---- profiles (never contain secrets) ------------------------------------------
const SAFE_HEADER = /^[A-Za-z0-9-]{1,64}$/;
export const SECRET_HEADER = /authorization|key|token|secret|cookie|password/i;
export function normalizeProfile(p0) {
  const p = p0 && typeof p0 === 'object' ? p0 : {};
  const provider = PRESETS[p.provider] ? p.provider : 'custom';
  const pre = PRESETS[provider];
  const protocol = pre.protocols.includes(p.protocol) ? p.protocol : pre.protocols[0];
  return {
    id: /^[a-z0-9_-]{1,40}$/i.test(p.id || '') ? p.id : `p_${Math.random().toString(36).slice(2, 8)}`,
    provider, label: String(p.label || pre.label).slice(0, 60),
    baseUrl: provider === 'custom' ? String(p.baseUrl || '').trim().replace(/\/+$/, '') : pre.baseUrl,
    model: String(p.model || '').trim().slice(0, 200), protocol,
    structured: STRUCTURED_MODES.includes(p.structured) ? p.structured : 'auto',
    headers: (Array.isArray(p.headers) ? p.headers : []).filter((x) => x && SAFE_HEADER.test(x.name || ''))
      .map((x) => ({ name: x.name, secret: !!x.secret || SECRET_HEADER.test(x.name), value: x.secret || SECRET_HEADER.test(x.name) ? '' : String(x.value || '').slice(0, 200) })).slice(0, 8),
    lastTest: p.lastTest && typeof p.lastTest === 'object' ? { ok: !!p.lastTest.ok, at: String(p.lastTest.at || ''), text: String(p.lastTest.text || '').slice(0, 300), structured: p.lastTest.structured || null, kind: p.lastTest.kind || null } : null,
    modelCaps: p.modelCaps && typeof p.modelCaps === 'object' ? p.modelCaps : {},
  };
}
function loadProfiles() {
  let d = null;
  try { d = JSON.parse(ls()?.getItem(PROFILES_KEY) || 'null'); } catch { d = null; }
  if (!d || !Array.isArray(d.profiles) || !d.profiles.length) {
    let legacyModel = '';
    try { legacyModel = JSON.parse(ls()?.getItem(LEGACY_SETTINGS) || '{}')?.model || ''; } catch { /* ignore */ }
    d = { activeId: 'nebius', profiles: [{ id: 'nebius', provider: 'nebius', model: legacyModel }] };
  }
  const profiles = d.profiles.map(normalizeProfile);
  return { activeId: profiles.some((p) => p.id === d.activeId) ? d.activeId : profiles[0].id, profiles };
}
export function validateBaseUrl(u) {
  let url;
  try { url = new URL(u); } catch { return 'Enter a full URL, e.g. https://api.example.com/v1'; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return 'Use HTTPS (plain HTTP only for localhost).';
  if (url.username || url.password) return 'Do not put credentials in the URL; use the API key field.';
  if (url.search || url.hash) return 'The base URL must not contain ? or #.';
  return null;
}

// ---- transport ------------------------------------------------------------------
export function redact(text, secrets = []) {
  let s = String(text ?? '');
  for (const k of secrets) if (k && k.length >= 4) s = s.split(k).join('[redacted]');
  return s.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]').replace(/\b(sk|rk|or|nb)-[A-Za-z0-9_-]{8,}/g, '[redacted]');
}
function classify(status, msg, code) {
  const m = `${code || ''} ${msg || ''}`.toLowerCase();
  if (status === 401 || status === 403) return ['auth', 'The API key was rejected (invalid, expired or revoked).'];
  if (status === 402 || /insufficient_quota|insufficient credits|credit|billing|quota exceeded|payment/.test(m)) return ['credits', 'The provider reports insufficient credits or quota.'];
  if (status === 429) return ['rate_limit', 'Rate limit reached — wait a moment and retry.'];
  if (/context.?length|maximum context|too many tokens|prompt is too long|reduce the length/.test(m) || status === 413) return ['context', 'The request is too long for this model’s context window.'];
  if (/model/.test(m) && (status === 404 || /not.?found|does not exist|invalid model|unknown model|no endpoints|not available/.test(m))) return ['model', 'The model is unavailable for this key or provider.'];
  if (status === 404 || status === 405) return ['endpoint', 'The endpoint is not supported by this provider (check base URL and protocol).'];
  if (status === 400 && /unsupported|not supported|unknown parameter|unrecognized|invalid parameter|response_format|json_schema/.test(m)) return ['unsupported_param', 'The model rejected a request parameter.'];
  if (status >= 500) return ['server', 'The provider had a server error.'];
  return ['bad_request', 'The provider rejected the request.'];
}

export function makeService({ fetchImpl } = {}) {
  let state = loadProfiles();
  const listeners = new Set();
  let lastUsage = null;
  const save = () => { ls()?.setItem(PROFILES_KEY, JSON.stringify(state)); listeners.forEach((f) => f()); };
  const doFetch = (...a) => (fetchImpl || globalThis.fetch)(...a);

  const svc = {
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    profiles: () => state.profiles,
    profile: (id) => state.profiles.find((p) => p.id === id) || null,
    active: () => state.profiles.find((p) => p.id === state.activeId),
    select(id) { if (svc.profile(id)) { state.activeId = id; save(); } },
    upsert(p0) {
      const p = normalizeProfile(p0);
      if (p.provider === 'custom') { const e = validateBaseUrl(p.baseUrl); if (e) throw new AIError('config', e); }
      const i = state.profiles.findIndex((x) => x.id === p.id);
      if (i >= 0) {
        const old = state.profiles[i];
        if (old.baseUrl !== p.baseUrl) { keys.forget(p.id); p.modelCaps = {}; } // keys and capabilities never follow a profile to another endpoint
        if (old.baseUrl !== p.baseUrl || old.model !== p.model || old.protocol !== p.protocol) p.lastTest = null;
        state.profiles[i] = p;
      } else state.profiles.push(p);
      save(); return p;
    },
    remove(id) {
      if (state.profiles.length <= 1) throw new AIError('config', 'Keep at least one provider profile.');
      keys.forget(id); state.profiles = state.profiles.filter((p) => p.id !== id);
      if (state.activeId === id) state.activeId = state.profiles[0].id;
      save();
    },
    setModel(model, id = state.activeId) { const p = svc.profile(id); if (p && p.model !== model) { p.model = String(model || '').trim(); if (id === 'nebius') ls()?.removeItem(LEGACY_SETTINGS); save(); } },
    modelFor(task, p = svc.active()) {
      if (p.model) return p.model;
      if (p.id === 'nebius') { try { const m = JSON.parse(ls()?.getItem(LEGACY_SETTINGS) || '{}')?.model; if (m) return m; } catch { /* ignore */ } }
      const d = PRESETS[p.provider].defaultModels;
      return d[task] || d.default || '';
    },
    hasKey: (p = svc.active()) => !!keys.get(p.id),
    lastUsage: () => lastUsage,
    reload() { state = loadProfiles(); listeners.forEach((f) => f()); },

    async request(p, path, init = {}, { timeoutMs = 120_000, signal, raw = false } = {}) {
      if (svc.profile(p.id) && svc.profile(p.id).baseUrl !== p.baseUrl) throw new AIError('config', 'The profile’s base URL changed during the request; retry.', { provider: p.label });
      const key = keys.get(p.id);
      if (!key) throw new AIError('auth', `No API key set for ${p.label}.`, { provider: p.label });
      const bad = validateBaseUrl(p.baseUrl);
      if (bad) throw new AIError('config', bad, { provider: p.label });
      const base = new URL(`${p.baseUrl.replace(/\/+$/, '')}/`);
      const url = new URL(path, base);
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new AIError('config', 'Refusing to send the key outside the profile’s base URL.', { provider: p.label });
      const headers = { ...(PRESETS[p.provider]?.headers || {}) };
      for (const x of p.headers || []) { const v = x.secret ? keys.header(p.id, x.name) : x.value; if (v) headers[x.name] = v; }
      Object.assign(headers, { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(new AIError('timeout', 'The request timed out.')), timeoutMs);
      const onAbort = () => ctrl.abort(signal.reason);
      signal?.addEventListener('abort', onAbort);
      const secrets = keys.secrets(p.id);
      const fail = (e) => {
        if (signal?.aborted) { const err = new Error('Request cancelled.'); err.name = 'AbortError'; return err; }
        if (ctrl.signal.aborted) return new AIError('timeout', `${p.label}: the request timed out after ${Math.round(timeoutMs / 1000)} s.`, { provider: p.label });
        return null;
      };
      try {
        let res;
        try {
          res = await doFetch(url.href, { ...init, headers, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: ctrl.signal });
        } catch (e) {
          throw fail(e) || new AIError('network', `${p.label}: network or CORS error — the browser could not reach ${base.host} or the provider does not allow requests from this web page (${redact(e.message, secrets)}).`, { provider: p.label });
        }
        if (!res.ok) {
          let detail = ''; let code = '';
          try { const j = await res.json(); const e = j?.error ?? j?.detail ?? j?.message; detail = typeof e === 'string' ? e : e?.message || JSON.stringify(e ?? ''); code = e?.code || e?.type || ''; } catch { /* ignore */ }
          const [kind, text] = classify(res.status, detail, code);
          throw new AIError(kind, `${p.label}: HTTP ${res.status} — ${text}${detail ? ` (${redact(detail, secrets).slice(0, 240)})` : ''}`, { status: res.status, provider: p.label });
        }
        let body;
        if (raw) { try { body = { bytes: await res.arrayBuffer(), type: res.headers.get('content-type') || '' }; } catch (e) { throw fail(e) || new AIError('network', `${p.label}: the response was interrupted.`, { provider: p.label }); } if (signal?.aborted || ctrl.signal.aborted) throw fail(); return body; }
        try { body = await res.json(); } catch (e) { throw fail(e) || new AIError('invalid_output', `${p.label}: the response was not JSON.`, { provider: p.label }); }
        if (signal?.aborted || ctrl.signal.aborted) throw fail();
        return body;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); }
    },

    async listModels(p = svc.active()) {
      const j = await svc.request(p, 'models', { method: 'GET' }, { timeoutMs: 30_000 });
      const list = (Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : []).filter((m) => m && typeof m.id === 'string');
      const caps = {};
      const out = list.map((m) => {
        const sp = Array.isArray(m.supported_parameters) ? m.supported_parameters : null;
        const structured = sp ? (sp.includes('structured_outputs') ? 'json_schema' : sp.includes('response_format') ? 'json_object' : 'none') : null;
        if (structured) caps[m.id] = structured;
        return { id: m.id, name: m.name || '', structured, context: m.context_length || null };
      }).sort((a, b) => a.id.localeCompare(b.id));
      p.modelCaps = caps; save();
      return out;
    },

    /** Chat Completions / Responses with a structured-output ladder; never applies anything. */
    async complete(p, { model, messages, json = true, schema = null, task = 'generic', temperature = 0.2, maxTokens = 2000, signal, timeoutMs }) {
      if (!model) throw new AIError('config', 'Choose a model first.', { provider: p.label });
      const cap = p.modelCaps?.[model];
      let mode = !json ? 'text' : p.structured !== 'auto' ? p.structured : schema && cap === 'json_schema' ? 'json_schema' : 'json_object';
      if (mode === 'json_schema' && !schema) mode = 'json_object';
      let maxParam = PRESETS[p.provider].maxTokensParam; let temp = temperature;
      for (let attempt = 0; attempt < 5; attempt++) {
        const body = p.protocol === 'responses'
          ? { model, input: messages, max_output_tokens: maxTokens, ...(temp == null ? {} : { temperature: temp }),
            ...(mode === 'json_schema' ? { text: { format: { type: 'json_schema', name: task.replace(/\W/g, '_').slice(0, 60), schema, strict: false } } } : mode === 'json_object' ? { text: { format: { type: 'json_object' } } } : {}) }
          : { model, messages, [maxParam]: maxTokens, ...(temp == null ? {} : { temperature: temp }),
            ...(mode === 'json_schema' ? { response_format: { type: 'json_schema', json_schema: { name: task.replace(/\W/g, '_').slice(0, 60), schema, strict: false } } } : mode === 'json_object' ? { response_format: { type: 'json_object' } } : {}) };
        try {
          const j = await svc.request(p, p.protocol === 'responses' ? 'responses' : 'chat/completions', { method: 'POST', body: JSON.stringify(body) }, { signal, timeoutMs });
          return { ...readReply(j, p.protocol), structured: mode };
        } catch (e) {
          if (!(e instanceof AIError) || e.status !== 400) throw e;
          const m = e.message.toLowerCase();
          if (temp != null && /temperature/.test(m)) { temp = null; continue; }
          if (/max_tokens/.test(m) && maxParam === 'max_tokens' && p.protocol === 'chat') { maxParam = 'max_completion_tokens'; continue; }
          if (/max_completion_tokens/.test(m) && maxParam === 'max_completion_tokens' && p.protocol === 'chat') { maxParam = 'max_tokens'; continue; }
          if (mode === 'json_schema') { mode = 'json_object'; continue; }
          if (mode === 'json_object') { mode = 'text'; continue; } // validated text-to-JSON fallback
          throw e;
        }
      }
      throw new AIError('bad_request', `${p.label}: the request could not be adapted to this model.`, { provider: p.label });
    },

    /** The one call every AI feature uses. → { text, usage, provenance } */
    async generate({ task, messages, json = true, schema = null, temperature, maxTokens, signal, model: m0, profileId }) {
      const p = profileId ? svc.profile(profileId) : svc.active();
      const model = m0 || svc.modelFor(task, p);
      const base = { provider: p.provider, providerLabel: p.label, profileId: p.id, model, task, at: new Date().toISOString() };
      try {
        const r = await svc.complete(p, { model, messages, json, schema, task, temperature, maxTokens, signal });
        lastUsage = r.usage ? { ...r.usage, provider: p.label, model, task } : null;
        listeners.forEach((f) => f());
        return { text: r.text, usage: r.usage, provenance: { ...base, status: 'ok', structured: r.structured } };
      } catch (e) {
        if (e instanceof AIError) e.provenance = { ...base, status: e.kind };
        throw e;
      }
    },

    /** Real minimal requests: model list (if the endpoint has one) and a tiny JSON completion. */
    async testConnection(p = svc.active(), model = svc.modelFor('default', p)) {
      const steps = []; const at = new Date().toISOString(); const t0 = Date.now();
      let ok = true; let structured = null; let kind = null;
      try { const ms = await svc.listModels(p); steps.push(`Model list: ${ms.length} model(s).`); if (model && ms.length && !ms.some((x) => x.id === model)) steps.push(`“${model}” is not in the provider’s model list.`); } catch (e) {
        if (e.kind === 'endpoint') steps.push('No model list on this endpoint (enter the model ID manually).');
        else { ok = false; kind = e.kind; steps.push(e.message); }
      }
      if (ok && model) {
        try {
          const r = await svc.complete(p, { model, task: 'connection_test', maxTokens: 64, temperature: 0, timeoutMs: 45_000,
            messages: [{ role: 'system', content: 'You are a connection test. Reply with JSON only.' }, { role: 'user', content: 'Return exactly this JSON object: {"ok": true}' }] });
          structured = r.structured;
          let parsed = false; try { parsed = parseModelJson(r.text)?.ok === true; } catch { /* ignore */ }
          steps.push(`Completion with ${model}: ${parsed ? 'valid JSON' : r.text ? 'reply received, but not the requested JSON — structured output may be unreliable' : 'empty reply within the 64-token test limit'} (${structured === 'text' ? 'no JSON mode; text parsed and validated' : structured}).`);
          if (r.usage) steps.push(`Usage: ${r.usage.total ?? '?'} tokens${r.usage.cost != null ? `, provider-reported cost ${r.usage.cost}` : ''}.`);
          if (!parsed) kind = 'structured_unreliable';
        } catch (e) { ok = false; kind = e.kind; steps.push(e.message); }
      } else if (ok) steps.push('No model chosen: completion not tested.');
      const text = steps.join(' ');
      p.lastTest = { ok, at, text: text.slice(0, 300), structured, kind }; save();
      return { ok, steps, structured, kind, ms: Date.now() - t0 };
    },
  };
  return svc;
}

function readReply(j, protocol) {
  let text = '';
  if (protocol === 'responses') {
    text = typeof j?.output_text === 'string' ? j.output_text
      : (j?.output || []).flatMap((o) => o?.content || []).filter((c) => c?.type === 'output_text').map((c) => c.text).join('');
  } else {
    const c = j?.choices?.[0]?.message?.content;
    text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x?.text || '').join('') : '';
  }
  const u = j?.usage;
  const usage = u ? { input: u.prompt_tokens ?? u.input_tokens ?? null, output: u.completion_tokens ?? u.output_tokens ?? null, total: u.total_tokens ?? null, cost: typeof u.cost === 'number' ? u.cost : null } : null;
  if (usage && usage.total == null && usage.input != null && usage.output != null) usage.total = usage.input + usage.output;
  return { text, usage };
}

/** Extract the first JSON object from model text (handles ```json fences and <think> blocks). */
export function parseModelJson(text) {
  const src0 = String(text ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(src0);
  const src = fenced ? fenced[1] : src0;
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model response contains no JSON object.');
  return JSON.parse(src.slice(start, end + 1));
}

/** Loose top-level schemas used where a provider supports JSON Schema output. Real validation stays in validate.js / breakdown.js. */
export const SCHEMAS = {
  direction: { type: 'object', properties: {
    summary: { type: 'string' }, note: { type: 'object' },
    rules: { type: 'array', items: { type: 'object', required: ['trigger', 'reaction'], properties: {
      trigger: { type: 'object' }, reaction: { type: 'object', required: ['type'], properties: { type: { type: 'string', enum: REACTION_TYPES } } },
    } } },
    blocking: { type: 'array', items: { type: 'object', required: ['actorId', 'steps'], properties: {
      actorId: { type: 'string' }, steps: { type: 'array', minItems: 1, items: { type: 'object', required: ['type'], properties: { type: { type: 'string', enum: STEP_TYPES } } } },
    } } },
    actions: { type: 'array' }, patches: { type: 'array' }, emotions: { type: 'array' }, cameras: { type: 'array' },
    removeRules: { type: 'array', items: { type: 'string' } }, constraints: { type: 'array' }, notes: { type: 'array', items: { type: 'string' } }, scope: { type: 'string', enum: ['take', 'base'] },
    newTake: { type: 'object', properties: { name: { type: 'string', maxLength: 80 } } },
  } },
  breakdown: { type: 'object', properties: { scene: { type: 'object' }, characters: { type: 'array' }, props: { type: 'array' }, setElements: { type: 'array' }, actions: { type: 'array' }, dialogue: { type: 'array' }, findings: { type: 'array' } } },
};

export const aiService = makeService();
