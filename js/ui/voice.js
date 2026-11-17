// Voice Director: microphone input for the existing Director text box.
// Speech → editable transcript only. Nothing is applied until the director
// presses “Apply direction” / “Ask”, which goes through the normal validated flow.
import { h, options } from './dom.js';
import { ENGINES, LANGUAGES, WHISPER_MODELS, DEVICES, voicePrefs } from '../voice/prefs.js';
import { WhisperEngine, cacheStatus, clearModelCache } from '../voice/whisper.js';
import { NativeEngine, nativeSupport, packStatus, installPack, PACK_LABELS } from '../voice/native.js';
import { openMic, releaseMic } from '../voice/recorder.js';

const engineName = (id) => ENGINES.find(([k]) => k === id)?.[1] || id;

export function initVoice(app, { getText, setText }) {
  let prefs = voicePrefs.get();
  let rec = null; // { engines: ['whisper-local', …], shared }
  let phase = 'idle'; // idle | loading | recording | processing
  let takeUrl = null;
  const results = {}; // engine id → { text, language, takeId, meta }
  let takeSeq = 0;
  const whisper = new WhisperEngine({
    onStatus: (_s, msg) => status(msg),
    onProgress: (p) => {
      if (p.status === 'progress' && p.file) status(`Downloading ${p.file.split('/').pop()} — ${Math.round(p.progress || 0)}%${p.total ? ` of ${(p.total / 1e6).toFixed(1)} MB` : ''}`);
      else if (p.status === 'ready') status('Whisper model initialised.');
    },
  });
  const native = new NativeEngine();

  const engineSel = h('select', { id: 'voice-engine', 'aria-label': 'Speech engine', onchange: (e) => { prefs = voicePrefs.set({ engine: e.target.value }); refresh(); } }, options(ENGINES, prefs.engine));
  const langSel = h('select', { id: 'voice-lang', 'aria-label': 'Speech language', onchange: (e) => { prefs = voicePrefs.set({ language: e.target.value }); refresh(); } }, options(LANGUAGES, prefs.language));
  const mic = h('button', { id: 'voice-mic', type: 'button', class: 'accent', onclick: () => (rec ? stop() : start([prefs.engine])) }, '🎙 Record');
  const cancelBtn = h('button', { id: 'voice-cancel', type: 'button', disabled: true, onclick: cancel }, 'Cancel');
  const clearBtn = h('button', { id: 'voice-clear', type: 'button', class: 'ghost', onclick: () => { setText(''); interim(''); status('Transcript cleared.'); } }, 'Clear');
  const time = h('span', { id: 'voice-time', class: 'mono muted' }, '');
  const statusEl = h('div', { id: 'voice-status', class: 'note', 'aria-live': 'polite' }, '');
  const interimEl = h('div', { id: 'voice-interim', class: 'voice-interim', 'aria-live': 'polite' });
  const audio = h('audio', { id: 'voice-audio', controls: true, hidden: true });
  const retry = h('button', { id: 'voice-retranscribe', type: 'button', class: 'ghost', hidden: true, onclick: retranscribe }, 'Transcribe again');

  const modelSel = h('select', { id: 'voice-model', onchange: (e) => { prefs = voicePrefs.set({ model: e.target.value }); refreshSettings(); } },
    options(Object.entries(WHISPER_MODELS).map(([k, m]) => [k, m.label]), prefs.model));
  const deviceSel = h('select', { id: 'voice-device', onchange: (e) => { prefs = voicePrefs.set({ device: e.target.value }); } }, options(DEVICES, prefs.device));
  const maxIn = h('input', { id: 'voice-max', type: 'number', min: 5, max: 120, step: 5, value: prefs.maxSeconds, onchange: (e) => { prefs = voicePrefs.set({ maxSeconds: e.target.value }); e.target.value = prefs.maxSeconds; } });
  const cacheEl = h('span', { id: 'voice-cache', class: 'muted' }, '…');
  const packEl = h('span', { id: 'voice-pack', class: 'muted' }, '…');
  const installBtn = h('button', { id: 'voice-install', type: 'button', hidden: true, onclick: install }, 'Install language pack');
  const compareList = h('div', { id: 'voice-compare-list' });

  const el = h('div', { id: 'voice', class: 'voice' },
    h('div', { class: 'btn-row voice-row' }, engineSel, langSel, mic, cancelBtn, clearBtn, time),
    statusEl, interimEl, h('div', { class: 'btn-row' }, audio, retry),
    h('details', { id: 'voice-settings' }, h('summary', {}, 'Voice settings & privacy'),
      h('div', { class: 'form' },
        h('label', { for: 'voice-model' }, 'Whisper model'), modelSel,
        h('label', { for: 'voice-device' }, 'Processing device'), deviceSel,
        h('label', { for: 'voice-max' }, 'Max recording (s)'), maxIn,
        h('span', {}, 'Model cache'), h('div', {}, cacheEl, ' ', h('button', { id: 'voice-clear-cache', type: 'button', class: 'ghost', onclick: async () => { await clearModelCache(); whisper.dispose(); status('Downloaded Whisper models removed from the browser cache.'); refreshSettings(); } }, 'Clear model cache')),
        h('span', {}, 'Native language pack'), h('div', {}, packEl, ' ', installBtn)),
      h('ul', { class: 'note voice-privacy' },
        h('li', {}, 'Speech is recognised in this browser. Audio is never sent to Nebius or any speech service, never stored and never exported; the microphone is released when a recording stops or is cancelled.'),
        h('li', {}, 'Whisper Local downloads its model once from huggingface.co (onnx-community) and keeps it in the browser cache, which the browser may evict. Downloading a model does not upload audio.'),
        h('li', {}, 'Browser Native Local runs only with on-device recognition (processLocally). If the browser cannot guarantee that, the engine is disabled — there is no cloud fallback.'),
        h('li', {}, 'Only text you confirm with “Apply direction” or “Ask” is sent to Nebius.'))),
    h('details', { id: 'voice-compare' }, h('summary', {}, 'Compare engines'),
      h('p', { class: 'note' }, '“Record with both” feeds one live microphone take to Whisper and the native recogniser at the same time. Otherwise the last result of each engine is shown and marked as separate recordings. No quality score is computed without a reference transcript.'),
      h('div', { class: 'btn-row' }, h('button', { id: 'voice-compare-both', type: 'button', onclick: () => start(['whisper-local', 'native-local']) }, 'Record with both')),
      compareList));

  function status(msg, cls = '') { statusEl.textContent = msg; statusEl.className = `note ${cls}`; }
  function interim(text) { interimEl.textContent = text ? `… ${text}` : ''; }
  function setPhase(p) {
    phase = p;
    const recording = p === 'recording';
    mic.textContent = recording ? '■ Stop' : '🎙 Record';
    mic.disabled = p === 'loading' || p === 'processing';
    mic.setAttribute('aria-pressed', String(recording));
    cancelBtn.disabled = p === 'idle';
    engineSel.disabled = langSel.disabled = p !== 'idle';
    el.classList.toggle('recording', recording);
    if (!recording) time.textContent = '';
    refreshCompare();
  }

  async function refresh() {
    engineSel.value = prefs.engine; langSel.value = prefs.language;
    engineSel.title = phase !== 'idle' ? 'Stop or cancel the recording before switching' : '';
    if (prefs.engine === 'native-local') {
      const { SR, reason } = nativeSupport();
      const st = await packStatus(SR, prefs.language);
      if (st !== 'available' && phase === 'idle') { mic.disabled = true; status(SR ? `Browser Native Local: language pack ${PACK_LABELS[st].toLowerCase()} for ${prefs.language}.${st === 'downloadable' ? ' Install it in Voice settings.' : ''}` : reason, 'warn'); }
      else if (phase === 'idle') { mic.disabled = false; status(`Browser Native Local ready (${prefs.language}, on-device).`); }
    } else if (phase === 'idle') { mic.disabled = false; status(`Whisper Local · ${WHISPER_MODELS[prefs.model].label.split(' (')[0]} · ${prefs.language}`); }
    refreshSettings();
  }

  async function refreshSettings() {
    try {
      const c = await cacheStatus(WHISPER_MODELS[prefs.model].id);
      cacheEl.textContent = !c.supported ? 'Cache API unavailable — the model is downloaded each session.' : c.files ? `${c.files} file(s) cached${c.bytes ? `, ${(c.bytes / 1e6).toFixed(1)} MB` : ''}` : 'not downloaded yet';
    } catch { cacheEl.textContent = 'unknown (storage blocked)'; }
    // Language packs are only queried on demand: some Chromium builds (e.g. headless) crash on available().
    if (prefs.engine !== 'native-local' && !el.querySelector('#voice-settings')?.open) { packEl.textContent = 'open to check'; installBtn.hidden = true; return; }
    const { SR, reason } = nativeSupport();
    const st = await packStatus(SR, prefs.language);
    packEl.textContent = SR ? `${prefs.language}: ${PACK_LABELS[st]}` : reason;
    installBtn.hidden = st !== 'downloadable';
  }

  async function install() {
    const { SR } = nativeSupport();
    installBtn.disabled = true; packEl.textContent = `${prefs.language}: ${PACK_LABELS.downloading}`;
    try { const st = await installPack(SR, prefs.language); status(`Language pack ${prefs.language}: ${PACK_LABELS[st]}.`, st === 'available' ? 'ok' : 'warn'); } catch (e) { status(e.message, 'err'); }
    installBtn.disabled = false; refresh();
  }

  let gen = 0; // bumped by cancel(): a start still loading must not open the microphone afterwards
  async function start(ids) {
    if (phase !== 'idle') return;
    const both = ids.length > 1;
    const my = ++gen;
    try {
      setPhase('loading');
      if (ids.includes('native-local')) await native.prepare(prefs.language);
      if (my !== gen) return;
      if (ids.includes('whisper-local')) {
        const r = await whisper.prepare(prefs.language, { model: prefs.model, device: prefs.device });
        if (my !== gen) return;
        if (!r.reused) status(`Whisper ready on ${r.backend === 'webgpu' ? 'WebGPU' : 'WASM / CPU'}.`, 'ok');
      }
      const stream = await openMic(ids.includes('native-local') ? true : undefined);
      if (my !== gen) { releaseMic(stream); return; }
      rec = { engines: ids, takeId: ++takeSeq };
      const tick = (s) => { time.textContent = `${s.toFixed(1)} s / ${prefs.maxSeconds} s`; };
      if (ids.includes('whisper-local')) {
        await whisper.start({ stream: both ? stream.clone() : stream, maxSeconds: prefs.maxSeconds, onTick: tick, onLimit: () => stop(), onInterrupted: () => { status('Recording interrupted: the microphone was disconnected.', 'err'); stop(); } });
      }
      if (ids.includes('native-local')) {
        await native.start({ stream, onInterim: interim, onEnd: () => { if (rec) stop(); } });
        if (!ids.includes('whisper-local')) startTimer(tick);
      }
      if (my !== gen) { await whisper.cancel(); await native.cancel(); return; }
      setPhase('recording');
      status(`Recording${both ? ' with both engines (same take)' : ` · ${engineName(ids[0])}`}… press Stop when done.`);
    } catch (e) {
      if (my !== gen) return;
      await cancel(true);
      status(e.message, 'err');
    }
  }

  let timer = null;
  function startTimer(tick) {
    const t0 = performance.now();
    timer = setInterval(() => { const s = (performance.now() - t0) / 1000; tick(s); if (s >= prefs.maxSeconds) stop(); }, 200);
  }

  async function stop() {
    if (!rec || phase !== 'recording') return;
    const { engines, takeId } = rec; rec = null;
    clearInterval(timer); timer = null;
    if (!engines.includes('whisper-local')) showTake(null); // the native recogniser keeps no audio to replay
    setPhase('processing'); status('Processing…'); interim('');
    const jobs = engines.map(async (id) => {
      if (id === 'native-local') return native.stop();
      const take = await whisper.stopRecording();
      showTake(take);
      status('Transcribing with Whisper…');
      return whisper.transcribe(take);
    });
    const out = await Promise.allSettled(jobs);
    const errs = [];
    out.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value) results[engines[i]] = { ...r.value, takeId };
      else if (r.status === 'rejected') errs.push(`${engineName(engines[i])}: ${r.reason.message}`);
    });
    setPhase('idle');
    const primary = results[engines.includes(prefs.engine) ? prefs.engine : engines[0]];
    if (primary?.takeId === takeId && primary.text) {
      setText(primary.text);
      status(`Transcript from ${engineName(primary.engine)} (${primary.language}${primary.meta ? `, ${primary.meta.backend}, ${(primary.meta.transcriptionMs / 1000).toFixed(1)} s` : ''}). Review or edit it, then press “Apply direction” — nothing has been applied.${errs.length ? ` ${errs.join(' ')}` : ''}`, errs.length ? 'warn' : 'ok');
    } else status(errs.join(' ') || 'No speech recognised.', 'err');
    refreshSettings();
  }

  async function cancel(silent = false) {
    gen++;
    clearInterval(timer); timer = null;
    await whisper.cancel(); await native.cancel();
    rec = null; interim(''); setPhase('idle');
    await refresh();
    if (silent !== true) status('Recording cancelled; the microphone was released.');
  }

  let lastTake = null;
  function showTake(take) {
    lastTake = take;
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    takeUrl = take ? URL.createObjectURL(take.blob) : null;
    audio.hidden = retry.hidden = !takeUrl;
    if (takeUrl) audio.src = takeUrl;
  }

  async function retranscribe() {
    if (!lastTake || phase !== 'idle') return;
    setPhase('processing'); status('Transcribing again…');
    try {
      await whisper.prepare(prefs.language, { model: prefs.model, device: prefs.device });
      const r = await whisper.transcribe(lastTake);
      results['whisper-local'] = { ...r, takeId: ++takeSeq };
      setText(r.text); status(`Transcript from Whisper Local (${r.language}). Nothing has been applied.`, 'ok');
    } catch (e) { status(e.message, 'err'); }
    setPhase('idle');
  }

  function refreshCompare() {
    const w = results['whisper-local']; const n = results['native-local'];
    if (!w && !n) { compareList.replaceChildren(h('p', { class: 'note' }, 'No transcripts yet.')); return; }
    const same = w && n && w.takeId === n.takeId;
    compareList.replaceChildren(
      h('p', { class: 'note', id: 'voice-compare-take' }, w && n ? (same ? 'Same live take for both engines.' : 'Separate recordings — the transcripts are not of the same audio.') : 'Only one engine has a transcript.'),
      h('ul', { class: 'voice-compare' }, [w, n].filter(Boolean).map((r) => h('li', { dataset: { engine: r.engine } },
        h('strong', {}, engineName(r.engine)), ` · ${r.language}${r.meta ? ` · ${r.meta.backend} · ${(r.meta.transcriptionMs / 1000).toFixed(1)} s` : ''} · ${r.text.length} chars`,
        h('div', { class: 'mono' }, r.text),
        h('button', { type: 'button', class: 'ghost', disabled: phase !== 'idle', onclick: () => { setText(r.text); status(`Using the ${engineName(r.engine)} transcript. Nothing has been applied.`); } }, 'Use this')))),
      same && w.text.trim() !== n.text.trim() ? h('p', { class: 'note' }, `Differences: ${diffWords(w.text, n.text)}`) : null);
  }

  el.querySelector('#voice-settings').addEventListener('toggle', (e) => { if (e.target.open) refreshSettings(); });
  refresh(); setPhase('idle');
  return { el, refresh, busy: () => phase !== 'idle', getText };
}

/** Word-level difference summary (case-insensitive, punctuation ignored). */
export function diffWords(a, b) {
  const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
  const A = words(a); const B = words(b);
  const onlyA = A.filter((x) => !B.includes(x)); const onlyB = B.filter((x) => !A.includes(x));
  return `${onlyA.length ? `only Whisper: ${onlyA.join(' ')}` : ''}${onlyA.length && onlyB.length ? '; ' : ''}${onlyB.length ? `only native: ${onlyB.join(' ')}` : ''}` || 'same words, different punctuation';
}
