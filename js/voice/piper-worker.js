// Local neural speech synthesis (Piper VITS voices) in a classic worker. ONNX Runtime Web (MIT) is
// vendored; the espeak-ng phonemizer (GPL-3.0, piper-wasm build) is loaded at runtime from jsDelivr and
// the voice models from Hugging Face (rhasspy/piper-voices). Models are kept in the Cache API.
const PHONEMIZE_BASE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/';
const CACHE = 'aap-piper-v1';
let ready = null; let session = null; let config = null; let loadedId = null;

function boot() {
  if (!ready) ready = (async () => {
    importScripts(new URL('../../vendor/piper/ort.wasm.min.js', self.location).href, `${PHONEMIZE_BASE}piper_phonemize.js`);
    self.ort.env.wasm.numThreads = 1;
    self.ort.env.wasm.wasmPaths = new URL('../../vendor/piper/', self.location).href;
  })();
  return ready;
}

async function fetchCached(url, onProgress) {
  const cache = await caches.open(CACHE).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader(); const parts = []; let loaded = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); loaded += value.length; onProgress?.(loaded, total); }
  const buf = await new Blob(parts).arrayBuffer();
  await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  return buf;
}

function phonemize(text) {
  return new Promise((resolve, reject) => {
    let out = null;
    self.createPiperPhonemize({
      print: (d) => { try { out = JSON.parse(d).phoneme_ids; resolve(out); } catch (e) { reject(e); } },
      printErr: (m) => { if (!out) reject(new Error(m)); },
      locateFile: (u) => PHONEMIZE_BASE + u.split('/').pop(),
    }).then((m) => m.callMain(['-l', config.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']), reject);
  });
}

const chunks = (t) => (t.match(/[^.!?…]+[.!?…]*["”’»]*\s*/g) || [t]).map((s) => s.trim()).filter(Boolean);

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'load') {
      await boot();
      if (loadedId !== data.voiceId) {
        config = JSON.parse(new TextDecoder().decode(await fetchCached(data.configUrl)));
        const model = await fetchCached(data.modelUrl, (loaded, total) => postMessage({ type: 'progress', id, loaded, total }));
        session = await self.ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
        loadedId = data.voiceId;
      }
      postMessage({ type: 'ready', id, sampleRate: config.audio.sample_rate, speakers: Object.keys(config.speaker_id_map || {}).length || 1 });
    } else if (type === 'synth') {
      const inf = config.inference || {};
      const pcms = []; const pauses = Math.round(config.audio.sample_rate * 0.18);
      for (const c of chunks(data.text)) {
        const ids = await phonemize(c);
        const feeds = {
          input: new self.ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
          input_lengths: new self.ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)])),
          scales: new self.ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / (data.rate || 1), inf.noise_w ?? 0.8])),
        };
        if (Object.keys(config.speaker_id_map || {}).length) feeds.sid = new self.ort.Tensor('int64', BigInt64Array.from([BigInt(data.speaker || 0)]));
        const { output } = await session.run(feeds);
        pcms.push(output.data, new Float32Array(pauses));
      }
      pcms.pop();
      const pcm = new Float32Array(pcms.reduce((n, p) => n + p.length, 0)); let o = 0;
      for (const p of pcms) { pcm.set(p, o); o += p.length; }
      postMessage({ type: 'audio', id, pcm, sampleRate: config.audio.sample_rate }, [pcm.buffer]);
    }
  } catch (e) { postMessage({ type: 'error', id, message: String(e?.message || e) }); }
};
