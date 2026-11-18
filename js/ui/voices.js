// Voices drawer (v10.2): playback mode, overlay, cast (per-actor voice assignment), Generated Voice
// provider and per-line clip status with generate/regenerate/cancel. Voice assignments live in the
// scene (so takes can differ); provider settings and keys stay outside the scene.
import { h, options } from './dom.js';
import { keys } from '../core/ai.js';
import { timingFor } from '../core/voice.js';
import { loadTtsSettings, saveTtsSettings, loadPiper, PIPER_MODELS, OPENAI_VOICES, TTS_PROVIDERS, OPENAI_TTS_KEY_ID, synthRequest } from '../voice/tts.js';

const STATUS = { none: 'Not generated', generating: 'Generating…', ready: 'Ready', outdated: 'Outdated', failed: 'Failed' };

export function initVoices(app) {
  const body = document.getElementById('voices-body');
  const st = { selected: null, download: '', confirm: null, keyDraft: '', remember: false, lastError: '' };
  const d = () => app.dialogue; const g = () => app.generatedVoice;
  const speakers = () => [...new Set((app.schedule.lines || []).map((l) => l.speaker).filter(Boolean))];
  const lines = () => app.schedule.lines || [];
  const setVoice = (actorId, kind, patch) => app.edit((s) => { s.voices ||= {}; const v = (s.voices[actorId] ||= {}); v[kind] = { ...(v[kind] || {}), ...patch }; }, { label: `Voice · ${app.actorName(actorId)}` });

  function modeBar() {
    const p = d().prefs;
    return h('div', { class: 'voice-mode' },
      h('div', { class: 'vseg', role: 'group', 'aria-label': 'Speech engine' },
        ...[['browser', 'Browser Voice'], ['generated', 'Generated Voice']].map(([m, l]) => h('button', { type: 'button', 'data-mode': m, 'aria-pressed': String(p.mode === m), onclick: () => d().setMode(m) }, l))),
      h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', id: 'voice-mute', checked: p.muted, onchange: (e) => d().set({ muted: e.target.checked }) }), ' Mute'),
      d().notice() ? h('p', { class: 'note warn', role: 'status', id: 'voice-notice' }, d().notice()) : null,
      p.mode === 'browser' && !d().browser.supported ? h('p', { class: 'note warn' }, 'Speech synthesis is not available in this browser. Subtitles still follow the timeline.') : null);
  }

  function overlay() {
    const p = d().prefs; const cb = (k, l) => h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', 'data-pref': k, checked: p[k], onchange: (e) => d().set({ [k]: e.target.checked }) }), ` ${l}`);
    return h('details', { class: 'voice-sec' }, h('summary', {}, 'Dialogue overlay'),
      h('div', { class: 'btn-row' }, cb('overlay', 'Overlay'), cb('highlight', 'Word highlighting'), cb('progress', 'Progress bar'), cb('speaker', 'Speaker name')),
      h('div', { class: 'btn-row' }, h('label', {}, 'Size ', h('select', { onchange: (e) => d().set({ size: e.target.value }) }, options([['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], p.size))),
        h('label', {}, 'Colours ', h('select', { onchange: (e) => d().set({ preset: e.target.value }) }, options([['warm', 'Warm'], ['contrast', 'High contrast']], p.preset)))),
      h('p', { class: 'fineprint' }, 'Spoken words are brighter, the current word is bold and underlined, upcoming words are dimmed. Overlays are never part of clean camera captures.'));
  }

  function provider() {
    const s = loadTtsSettings();
    const save = (fn) => { fn(s); try { saveTtsSettings(s); st.lastError = ''; } catch (e) { st.lastError = e.message; } render(); app.emit('dialogue'); };
    const kids = [h('label', {}, 'Provider ', h('select', { id: 'tts-provider', onchange: (e) => save((x) => { x.provider = e.target.value; }) }, options(Object.entries(TTS_PROVIDERS), s.provider)))];
    if (s.provider === 'piper') {
      const m = PIPER_MODELS[s.piper.model];
      kids.push(h('label', {}, 'Voice model ', h('select', { id: 'tts-piper-model', onchange: (e) => save((x) => { x.piper.model = e.target.value; }) }, options(Object.entries(PIPER_MODELS).map(([k, v]) => [k, v.label]), s.piper.model))),
        h('p', { class: 'fineprint' }, `Runs entirely in this browser. First use downloads about ${m.sizeMB} MB from Hugging Face (kept in the browser cache) plus an 18 MB phonemizer. Licence: ${m.license}. Synthetic voice — not for final audio.`),
        h('button', { type: 'button', id: 'tts-download', onclick: async () => { st.download = 'Downloading…'; render(); try { await loadPiper(s.piper.model, (l, t) => { st.download = `Downloading ${Math.round(l / 1e6)} / ${Math.round(t / 1e6)} MB`; const el = document.getElementById('tts-dl'); if (el) el.textContent = st.download; }); st.download = 'Voice model ready.'; } catch (e) { st.download = `Download failed: ${e.message}`; } render(); } }, 'Download voice model'),
        h('span', { id: 'tts-dl', class: 'muted', role: 'status' }, st.download));
    } else {
      const where = keys.get(OPENAI_TTS_KEY_ID) ? (keys.persistent(OPENAI_TTS_KEY_ID) ? 'saved in this browser' : 'set for this tab') : 'not set';
      kids.push(h('p', { class: 'note warn' }, 'OpenAI Speech is implemented but not live-verified (tested with simulated responses only). Each generated line is a paid request to OpenAI.'),
        h('label', {}, 'Endpoint ', h('input', { id: 'tts-openai-url', value: s.openai.baseUrl, onchange: (e) => save((x) => { x.openai.baseUrl = e.target.value.trim(); }) })),
        h('label', {}, 'Model ', h('input', { id: 'tts-openai-model', value: s.openai.model, onchange: (e) => save((x) => { x.openai.model = e.target.value.trim(); }) })),
        h('label', {}, 'Format ', h('select', { onchange: (e) => save((x) => { x.openai.format = e.target.value; }) }, options(['mp3', 'wav', 'opus', 'aac'], s.openai.format))),
        h('label', {}, `API key (${where}) `, h('input', { id: 'tts-openai-key', type: 'password', autocomplete: 'off', placeholder: 'sk-…', oninput: (e) => { st.keyDraft = e.target.value; } })),
        h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', id: 'tts-remember', checked: st.remember, onchange: (e) => { st.remember = e.target.checked; render(); } }), ' Remember in this browser'),
        st.remember ? h('p', { class: 'note warn' }, 'The key will be stored unencrypted in this browser’s local storage. Anyone with access to this browser profile can read it.') : null,
        h('div', { class: 'btn-row' }, h('button', { type: 'button', id: 'tts-key-save', onclick: () => { if (st.keyDraft.trim()) keys.set(OPENAI_TTS_KEY_ID, st.keyDraft.trim(), st.remember); st.keyDraft = ''; render(); } }, 'Save key'),
          h('button', { type: 'button', class: 'ghost', onclick: () => { keys.forget(OPENAI_TTS_KEY_ID); render(); } }, 'Forget key')));
    }
    if (st.lastError) kids.push(h('p', { class: 'note error' }, st.lastError));
    return h('details', { class: 'voice-sec', open: d().prefs.mode === 'generated' }, h('summary', {}, 'Generated Voice provider'), ...kids);
  }

  function cast() {
    const all = d().browser.voices(); const s = loadTtsSettings();
    const rows = speakers().map((id) => {
      const v = app.scene.voices?.[id] || {}; const b = v.browser || {}; const gv = v.generated || {};
      const missing = b.voiceURI && all.length && !all.some((x) => x.voiceURI === b.voiceURI);
      const genProvider = gv.provider || s.provider;
      return h('tr', { 'data-actor': id },
        h('th', { scope: 'row', style: `--c:${app.actorColor(id)}` }, app.actorName(id)),
        h('td', {}, h('select', { 'aria-label': `Browser voice for ${app.actorName(id)}`, onchange: (e) => setVoice(id, 'browser', { voiceURI: e.target.value || undefined, lang: all.find((x) => x.voiceURI === e.target.value)?.lang || b.lang }) },
          options([['', 'Browser default'], ...all.map((x) => [x.voiceURI, `${x.name} (${x.lang})`]), ...(missing ? [[b.voiceURI, `⚠ unavailable: ${b.voiceURI}`]] : [])], b.voiceURI || '')),
          missing ? h('div', { class: 'warn fineprint' }, 'Saved voice is not available here; the browser default is used.') : null),
        h('td', {}, num('rate', b.rate ?? 1, 0.5, 2, (x) => setVoice(id, 'browser', { rate: x })), ' ', num('pitch', b.pitch ?? 1, 0, 2, (x) => setVoice(id, 'browser', { pitch: x }))),
        h('td', {}, genProvider === 'openai'
          ? h('select', { 'aria-label': `OpenAI voice for ${app.actorName(id)}`, onchange: (e) => setVoice(id, 'generated', { provider: 'openai', voice: e.target.value }) }, options(OPENAI_VOICES, gv.voice || 'alloy'))
          : h('label', {}, 'speaker ', h('input', { type: 'number', min: 0, max: (PIPER_MODELS[gv.model || s.piper.model]?.speakers || 1) - 1, value: gv.speaker ?? 0, class: 'num', 'aria-label': `Local speaker for ${app.actorName(id)}`, onchange: (e) => setVoice(id, 'generated', { provider: 'piper', speaker: Math.max(0, Math.round(Number(e.target.value) || 0)) }) }))),
        h('td', {}, h('button', { type: 'button', class: 'ghost', title: 'Preview with the browser voice', onclick: () => { const l = lines().find((x) => x.speaker === id); if (l) d().browser.play({ ...l, key: 'preview' }, { voice: (app.scene.voices?.[id] || {}).browser || {} }); } }, '▶ Browser')));
    });
    return h('details', { class: 'voice-sec', open: true }, h('summary', {}, `Cast · ${speakers().length} speaking`),
      h('table', { class: 'voice-cast' }, h('thead', {}, h('tr', {}, h('th', {}, 'Actor'), h('th', {}, 'Browser voice'), h('th', {}, 'Rate · pitch'), h('th', {}, 'Generated voice'), h('th', {}, ''))), h('tbody', {}, ...rows)),
      h('p', { class: 'fineprint' }, `${all.length} browser voice(s) found on this device. Voice changes apply to the active take; generated clips for changed voices become outdated.`));
  }
  const num = (label, value, min, max, on) => h('input', { type: 'number', step: 0.05, min, max, value, class: 'num', 'aria-label': label, title: label, onchange: (e) => on(Math.min(max, Math.max(min, Number(e.target.value) || 1))) });

  function linesSec() {
    const ls = lines(); const job = g().job(); const s = loadTtsSettings();
    const missing = ls.filter((l) => g().status(l) !== 'ready');
    const run = async (subset, force = false) => {
      const approved = subset.filter((l) => g().clipFor(l)?.approved);
      if (force && approved.length && !confirm(`${approved.length} approved clip(s) will be replaced. Continue?`)) return;
      const paid = s.provider === 'openai' || subset.some((l) => synthRequest(l, app.scene.voices?.[l.speaker]).provider === 'openai');
      if ((subset.length > 3 || paid) && !confirm(`${paid ? 'Send' : 'Generate'} ${subset.length} line(s)${paid ? ' to OpenAI (paid requests)' : ' locally in this browser'}?`)) return;
      try { const r = await g().generate(subset, { force }); app.toast(r.cancelled ? 'Generation cancelled.' : r.errors.length ? `${r.errors.length} line(s) failed: ${r.errors[0].message}` : `Generated ${r.done} line(s).`, !!r.errors.length); } catch (e) { app.toast(e.message, true); }
    };
    const sel = ls.find((l) => l.id === st.selected);
    return h('details', { class: 'voice-sec', open: true }, h('summary', {}, 'Dialogue lines'),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'voice-gen-missing', disabled: !!job || !missing.length, onclick: () => run(missing) }, `Generate missing lines (${missing.length})`),
        h('button', { type: 'button', id: 'voice-regen-sel', disabled: !!job || !sel, onclick: () => run([sel], true) }, 'Regenerate selected'),
        h('button', { type: 'button', disabled: !!job || !sel, onclick: () => run(ls.filter((l) => l.speaker === sel.speaker), true) }, 'Regenerate actor'),
        h('button', { type: 'button', disabled: !!job || !ls.length, onclick: () => run(ls, true) }, 'Regenerate take'),
        job ? h('button', { type: 'button', id: 'voice-cancel', class: 'danger', onclick: () => g().cancel() }, `Cancel (${job.done}/${job.total})`) : null),
      h('ol', { class: 'voice-lines' }, ...ls.map((l) => {
        const status = g().status(l); const clip = g().clipFor(l);
        const tm = timingFor(l.text, clip?.duration ?? l.duration, clip?.alignment);
        const over = clip && clip.duration > l.duration + 0.3;
        return h('li', { 'data-line': l.id, 'data-status': status, class: l.id === st.selected ? 'sel' : '' },
          h('button', { type: 'button', class: 'line-pick', onclick: () => { st.selected = l.id; app.seek(l.start); render(); } },
            h('strong', { style: `color:${app.actorColor(l.speaker)}` }, app.actorName(l.speaker)), ' ', l.text.length > 70 ? `${l.text.slice(0, 70)}…` : l.text),
          h('span', { class: `vstat ${status}` }, STATUS[status]),
          clip ? h('span', { class: 'muted fineprint' }, ` ${clip.duration.toFixed(2)} s audio · slot ${l.duration.toFixed(2)} s · timing ${tm.quality}`) : null,
          over ? h('span', { class: 'warn fineprint' }, ' · audio longer than the dialogue slot') : null,
          status === 'failed' ? h('div', { class: 'error fineprint' }, g().failure(l.id)) : null,
          clip ? h('span', { class: 'btn-row' },
            h('button', { type: 'button', class: 'ghost', onclick: () => g().preview(l) }, '▶ Clip'),
            h('label', { class: 'field-inline fineprint' }, h('input', { type: 'checkbox', checked: !!clip.approved, onchange: (e) => g().approve(l, e.target.checked) }), ' approved')) : null);
      })),
      ls.length ? null : h('p', { class: 'note' }, 'This scene has no dialogue yet.'));
  }

  function render() {
    if (document.getElementById('voices-drawer')?.hidden) return;
    const openSecs = [...body.querySelectorAll('details')].map((x) => x.open);
    body.replaceChildren(modeBar(), overlay(), provider(), cast(), linesSec());
    if (openSecs.length) [...body.querySelectorAll('details')].forEach((x, i) => { if (openSecs[i] !== undefined) x.open = openSecs[i]; });
  }
  const bar = document.getElementById('tl-voice');
  function renderBar() {
    if (!bar) return;
    for (const b of bar.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === d().prefs.mode));
    const m = document.getElementById('tl-mute'); m.setAttribute('aria-pressed', String(d().prefs.muted)); m.textContent = d().prefs.muted ? '🔇' : '🔊';
    bar.title = d().notice() || '';
    bar.classList.toggle('has-notice', !!d().notice());
  }
  if (bar) {
    for (const b of bar.querySelectorAll('[data-mode]')) b.onclick = () => d().setMode(b.dataset.mode);
    document.getElementById('tl-mute').onclick = () => d().set({ muted: !d().prefs.muted });
    app.on('dialogue', renderBar); renderBar();
  }
  let raf = 0; const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  app.on('dialogue', soon); app.on('scene', soon); app.on('take', soon);
  globalThis.speechSynthesis?.addEventListener?.('voiceschanged', soon);
  return { render };
}
