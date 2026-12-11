// Screenplay parsing (plain text / Fountain-like) into scenes and elements with
// stable ids and character offsets into one immutable revision text.

const HEADING = /^\s*(\d+[A-Z]?\s+)?(INT\.|EXT\.|INT\/EXT\.|I\/E\.|EST\.)\s*.+$/i;
const CUE = /^\s*([A-Z][A-Z0-9 .\-'’]*?)(\s*\((CONT'D|CONT’D|V\.O\.|O\.S\.)\))?\s*$/;
const TRANSITION = /^\s*[A-Z ]+TO:\s*$/;

/** → { scenes: [{ id, heading, number, start, end, elements: [{ id, type, text, start, end, speaker? }] }] } */
export function parseScreenplay(text) {
  if (/^\s*SCENE [IVXLCDM]+\. /.test(text)) return parsePlay(text);
  const scenes = [];
  let cur = null; let speaker = null; let pos = 0; let n = 0;
  const lines = text.split('\n');
  const push = (type, raw, start, o = {}) => {
    if (!cur) { cur = { id: 'scene_1', heading: '(untitled)', number: null, start: 0, end: 0, elements: [] }; scenes.push(cur); }
    const lead = raw.length - raw.trimStart().length;
    const s = start + lead; const t = raw.trim();
    const last = cur.elements[cur.elements.length - 1];
    if (last && last.type === type && last.contiguous && (type === 'action' || type === 'dialogue') && last.speaker === o.speaker) {
      last.text += ` ${t}`; last.end = s + t.length; return;
    }
    cur.elements.push({ id: `e${++n}`, type, text: t, start: s, end: s + t.length, contiguous: true, ...o });
  };
  for (const raw of lines) {
    const start = pos; pos += raw.length + 1;
    const line = raw.trim();
    if (!line) { speaker = null; if (cur?.elements.length) cur.elements[cur.elements.length - 1].contiguous = false; continue; }
    if (HEADING.test(line)) {
      const num = /^(\d+[A-Z]?)\s/.exec(line)?.[1] || null;
      const heading = line.replace(/^\d+[A-Z]?\s+/, '').replace(/\s+\d+[A-Z]?$/, '');
      cur = { id: `scene_${num || scenes.length + 1}`, heading, number: num, start, end: start, elements: [] };
      scenes.push(cur); speaker = null; continue;
    }
    if (TRANSITION.test(line)) { push('transition', raw, start); speaker = null; continue; }
    const cue = CUE.exec(line);
    const indented = raw.length - raw.trimStart().length >= 12;
    if (cue && line === line.toUpperCase() && /[A-Z]/.test(line) && line.length <= 40 && (indented || !speaker)) {
      const name = cue[1].trim();
      if (!/[.!?,]$/.test(name) && name.split(/\s+/).length <= 4) { speaker = name; push('character', raw, start, { speaker: name }); continue; }
    }
    if (speaker && /^\(.*\)$/.test(line)) { push('parenthetical', raw, start, { speaker }); continue; }
    if (speaker) push('dialogue', raw, start, { speaker }); else push('action', raw, start);
  }
  for (const s of scenes) {
    s.end = s.elements.length ? s.elements[s.elements.length - 1].end : s.start;
    for (const e of s.elements) delete e.contiguous;
  }
  for (let i = 0; i < scenes.length; i++) if (scenes.slice(0, i).some((p) => p.id === scenes[i].id)) scenes[i].id += `_${i + 1}`;
  return { scenes };
}

// Historical play editions use NAME. cues and indented stage directions.
// Keep exact source slices (including verse line breaks) and character offsets.
// A direction does not end a speech: Macbeth continues after the Ghost rises.
function parsePlay(text) {
  const scenes = []; let cur; let speaker; let n = 0;
  for (const match of text.matchAll(/[^\n]+/g)) {
    const raw = match[0]; const value = raw.trim();
    if (!value) continue;
    const start = match.index + raw.length - raw.trimStart().length;
    if (/^SCENE [IVXLCDM]+\. /.test(value)) {
      cur = { id: `scene_${scenes.length + 1}`, heading: value, number: null, start, end: start + value.length, elements: [] };
      scenes.push(cur); speaker = null; continue;
    }
    if (!cur) continue;
    const cue = /^([A-Z][A-Z ]+)\.$/.exec(value);
    const indented = /^\s/.test(raw);
    const type = cue ? 'character' : indented || /^\[/.test(value) ? 'action' : 'dialogue';
    if (cue) speaker = cue[1];
    const last = cur.elements.at(-1);
    if (type !== 'character' && last?.type === type && (type === 'action' || last.speaker === speaker)
      && /^\n[ \t]*$/.test(text.slice(last.end, start))) {
      last.end = start + value.length; last.text = text.slice(last.start, last.end); cur.end = last.end; continue;
    }
    cur.elements.push({ id: `e${++n}`, type, text: value, start, end: start + value.length,
      ...(type !== 'action' && speaker ? { speaker } : {}) });
    cur.end = start + value.length;
  }
  return { scenes };
}

const norm = (s) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

/** Finds an excerpt in the text, tolerant of whitespace/quote differences. → [start, end) or null. */
export function locate(text, excerpt, from = 0) {
  if (!excerpt || excerpt.length < 3) return null;
  const i = text.indexOf(excerpt, from);
  if (i >= 0) return [i, i + excerpt.length];
  // build a normalised copy with an index map back into the original
  const map = []; let flat = ''; let ws = false;
  for (let k = 0; k < text.length; k++) {
    let c = text[k];
    if (/\s/.test(c)) { if (ws || !flat) continue; c = ' '; ws = true; } else ws = false;
    c = norm(c) || ' ';
    flat += c; map.push(k);
  }
  const j = flat.indexOf(norm(excerpt), map.findIndex((k) => k >= from));
  if (j < 0) return null;
  const end = map[j + norm(excerpt).length - 1] + 1;
  return [map[j], end];
}
