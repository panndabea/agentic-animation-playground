// Whisper Local engine: records a short utterance, decodes it to 16 kHz PCM and
// transcribes it in a module worker. Prefers WebGPU, falls back to WASM.
import { MicRecorder, decodeTo16k } from './recorder.js';
import { VoiceError, whisperError } from './errors.js';
import { WHISPER_MODELS, whisperLanguage } from './prefs.js';

export const MODEL_CACHE = 'transformers-cache';

export class WhisperEngine {
  constructor({ onStatus = () => {}, onProgress = () => {} } = {}) {
    this.id = 'whisper-local'; this.name = 'Whisper Local';
    Object.assign(this, { onStatus, onProgress });
    this.worker = null; this.seq = 0; this.pending = new Map(); this.backend = null; this.modelKey = null;
    this.recorder = null; this.language = 'de-DE'; this.model = 'tiny';
  }

  async isSupported() { return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof MediaRecorder !== 'undefined'; }

  ensureWorker() {
    if (this.worker) return this.worker;
    const url = globalThis.__voiceWhisperWorkerUrl || new URL('./whisper-worker.js', import.meta.url);
    this.worker = new Worker(url, { type: 'module' });
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'progress') return this.onProgress(data);
      const p = this.pending.get(data.id);
      if (!p) return;
      this.pending.delete(data.id);
      if (data.type === 'error') p.reject(Object.assign(new Error(data.message), { name: data.name })); else p.resolve(data);
    };
    this.worker.onerror = (e) => { for (const p of this.pending.values()) p.reject(new Error(e.message || 'Whisper worker crashed')); this.pending.clear(); this.worker = null; this.modelKey = null; };
    return this.worker;
  }

  call(msg, transfer = []) {
    const w = this.ensureWorker(); const id = ++this.seq;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); w.postMessage({ ...msg, id }, transfer); });
  }

  async webgpuAvailable() { try { return !!(await this.call({ type: 'probe' })).webgpu; } catch { return false; } }

  /** Loads (or reuses) the model. `device`: auto | webgpu | wasm. */
  async prepare(language, { model = 'tiny', device = 'auto' } = {}) {
    this.language = language; this.model = model;
    const modelId = WHISPER_MODELS[model]?.id;
    if (!modelId) throw new VoiceError('load', `Unknown Whisper model “${model}”.`);
    let target = device;
    if (device !== 'wasm') {
      const gpu = await this.webgpuAvailable();
      if (!gpu && device === 'webgpu') throw whisperError(new Error('WebGPU adapter unavailable'));
      target = gpu ? 'webgpu' : 'wasm';
    }
    if (this.modelKey === `${modelId}|${target}`) return { backend: target, reused: true };
    this.onStatus('loading', `Loading ${modelId} (${target === 'webgpu' ? 'WebGPU' : 'WASM'})…`);
    try {
      await this.call({ type: 'load', modelId, device: target });
    } catch (e) {
      if (target === 'webgpu' && device === 'auto' && !/memory/i.test(e.message)) {
        this.onStatus('loading', 'WebGPU failed; loading the WASM build instead…');
        try { await this.call({ type: 'load', modelId, device: 'wasm' }); target = 'wasm'; } catch (e2) { throw whisperError(e2); }
      } else throw whisperError(e);
    }
    this.backend = target; this.modelKey = `${modelId}|${target}`;
    return { backend: target, reused: false };
  }

  async start({ stream = null, maxSeconds = 30, onTick, onLimit, onInterrupted } = {}) {
    this.recorder = new MicRecorder({ maxSeconds, onTick, onLimit, onInterrupted });
    await this.recorder.start(stream);
  }

  /** Stops recording and returns the take ({ blob, durationMs }) without transcribing. */
  async stopRecording() { const take = await this.recorder?.stop(); this.recorder = null; return take; }

  async transcribe(take) {
    let audio;
    try { audio = await decodeTo16k(take.blob); } catch (e) { throw new VoiceError('decode', `The recording could not be decoded: ${e.message}`); }
    if (!audio.length) throw new VoiceError('no-speech', 'The recording is empty.');
    let res;
    try { res = await this.call({ type: 'transcribe', audio, language: whisperLanguage(this.language) }, [audio.buffer]); } catch (e) { throw whisperError(e, 'transcribe'); }
    return { engine: this.id, language: this.language, text: res.text, isFinal: true,
      meta: { modelId: WHISPER_MODELS[this.model].id, backend: this.backend, recordingMs: Math.round(take.durationMs), transcriptionMs: Math.round(res.ms) } };
  }

  async stop() { const take = await this.stopRecording(); return take ? this.transcribe(take) : null; }

  async cancel() { this.recorder?.cancel(); this.recorder = null; }

  async dispose() { await this.cancel(); this.worker?.terminate(); this.worker = null; this.modelKey = null; }
}

/** Cached model files for `modelId` in the Cache API: { files, bytes } (bytes only when the host sent a length). */
export async function cacheStatus(modelId) {
  if (typeof caches === 'undefined') return { files: 0, bytes: 0, supported: false };
  if (!(await caches.has(MODEL_CACHE))) return { files: 0, bytes: 0, supported: true };
  const c = await caches.open(MODEL_CACHE);
  const keys = (await c.keys()).filter((r) => r.url.includes(`/${modelId}/`));
  let bytes = 0;
  for (const k of keys) { const r = await c.match(k); bytes += Number(r?.headers.get('content-length')) || 0; }
  return { files: keys.length, bytes, supported: true };
}

export async function clearModelCache() { return typeof caches !== 'undefined' && caches.delete(MODEL_CACHE); }
