// Voice Director preferences (lightweight, localStorage) and model/language tables.
// Audio and model binaries are never stored here.
const KEY = 'aap.voice.v1';

export const ENGINES = [['whisper-local', 'Whisper Local'], ['native-local', 'Browser Native Local']];
export const LANGUAGES = [['de-DE', 'German'], ['en-US', 'English']];
export const WHISPER_MODELS = {
  tiny: { id: 'onnx-community/whisper-tiny', label: 'Tiny Multilingual (≈40 MB download)' },
  base: { id: 'onnx-community/whisper-base', label: 'Base Multilingual (≈80 MB download)' },
};
export const DEVICES = [['auto', 'Automatic'], ['webgpu', 'WebGPU'], ['wasm', 'WASM / CPU']];
export const VOICE_DEFAULTS = { engine: 'whisper-local', language: 'de-DE', model: 'tiny', device: 'auto', maxSeconds: 30 };

/** Whisper language name for a BCP-47 locale; only multilingual models are offered, so both work. */
export const whisperLanguage = (locale) => (String(locale).toLowerCase().startsWith('de') ? 'german' : 'english');

function clean(p) {
  const out = { ...VOICE_DEFAULTS };
  if (ENGINES.some(([id]) => id === p?.engine)) out.engine = p.engine;
  if (LANGUAGES.some(([id]) => id === p?.language)) out.language = p.language;
  if (WHISPER_MODELS[p?.model]) out.model = p.model;
  if (DEVICES.some(([id]) => id === p?.device)) out.device = p.device;
  const s = Number(p?.maxSeconds);
  if (Number.isFinite(s)) out.maxSeconds = Math.min(120, Math.max(5, Math.round(s)));
  return out;
}

export const voicePrefs = {
  get() {
    try { return clean(JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}')); } catch { return { ...VOICE_DEFAULTS }; }
  },
  set(patch) {
    const next = clean({ ...this.get(), ...patch });
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked: keep defaults */ }
    return next;
  },
};
