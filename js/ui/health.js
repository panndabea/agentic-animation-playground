// Scene Health drawer (v9): runs the check registry on the active take, shows coverage honestly
// (passed / warning / error / unverified / not checked), links findings to scene content and offers
// fixes only as proposals that go through the Director preview and need confirmation.
import { h, fill } from './dom.js';
import { loadTtsSettings } from '../voice/tts.js';
import { runChecks, compareHealth, sceneHash, CATEGORY_LABEL } from '../core/checks.js';
import { resolutionDirection } from '../core/health.js';
import { takeTitle } from '../core/takes.js';

const $ = (id) => document.getElementById(id);
const ICON = { passed: '✓', warning: '!', error: '✕', unverified: '?', notChecked: '–' };
const LABEL = { passed: 'Passed', warning: 'Warning', error: 'Error', unverified: 'Unverified', notChecked: 'Not checked' };

export function initHealth(app) {
  const st = { report: null, selected: null, filter: 'all', compareWith: null, timer: 0 };
  const acks = () => (app.project ? (app.project.healthAcks ||= {}) : {});
  const ctxFor = (scene, schedule, take, stale, full) => ({ scene, schedule, project: app.project, take, stale, evaluateTake: (id) => app.takesUi?.evaluated(id) || null, base: app.base, clipDuration: app.clipDuration, clipInfo: (n) => app.lib?.clipMap.get(n), full, voice: app.generatedVoice && app.dialogue ? { mode: app.dialogue.prefs.mode, browserVoices: app.dialogue.browser.voices().map((x) => x.voiceURI), status: (l) => app.generatedVoice.status(l, scene), clip: (l) => app.generatedVoice.clipFor(l, scene) } : null, acks: acks(), revision: (Number(app.base?.meta?.revision) || 0) + (take?.rev || 0) });

  function run(full = false) {
    st.report = runChecks(ctxFor(app.scene, app.schedule, app.take(), app.stale, full));
    st.report.voiceSig = voiceSig();
    if (st.selected && !st.report.findings.some((f) => f.id === st.selected)) st.selected = null;
    app.emit('health', st.report);
    render();
    return st.report;
  }
  const voiceSig = () => (app.generatedVoice && app.dialogue ? `${app.dialogue.prefs.mode}|${loadTtsSettings().provider}|${app.generatedVoice.revision()}` : '');
  const isStale = () => !st.report || st.report.hash !== sceneHash(app.scene) || st.report.takeId !== (app.take()?.id || null) || st.report.voiceSig !== voiceSig();
  const isOpen = () => !$('health-drawer').hidden;

  function inspect(f) {
    if (f.time !== null && f.time !== undefined) app.seek(f.time);
    const a = f.entities.actions[0];
    if (a && app.schedule.segById.has(a)) { app.selectSeg(a); if (f.time == null) app.seek(app.schedule.segById.get(a).start); }
    if (f.entities.actors[0]) app.select(f.entities.actors[0]);
    if (f.entities.rules[0]) { const s = app.schedule.segments.find((x) => String(x.id).startsWith(`rx:${f.entities.rules[0]}`)); if (s) app.selectSeg(s.id); }
    st.selected = f.id; render();
  }

  function preview(f, r) {
    app.proposeDirection(r.direction.note ? r.direction : resolutionDirection(app.scene, f, r), 'health');
  }

  function findingView(f) {
    const sel = st.selected === f.id;
    return h('li', { class: `hf hf-${f.severity}${f.acknowledged ? ' hf-ack' : ''}${sel ? ' sel' : ''}`, dataset: { finding: f.id, check: f.checkId } },
      h('button', { type: 'button', class: 'linklike hf-head', onclick: () => inspect(f) },
        h('span', { class: `sev sev-${f.severity}` }, f.severity), ` ${f.title}`, f.acknowledged ? h('span', { class: 'chip' }, 'acknowledged') : null, f.provenance === 'approximate' ? h('span', { class: 'chip', title: 'Approximate geometric check' }, '≈') : null),
      h('p', { class: 'hf-text' }, f.text),
      sel ? h('div', { class: 'hf-detail' },
        h('p', { class: 'mono note' }, `${f.checkId} · ${f.provenance} · Take ${st.report.takeLabel || '–'} · rev ${f.revision}${f.time != null ? ` · t ${f.time.toFixed(2)} s` : ''}`),
        Object.entries(f.entities).some(([, v]) => v.length) ? h('p', { class: 'note' }, 'Affects: ', Object.entries(f.entities).filter(([, v]) => v.length).map(([k, v]) => `${k} ${v.join(', ')}`).join(' · ')) : null,
        f.evidence.length ? h('ul', { class: 'hf-evidence' }, f.evidence.map((e) => h('li', { class: 'mono' }, e))) : null,
        h('div', { class: 'btn-row' },
          f.resolutions.map((r) => h('button', { type: 'button', class: 'hf-fix', onclick: () => preview(f, r) }, `Preview fix: ${r.label}`)),
          f.severity !== 'error' ? h('button', { type: 'button', class: 'ghost hf-ack-btn', onclick: () => {
            if (f.acknowledged) delete acks()[f.id];
            else { const reason = prompt('Why is this intentional? (kept in the readiness report)', ''); if (reason === null) return; acks()[f.id] = { reason: reason.slice(0, 300), at: new Date().toISOString(), takeId: f.takeId }; }
            app.saveProject(); run(st.report.full);
          } }, f.acknowledged ? 'Remove acknowledgement' : 'Acknowledge as intentional') : h('span', { class: 'note' }, 'Errors cannot be acknowledged.'))) : null);
  }

  function compareView() {
    const others = app.takes().filter((t) => t.id !== app.take()?.id);
    if (!others.length) return null;
    const other = others.find((t) => t.id === st.compareWith);
    let body = null;
    if (other) {
      const ev = app.takesUi.evaluated(other.id);
      const ra = runChecks(ctxFor(ev.scene, ev.schedule, ev.take, ev.stale, st.report.full));
      const c = compareHealth(ra, st.report);
      const list = (title, xs, cls) => h('div', { class: `hc ${cls}` }, h('strong', {}, `${title} · ${xs.length}`), xs.length ? h('ul', {}, xs.slice(0, 20).map((f) => h('li', {}, `${f.title}: ${f.text}`))) : null);
      body = h('div', { id: 'health-compare' },
        list(`Introduced in Take ${app.take().label}`, c.introduced, 'hc-new'), list(`Resolved in Take ${app.take().label}`, c.resolved, 'hc-fixed'), list('Unchanged', c.unchanged, 'hc-same'),
        c.unverified.length ? h('p', { class: 'note' }, `Not verified in this run: ${c.unverified.join(', ')}`) : null);
    }
    return h('section', { class: 'health-cmp' }, h('label', { class: 'field-inline' }, 'Compare with',
      h('select', { id: 'health-compare-take', onchange: (e) => { st.compareWith = e.target.value || null; render(); } },
        h('option', { value: '' }, '—'), others.map((t) => h('option', { value: t.id, selected: t.id === st.compareWith }, takeTitle(t))))), body);
  }

  function exportReport() {
    const r = st.report; if (!r) return;
    const data = { format: 'agentic-animation-playground/readiness-report', version: 1, project: app.project?.title || null, scene: app.scene.meta?.title || null,
      take: app.take() ? { id: app.take().id, label: app.take().label, name: app.take().name } : null, revision: r.revision, sceneHash: r.hash, validatedAt: r.at, fullCheck: r.full,
      stale: isStale(), readiness: r.readiness.result, areas: r.readiness.areas, checks: r.checks,
      errors: r.findings.filter((f) => f.severity === 'error'), warnings: r.findings.filter((f) => f.severity === 'warning' && !f.acknowledged), info: r.findings.filter((f) => f.severity === 'info'),
      acknowledgedExceptions: r.findings.filter((f) => f.acknowledged).map((f) => ({ ...f, acknowledgement: acks()[f.id] })),
      unverified: r.checks.filter((c) => c.status === 'unverified' || c.status === 'notChecked').map((c) => ({ id: c.id, status: c.status, reason: c.reason })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: `readiness_${(app.project?.title || 'scene').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${app.take() ? `_take-${app.take().label.toLowerCase()}` : ''}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function render() {
    const chip = $('health-indicator');
    const r = st.report; const stale = isStale();
    if (chip) { chip.textContent = r ? `${stale ? 'Health: outdated' : r.readiness.result}` : 'Health'; chip.dataset.state = stale ? 'stale' : r ? r.readiness.result.replace(/\s+/g, '-').toLowerCase() : ''; }
    if (!isOpen()) return;
    if (!r) { fill($('health-body'), h('p', { class: 'note' }, 'Checking…')); return; }
    const count = (s) => r.checks.filter((c) => c.status === s).length;
    const shown = r.findings.filter((f) => st.filter === 'all' || f.severity === st.filter || (st.filter === 'ack' && f.acknowledged));
    const cats = [...new Set(r.checks.map((c) => c.category))];
    fill($('health-body'),
      h('div', { class: 'health-head' },
        h('div', {}, h('strong', {}, app.scene.meta?.title || 'Scene'), app.take() ? ` · ${takeTitle(app.take())}` : '', h('span', { class: 'mono note' }, ` · rev ${r.revision} · checked ${new Date(r.at).toLocaleTimeString()}${r.full ? ' (full)' : ' (quick)'}`)),
        h('div', { class: `readiness rd-${r.readiness.result.replace(/\s+/g, '-').toLowerCase()}`, id: 'health-readiness' }, r.readiness.result),
        stale ? h('p', { class: 'notice warn', id: 'health-stale' }, 'The scene changed since this check — results are outdated until it runs again.') : null,
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', id: 'health-run', onclick: () => run(false) }, 'Run quick check'),
          h('button', { type: 'button', id: 'health-full', class: 'accent', onclick: () => { fill($('health-body'), h('p', { class: 'note' }, 'Running full scene check…')); setTimeout(() => run(true), 30); } }, 'Run full scene check'),
          h('button', { type: 'button', id: 'health-export', class: 'ghost', onclick: exportReport }, 'Export report'))),
      h('div', { class: 'health-counts', id: 'health-counts' }, ['error', 'warning', 'passed', 'unverified', 'notChecked'].map((s) => h('span', { class: `hcnt st-${s}`, dataset: { status: s } }, `${ICON[s]} ${count(s)} ${LABEL[s]}`))),
      h('div', { class: 'health-areas' }, r.readiness.areas.map((a) => h('span', { class: `harea st-${a.status}`, title: a.checks.join(', ') }, `${ICON[a.status]} ${a.label}`))),
      h('div', { class: 'seg health-filter' }, [['all', 'All'], ['error', 'Errors'], ['warning', 'Warnings'], ['info', 'Info'], ['ack', 'Acknowledged']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st.filter === v), onclick: () => { st.filter = v; render(); } }, l))),
      h('div', { id: 'health-checks' }, cats.map((cat) => {
        const cs = r.checks.filter((c) => c.category === cat);
        return h('section', { class: 'hcat', dataset: { cat } }, h('h3', {}, CATEGORY_LABEL[cat] || cat),
          h('ul', { class: 'hchecks' }, cs.map((c) => {
            const fs = shown.filter((f) => f.checkId === c.id);
            return h('li', { class: `hcheck st-${c.status}`, dataset: { check: c.id, status: c.status } },
              h('div', {}, h('span', { class: 'hst' }, `${ICON[c.status]} ${LABEL[c.status]}`), ` ${c.title}`, c.mandatory ? h('span', { class: 'chip', title: 'Required for Ready' }, 'required') : null),
              c.reason ? h('p', { class: 'note' }, c.reason) : null,
              c.evidence?.length && st.selected === `check:${c.id}` ? h('ul', { class: 'hf-evidence' }, c.evidence.map((e) => h('li', { class: 'mono' }, e))) : c.evidence?.length ? h('button', { type: 'button', class: 'linklike note', onclick: () => { st.selected = `check:${c.id}`; render(); } }, 'Show evidence') : null,
              fs.length ? h('ul', { class: 'hfindings' }, fs.map(findingView)) : null);
          })));
      })),
      compareView());
  }

  const schedule = () => { clearTimeout(st.timer); st.timer = setTimeout(() => run(false), 400); };
  app.on('scene', schedule);
  app.on('take', schedule);
  app.on('voice-state', schedule);
  app.on('project', () => { st.compareWith = null; schedule(); });
  $('tab-health').addEventListener('click', () => setTimeout(() => { if (!st.report || isStale()) run(false); else render(); }));
  $('health-indicator')?.addEventListener('click', () => app.showDrawer('health'));
  setTimeout(() => run(false), 0);
  return { run, render, get report() { return st.report; }, isStale, inspect };
}
