// Minimal client for the Nebius Token Factory OpenAI-compatible API.
// The key is only ever sent as a Bearer header to NEBIUS_BASE_URL.

export const NEBIUS_BASE_URL = 'https://api.tokenfactory.nebius.com/v1/';
const KEY_NAME = 'aap.nebius.key';
const SETTINGS_NAME = 'aap.nebius.settings';

export const keyStore = {
  get() {
    return sessionStorage.getItem(KEY_NAME) || localStorage.getItem(KEY_NAME) || '';
  },
  persistent() {
    return !!localStorage.getItem(KEY_NAME);
  },
  set(key, persistent) {
    this.forget();
    if (!key) return;
    (persistent ? localStorage : sessionStorage).setItem(KEY_NAME, key);
  },
  forget() {
    sessionStorage.removeItem(KEY_NAME);
    localStorage.removeItem(KEY_NAME);
  },
};

export const settingsStore = {
  get() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_NAME)) || {}; } catch { return {}; }
  },
  set(s) { localStorage.setItem(SETTINGS_NAME, JSON.stringify({ model: s.model || '' })); },
};

export class NebiusError extends Error {
  constructor(message, status) { super(message); this.name = 'NebiusError'; this.status = status; }
}

async function request(path, key, init = {}) {
  if (!key) throw new NebiusError('No API key set.', 0);
  const url = new URL(path, NEBIUS_BASE_URL);
  if (url.origin !== new URL(NEBIUS_BASE_URL).origin) throw new NebiusError('Refusing to send the key to another origin.', 0);
  let res;
  try {
    res = await fetch(url, {
      ...init,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    });
  } catch (e) {
    throw new NebiusError(`Network or CORS error: ${e.message}`, 0);
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j?.detail || j?.error?.message || ''; } catch { /* ignore */ }
    if (typeof detail !== 'string') detail = JSON.stringify(detail);
    throw new NebiusError(`HTTP ${res.status}${detail ? `: ${redact(detail, key).slice(0, 300)}` : ''}`, res.status);
  }
  return res.json();
}

function redact(text, key) {
  return key ? text.split(key).join('[key]') : text;
}

export async function listModels(key) {
  const j = await request('models', key);
  return (j.data || []).map((m) => m.id).filter(Boolean).sort();
}

export async function chat(key, { model, messages, json = true, temperature = 0.2, signal }) {
  const body = { model, messages, temperature, max_tokens: 2000 };
  if (json) body.response_format = { type: 'json_object' };
  try {
    const j = await request('chat/completions', key, { method: 'POST', body: JSON.stringify(body), signal });
    return j.choices?.[0]?.message?.content ?? '';
  } catch (e) {
    // Some models reject response_format; retry once without it.
    if (json && e.status === 400) return chat(key, { model, messages, json: false, temperature, signal });
    throw e;
  }
}

/** Extract the first JSON object from model text (handles ```json fences). */
export function parseModelJson(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const src = fenced ? fenced[1] : text;
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model response contains no JSON object.');
  return JSON.parse(src.slice(start, end + 1));
}
