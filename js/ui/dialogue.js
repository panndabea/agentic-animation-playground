// DialoguePlaybackController (v10.2): one dialogue model, two speech engines (Browser Voice via
// speechSynthesis, Generated Voice via cached audio). The compiled schedule decides which line plays
// and at which offset; engines only produce sound. The overlay reads progress from the controller.
import { h } from './dom.js';
import { tokenize, timingFor, progressAt, DEFAULT_PREFS } from '../core/voice.js';

const PREFS_KEY = 'aap.voice.prefs';
const MIN_START_OFFSET = 0.25; // later entries restart from the nearest earlier word (browser speech cannot seek)

export function loadPrefs() {
  try { return { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(PREFS_KEY)) || {}) }; } catch { return { ...DEFAULT_PREFS }; }
}

export class BrowserSpeechEngine {
  constructor(synth = globalThis.speechSynthesis) { this.id = 'browser'; this.synth = synth || null; this.cur = null; }
  get supported() { return !!this.synth && typeof globalThis.SpeechSynthesisUtterance === 'function'; }
  voices() { return this.supported ? this.synth.getVoices() : []; }
  /** Speak `line` from word `fromWord`; boundary events update `cur.boundaryWord` when the voice provides them. */
  play(line, { fromWord = 0, voice = {}, onEnd } = {}) {
    this.stop();
    if (!this.supported) return { ok: false, reason: 'Speech synthesis is not supported in this browser.' };
    const toks = tokenize(line.text);
    const startChar = toks[fromWord]?.start ?? 0;
    const u = new SpeechSynthesisUtterance(line.text.slice(startChar));
    const all = this.voices();
    const v = voice.voiceURI ? all.find((x) => x.voiceURI === voice.voiceURI) : null;
    if (v) u.voice = v; if (voice.lang || v?.lang) u.lang = voice.lang || v.lang;
    u.rate = clamp(voice.rate ?? 1, 0.5, 2); u.pitch = clamp(voice.pitch ?? 1, 0, 2); u.volume = clamp(voice.volume ?? 1, 0, 1);
    const cur = { lineId: line.id, key: line.key, startChar, fromWord, boundaryWord: null, boundaries: 0, voiceName: v?.name || null, missingVoice: !!voice.voiceURI && !v, ended: false };
    u.onboundary = (e) => { if (e.name && e.name !== 'word') return; cur.boundaries++; const c = startChar + e.charIndex; const t = toks.findIndex((x) => c >= x.start && c < x.end); if (t >= 0) cur.boundaryWord = t; };
    u.onend = () => { cur.ended = true; onEnd?.(); };
    u.onerror = (e) => { cur.ended = true; cur.error = e.error; };
    this.cur = cur; this.synth.speak(u);
    return { ok: true, cur };
  }
  stop() { if (this.supported && (this.cur || this.synth.speaking || this.synth.pending)) this.synth.cancel(); this.cur = null; }
}

export function initDialogue(app) {
  const prefs = loadPrefs();
  const browser = new BrowserSpeechEngine();
  const st = { speakingKey: null, notice: '', lastT: null };
  const save = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  const voiceOf = (actorId) => app.scene.voices?.[actorId] || {};
  const clipOf = (line) => (prefs.mode === 'generated' ? app.generatedVoice?.clipFor(line) : null);

  function engineFor(mode = prefs.mode) { return mode === 'generated' ? app.generatedVoice : browser; }
  function stopAll() { browser.stop(); app.generatedVoice?.stop(); st.speakingKey = null; }

  /** Per-frame: decide what should be audible at scene time t. Pure function of (schedule, t, playing). */
  function update(t, playing) {
    const lines = app.sceneState?.lines || (app.schedule.lines || []).filter((l) => l.start <= t && t < l.end);
    const seeked = st.lastT !== null && (t < st.lastT - 1e-3 || t - st.lastT > 0.5);
    st.lastT = t;
    // audio belongs to the desktop; the phone viewfinder never speaks
    if (!playing || prefs.muted || prefs.output !== 'desktop' || app.phoneMode) { if (st.speakingKey) stopAll(); return; }
    const line = lines[lines.length - 1]; // one voice at a time on this device; newest line wins
    if (!line) { if (st.speakingKey) stopAll(); return; }
    const key = `${line.id}@${line.start.toFixed(3)}@${prefs.mode}`;
    if (st.speakingKey === key && !seeked) {
      if (prefs.mode === 'generated') app.generatedVoice?.sync(line, t - line.start);
      return;
    }
    stopAll();
    st.speakingKey = key;
    const offset = t - line.start;
    if (prefs.mode === 'generated') {
      const r = app.generatedVoice?.play(line, offset);
      st.notice = r?.ok ? '' : (r?.reason || 'Generate dialogue audio to enable this mode.');
    } else {
      const timing = timingFor(line.text, line.duration, null);
      let fromWord = 0;
      if (offset > MIN_START_OFFSET) { const p = progressAt(timing, offset); fromWord = Math.min(timing.words.length - 1, p.current >= 0 ? p.current : p.spoken); }
      const r = browser.play({ ...line, key }, { fromWord: Math.max(0, fromWord), voice: voiceOf(line.speaker).browser || {} });
      st.notice = r.ok ? (r.cur.missingVoice ? `Assigned voice for ${app.actorName(line.speaker)} is not available here; using the browser default.` : fromWord ? 'Browser Voice cannot seek inside a line: restarted at the nearest word.' : '') : r.reason;
    }
    app.emit('dialogue');
  }

  /** Progress for a line at scene time t (overlay); never an authority for scene evaluation. */
  function progress(line, t) {
    const clip = clipOf(line);
    const timing = timingFor(line.text, clip?.duration ?? line.duration, clip?.alignment);
    const p = progressAt(timing, t - line.start);
    const cur = browser.cur;
    if (prefs.mode === 'browser' && cur && cur.lineId === line.id && cur.boundaryWord != null && app.playing) {
      return { ...p, spoken: cur.boundaryWord, current: cur.boundaryWord, quality: 'word', source: 'browser boundary events' };
    }
    return { ...p, source: timing.source, clip: !!clip };
  }

  function renderSubtitles(box) {
    const lines = app.sceneState?.lines || [];
    box.hidden = !lines.length || !prefs.overlay;
    box.dataset.size = prefs.size; box.dataset.preset = prefs.preset;
    const key = lines.map((l) => `${l.id}@${l.start}`).join(',') + (prefs.speaker ? 's' : '') + (prefs.highlight ? 'h' : '') + (prefs.progress ? 'p' : '');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.replaceChildren(...lines.map((l) => h('div', { 'data-line': l.id, style: `--c:${app.actorColor(l.speaker)}` },
        prefs.speaker ? h('span', { class: 'who' }, app.actorName(l.speaker)) : null,
        l.parenthetical ? h('span', { class: 'par' }, `(${l.parenthetical})`) : null,
        h('span', { class: 'words' }, ...wordSpans(l.text)),
        prefs.progress ? h('span', { class: 'sub-progress', 'aria-hidden': 'true' }, h('i')) : null)));
    }
    if (!prefs.highlight) { for (const w of box.querySelectorAll('.w')) w.className = 'w'; return; }
    lines.forEach((l, k) => {
      const el = box.children[k]; if (!el) return;
      const p = progress(l, app.time);
      el.dataset.quality = p.quality;
      const ws = el.querySelectorAll('.w');
      ws.forEach((w, i) => { const c = i < p.spoken ? 'w sp' : i === p.current ? 'w cur' : 'w'; if (w.className !== c) w.className = c; });
      const bar = el.querySelector('.sub-progress i'); if (bar) bar.style.width = `${Math.round(p.fraction * 100)}%`;
    });
  }

  function wordSpans(text) {
    const out = []; let pos = 0;
    for (const t of tokenize(text)) { if (t.start > pos) out.push(text.slice(pos, t.start)); out.push(h('span', { class: 'w' }, t.text)); pos = t.end; }
    if (pos < text.length) out.push(text.slice(pos));
    return out;
  }

  function setMode(...a) { const r = setModeInner(...a); app.emit('voice-state'); return r; }
  function setModeInner(mode) {
    if (mode === prefs.mode) return;
    stopAll(); // never two engines at once; the scene time is untouched
    prefs.mode = mode; save(); st.speakingKey = null;
    app.emit('dialogue');
  }
  /** Previews own the output: pause timeline playback and stop both engines first. */
  function preview(start) { if (app.playing) app.pause(); stopAll(); return start(); }
  function set(patch) { Object.assign(prefs, patch); save(); if ('muted' in patch || 'output' in patch) stopAll(); st.speakingKey = null; app.emit('dialogue'); }

  app.on('play', () => { if (!app.playing) stopAll(); });
  app.on('seek', () => { st.speakingKey = null; stopAll(); });
  app.on('take', () => { stopAll(); });
  app.on('scene', () => { st.speakingKey = null; });

  function setNotice(n) { st.notice = n; app.emit('dialogue'); }

  return { prefs, browser, setNotice, update, progress, renderSubtitles, setMode, set, stopAll, preview, engineFor, notice: () => st.notice, voiceOf };
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, Number(x) || 0));
