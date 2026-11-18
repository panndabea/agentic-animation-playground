// Dialogue voice core (v10.2): stable tokenization of screenplay lines, word timing
// (provider/aligned → phrase → estimated), progress at a line offset and word-anchored cues.
// Pure functions: the scene evaluator never depends on speech callbacks.

export const TIMING = ['word', 'phrase', 'estimated', 'unavailable'];

/** FNV-1a hash of the exact source text; alignments are only valid for the same text. */
export function textHash(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s ?? '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Whitespace-separated tokens with source offsets; `word` strips surrounding punctuation. Index = stable id. */
export function tokenize(text) {
  const out = [];
  const re = /\S+/g; let m;
  const src = String(text ?? '');
  while ((m = re.exec(src))) {
    const raw = m[0];
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    out.push({ i: out.length, start: m.index, end: m.index + raw.length, text: raw, word: word || raw });
  }
  return out;
}

const pauseWeight = (raw) => (/[.!?…]["”’»)]*$/.test(raw) ? 4 : /[,;:—–-]["”’»)]*$/.test(raw) ? 2 : 0);

/** Proportional estimate over [0, duration] weighted by word length and punctuation pauses. */
export function estimateWords(text, duration) {
  const toks = tokenize(text);
  const w = toks.map((t) => Math.max(2, t.word.length) + 1);
  const p = toks.map((t) => pauseWeight(t.text));
  const total = w.reduce((a, b) => a + b, 0) + p.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return toks.map((t, k) => {
    const start = (acc / total) * duration; acc += w[k];
    const end = (acc / total) * duration; acc += p[k];
    return { i: t.i, text: t.text, start: round(start), end: round(end) };
  });
}
const round = (x) => Math.round(x * 1000) / 1000;

/** Valid alignment for this exact text, else estimated timing over `duration`. Times in seconds from line start. */
export function timingFor(text, duration, alignment) {
  const toks = tokenize(text);
  if (alignment && alignment.textHash === textHash(text) && Array.isArray(alignment.words) && alignment.words.length === toks.length
    && alignment.words.every((w, k) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start && (k === 0 || w.start >= alignment.words[k - 1].start - 1e-6))) {
    return { quality: alignment.quality === 'phrase' ? 'phrase' : 'word', source: alignment.source || 'aligned', duration: alignment.duration ?? duration, words: alignment.words.map((w, k) => ({ i: k, text: toks[k].text, start: w.start, end: w.end })) };
  }
  if (!toks.length) return { quality: 'unavailable', source: 'none', duration, words: [] };
  return { quality: 'estimated', source: 'estimate', duration, words: estimateWords(text, duration) };
}

/** Word progress at `offset` seconds into the line. */
export function progressAt(timing, offset) {
  const words = timing?.words || [];
  let spoken = 0; let current = -1;
  for (const w of words) {
    if (offset >= w.end) spoken = w.i + 1;
    else if (offset >= w.start) { current = w.i; break; } else break;
  }
  if (current < 0 && spoken < words.length && spoken > 0 && offset < words[spoken].start) current = -1;
  const dur = timing?.duration || 0;
  return { spoken, current, fraction: dur > 0 ? Math.min(1, Math.max(0, offset / dur)) : 0, quality: timing?.quality || 'unavailable' };
}

/** Resolve a word reference of a compiled line → absolute time + quality (for cues). */
export function wordTime(line, word, alignment, edge = 'start') {
  const timing = timingFor(line.text, line.duration, alignment);
  const w = timing.words[word];
  if (!w) return { error: `word ${word} not in line ${line.id}` };
  return { time: line.start + (edge === 'end' ? w.end : w.start), quality: timing.quality, text: w.text };
}

/** Find the first token index matching `phrase` (word sequence, case/punctuation-insensitive) at or after `from`. */
export function findPhrase(text, phrase, from = 0) {
  const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const toks = tokenize(text).map((t) => norm(t.word));
  const want = tokenize(phrase).map((t) => norm(t.word)).filter(Boolean);
  if (!want.length) return -1;
  for (let i = from; i + want.length <= toks.length; i++) if (want.every((w, k) => toks[i + k] === w)) return i;
  return -1;
}

/** Cache identity for generated audio. */
export function audioKey({ text, provider, model, voice, lang, instructions = '', speed = 1, format = 'mp3' }) {
  return `tts_${textHash([text, provider, model, voice, lang, instructions, speed, format].join('\u241f'))}_${textHash(text)}`;
}

export const DEFAULT_PREFS = { mode: 'browser', muted: false, overlay: true, highlight: true, progress: false, size: 'm', preset: 'warm', speaker: true, output: 'desktop' };
