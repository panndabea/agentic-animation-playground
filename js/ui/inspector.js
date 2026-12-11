// Right sidebar: actor properties, live semantic state, selected action and
// reaction rules (with provenance).
import { EMOTIONS, EMOTION_IDS } from '../core/catalog.js';
import { REACTION_TYPES, reactionId, dependentsOf, MAX_ACTORS } from '../core/schedule.js';
import { validateDirection, describeRule } from '../core/validate.js';
import { h, options, replaceKeepFocus, fmt } from './dom.js';

const SOURCE_LABEL = { ai: 'AI', demo: 'demo', manual: 'manual', json: 'pasted JSON' };

export function initInspector(app) {
  const root = document.getElementById('inspector');
  const clipNames = app.lib.clips.map((c) => c.name);
  let stateEl = null;

  const setActor = (key, value, record = true) => app.edit((s) => { s.actors.find((a) => a.id === app.selectedId)[key] = value; }, { record });

  function render() {
    const a = app.actor(app.selectedId);
    if (!a) {
      root.replaceChildren(h('div', { class: 'panel-head' }, h('h2', {}, 'Actors'), h('span', { class: 'muted' }, `0/${MAX_ACTORS}`)),
        h('p', { class: 'note', id: 'inspector-empty' }, 'No actors yet. Add one from Library → Actors or with “+ Actor”. Select an actor, prop or camera to inspect it.'));
      return;
    }
    stateEl = h('div', { class: 'state-box', id: 'actor-state', 'aria-live': 'off' });
    replaceKeepFocus(root, [
      h('p', { class: 'eyebrow' }, 'AUSGEWÄHLTE FIGUR'),
      h('h2', {}, a.name),
      h('select', { id: 'actor-select', 'aria-label': 'Figur auswählen', onchange: (e) => { app.selectedSeg = null; app.select(e.target.value); } }, options(app.scene.actors.map((x) => [x.id, x.name]), a.id)),
      segmentSection(),
      h('div', { class: 'btn-row actor-context' },
        h('button', { type: 'button', onclick: () => document.getElementById('btn-blocking').click() }, 'Bewegung planen'),
        h('button', { type: 'button', id: 'actor-motion-quickstart', onclick: () => app.motionUi.quickstart(a.id) }, 'Bewegung aufnehmen'),
        h('button', { type: 'button', onclick: () => app.workflow?.library(true, 'animations') }, 'Animation wählen')),
      h('details', { id: 'actor-properties' }, h('summary', {}, 'Figur bearbeiten'),
      h('div', { class: 'actor-tabs', role: 'tablist', 'aria-label': 'Actors' },
        app.scene.actors.map((x) => h('button', { type: 'button', role: 'tab', class: 'actor-tab', 'aria-selected': String(x.id === a.id),
          style: { '--c': app.actorColor(x.id) }, onclick: () => app.select(x.id) }, x.name))),
      h('h3', {}, 'Actor'),
      h('div', { class: 'form' },
        h('label', { for: 'in-name' }, 'Name'),
        h('input', { id: 'in-name', type: 'text', value: a.name, maxlength: 40, onchange: (e) => setActor('name', e.target.value.trim() || a.id) }),
        h('label', { for: 'in-char' }, 'Model'),
        h('select', { id: 'in-char', onchange: (e) => setActor('character', e.target.value) }, options([['m', 'Mannequin (UAL1)'], ['f', 'Mannequin F (UAL2)']], a.character)),
        h('label', { for: 'in-anim' }, 'Animation'),
        h('select', { id: 'in-anim', onchange: (e) => app.setBaseClip(a.id, e.target.value) }, options(clipNames, a.currentAnimation)),
        h('label', { for: 'in-emo' }, 'Emotion tag'),
        h('select', { id: 'in-emo', onchange: (e) => setActor('emotion', e.target.value) }, options(EMOTION_IDS.map((id) => [id, EMOTIONS[id].label]), a.emotion)),
        h('label', { for: 'in-pers' }, 'Personality'),
        h('input', { id: 'in-pers', type: 'text', value: a.personality, maxlength: 200, placeholder: 'e.g. jumpy, easily startled', onchange: (e) => setActor('personality', e.target.value) }),
        h('label', {}, 'Position'),
        h('div', { class: 'row' },
          numIn('in-x', a.position[0], -12, 12, 0.1, (v) => setActor('position', [v, 0, a.position[2]]), 'X'),
          numIn('in-z', a.position[2], -12, 12, 0.1, (v) => setActor('position', [a.position[0], 0, v]), 'Z'),
          numIn('in-rot', Math.round((a.rotation?.[1] || 0) * 180 / Math.PI), -180, 180, 5, (v) => setActor('rotation', [0, v * Math.PI / 180, 0]), 'Facing °')),
      ),
      h('p', { class: 'note' }, `Emotion tags are labels mapped to a transparent preset (base speed ×${EMOTIONS[a.emotion].speed}, head/chest posture). They do not add new motions. Drag an actor in the viewport to move it.`),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'danger', onclick: () => app.removeActor(a.id), disabled: app.scene.actors.length <= 1 }, `Remove ${a.name}`))),
      h('details', {}, h('summary', {}, 'Reaktionen bearbeiten'), rulesSection(a)),
      h('details', { id: 'director-notes' }, h('summary', {}, 'Regienotizen'), notesSection()),
      h('details', {}, h('summary', {}, 'Aktueller Zustand'), stateEl),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'ghost', onclick: () => document.getElementById('btn-director').click() }, 'Regie mit AI …')),
    ]);
    updateState();
  }

  // ---- persistent director notes (scene-wide) ----------------------------
  const linked = (sc, id) => ['actions', 'rules', 'constraints'].reduce((n, k) => n + (sc[k] || []).filter((x) => x.noteId === id).length, 0)
    + ((sc.notes || []).find((n) => n.id === id)?.patches?.length || 0);
  const setNote = (id, patch) => app.edit((s) => { Object.assign(s.notes.find((n) => n.id === id), patch); });
  const removeNote = (id) => app.edit((s) => {
    s.notes = s.notes.filter((n) => n.id !== id);
    for (const k of ['actions', 'rules', 'constraints']) if (s[k]) s[k] = s[k].filter((x) => x.noteId !== id);
  });
  function scopeLabel(n) {
    if (n.scope?.group) return n.scope.group === 'all' ? 'everyone' : `group ${n.scope.group}`;
    if (n.scope?.actors?.length) return n.scope.actors.map((id) => app.actorName(id)).join(', ');
    return 'scene';
  }
  function notesSection() {
    const notes = app.scene.notes || [];
    return h('div', { id: 'notes' },
      h('h3', {}, `Director notes · ${notes.length}`),
      notes.length ? h('ul', { class: 'note-list' }, notes.map((n) => h('li', { class: `dnote${n.enabled === false ? ' off' : ''}`, dataset: { note: n.id } },
        h('div', { class: 'dnote-head' },
          h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', checked: n.enabled !== false, 'aria-label': `Enable note ${n.id}`,
            onchange: (e) => { setNote(n.id, { enabled: e.target.checked }); app.toast(`${e.target.checked ? 'Enabled' : 'Disabled'} note — schedule recompiled.`); } }), h('span', { class: 'mono' }, n.id)),
          h('span', { class: `badge ${n.source === 'json' ? 'ai' : n.source || 'manual'}`, title: 'Provenance' }, SOURCE_LABEL[n.source] || n.source || 'manual'),
          h('button', { type: 'button', class: 'ghost', 'aria-label': `Delete note ${n.id}`, title: 'Delete the note and everything it added', onclick: () => removeNote(n.id) }, '✕')),
        h('textarea', { rows: 2, maxlength: 500, 'aria-label': `Text of note ${n.id}`, value: n.text,
          onchange: (e) => { const t = e.target.value.trim(); if (t && t !== n.text) setNote(n.id, { text: t, originalText: n.originalText || n.text }); } }),
        h('p', { class: 'note' }, `${scopeLabel(n)} · ${linked(app.scene, n.id)} linked change(s)${n.originalText ? ` · original: “${n.originalText}”` : ''}`))))
        : null,
      h('p', { class: 'note' }, 'Notes persist across replay and reload. Disabling a note removes its rules, actions and retimings from the schedule; deleting removes them from the scene. Add notes with the AI Director or by pasting JSON with a "note" field.'));
  }

  function numIn(id, value, min, max, step, onchange, label) {
    return h('input', { id, type: 'number', value: String(Math.round(value * 1000) / 1000), min, max, step, 'aria-label': label, title: label,
      onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onchange(Math.min(max, Math.max(min, v))); } });
  }

  function segmentSection() {
    const s = app.selectedSeg && app.schedule.segById.get(app.selectedSeg);
    if (!s || s.actorId !== app.selectedId) return null;
    if (s.kind === 'reaction') {
      const rule = app.scene.rules.find((r) => r.id === s.ruleId);
      return h('div', {},
        h('h3', {}, 'Selected reaction (derived)'),
        h('p', {}, rule ? describeRule(rule, app.scene) : s.ruleId),
        h('p', { class: 'note' }, `Starts at ${fmt(s.start)} s because ${s.cause} happens then${rule?.delayMs ? ` (+${rule.delayMs} ms)` : ''}. Move the source action or its marker to move this reaction.`));
    }
    const act = app.scene.actions.find((x) => x.id === s.id);
    if (!act) return null;
    const setAct = (fn) => app.edit((sc) => fn(sc.actions.find((x) => x.id === s.id)));
    const deps = app.schedule.segments.filter((x) => x.cause?.startsWith(`${s.id}@`)).length;
    if (act.type && act.type !== 'playAnimation') {
      const line = app.scene.dialogue?.find((l) => l.id === act.anchor?.lineId);
      const source = app.scene.actions.find((x) => x.id === act.anchor?.actionId);
      const title = act.label || (act.type === 'propState' ? (act.lit ? 'Anzünden' : 'Löschen') : null) || (act.type === 'visibility' ? (act.visible ? 'Erscheinen' : 'Verschwinden') : null) || { tableSlam: 'Tischschlag', reach: 'Greifen', point: 'Zeigen', putDown: 'Ablegen' }[act.gesture]
        || { walk: 'Bewegung', turn: 'Drehen', hold: 'Warten', release: 'Loslassen' }[act.type] || act.semantic || act.type;
      const linked = [...new Set(app.schedule.segments.filter((x) => x.cause?.startsWith(`${s.id}@`)).map((x) => x.ruleId))]
        .map((id) => app.scene.rules.find((r) => r.id === id)).filter(Boolean);
      return h('section', { class: 'moment-details', id: 'selected-moment' },
        h('h3', {}, title),
        h('p', { class: 'muted' }, line ? `Nach ${app.actorName(line.speaker)} · ${line.id} (${act.anchor.edge === 'end' ? 'Ende' : 'Beginn'})`
          : source ? `Nach ${app.actorName(source.actorId)} · ${act.anchor.event || 'complete'}` : `Beginn bei ${fmt(s.start)} s`),
        line ? h('blockquote', { class: 'moment-quote' }, line.text) : null,
        act.anchor ? h('div', { class: 'form' }, h('label', { for: 'act-offset' }, 'Versatz (s)'),
          numIn('act-offset', (act.anchor.offsetMs || 0) / 1000, -20, 20, 0.05, (v) => setAct((x) => { x.anchor.offsetMs = Math.round(v * 1000); }), 'Versatz in Sekunden')) : null,
        linked.length ? h('div', {}, h('h3', {}, 'Reaktionen'), h('ul', { class: 'moment-reactions' }, linked.map((r) => h('li', {}, r.label ||
          `${r.targetGroup ? 'Gruppe' : app.actorName(r.targetActorId)} · ${{ freeze: 'Bewegung stoppen', lookAt: 'Blick ausrichten', gesture: 'Geste' }[r.reaction.type] || r.reaction.type}`)))) : null,
        h('button', { type: 'button', id: 'moment-play', class: 'accent', onclick: () => app.workflow?.preview(s.start - 1.5, Math.max(s.end + 1, s.start + 4)) }, '▶ Moment abspielen'),
        h('details', { id: 'moment-properties' }, h('summary', {}, 'Aktion im Detail'),
          act.script ? h('p', { class: 'note' }, act.script) : null,
          h('p', { class: 'note' }, `${fmt(s.start)}–${fmt(s.end)} s · ${deps} verknüpfte Reaktionen`),
          h('button', { type: 'button', class: 'danger', onclick: () => {
            app.edit((sc) => { sc.actions = sc.actions.filter((x) => x.id !== s.id); });
            app.toast('Aktion entfernt. Abhängige Verweise in der Szenenprüfung kontrollieren; Undo stellt die Aktion wieder her.');
          } }, 'Aktion entfernen')));
    }
    return h('div', {},
      h('h3', {}, `Selected action · ${s.id}`),
      h('div', { class: 'form' },
        h('label', { for: 'act-clip' }, 'Clip'),
        h('select', { id: 'act-clip', onchange: (e) => setAct((x) => { x.clip = e.target.value; }) }, options(clipNames, act.clip)),
        h('label', {}, 'Start / speed'),
        h('div', { class: 'row' },
          numIn('act-start', act.start, 0, 120, 0.05, (v) => setAct((x) => { x.start = v; }), 'Start (s)'),
          numIn('act-speed', act.speed || 1, 0.25, 2, 0.05, (v) => setAct((x) => { x.speed = v; }), 'Speed'),
          numIn('act-rep', act.repeats || 1, 1, 20, 1, (v) => setAct((x) => { x.repeats = Math.round(v); }), 'Repeats')),
        h('label', {}, 'Duration'), h('span', { class: 'mono' }, `${fmt(s.duration)} s → ends ${fmt(s.end)} s · ${deps} dependent reaction(s)`),
      ),
      h('h3', {}, 'Markers'),
      ...(act.markers || []).map((m, i) => h('div', { class: 'form' },
        h('label', {}, `◆ ${m.id}`),
        h('div', { class: 'row' },
          numIn(`mk-${i}`, m.normalizedTime, 0, 1, 0.01, (v) => setAct((x) => { x.markers[i].normalizedTime = v; }), 'Normalized time 0–1'),
          h('span', { class: 'mono muted' }, `${fmt(s.start + m.normalizedTime * s.duration)} s`),
          h('button', { type: 'button', class: 'ghost danger', 'aria-label': `Delete marker ${m.id}`, onclick: () => setAct((x) => { x.markers.splice(i, 1); }) }, '✕')))),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', onclick: () => {
          const n = Math.min(1, Math.max(0, (app.time - s.start) / s.duration));
          const id = prompt('Marker id (e.g. impact, cue, wave):', 'cue');
          if (!id || !/^[A-Za-z0-9_-]{1,32}$/.test(id) || id === 'start' || id === 'complete') return id && app.toast('Invalid marker id', true);
          if ((act.markers || []).some((m) => m.id === id)) return app.toast('Marker exists', true);
          setAct((x) => { (x.markers ||= []).push({ id, label: id, normalizedTime: Math.round(n * 1000) / 1000 }); });
        } }, '+ Marker at playhead'),
        h('button', { type: 'button', class: 'danger', onclick: () => { app.edit((sc) => { sc.actions = sc.actions.filter((x) => x.id !== s.id); }); app.toast(`Deleted ${s.id}; rules triggered by it are now unresolved (see warnings).`); } }, 'Delete action')));
  }

  function rulesSection(a) {
    const incoming = app.scene.rules.filter((r) => r.targetActorId === a.id);
    const outgoing = app.scene.rules.filter((r) => r.trigger.actorId === a.id && r.targetActorId !== a.id);
    return h('div', {},
      h('h3', {}, `Reactions of ${a.name}`),
      incoming.length ? incoming.map(ruleCard) : h('p', { class: 'note' }, 'None yet.'),
      outgoing.length ? [h('h3', {}, `Others react to ${a.name}`), outgoing.map(ruleCard)] : null,
      addRuleForm(a));
  }

  function ruleCard(r) {
    const on = r.enabled !== false;
    const setRule = (fn) => app.edit((s) => fn(s.rules.find((x) => x.id === r.id)));
    return h('div', { class: `rule${on ? '' : ' off'}`, dataset: { rule: r.id } },
      h('div', { class: 'rule-text' }, describeRule(r, app.scene)),
      h('div', { class: 'rule-actions' },
        h('span', { class: `badge ${r.source === 'json' ? 'ai' : r.source || 'manual'}`, title: 'Provenance' }, SOURCE_LABEL[r.source] || 'manual'),
        h('span', { class: 'mono muted' }, r.id),
        h('label', { class: 'field-inline', style: { marginLeft: 'auto' } }, 'delay',
          h('input', { type: 'number', value: String(r.delayMs || 0), min: 0, max: 10000, step: 50, style: { width: '64px' }, 'aria-label': `Delay of ${r.id} in ms`,
            onchange: (e) => setRule((x) => { x.delayMs = Math.min(10000, Math.max(0, Number(e.target.value) || 0)); }) })),
        h('input', { type: 'checkbox', checked: on, title: 'Enabled', 'aria-label': `Enable ${r.id}`, onchange: (e) => setRule((x) => { x.enabled = e.target.checked; }) }),
        h('button', { type: 'button', class: 'ghost danger', 'aria-label': `Delete rule ${r.id}`, onclick: () => app.edit((s) => {
          s.rules = s.rules.filter((x) => x.id !== r.id && x.trigger.actionId !== reactionId(r.id));
        }) }, '✕')));
  }

  function triggerSources() {
    const out = app.scene.actions.map((x) => ({ id: x.id, actorId: x.actorId, label: `${app.actorName(x.actorId)} · ${x.clip} (${x.id})`,
      events: ['start', 'complete', ...(x.markers || []).map((m) => m.id)] }));
    for (const r of app.scene.rules) {
      const seg = app.schedule.segById.get(reactionId(r.id));
      if (!seg) continue;
      out.push({ id: seg.id, actorId: seg.actorId, label: `${app.actorName(seg.actorId)} · reaction ${r.id}`, events: ['start', 'complete', ...seg.markers.map((m) => m.id)] });
    }
    return out;
  }

  function addRuleForm(a) {
    const sources = triggerSources();
    if (!sources.length) return h('p', { class: 'note' }, 'Add a timed action first; rules react to its start, completion or markers.');
    const others = app.scene.actors.filter((x) => x.id !== a.id);
    const srcSel = h('select', { id: 'nr-src' }, options(sources.map((s) => [s.id, s.label])));
    const evSel = h('select', { id: 'nr-ev' });
    const typeSel = h('select', { id: 'nr-type' }, options(REACTION_TYPES.map((t) => [t, { playAnimation: 'play animation', lookAt: 'look at', freeze: 'freeze' }[t]])));
    const animSel = h('select', { id: 'nr-anim' }, options(clipNames, 'Hit_Chest'));
    const lookSel = h('select', { id: 'nr-look' }, options(others.map((x) => [x.id, x.name])));
    const durIn = h('input', { id: 'nr-dur', type: 'number', value: '2000', min: 100, max: 20000, step: 100, 'aria-label': 'Duration ms' });
    const delayIn = h('input', { id: 'nr-delay', type: 'number', value: '0', min: 0, max: 10000, step: 50, 'aria-label': 'Delay ms' });
    const syncEv = () => {
      const s = sources.find((x) => x.id === srcSel.value);
      evSel.replaceChildren(...options(s.events, s.events.find((e) => !['start', 'complete'].includes(e)) || 'start'));
    };
    const syncType = () => {
      animSel.parentElement.hidden = typeSel.value !== 'playAnimation';
      lookSel.parentElement.hidden = typeSel.value !== 'lookAt';
      durIn.parentElement.hidden = typeSel.value === 'playAnimation';
    };
    srcSel.onchange = syncEv; typeSel.onchange = syncType;
    syncEv();
    const add = () => {
      const s = sources.find((x) => x.id === srcSel.value);
      const reaction = { type: typeSel.value };
      if (reaction.type === 'playAnimation') reaction.animation = animSel.value;
      else reaction.durationMs = Number(durIn.value) || 2000;
      if (reaction.type === 'lookAt') reaction.targetActorId = lookSel.value;
      const res = validateDirection({ rules: [{ trigger: { actorId: s.actorId, actionId: s.id, event: evSel.value }, targetActorId: a.id, reaction, delayMs: Number(delayIn.value) || 0 }] },
        { scene: app.scene, clipDuration: app.clipDuration, clipMarkers: app.clipMarkers, source: 'manual' });
      if (!res.ok) return app.toast(res.errors.join(' '), true);
      app.commit(res.nextScene);
      if (res.warnings.length) app.toast(res.warnings[0]);
    };
    const wrap = (label, el) => h('div', { class: 'form' }, h('label', { for: el.id }, label), el);
    const det = h('details', { class: 'add' }, h('summary', {}, `+ Add reaction for ${a.name}`),
      wrap('When', srcSel), wrap('Event', evSel), wrap('Reaction', typeSel), wrap('Clip', animSel), wrap('Look at', lookSel),
      wrap('Duration ms', durIn), wrap('Delay ms', delayIn),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'accent', onclick: add }, 'Add rule')));
    queueMicrotask(syncType);
    return det;
  }

  let lastState = 0;
  function updateState() {
    if (!stateEl) return;
    const a = app.actor(app.selectedId);
    const st = app.states.get(a?.id);
    if (!a || !st) return;
    const seg = st.segmentId && app.schedule.segById.get(st.segmentId);
    const lines = [`t = ${fmt(app.time)} s`];
    if (st.frozenBy) lines.push(`FROZEN by ${st.frozenBy}`);
    if (seg) lines.push(`body: ${seg.clip} @ ${fmt(st.localTime)} s (${seg.kind === 'reaction' ? `reaction ${seg.ruleId} ← ${seg.cause}` : `action ${seg.id}`})`);
    else lines.push(`body: ${a.currentAnimation} (base, ${a.loop ? 'loop' : 'once'}) @ ${fmt(app.baseLocalTime(a.id))} s`);
    if (st.lookAt) lines.push(`look-at: ${app.actorName(st.lookAt.targetActorId)} (weight ${fmt(st.lookAt.weight)})`);
    lines.push(`emotion: ${a.emotion}`);
    const fired = app.schedule.events.filter((e) => e.actorId === a.id && e.kind === 'marker' && e.time <= app.time);
    if (fired.length) lines.push(`markers passed: ${fired.map((e) => `${e.label}@${fmt(e.time)}`).join(', ')}`);
    const deps = fired.flatMap((e) => dependentsOf(app.schedule, e.id));
    if (deps.length) lines.push(`triggered: ${deps.map((d) => `${app.actorName(d.actorId)} ${d.type}`).join(', ')}`);
    stateEl.textContent = lines.join('\n');
  }

  app.on('scene', render);
  app.on('select', render);
  app.on('frame', () => { const n = performance.now(); if (n - lastState > 100) { lastState = n; updateState(); } });
  render();
}
