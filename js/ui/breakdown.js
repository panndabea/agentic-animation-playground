// Breakdown drawer: AI (or prepared) scene breakdown with evidence, findings
// review, asset mapping and assembly into the Stage. Source text is read-only here.
import { h, fill } from './dom.js';
import { aiService, parseModelJson, SCHEMAS } from '../core/ai.js';
import { breakdownMessages, validateBreakdown, assetFindings, SECTIONS } from '../core/breakdown.js';
import { BREAKDOWN90_RAW } from '../core/breakdown90.js';
import { MACBETH_BREAKDOWN_RAW } from '../core/breakdown-macbeth.js';
import { MACBETH_SOURCE } from '../core/macbeth-source.js';
import { currentRevision, sceneOf, diffBreakdowns } from '../core/project.js';
import { assemble, proposeMappings } from '../core/assemble.js';
import { ASSETS, assetById } from '../core/assets.js';
import { parseScreenplay } from '../core/screenplay.js';

const $ = (id) => document.getElementById(id);
const STEPS = ['Reading screenplay', 'Identifying scene elements', 'Checking consistency', 'Preparing breakdown'];
const CLASS_LABEL = { explicit: 'In script', inferred: 'AI inference', unresolved: 'Unresolved' };
const STATUS_LABEL = { open: 'Open', reviewed: 'Reviewed', unresolved: 'Kept unresolved' };
const MAP_LABEL = { matched: 'Asset matched', missing: 'Asset not found', group: 'Group', placeholder: 'Placeholder', omit: 'Leave out', manual: 'Chosen by director' };

export function initBreakdown(app, { show }) {
  const body = $('breakdown-body');
  let busy = null; let error = null; let warnings = []; let selected = null; let pending = null; let ctrl = null;

  const P = () => app.project;
  const bd = () => P()?.breakdown;
  const review = (id) => P().review[id] || { status: 'open' };
  const allFindings = () => (bd() ? [...bd().findings, ...assetFindings(bd(), P().mappings)] : []);
  const items = () => { const b = bd(); if (!b) return []; return [b.location, ...b.characters, ...b.setElements, ...b.props, ...b.dialogue, ...b.actions, ...allFindings()]; };

  async function analyze({ prepared = false } = {}) {
    const p = P(); const rev = currentRevision(p); const sc = sceneOf(p);
    if (!rev || !sc) { error = 'Add a screenplay first (Script).'; return render(); }
    const text = rev.text.slice(sc.start, sc.end);
    if (!prepared && !aiService.hasKey()) { error = `AI analysis needs an API key for ${aiService.active().label}. Enter it in AI Providers or the Director drawer (kept in memory by default), or create the breakdown manually.`; return render(); }
    error = null; warnings = []; busy = { step: 0 }; render();
    let raw; let model = ''; let ai = null;
    try {
      if (prepared) {
        if (p.template === 'macbeth' && rev.text !== MACBETH_SOURCE) throw new Error('Der vorbereitete Breakdown gehört zum unveränderten Macbeth-Original.');
        raw = structuredClone(p.template === 'macbeth' ? MACBETH_BREAKDOWN_RAW : BREAKDOWN90_RAW);
      }
      else {
        ctrl = new AbortController();
        model = aiService.modelFor('screenplay_breakdown');
        busy = { step: 1 }; render();
        const r = await aiService.generate({ task: 'screenplay_breakdown', model, messages: breakdownMessages(text, { heading: sc.heading }), schema: SCHEMAS.breakdown, signal: ctrl.signal, temperature: 0.1 });
        const reply = r.text; ai = r.provenance;
        busy = { step: 2 }; render();
        raw = parseModelJson(reply);
      }
      busy = { step: 3 }; render();
      const res = validateBreakdown(raw, { text: rev.text, range: [sc.start, sc.end], revisionId: rev.id, model, origin: prepared ? 'curated' : 'ai' });
      if (!res.ok) throw new Error(`The model answer did not match the breakdown format: ${res.errors.join(' ')}`);
      warnings = res.warnings;
      if (ai) res.breakdown.ai = { provider: ai.provider, providerLabel: ai.providerLabel, model: ai.model, task: ai.task, at: ai.at, status: 'ok' };
      const prev = p.breakdown;
      if (prev && prev.revisionId !== rev.id) { pending = { next: res.breakdown, diff: diffBreakdowns(prev, res.breakdown), accepted: new Set() }; pending.diff.forEach((d, i) => pending.accepted.add(i)); }
      else { p.breakdown = res.breakdown; p.mappings = proposeMappings(res.breakdown, p.mappings); }
      app.projectChanged();
    } catch (err) {
      error = err.name === 'AbortError' ? 'Analysis cancelled. The screenplay is unchanged.' : `Analysis failed: ${err.message}. The screenplay is unchanged; retry or build the breakdown by hand.`;
    } finally { busy = null; ctrl = null; render(); }
  }

  function applyDiff() {
    const p = P(); const { next, diff, accepted } = pending; const merged = structuredClone(p.breakdown);
    for (const [i, d] of diff.entries()) {
      if (!accepted.has(i)) continue;
      const list = merged[d.section];
      const at = list.findIndex((x) => x.id === d.id);
      if (d.change === 'removed') { if (at >= 0) list.splice(at, 1); } else if (at >= 0) list[at] = d.item; else list.push(d.item);
    }
    Object.assign(merged, { revisionId: next.revisionId, createdAt: next.createdAt, model: next.model, origin: next.origin, outdated: false, location: next.location, ...(next.ai ? { ai: next.ai } : {}) });
    p.breakdown = merged; p.mappings = proposeMappings(merged, p.mappings); pending = null;
    app.projectChanged(); app.toast(`Applied ${accepted.size} of ${diff.length} change(s). The stage is unchanged until you assemble again.`);
  }

  function manualBreakdown() {
    const p = P(); const rev = currentRevision(p); const sc = sceneOf(p);
    const chars = [...new Set((sc?.elements || []).filter((e) => e.type === 'character').map((e) => e.speaker.replace(/\s*\(.*\)$/, '')))];
    const raw = { scene: { title: sc?.heading || '', location: { name: sc?.heading || 'Location', classification: 'explicit', evidence: sc ? [{ excerpt: sc.heading }] : [] } },
      characters: chars.map((n) => ({ name: n[0] + n.slice(1).toLowerCase(), speaking: true, kind: 'individual', classification: 'explicit', evidence: [{ excerpt: n }] })), props: [], setElements: [], actions: [], dialogue: [], findings: [] };
    const res = validateBreakdown(raw, { text: rev?.text || '', range: sc ? [sc.start, sc.end] : undefined, revisionId: rev?.id, origin: 'director' });
    p.breakdown = res.breakdown; p.mappings = proposeMappings(res.breakdown, p.mappings); error = null;
    app.projectChanged(); app.toast('Manual breakdown started from the speaking cues. Add or edit items below.');
  }

  function doAssemble() {
    const p = P();
    if (p.template === 'macbeth' && currentRevision(p)?.text === MACBETH_SOURCE) return app.buildMacbeth();
    const res = assemble({ project: p, breakdown: bd(), mappings: p.mappings, baseScene: app.scene, parsedScene: sceneOf(p) });
    p.links = res.links; p.assembly = { report: res.report, at: new Date().toISOString(), revisionId: bd().revisionId };
    app.checkpoint();
    app.commit(res.scene, { record: false });
    app.seek(0);
    app.select(app.scene.actors[0]?.id);
    app.projectChanged();
    const open = allFindings().filter((f) => review(f.id).status !== 'reviewed').length;
    app.toast(`Assembled: ${res.report.filter((r) => /template|created|linked|matched/.test(r.status)).length} element(s) on stage, ${res.report.filter((r) => /placeholder/.test(r.status)).length} placeholder(s).${open ? ` ${open} finding(s) still open.` : ''} Undo reverts it.`);
    show('breakdown');
  }

  // ---- linking -----------------------------------------------------------
  const itemsAt = (s, e) => items().filter((x) => (x.evidence || []).some((ev) => ev.located && ev.start < e && ev.end > s));
  function selectItem(id) {
    selected = id; render();
    const it = items().find((x) => x.id === id);
    const target = P().links?.[id]?.find((t) => t.startsWith('actor:'));
    if (target) app.select(target.slice(6));
    const first = it?.evidence?.find((e) => e.located);
    if (first) body.querySelector(`[data-ev-start="${first.start}"]`)?.scrollIntoView({ block: 'center' });
  }

  // ---- render -------------------------------------------------------------
  function badge(cls) { return h('span', { class: `src src-${cls}`, title: CLASS_LABEL[cls] }, CLASS_LABEL[cls]); }
  function evidenceBadge(x) {
    if (x.evidenceStatus === 'not-found') return h('span', { class: 'src src-warn', title: 'At least one quoted excerpt is not in the screenplay' }, 'Excerpt not found');
    if (x.evidenceStatus === 'none') return h('span', { class: 'src src-warn' }, 'No source');
    return null;
  }
  function sourcePane(rev, sc) {
    const sel = items().find((x) => x.id === selected);
    const marks = [];
    for (const x of items()) for (const ev of x.evidence || []) if (ev.located) marks.push({ ...ev, id: x.id, cls: x.type ? 'finding' : x.classification, on: x.id === selected });
    marks.sort((a, b) => (b.on - a.on) || a.start - b.start || b.end - a.end);
    const chosen = [];
    for (const m of marks) if (!chosen.some((c) => c.start < m.end && m.start < c.end)) chosen.push(m);
    chosen.sort((a, b) => a.start - b.start);
    const out = []; let pos = sc.start;
    for (const m of chosen) {
      if (m.start < pos) continue;
      out.push(rev.text.slice(pos, m.start));
      out.push(h('mark', { class: `ev ev-${m.cls}${m.on ? ' on' : ''}`, dataset: { evStart: m.start, item: m.id }, tabindex: '0', onclick: () => selectItem(m.id), onkeydown: (e) => { if (e.key === 'Enter') selectItem(m.id); } }, rev.text.slice(m.start, m.end)));
      pos = m.end;
    }
    out.push(rev.text.slice(pos, sc.end));
    return h('section', { class: 'bd-source', 'aria-label': 'Screenplay source with evidence' },
      h('h3', {}, `Source · ${rev.id}${sel ? ` · ${sel.name || sel.title}` : ''}`), h('pre', { class: 'bd-text' }, out));
  }
  function row(x, section) {
    const m = P().mappings?.[x.id]; const linked = P().links?.[x.id];
    const meta = [];
    if (section === 'characters') meta.push(x.kind === 'group' ? `group${x.count ? ` of ${x.count}` : ''}` : 'individual', x.speaking ? 'speaking' : 'non-speaking');
    if (section === 'props' && x.usedBy?.length) meta.push(`used by ${x.usedBy.join(', ')}`);
    if (section === 'dialogue') meta.push(x.speakerName || x.speaker || '');
    if (section === 'actions' && x.actor) meta.push(`${x.kind} · ${x.actor}`);
    return h('li', { class: `bd-item${selected === x.id ? ' on' : ''}`, dataset: { item: x.id } },
      h('button', { type: 'button', class: 'bd-open', onclick: () => selectItem(x.id) },
        h('strong', {}, x.name || x.text || x.description || x.id), meta.length ? h('span', { class: 'muted' }, ` · ${meta.join(' · ')}`) : null),
      h('div', { class: 'bd-badges' }, badge(x.classification), evidenceBadge(x),
        m ? h('span', { class: `src src-lib map-${m.status}`, title: m.assetId ? assetById(m.assetId)?.label : '' }, m.status === 'matched' || m.status === 'manual' ? (assetById(m.assetId)?.label || MAP_LABEL[m.status]) : MAP_LABEL[m.status]) : null,
        linked ? h('span', { class: 'src src-stage' }, `on stage: ${linked.map((l) => l.split(':')[1]).slice(0, 3).join(', ')}${linked.length > 3 ? '…' : ''}`) : null),
      selected === x.id ? detail(x, section) : null);
  }
  function detail(x, section) {
    const p = P(); const m = p.mappings?.[x.id];
    const kinds = { characters: ['Actors'], props: ['Props', 'Furniture'], setElements: ['Furniture', 'Architecture', 'Props'], location: ['Environments'] }[section];
    return h('div', { class: 'bd-detail' },
      x.description ? h('p', {}, x.description) : null,
      x.actions?.length ? h('p', { class: 'muted' }, `Actions: ${x.actions.join('; ')}`) : null,
      (x.evidence || []).map((ev) => h('blockquote', { class: ev.located ? '' : 'warn' }, `“${ev.excerpt}”`, ev.located ? null : ' — not found in the screenplay')),
      kinds && m && m.status !== 'group' ? h('label', { class: 'field-inline' }, 'Asset',
        h('select', { 'aria-label': `Asset for ${x.name}`, onchange: (e) => { const v = e.target.value; p.mappings[x.id] = { ...m, decided: true, status: v === 'placeholder' ? 'placeholder' : v === 'omit' ? 'omit' : 'manual', assetId: /^(placeholder|omit)$/.test(v) ? null : v }; app.projectChanged(); } },
          h('option', { value: 'placeholder', selected: m.status === 'placeholder' || m.status === 'missing' }, 'Placeholder (labelled, no interactions)'),
          h('option', { value: 'omit', selected: m.status === 'omit' }, 'Leave out'),
          ASSETS.filter((a) => kinds.includes(a.category)).map((a) => h('option', { value: a.id, selected: m.assetId === a.id && m.status !== 'placeholder' }, `${a.category} · ${a.label}`)))) : null,
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', onclick: () => editItem(x, section) }, 'Edit'),
        x.origin !== 'library' ? h('button', { type: 'button', class: 'ghost danger', onclick: () => { p.breakdown[section] = p.breakdown[section].filter((y) => y.id !== x.id); selected = null; app.projectChanged(); } }, 'Remove') : null));
  }
  function editItem(x, section) {
    const name = prompt('Name / title', x.name || x.title || x.text || '');
    if (name === null) return;
    const desc = prompt('Description', x.description || '');
    const list = section === 'location' ? null : P().breakdown[section];
    const it = list ? list.find((y) => y.id === x.id) : P().breakdown.location;
    if (!it) return;
    if ('title' in it) it.title = name; else if ('text' in it && !('name' in it)) it.text = name; else it.name = name;
    if (desc !== null) it.description = desc;
    it.editedBy = 'director';
    app.projectChanged();
  }
  function addItem(section) {
    const name = prompt(`New ${section === 'characters' ? 'character' : section.replace(/s$/, '')} name`);
    if (!name) return;
    const b = P().breakdown; let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || 'item'; while (items().some((x) => x.id === id)) id += '_2';
    const base = { id, name, description: '', classification: 'explicit', evidence: [], evidenceStatus: 'none', origin: 'director', status: 'open' };
    b[section].push(section === 'characters' ? { ...base, kind: 'individual', count: null, speaking: false, actions: [] } : section === 'props' ? { ...base, usedBy: [], actions: [] } : base);
    P().mappings = proposeMappings(b, P().mappings); app.projectChanged();
  }
  function findingCard(f) {
    const r = review(f.id);
    const set = (patch) => { P().review[f.id] = { ...r, ...patch, at: new Date().toISOString() }; app.projectChanged(); };
    return h('li', { class: `finding f-${f.type}${selected === f.id ? ' on' : ''}`, dataset: { finding: f.id } },
      h('div', { class: 'f-head' }, h('strong', {}, f.title), h('span', { class: `f-status s-${r.status}` }, STATUS_LABEL[r.status] || r.status)),
      h('div', { class: 'bd-badges' }, h('span', { class: 'src src-type' }, f.type.replace(/_/g, ' ')), f.origin === 'library' ? h('span', { class: 'src src-lib' }, 'Asset library') : badge(f.classification), evidenceBadge(f)),
      h('p', {}, f.description),
      f.suggestedAction ? h('p', { class: 'muted' }, `Suggested: ${f.suggestedAction}`) : null,
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', onclick: () => selectItem(f.id) }, 'View evidence'),
        h('button', { type: 'button', 'aria-pressed': String(r.status === 'reviewed'), onclick: () => set({ status: 'reviewed' }) }, 'Mark reviewed'),
        h('button', { type: 'button', 'aria-pressed': String(r.status === 'unresolved'), onclick: () => set({ status: 'unresolved' }) }, 'Keep unresolved'),
        h('button', { type: 'button', onclick: () => noteFor(f) }, 'Add Director Note')),
      selected === f.id ? h('div', { class: 'bd-detail' }, (f.evidence || []).map((ev) => h('blockquote', {}, `“${ev.excerpt}”`))) : null,
      r.note ? h('p', { class: 'note' }, `Director note: ${r.note}`) : null);
  }
  function noteFor(f) {
    const t = prompt(`Director note on “${f.title}”`, review(f.id).note || '');
    if (t === null) return;
    P().review[f.id] = { ...review(f.id), note: t.slice(0, 500) }; app.projectChanged();
  }

  function render() {
    const p = P(); if (!p) return;
    const rev = currentRevision(p); const sc = sceneOf(p); const b = p.breakdown;
    if (busy) {
      fill(body, h('div', { class: 'bd-progress', role: 'status', 'aria-live': 'polite', id: 'bd-progress' },
        h('ol', {}, STEPS.map((s, i) => h('li', { class: i < busy.step ? 'done' : i === busy.step ? 'now' : '' }, s))),
        h('p', { class: 'muted' }, 'Steps follow the actual request; there is no time estimate.'),
        h('button', { type: 'button', onclick: () => ctrl?.abort(), disabled: !ctrl }, 'Cancel')));
      return;
    }
    const actions = h('div', { class: 'btn-row' },
      h('button', { type: 'button', class: b ? '' : 'accent', id: 'bd-analyze', disabled: !sc, onclick: () => analyze() }, b ? 'Re-analyse with AI' : 'Analyze with AI'),
      ['scene90', 'macbeth'].includes(p.template) ? h('button', { type: 'button', id: 'bd-prepared', disabled: !sc, onclick: () => analyze({ prepared: true }), title: 'A breakdown written by hand for this example. Not AI output.' }, p.template === 'macbeth' ? 'Vorbereiteten Quellen-Breakdown verwenden' : 'Use prepared example breakdown') : null,
      !b ? h('button', { type: 'button', id: 'bd-manual', disabled: !sc, onclick: manualBreakdown }, 'Create manually') : null,
      b ? h('button', { type: 'button', class: 'accent', id: 'bd-assemble', onclick: doAssemble }, p.assembly ? 'Assemble again' : 'Assemble from Breakdown') : null);
    const head = [
      error ? h('div', { class: 'notice err', role: 'alert', id: 'bd-error' }, error) : null,
      warnings.length ? h('details', { class: 'notice warn' }, h('summary', {}, `${warnings.length} validation warning(s)`), h('ul', {}, warnings.map((w) => h('li', {}, w)))) : null,
      b?.outdated ? h('div', { class: 'notice warn', id: 'bd-outdated' }, `Outdated: made from ${b.revisionId}, the screenplay is now ${rev?.id}. Re-analyse to review the differences.`) : null,
      b ? h('p', { class: 'muted', id: 'bd-origin' }, b.origin === 'curated' ? 'Prepared example breakdown (written by hand, not AI output).' : b.origin === 'director' ? 'Manual breakdown.' : `AI breakdown · ${b.model} · ${new Date(b.createdAt).toLocaleString()}`) : null,
      actions].filter(Boolean);
    if (pending) {
      fill(body, ...head, h('section', { class: 'bd-diff', id: 'bd-diff' }, h('h3', {}, `Differences after re-analysis (${pending.diff.length})`),
        pending.diff.length ? h('ul', {}, pending.diff.map((d, i) => h('li', {}, h('label', { class: 'field-inline' },
          h('input', { type: 'checkbox', checked: pending.accepted.has(i), onchange: (e) => { e.target.checked ? pending.accepted.add(i) : pending.accepted.delete(i); } }),
          h('span', { class: `chg chg-${d.change}` }, d.change), ` ${d.section}: ${d.item.name || d.item.title || d.item.text || d.id}`)))) : h('p', {}, 'No differences.'),
        h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'accent', id: 'bd-apply-diff', onclick: applyDiff }, 'Apply selected changes'), h('button', { type: 'button', onclick: () => { pending = null; render(); } }, 'Discard'))));
      return;
    }
    if (!b || !rev || !sc) {
      fill(body, ...head, h('p', { class: 'note' }, sc ? 'No breakdown yet. The AI reads the selected scene and lists cast, set, props, dialogue, actions and possible inconsistencies, each with a quoted source. Nothing changes until you assemble.' : 'This project has no screenplay. Open Script to add one, or keep building by hand on the Stage.'));
      return;
    }
    const finds = allFindings();
    const openN = finds.filter((f) => review(f.id).status !== 'reviewed').length;
    const lists = SECTIONS.map(([k, label]) => {
      if (k === 'findings') return h('section', { class: 'bd-sec', id: 'bd-findings' }, h('h3', {}, `${label} (${finds.length})`),
        openN ? h('p', { class: 'note', id: 'bd-findings-summary' }, `${openN} finding(s) require attention. You may continue and resolve them later.`) : null,
        h('ul', { class: 'findings' }, finds.map(findingCard)));
      const list = k === 'location' ? [b.location] : b[k];
      return h('section', { class: 'bd-sec', id: `bd-${k}` }, h('h3', {}, `${label} (${list.length})`, k !== 'location' ? h('button', { type: 'button', class: 'ghost', 'aria-label': `Add to ${label}`, onclick: () => addItem(k) }, '+') : null),
        h('ul', { class: 'bd-list' }, list.map((x) => row(x, k))));
    });
    fill(body, ...head, h('div', { class: 'bd-split' }, sourcePane(rev, sc), h('section', { class: 'bd-struct', 'aria-label': 'Structured breakdown' }, lists)),
      p.assembly ? assemblyReport(p) : null);
  }
  function assemblyReport(p) {
    const r = p.assembly.report;
    return h('details', { class: 'bd-report', id: 'bd-report' }, h('summary', {}, `Last assembly: ${r.length} element(s)`),
      h('ul', {}, r.map((x) => h('li', {}, h('span', { class: `src map-${/placeholder|limit/.test(x.status) ? 'missing' : 'matched'}` }, x.status), ` ${x.name}`))));
  }

  return { render, analyze, itemsAt, selectItem, get selected() { return selected; } };
}
