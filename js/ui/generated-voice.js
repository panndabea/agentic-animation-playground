// Generated Voice engine: plays cached clips through Web Audio at the scene's offset, and generates
// missing clips on request. Playback never requests synthesis; generation never changes the scene.
import { synthesize, synthRequest, requestKey, clipStore, clipRecord, loadTtsSettings } from '../voice/tts.js';

const DRIFT_S = 0.15;

export function initGeneratedVoice(app) {
  let ctx = null; let gain = null;
  const meta = new Map(); // key → clip metadata (no bytes)
  const buffers = new Map(); // key → AudioBuffer
  const failed = new Map(); // lineId → message
  const st = { cur: null, job: null, ready: false, rev: 0 };
  const voiceOf = (id, scene = app.scene) => scene.voices?.[id] || {};
  const bump = () => { st.rev++; app.emit('voice-state'); };

  clipStore.list().then((all) => { for (const m of all) bump(), meta.set(m.key, m); st.ready = true; app.emit('dialogue'); }).catch(() => { st.ready = true; });

  function audio() {
    if (!ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null; ctx = new AC(); gain = ctx.createGain(); gain.connect(ctx.destination); }
    return ctx;
  }
  const reqFor = (line, scene) => synthRequest(line, voiceOf(line.speaker, scene), loadTtsSettings());
  const keyFor = (line, scene) => requestKey(reqFor(line, scene));
  const clipFor = (line, scene) => meta.get(keyFor(line, scene)) || null;

  function status(line, scene) {
    if (st.job?.current === line.id) return 'generating';
    if (clipFor(line, scene)) return 'ready';
    if (failed.has(line.id)) return 'failed';
    for (const m of meta.values()) if (m.lineId === line.id) return 'outdated'; // a clip exists, but for other text/voice/settings
    return 'none';
  }

  async function bufferFor(key) {
    if (buffers.has(key)) return buffers.get(key);
    const rec = await clipStore.get(key); if (!rec) throw new Error('clip missing from cache');
    const b = await audio().decodeAudioData(rec.bytes.slice(0));
    buffers.set(key, b); return b;
  }

  function stop() { const c = st.cur; st.cur = null; if (c?.src) { try { c.src.onended = null; c.src.stop(); } catch { /* not started */ } c.src.disconnect(); } }

  /** Start the line's clip at `offset` seconds. Returns {ok, reason}. */
  function play(line, offset) {
    stop();
    const key = keyFor(line);
    if (!meta.has(key)) return { ok: false, reason: `No generated audio for ${app.actorName(line.speaker)}’s line — open Voices → Generate missing lines.` };
    const ac = audio(); if (!ac) return { ok: false, reason: 'Web Audio is not available in this browser.' };
    const cur = { key, lineId: line.id, lineStart: line.start, src: null, startedAt: 0, offset };
    st.cur = cur;
    const resume = ac.state === 'suspended' ? ac.resume() : Promise.resolve();
    Promise.all([bufferFor(key), resume]).then(([buf]) => {
      if (st.cur !== cur || !app.playing) return;
      const off = Math.max(0, app.time - line.start);
      if (off >= buf.duration) return;
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(gain);
      src.start(0, off); cur.src = src; cur.startedAt = ac.currentTime - off;
      if (ac.state !== 'running') app.dialogue.setNotice('Audio is blocked until you interact with the page (browser autoplay rules). Click Play again.');
    }).catch((e) => { if (st.cur === cur) app.dialogue.setNotice(`Generated audio could not be played: ${e.message}`); });
    return { ok: true };
  }
  /** Keep the clip locked to scene time; restart on drift (seek, frame hitches). */
  function sync(line, offset) {
    const c = st.cur; if (!c?.src || !ctx) return;
    const pos = ctx.currentTime - c.startedAt;
    if (Math.abs(pos - offset) > DRIFT_S && offset < (c.src.buffer?.duration ?? 0)) play(line, offset);
  }
  function setVolume(v) { audio(); if (gain) gain.gain.value = Math.max(0, Math.min(1, v)); }

  /** Generate clips for `lines` sequentially; one job at a time; cancellable. */
  async function generate(lines, { force = false, onProgress } = {}) {
    if (st.job) throw new Error('A generation job is already running.');
    const ctrl = new AbortController();
    const job = st.job = { ctrl, total: lines.length, done: 0, current: null, errors: [] };
    app.emit('dialogue');
    try {
      for (const line of lines) {
        if (ctrl.signal.aborted) break;
        const req = reqFor(line); const key = requestKey(req);
        if (meta.has(key) && !force) { job.done++; continue; }
        job.current = line.id; bump(), failed.delete(line.id); app.emit('dialogue');
        try {
          const out = await synthesize(req, { signal: ctrl.signal, onProgress: (l, t) => onProgress?.({ phase: 'download', loaded: l, total: t, line }) });
          const ac = audio();
          const buf = await ac.decodeAudioData(out.bytes.slice(0)).catch(() => { throw Object.assign(new Error('The provider returned audio the browser cannot decode.'), { kind: 'invalid_output' }); });
          if (!(buf.duration > 0.05)) throw Object.assign(new Error('The generated audio is empty.'), { kind: 'invalid_output' });
          const rec = clipRecord(req, line, out, Math.round(buf.duration * 1000) / 1000, null, app.take?.()?.id ?? null);
          await clipStore.put(rec);
          const { bytes, ...m } = rec; bump(), meta.set(key, m); buffers.set(key, buf);
        } catch (e) {
          if (e.name === 'AbortError') break;
          bump(), failed.set(line.id, e.message); job.errors.push({ lineId: line.id, message: e.message, kind: e.kind });
        }
        job.done++; job.current = null; onProgress?.({ phase: 'line', done: job.done, total: job.total }); app.emit('dialogue');
      }
    } finally { st.job = null; app.emit('dialogue'); }
    return { cancelled: ctrl.signal.aborted, errors: job.errors, done: job.done };
  }
  function cancel() { st.job?.ctrl.abort(); }
  async function approve(line, on = true) { const m = clipFor(line); if (!m) return; const rec = await clipStore.get(m.key); rec.approved = on; await clipStore.put(rec); m.approved = on; app.emit('dialogue'); }
  async function preview(line) {
    const key = keyFor(line); if (!meta.has(key)) return false;
    const ac = audio(); await ac.resume(); const buf = await bufferFor(key);
    stop(); const src = ac.createBufferSource(); src.buffer = buf; src.connect(gain); src.start(); st.cur = { key, lineId: line.id, src, startedAt: ac.currentTime, preview: true };
    return true;
  }

  return { id: 'generated', play, stop, sync, status, clipFor, generate, cancel, approve, preview, setVolume, job: () => st.job, failure: (id) => failed.get(id), loaded: () => st.ready, revision: () => st.rev, playingKey: () => st.cur?.key || null, position: () => (st.cur?.src && ctx ? ctx.currentTime - st.cur.startedAt : null), sources: () => (st.cur?.src ? 1 : 0) };
}
