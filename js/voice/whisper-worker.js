// Whisper Local inference worker (Transformers.js). Runs off the render thread;
// model files come from huggingface.co once and are kept in the Cache API.
// Audio arrives as PCM from the page and never leaves this worker.
import { pipeline, env } from '../../vendor/transformers/transformers.min.js';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('../../vendor/transformers/', import.meta.url).href;
if (!self.crossOriginIsolated) env.backends.onnx.wasm.numThreads = 1;

let asr = null; let loadedKey = null;
const DTYPES = { webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' } };

async function load({ modelId, device }) {
  const key = `${modelId}|${device}`;
  if (asr && loadedKey === key) return;
  if (asr) { await asr.dispose?.(); asr = null; loadedKey = null; }
  asr = await pipeline('automatic-speech-recognition', modelId, {
    device, dtype: DTYPES[device],
    progress_callback: (p) => postMessage({ type: 'progress', status: p.status, file: p.file, progress: p.progress, loaded: p.loaded, total: p.total }),
  });
  loadedKey = key;
}

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'probe') {
      let webgpu = false;
      try { webgpu = !!(self.navigator?.gpu && await self.navigator.gpu.requestAdapter()); } catch { webgpu = false; }
      postMessage({ type: 'probe', id, webgpu });
    } else if (type === 'load') {
      await load(data);
      postMessage({ type: 'ready', id });
    } else if (type === 'transcribe') {
      const t0 = performance.now();
      const out = await asr(data.audio, { language: data.language, task: 'transcribe', chunk_length_s: 30 });
      postMessage({ type: 'result', id, text: String(out?.text || '').trim(), ms: performance.now() - t0 });
    }
  } catch (e) {
    postMessage({ type: 'error', id, name: e?.name, message: String(e?.message || e) });
  }
};
