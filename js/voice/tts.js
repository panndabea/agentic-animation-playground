// Generated Voice (v10.2): text-to-speech providers kept separate from the LLM provider profiles,
// a browser-side clip cache (IndexedDB) and WAV encoding. Keys follow the v10.1 rules (memory by
// default, opt-in persistence, never exported) through the shared key store.
import { aiService, keys, AIError, validateBaseUrl } from '../core/ai.js';
import { audioKey, textHash } from '../core/voice.js';

const SETTINGS_KEY = 'aap.tts.settings';
export const OPENAI_TTS_KEY_ID = 'tts-openai';
const PIPER_HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';

/** Piper voices offered (licences checked on the model cards; models download on first use). */
export const PIPER_MODELS = {
  'en_US-libritts_r-medium': { label: 'English (US) · LibriTTS-R · 904 speakers', lang: 'en-US', path: 'en/en_US/libritts_r/medium/', sizeMB: 78, license: 'CC BY 4.0 (LibriTTS-R)', speakers: 904 },
  'de_DE-thorsten-medium': { label: 'Deutsch · Thorsten', lang: 'de-DE', path: 'de/de_DE/thorsten/medium/', sizeMB: 63, license: 'CC0 (Thorsten-Voice)', speakers: 1 },
};
/** Voices documented for OpenAI's speech endpoint (not live-verified here). */
export const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];
export const TTS_PROVIDERS = { piper: 'Local voice (Piper, in this browser)', openai: 'OpenAI Speech' };

export const DEFAULT_TTS = { provider: 'piper', piper: { model: 'en_US-libritts_r-medium' }, openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini-tts', format: 'mp3' } };
export function loadTtsSettings() {
  try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; return { ...DEFAULT_TTS, ...s, piper: { ...DEFAULT_TTS.piper, ...s.piper }, openai: { ...DEFAULT_TTS.openai, ...s.openai } }; } catch { return structuredClone(DEFAULT_TTS); }
}
export function saveTtsSettings(s) {
  const err = validateBaseUrl(s.openai.baseUrl); if (err) throw new Error(err);
  if (loadTtsSettings().openai.baseUrl !== s.openai.baseUrl) keys.forget(OPENAI_TTS_KEY_ID); // a key never follows the endpoint
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ provider: s.provider, piper: s.piper, openai: { baseUrl: s.openai.baseUrl, model: s.openai.model, format: s.openai.format } }));
}

/** Resolve a line's synthesis request from the actor's generated-voice assignment. */
export function synthRequest(line, assignment = {}, settings = loadTtsSettings(), delivery = {}) {
  const g = assignment.generated || {};
  const provider = settings.provider; // one Generated Voice provider at a time; actors keep a voice per provider
  const rate = Number(delivery.rate ?? g.rate ?? 1) || 1;
  if (provider === 'openai') {
    return { provider, model: settings.openai.model, voice: g.voice || 'alloy', lang: g.lang || 'en', instructions: [g.instructions, delivery.instructions].filter(Boolean).join(' '), speed: rate, format: settings.openai.format, text: line.text };
  }
  const model = g.model || settings.piper.model;
  return { provider: 'piper', model, voice: String(g.speaker ?? 0), lang: PIPER_MODELS[model]?.lang || 'en-US', instructions: '', speed: rate, format: 'wav', text: line.text };
}
export const requestKey = (req) => audioKey(req);

// ------------------------------------------------------------------ Piper worker
let worker = null; let seq = 0; const pending = new Map();
function piper() {
  if (!worker) {
    worker = new Worker(globalThis.__piperWorkerUrl || new URL('./piper-worker.js', import.meta.url));
    worker.onmessage = ({ data }) => { const p = pending.get(data.id); if (!p) return; if (data.type === 'progress') { p.onProgress?.(data.loaded, data.total); return; } pending.delete(data.id); data.type === 'error' ? p.reject(new AIError('provider', `Local voice: ${data.message}`)) : p.resolve(data); };
  }
  return worker;
}
function call(msg, onProgress) { const id = ++seq; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, onProgress }); piper().postMessage({ ...msg, id }); }); }
export async function loadPiper(model, onProgress) {
  const m = PIPER_MODELS[model]; if (!m) throw new AIError('config', `Unknown local voice model ${model}.`);
  const base = globalThis.__piperModelBase || PIPER_HF + m.path;
  return call({ type: 'load', voiceId: model, modelUrl: `${base}${model}.onnx`, configUrl: `${base}${model}.onnx.json` }, onProgress);
}

/** Synthesize → { bytes, mime }. Throws AIError on provider failures; never touches the scene. */
export async function synthesize(req, { signal, onProgress } = {}) {
  if (signal?.aborted) throw abortErr();
  if (req.provider === 'openai') {
    const s = loadTtsSettings();
    const p = { id: OPENAI_TTS_KEY_ID, provider: 'openai', label: 'OpenAI Speech', baseUrl: s.openai.baseUrl, headers: [] };
    const body = { model: req.model, voice: req.voice, input: req.text, response_format: req.format, ...(req.speed !== 1 ? { speed: req.speed } : {}), ...(req.instructions ? { instructions: req.instructions } : {}) };
    const r = await aiService.request(p, 'audio/speech', { method: 'POST', body: JSON.stringify(body) }, { raw: true, signal, timeoutMs: 90_000 });
    if (!r.bytes?.byteLength || /json|text/.test(r.type)) throw new AIError('invalid_output', 'OpenAI Speech: the response was not audio.');
    return { bytes: r.bytes, mime: r.type || `audio/${req.format}` };
  }
  await loadPiper(req.model, onProgress);
  if (signal?.aborted) throw abortErr();
  const a = await call({ type: 'synth', text: req.text, speaker: Number(req.voice) || 0, rate: req.speed });
  if (signal?.aborted) throw abortErr();
  return { bytes: wav(a.pcm, a.sampleRate), mime: 'audio/wav' };
}
const abortErr = () => Object.assign(new Error('Generation cancelled.'), { name: 'AbortError' });

export function wav(pcm, sampleRate) {
  const buf = new ArrayBuffer(44 + pcm.length * 2); const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return buf;
}

// ------------------------------------------------------------------ clip cache (IndexedDB)
export const clipStore = (() => {
  let db = null;
  const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('aap-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'key' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('clips', mode); const q = fn(t.objectStore('clips')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return {
    get: (key) => tx('readonly', (s) => s.get(key)),
    put: (clip) => tx('readwrite', (s) => s.put(clip)),
    delete: (key) => tx('readwrite', (s) => s.delete(key)),
    /** Metadata only (no audio bytes) for all clips. */
    async list() { const all = await tx('readonly', (s) => s.getAll()); return (all || []).map(({ bytes, ...m }) => m); },
  };
})();

export function clipRecord(req, line, { bytes, mime }, duration, alignment, takeId) {
  return { key: requestKey(req), lineId: line.id, takeId: takeId || null, textHash: textHash(line.text), provider: req.provider, model: req.model, voice: req.voice, lang: req.lang, speed: req.speed, instructions: req.instructions, mime, bytes, duration, alignment, createdAt: new Date().toISOString(), approved: false };
}
export { keys };
