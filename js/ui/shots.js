// Shot Planning drawer (v10): shot list (sortable/filterable table), inspector, storyboard grid and exports.
// Shots reference saved cameras + one take; frames are real Stage renders of that take's evaluated state.
import * as THREE from 'three';
import { h, fill } from './dom.js';
import { SHOT_TYPES, SHOT_STATUS, NOTE_KINDS, FRAME_KINDS, ensureShots, makeShot, duplicateShot, anchorEvents, resolveShot, frameTime, frameSignature, shotIssues, shotsCsv, fileSlug } from '../core/shots.js';
import { fovFromFocal } from '../core/camera.js';
import { PdfDoc, utf8 } from '../core/pdf.js';
import { zip } from '../core/zip.js';

const $ = (id) => document.getElementById(id);
const RES = { preview: [640, 360], standard: [1280, 720], high: [1920, 1080] };

// storyboard images live in IndexedDB (localStorage is too small); metadata stays in the project
const idb = (() => {
  let db = null;
  const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('aap-storyboard', 1); r.onupgradeneeded = () => r.result.createObjectStore('frames'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('frames', mode); const q = fn(t.objectStore('frames')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return { put: (k, v) => tx('readwrite', (s) => s.put(v, k)), get: (k) => tx('readonly', (s) => s.get(k)), del: (k) => tx('readwrite', (s) => s.delete(k)) };
})();

export function initShots(app) {
  const st = { view: 'list', selected: null, sort: null, filter: {}, res: 'standard', urls: new Map(), busy: null };
  const shots = () => (app.project ? ensureShots(app.project) : { list: [] });
  const list = () => shots().list;
  const sel = () => list().find((s) => s.id === st.selected) || null;
  const sceneNo = () => (app.scene.meta?.title || '').match(/Scene\s*(\d+)/i)?.[1] || '';
  const revision = (take) => (Number(app.base?.meta?.revision) || 0) + (take?.rev || 0);
  const evaluate = (id) => app.takesUi.evaluated(id);
  const camsOf = (s) => evaluate(s.takeId)?.scene.cameras || app.scene.cameras || [];
  const camOf = (s) => camsOf(s).find((c) => c.id === s.cameraSetupId) || null;
  const takeOf = (s) => app.takes().find((t) => t.id === s.takeId) || null;
  const ctx = (s) => ({ cameras: s ? camsOf(s) : app.scene.cameras, takes: app.takes(), evaluate, revision: revision(s ? takeOf(s) : app.take()), sceneTitle: app.scene.meta?.title || '' });
  const issuesOf = (s) => shotIssues(s, ctx(s));
  const save = (s) => { if (s) s.updatedAt = new Date().toISOString(); app.saveProject(); app.emit('shots'); render(); };
  const camLabel = (c) => (c ? `${c.setupId || c.name}${c.setupId && c.name ? ` · ${c.name}` : ''}` : '—');
  const fmtT = (v) => (v === null || v === undefined ? '—' : `${v.toFixed(2)} s`);

  function create(o = {}) {
    const take = app.take();
    const s = makeShot(list(), { sceneNo: sceneNo(), takeId: take?.id || null, sceneRevision: revision(take), cameraSetupId: app.selectedCameraId || app.scene.cameras?.[0]?.id || null,
      start: { type: 'time', t: Math.round(app.time * 100) / 100 }, end: { type: 'time', t: Math.round(Math.min(app.endTime(), app.time + 4) * 100) / 100 }, ...o });
    list().push(s); st.selected = s.id; st.view = 'list';
    app.showDrawer('shots'); save(s);
    return s;
  }
  /** From Timeline: selected segment → anchored to its start/complete events; otherwise playhead + 4 s. */
  function fromTimeline() {
    const seg = app.selectedSeg && app.schedule.segById.get(app.selectedSeg);
    const evs = seg ? app.schedule.events.filter((e) => e.segmentId === seg.id) : [];
    const a = evs.find((e) => e.event === 'start'); const b = [...evs].reverse().find((e) => e.event === 'complete') || evs[evs.length - 1];
    if (a && b && a !== b) return create({ name: seg.semantic || seg.id, start: { type: 'event', event: a.name, offset: 0 }, end: { type: 'event', event: b.name, offset: 0 }, subjectIds: seg.actorId ? [seg.actorId] : [], source: 'timeline' });
    return create({ source: 'timeline' });
  }

  // ---- capture ---------------------------------------------------------------
  function threeCam(c) {
    const cam = new THREE.PerspectiveCamera(fovFromFocal(c.focalLengthMm, { width: c.sensorWidthMm, height: c.sensorHeightMm }).vertical, c.sensorWidthMm / c.sensorHeightMm, c.near || 0.1, c.far || 1000);
    cam.position.fromArray(c.position); cam.rotation.set(c.rotation[0], c.rotation[1], c.rotation[2], 'YXZ'); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    return cam;
  }
  function renderFrame(s, t, res = st.res) {
    const ev = evaluate(s.takeId); const c = camOf(s);
    if (!ev || !c || t === null) throw new Error(!ev ? 'take missing' : !c ? 'camera missing' : 'no valid time');
    const [w, hh] = RES[res]; const a = c.sensorWidthMm / c.sensorHeightMm; const cw = Math.min(w, Math.round(hh * a));
    try {
      app.poseAt(ev.scene, ev.schedule, t);
      const cv = app.stage.capture(threeCam(c), cw, Math.round(cw / a), app.studio?.editorObjects() || []);
      return { canvas: cv, signature: frameSignature(ev.scene, ev.schedule, c, t) };
    } finally { app.hideCompareViews(); for (const v of app.views.values()) v.group.visible = true; app.seek(app.time); }
  }
  const toBlob = (cv, type = 'image/jpeg') => new Promise((res) => cv.toBlob(res, type, 0.88));
  async function capture(s, spec, { replace = null } = {}) {
    const frame = { id: replace?.id || `fr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, kind: spec.kind, event: spec.event, offset: spec.offset || 0, t: spec.t, label: spec.label || spec.kind, note: replace?.note || '', annotations: replace?.annotations || [], alternates: replace?.alternates || [] };
    const t = frameTime(frame, s, evaluate(s.takeId).schedule);
    const { canvas, signature } = renderFrame(s, t);
    const blob = await toBlob(canvas);
    if (!blob || blob.size < 1000) throw new Error('render produced an empty image');
    const key = `${s.id}/${frame.id}/${Date.now()}`;
    await idb.put(key, blob);
    if (replace) frame.alternates = [...frame.alternates, { imageKey: replace.imageKey, capturedAt: replace.capturedAt, signature: replace.signature }].slice(-3);
    Object.assign(frame, { imageKey: key, time: t, signature, capturedAt: new Date().toISOString(), takeId: s.takeId, cameraSetupId: s.cameraSetupId, revision: revision(takeOf(s)), width: canvas.width, height: canvas.height, res: st.res });
    if (replace) s.frames[s.frames.findIndex((f) => f.id === replace.id)] = frame; else s.frames.push(frame);
    st.urls.delete(key);
    save(s);
    return frame;
  }
  async function imageUrl(key) {
    if (!key) return null;
    if (st.urls.has(key)) return st.urls.get(key);
    const b = await idb.get(key).catch(() => null); if (!b) return null;
    const u = URL.createObjectURL(b); st.urls.set(key, u); return u;
  }
  function openInStage(s) {
    if (s.takeId && s.takeId !== app.take()?.id && takeOf(s)) app.setActiveTake(s.takeId);
    const r = resolveShot(s, evaluate(s.takeId)?.schedule || app.schedule);
    if (r.start !== null) app.seek(r.start);
    if (s.cameraSetupId) app.studio?.selectCamera(s.cameraSetupId);
  }

  // ---- views -----------------------------------------------------------------
  const statusOf = (s) => { const is = issuesOf(s); return is.some((x) => x.severity === 'error') ? 'error' : is.some((x) => x.severity === 'warning') ? 'warning' : 'ok'; };
  function rows() {
    let xs = list().map((s, i) => ({ s, i, cam: camOf(s), take: takeOf(s), r: evaluate(s.takeId) ? resolveShot(s, evaluate(s.takeId).schedule) : { duration: null } }));
    const f = st.filter;
    xs = xs.filter((x) => (!f.take || x.s.takeId === f.take) && (!f.camera || x.s.cameraSetupId === f.camera) && (!f.type || x.s.shotType === f.type) && (!f.status || x.s.status === f.status) && (!f.subject || x.s.subjectIds.includes(f.subject)));
    const key = { number: (x) => x.s.number, order: (x) => x.i, duration: (x) => x.r.duration ?? -1, camera: (x) => camLabel(x.cam), take: (x) => x.take?.label || '' }[st.sort?.by];
    if (key) xs = [...xs].sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * (st.sort.dir || 1));
    return xs;
  }
  function move(s, d) { const l = list(); const i = l.indexOf(s); const j = i + d; if (j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, s); save(s); }
  const opts = (vals, cur, labels = vals) => vals.map((v, i) => h('option', { value: v, selected: v === cur }, labels[i]));

  function listView() {
    const th = (by, label) => h('th', {}, by ? h('button', { type: 'button', class: 'linklike', dataset: { sort: by }, onclick: () => { st.sort = st.sort?.by === by ? { by, dir: -(st.sort.dir || 1) } : { by, dir: 1 }; render(); } }, `${label}${st.sort?.by === by ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : ''}`) : label);
    const filt = (k, label, vals, labels) => h('select', { 'aria-label': `Filter by ${label}`, dataset: { filter: k }, onchange: (e) => { st.filter[k] = e.target.value || null; render(); } }, h('option', { value: '' }, `${label}: all`), opts(vals, st.filter[k], labels));
    const cams = app.scene.cameras || [];
    return h('div', {},
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'shot-new', class: 'accent', onclick: () => create() }, '+ New shot'),
        h('button', { type: 'button', id: 'shot-from-timeline', onclick: fromTimeline, title: 'Uses the selected timeline segment (anchored to its events) or the playhead' }, 'From timeline')),
      h('div', { class: 'shot-filters' }, filt('take', 'Take', app.takes().map((t) => t.id), app.takes().map((t) => t.label)), filt('camera', 'Camera', cams.map((c) => c.id), cams.map(camLabel)),
        filt('type', 'Type', SHOT_TYPES), filt('status', 'Status', SHOT_STATUS), filt('subject', 'Subject', app.scene.actors.map((a) => a.id), app.scene.actors.map((a) => a.name))),
      list().length ? h('table', { class: 'shot-table', id: 'shot-table' },
        h('thead', {}, h('tr', {}, th('order', '#'), th('number', 'Shot'), h('th', {}, 'Name'), h('th', {}, 'Type'), th('camera', 'Camera'), h('th', {}, 'Lens'), th('take', 'Take'), th('duration', 'Duration'), h('th', {}, 'Subject'), h('th', {}, 'Status'), h('th', {}, ''))),
        h('tbody', {}, rows().map(({ s, i, cam, take, r }) => h('tr', { class: s.id === st.selected ? 'sel' : '', dataset: { shot: s.id, status: statusOf(s) }, onclick: (e) => { if (e.target.closest('input,select,button')) return; st.selected = s.id; render(); } },
          h('td', { class: 'mono' }, String(i + 1)), h('td', { class: 'mono' }, s.number),
          h('td', {}, h('input', { value: s.name, 'aria-label': 'Shot name', class: 'shot-name', onchange: (e) => { s.name = e.target.value.slice(0, 120) || s.name; save(s); } })),
          h('td', {}, h('select', { 'aria-label': 'Shot type', class: 'shot-type', onchange: (e) => { s.shotType = e.target.value; save(s); } }, opts(SHOT_TYPES, s.shotType))),
          h('td', {}, camLabel(cam) || `${s.cameraSetupId} (missing)`), h('td', {}, cam ? `${cam.focalLengthMm} mm` : '—'), h('td', {}, take ? take.label : '—'),
          h('td', { class: 'mono' }, r.duration !== null ? `${r.duration.toFixed(2)} s` : '—'), h('td', {}, s.subjectIds.join(', ') || '—'),
          h('td', {}, h('select', { 'aria-label': 'Planning status', class: 'shot-status', onchange: (e) => { s.status = e.target.value; save(s); } }, opts(SHOT_STATUS, s.status))),
          h('td', { class: 'nowrap' }, h('span', { class: `dot dot-${statusOf(s)}`, title: issuesOf(s).map((x) => x.text).join('\n') || 'No problems' }),
            h('button', { type: 'button', class: 'ghost icon', title: 'Move up (editorial order)', 'aria-label': `Move ${s.number} up`, onclick: () => move(s, -1) }, '↑'),
            h('button', { type: 'button', class: 'ghost icon', title: 'Move down', 'aria-label': `Move ${s.number} down`, onclick: () => move(s, 1) }, '↓')))))) : h('p', { class: 'note' }, 'No shots yet. Create one here, from a camera in Camera Studio (“Create shot from camera”) or from the timeline.'),
      sel() ? inspector(sel()) : null);
  }

  function boundaryEd(s, which) {
    const b = s[which]; const evs = anchorEvents(evaluate(s.takeId)?.schedule || app.schedule);
    const set = (nb) => { s[which] = nb; save(s); };
    return h('div', { class: 'shot-bound', dataset: { bound: which } },
      h('strong', {}, which === 'start' ? 'Start' : 'End'),
      h('select', { 'aria-label': `${which} type`, class: 'b-type', onchange: (e) => set(e.target.value === 'time' ? { type: 'time', t: resolveShot(s, evaluate(s.takeId)?.schedule || app.schedule)[which] ?? app.time } : { type: 'event', event: evs[0]?.name || '', offset: 0 }) },
        ['time', 'event'].includes(b.type) ? null : h('option', { value: '', selected: true, disabled: true }, 'Invalid — choose…'), opts(['time', 'event'], b.type, ['Absolute time', 'Semantic event'])),
      !['time', 'event'].includes(b.type) ? null : b.type === 'time' ? h('input', { type: 'number', step: 0.1, min: 0, value: b.t, class: 'b-time', 'aria-label': `${which} time (s)`, onchange: (e) => set({ type: 'time', t: Number(e.target.value) }) })
        : [h('select', { class: 'b-event', 'aria-label': `${which} event`, onchange: (e) => set({ type: 'event', event: e.target.value, offset: Number(b.offset) || 0 }) },
          evs.some((e) => e.name === b.event) ? null : h('option', { value: b.event, selected: true }, `${b.event} (missing)`), evs.map((e) => h('option', { value: e.name, selected: e.name === b.event }, `${e.name} · ${e.time.toFixed(2)} s`))),
        h('input', { type: 'number', step: 0.1, value: b.offset || 0, class: 'b-offset', 'aria-label': `${which} offset (s)`, onchange: (e) => set({ ...b, offset: Number(e.target.value) }) }), h('span', { class: 'note' }, 's offset')],
      h('button', { type: 'button', class: 'ghost', title: 'Set to the playhead', onclick: () => set(b.type === 'time' ? { type: 'time', t: Math.round(app.time * 100) / 100 } : b) }, b.type === 'time' ? 'Playhead' : null));
  }

  function inspector(s) {
    const cam = camOf(s); const take = takeOf(s); const ev = take ? evaluate(take.id) : null; const r = ev ? resolveShot(s, ev.schedule) : null;
    const is = issuesOf(s);
    return h('section', { class: 'shot-inspector', id: 'shot-inspector', dataset: { shot: s.id } },
      h('h3', {}, `${s.number} · ${s.name}`),
      h('div', { class: 'grid2' },
        h('label', {}, 'Camera', h('select', { id: 'shot-camera', onchange: (e) => { s.cameraSetupId = e.target.value; save(s); } }, cam ? null : h('option', { selected: true, value: s.cameraSetupId || '' }, `${s.cameraSetupId || 'none'} (missing)`), opts(camsOf(s).map((c) => c.id), s.cameraSetupId, camsOf(s).map(camLabel)))),
        h('label', {}, 'Take', h('select', { id: 'shot-take', onchange: (e) => { s.takeId = e.target.value; save(s); } }, take ? null : h('option', { selected: true, value: s.takeId || '' }, `${s.takeId || 'none'} (missing)`), opts(app.takes().map((t) => t.id), s.takeId, app.takes().map((t) => `${t.label} — ${t.name}`))))),
      cam ? h('p', { class: 'mono note', id: 'shot-cam-meta' }, `${cam.focalLengthMm} mm · sensor ${cam.sensorWidthMm} × ${cam.sensorHeightMm} mm · ${(cam.sensorWidthMm / cam.sensorHeightMm).toFixed(2)}:1 · pos ${cam.position.map((v) => v.toFixed(2)).join(', ')} · rot ${cam.rotation.map((v) => (v * 180 / Math.PI).toFixed(1)).join('°, ')}°`) : null,
      boundaryEd(s, 'start'), boundaryEd(s, 'end'),
      h('p', { class: 'mono', id: 'shot-range' }, r ? (r.ok ? `${fmtT(r.start)} → ${fmtT(r.end)} · ${r.duration.toFixed(2)} s` : r.problems.join(' ')) : 'Take missing'),
      h('label', { class: 'block' }, 'Subjects (actor ids, comma-separated)', h('input', { id: 'shot-subjects', value: s.subjectIds.join(', '), onchange: (e) => { s.subjectIds = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); save(s); } })),
      h('label', { class: 'block' }, 'Description', h('textarea', { id: 'shot-desc', rows: 2, value: s.description, onchange: (e) => { s.description = e.target.value.slice(0, 600); save(s); } })),
      h('details', {}, h('summary', {}, 'Notes'), NOTE_KINDS.map((k) => h('label', { class: 'block' }, k[0].toUpperCase() + k.slice(1), h('textarea', { rows: 1, dataset: { note: k }, value: s.notes[k] || '', onchange: (e) => { s.notes[k] = e.target.value.slice(0, 400); save(s); } })))),
      is.length ? h('ul', { class: 'shot-issues', id: 'shot-issues' }, is.map((x) => h('li', { class: `sev-${x.severity}` }, h('strong', {}, `${x.title}: `), x.text,
        x.title === 'Planned on an earlier scene revision' ? h('button', { type: 'button', class: 'linklike', onclick: () => { s.revisionAck = true; save(s); } }, ' Acknowledge') : null))) : h('p', { class: 'note' }, 'No problems found for this shot.'),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'shot-open', onclick: () => openInStage(s) }, 'Open in Stage'),
        h('button', { type: 'button', id: 'shot-dup', onclick: () => { const d = duplicateShot(list(), s); list().splice(list().indexOf(s) + 1, 0, d); st.selected = d.id; save(d); } }, 'Duplicate'),
        h('button', { type: 'button', class: 'danger', id: 'shot-del', onclick: () => { if (!confirm(`Delete ${s.number}? Cameras and takes stay.`)) return; for (const f of s.frames) idb.del(f.imageKey).catch(() => {}); list().splice(list().indexOf(s), 1); st.selected = null; save(null); } }, 'Delete')),
      h('h4', {}, 'Storyboard frames'),
      h('div', { class: 'btn-row' },
        h('select', { id: 'shot-res', 'aria-label': 'Capture resolution', onchange: (e) => { st.res = e.target.value; } }, opts(Object.keys(RES), st.res, Object.entries(RES).map(([k, [w, hh]]) => `${k} ${w}×${hh}`))),
        ['start', 'middle', 'end'].map((k) => h('button', { type: 'button', class: 'cap-btn', dataset: { kind: k }, onclick: () => run(capture(s, { kind: k })) }, `Capture ${k}`)),
        h('button', { type: 'button', class: 'cap-btn', dataset: { kind: 'custom' }, onclick: () => run(capture(s, { kind: 'custom', t: Math.round(app.time * 1000) / 1000, label: `t ${app.time.toFixed(2)} s` })) }, 'Capture playhead'),
        h('select', { id: 'shot-cap-event', 'aria-label': 'Capture at event', onchange: (e) => { if (e.target.value) run(capture(s, { kind: 'event', event: e.target.value, label: e.target.value })); } }, h('option', { value: '' }, 'Capture at event…'), anchorEvents(ev?.schedule || app.schedule).filter((e) => !/\.start$|\.complete$/.test(e.name)).map((e) => h('option', { value: e.name }, e.name)))),
      h('div', { class: 'sb-grid' }, s.frames.map((f) => panel(s, f, is))));
  }

  function panel(s, f, is = issuesOf(s)) {
    const cam = camOf(s); const take = takeOf(s); const outdated = is.some((x) => x.frameId === f.id);
    const img = h('img', { alt: `${s.number} ${f.label}`, class: 'sb-img' });
    imageUrl(f.imageKey).then((u) => { if (u) img.src = u; else img.replaceWith(h('div', { class: 'sb-missing' }, 'Image not available on this device')); });
    return h('figure', { class: `sb-panel${outdated ? ' outdated' : ''}`, dataset: { frame: f.id, shot: s.id }, onclick: (e) => { if (e.target.closest('button,textarea')) return; st.selected = s.id; if (st.view === 'board') render(); } },
      h('div', { class: 'sb-imgwrap' }, img, h('svg', { class: 'sb-ann', viewBox: '0 0 100 56.25', preserveAspectRatio: 'none' }, ...(f.annotations || []).map(annSvg))),
      h('figcaption', {},
        h('strong', {}, `${s.number} · ${s.name}`), ` · ${s.shotType}`,
        h('div', { class: 'mono note' }, `${app.scene.meta?.title || ''} · Take ${take?.label || '?'} · ${camLabel(cam)} · ${cam ? `${cam.focalLengthMm} mm` : ''} · ${f.kind === 'event' ? f.event : f.label} @ ${fmtT(f.time)}`),
        outdated ? h('p', { class: 'notice warn' }, 'Storyboard image captured from an earlier scene state.') : null,
        h('textarea', { rows: 1, placeholder: 'Panel note', value: f.note || '', 'aria-label': 'Panel note', onchange: (e) => { f.note = e.target.value.slice(0, 300); save(s); } }),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'ghost sb-recap', onclick: () => { if (confirm('Recapture this panel? The previous image is kept as an alternate.')) run(capture(s, f, { replace: f })); } }, 'Recapture'),
          h('button', { type: 'button', class: 'ghost', title: 'Add a text / arrow / circle annotation (stored separately from the image)', onclick: () => annotate(s, f) }, 'Annotate'),
          h('button', { type: 'button', class: 'ghost', onclick: async () => { const b = await idb.get(f.imageKey); if (b) download(b, `${pngBase(s, f)}.jpg`); } }, 'Download'),
          h('button', { type: 'button', class: 'ghost danger', onclick: () => { s.frames.splice(s.frames.indexOf(f), 1); idb.del(f.imageKey).catch(() => {}); save(s); } }, 'Remove'))));
  }
  function annSvg(a) {
    if (a.type === 'circle') return h('circle', { cx: a.x, cy: a.y, r: a.r || 6, fill: 'none', stroke: '#ffd400', 'stroke-width': 0.8 });
    if (a.type === 'arrow') return h('line', { x1: a.x, y1: a.y, x2: a.x2, y2: a.y2, stroke: '#ffd400', 'stroke-width': 0.8, 'marker-end': 'url(#)' });
    return h('text', { x: a.x, y: a.y, fill: '#ffd400', 'font-size': 4 }, a.text || '');
  }
  function annotate(s, f) {
    const kind = prompt('Annotation: text, arrow or circle', 'text'); if (!kind) return;
    const type = ['arrow', 'circle'].includes(kind.trim()) ? kind.trim() : 'text';
    const a = type === 'text' ? { type, x: 5, y: 8 + 5 * (f.annotations || []).length, text: (prompt('Text', '') || '').slice(0, 80) } : type === 'circle' ? { type, x: 50, y: 28, r: 8 } : { type, x: 30, y: 40, x2: 60, y2: 25 };
    f.annotations = [...(f.annotations || []), a]; save(s);
  }

  function boardView() {
    const order = shots().storyboardOrder?.filter((id) => list().some((s) => s.id === id)) || null;
    const ordered = order ? order.map((id) => list().find((s) => s.id === id)) : list();
    const panels = ordered.flatMap((s) => s.frames.map((f) => ({ s, f })));
    let dragId = null;
    return h('div', {},
      h('p', { class: 'note' }, order ? 'Custom presentation order (drag shots). ' : 'Follows the shot list order; drag a panel to use a custom order. ', order ? h('button', { type: 'button', class: 'linklike', onclick: () => { shots().storyboardOrder = null; save(null); } }, 'Reset to shot list order') : null),
      panels.length ? h('div', { class: 'sb-grid board', id: 'sb-board' }, panels.map(({ s, f }) => {
        const p = panel(s, f); p.draggable = true;
        p.addEventListener('dragstart', () => { dragId = s.id; });
        p.addEventListener('dragover', (e) => e.preventDefault());
        p.addEventListener('drop', (e) => { e.preventDefault(); if (!dragId || dragId === s.id) return; const ids = ordered.map((x) => x.id).filter((id) => id !== dragId); ids.splice(ids.indexOf(s.id), 0, dragId); shots().storyboardOrder = ids; save(null); });
        return p;
      })) : h('p', { class: 'note' }, 'No storyboard frames yet — select a shot and capture start / middle / end or an event.'));
  }

  // ---- export ----------------------------------------------------------------
  const pngBase = (s, f) => `${fileSlug(app.scene.meta?.title || 'scene')}_${fileSlug(s.number)}_${fileSlug(s.name)}_${fileSlug(f.label || f.kind)}_${fileSlug(f.id)}`;
  function download(blob, name) { const u = URL.createObjectURL(blob); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  const projSlug = () => fileSlug(app.project?.title || app.scene.meta?.title || 'project');
  function preflight() {
    const problems = []; let images = 0; let outdated = 0;
    for (const s of list()) {
      for (const x of issuesOf(s)) { if (x.severity !== 'info') problems.push(x); if (x.title === 'Storyboard frame outdated') outdated++; }
      images += s.frames.length;
      if (!s.frames.length) problems.push({ severity: 'info', title: 'No storyboard frames', text: `${s.number} has no storyboard frames.`, shotId: s.id });
    }
    return { problems, images, outdated, takes: [...new Set(list().map((s) => takeOf(s)?.label).filter(Boolean))] };
  }
  const shotsJson = () => ({ format: 'agentic-animation-playground/shots', version: 1, project: app.project?.title || null, scene: app.scene.meta?.title || null, sceneRevision: revision(app.take()), exportedAt: new Date().toISOString(),
    takes: app.takes().filter((t) => list().some((s) => s.takeId === t.id)).map((t) => ({ id: t.id, label: t.label, name: t.name })),
    cameras: (app.scene.cameras || []).filter((c) => list().some((s) => s.cameraSetupId === c.id)), storyboardOrder: shots().storyboardOrder || null,
    shots: list().map((s) => { const ev = evaluate(s.takeId); const r = ev ? resolveShot(s, ev.schedule) : null; return { ...s, resolved: r && { start: r.start, end: r.end, duration: r.duration, problems: r.problems }, frames: s.frames.map(({ alternates, ...f }) => ({ ...f, alternates: (alternates || []).length })) }; }) });
  async function frameBytes(f) { const b = await idb.get(f.imageKey).catch(() => null); return b ? new Uint8Array(await b.arrayBuffer()) : null; }

  async function storyboardPdf(perPage = 3, failures = []) {
    const doc = new PdfDoc(); const W = 842; const H = 595; const M = 36;
    const grid = { 2: [2, 1], 3: [3, 1], 6: [3, 2] }[perPage] || [3, 1];
    const panels = []; for (const s of (shots().storyboardOrder ? shots().storyboardOrder.map((id) => list().find((x) => x.id === id)).filter(Boolean) : list())) for (const f of s.frames) panels.push({ s, f });
    const cw = (W - 2 * M - (grid[0] - 1) * 14) / grid[0]; const ch = (H - 2 * M - 30 - (grid[1] - 1) * 14) / grid[1];
    for (let i = 0; i < panels.length; i++) {
      if (i % perPage === 0) { doc.addPage(W, H); doc.text(M, M, `${app.scene.meta?.title || 'Scene'} — Storyboard`, { size: 13, bold: true }); doc.text(W - M - 90, M, `Page ${Math.floor(i / perPage) + 1} / ${Math.ceil(panels.length / perPage)}`, { size: 9, color: [0.4, 0.4, 0.4] }); }
      const { s, f } = panels[i]; const k = i % perPage; const x = M + (k % grid[0]) * (cw + 14); const y = M + 18 + Math.floor(k / grid[0]) * (ch + 14);
      const imgH = Math.min(cw * 9 / 16, ch * 0.62); const bytes = await frameBytes(f);
      doc.rect(x, y, cw, imgH, { stroke: [0.7, 0.7, 0.7] });
      if (bytes) doc.image(bytes, x, y, cw, imgH); else { failures.push(`${s.number}/${f.label}`); doc.text(x + 8, y + imgH / 2, 'IMAGE MISSING', { size: 10, bold: true, color: [0.8, 0.2, 0.1] }); }
      const cam = camOf(s); const take = takeOf(s);
      let yy = y + imgH + 13;
      doc.text(x, yy, `${s.number} · ${s.name} · ${s.shotType}`, { size: 10, bold: true }); yy += 12;
      doc.text(x, yy, `Take ${take?.label || '?'} · ${camLabel(cam)} · ${cam ? `${cam.focalLengthMm} mm` : ''} · ${f.kind === 'event' ? f.event : f.label} @ ${fmtT(f.time)}`, { size: 7.5, color: [0.3, 0.3, 0.3] }); yy += 11;
      doc.para(x, yy, [s.description, f.note, s.notes?.intention].filter(Boolean).join(' — '), cw, { size: 8, maxY: y + ch - 4 });
    }
    if (!panels.length) { doc.addPage(W, H); doc.text(M, M, 'No storyboard frames captured.', { size: 12 }); }
    return doc.save({ title: `${app.scene.meta?.title || 'Scene'} storyboard` });
  }
  function shotListPdf() {
    const doc = new PdfDoc(); const W = 842; const H = 595; const M = 36;
    const cols = [['Shot', 42], ['Name', 150], ['Type', 52], ['Camera', 90], ['Lens', 46], ['Take', 70], ['Start', 48], ['End', 48], ['Dur.', 40], ['Subject', 70], ['Status', 58], ['Notes', 0]];
    cols[cols.length - 1][1] = W - 2 * M - cols.reduce((n, c) => n + c[1], 0);
    let y = 0;
    const head = () => { doc.addPage(W, H); doc.text(M, M, `${app.scene.meta?.title || 'Scene'} — Shot list`, { size: 13, bold: true }); y = M + 22; let x = M; for (const [n, w] of cols) { doc.text(x + 2, y, n, { size: 8.5, bold: true }); x += w; } doc.line(M, y + 4, W - M, y + 4); y += 16; };
    head();
    for (const s of list()) {
      const cam = camOf(s); const take = takeOf(s); const ev = evaluate(s.takeId); const r = ev ? resolveShot(s, ev.schedule) : {};
      const vals = [s.number, s.name, s.shotType, camLabel(cam), cam ? `${cam.focalLengthMm} mm` : '—', take ? `${take.label} ${take.name}` : '—', fmtT(r.start), fmtT(r.end), r.duration != null ? `${r.duration.toFixed(1)} s` : '—', s.subjectIds.join(', '), s.status, s.description];
      const wrapped = vals;
      const lines = Math.min(3, Math.max(1, Math.ceil((wrapped[11] || '').length / Math.max(10, cols[11][1] / 4.6))));
      if (y + lines * 10 > H - M) head();
      let x = M; vals.forEach((v, i) => { if (i === 11) doc.para(x + 2, y, v, cols[i][1] - 4, { size: 8, maxY: y + 20 }); else doc.text(x + 2, y, String(v).slice(0, Math.floor(cols[i][1] / 4.4)), { size: 8 }); x += cols[i][1]; });
      y += lines * 10 + 6; doc.line(M, y - 9, W - M, y - 9, { stroke: [0.85, 0.85, 0.85] });
    }
    return doc.save({ title: `${app.scene.meta?.title || 'Scene'} shot list` });
  }
  async function packageZip(onProgress = () => {}) {
    const files = []; const failures = []; const pf = preflight(); const names = [];
    const add = (name, data) => { files.push({ name, data }); names.push(name); };
    add('shot-list.csv', shotsCsv(list(), ctx()));
    add('shots.json', JSON.stringify(shotsJson(), null, 2));
    let n = 0; const total = list().reduce((k, s) => k + s.frames.length, 0);
    for (const s of list()) for (const f of s.frames) { onProgress(`Frame ${++n} / ${total}`); const b = await frameBytes(f); if (b) add(`storyboard/${pngBase(s, f)}.jpg`, b); else failures.push(`${s.number}/${f.label}`); }
    onProgress('Storyboard PDF'); add('storyboard.pdf', await storyboardPdf(3, []));
    add('shot-list.pdf', shotListPdf());
    const manifest = { format: 'agentic-animation-playground/production-package', version: 1, project: app.project?.title || null, scene: app.scene.meta?.title || null, sceneRevision: revision(app.take()), exportedAt: new Date().toISOString(),
      takes: shotsJson().takes, shots: list().map((s) => ({ id: s.id, number: s.number, name: s.name, takeId: s.takeId, cameraSetupId: s.cameraSetupId, frames: s.frames.map((f) => `storyboard/${pngBase(s, f)}.jpg`) })),
      files: [...names, 'manifest.json', 'README.txt'], complete: !failures.length && !pf.outdated && !pf.problems.some((p) => p.severity === 'error'),
      missing: failures, outdatedFrames: pf.outdated, problems: pf.problems.map((p) => `${p.severity}: ${p.text}`) };
    add('manifest.json', JSON.stringify(manifest, null, 2));
    add('README.txt', `${manifest.scene || 'Scene'} — production package\r\nExported ${manifest.exportedAt}\r\n\r\nshot-list.csv / shot-list.pdf: shot list\r\nstoryboard.pdf + storyboard/: storyboard frames (JPEG renders of the 3D scene)\r\nshots.json: shot data with camera/take/event references\r\nmanifest.json: contents, completeness and problems\r\n\r\n${manifest.complete ? 'All items included and current.' : `INCOMPLETE OR NEEDS REVIEW:\r\n${[...failures.map((f) => `missing image ${f}`), ...manifest.problems].join('\r\n')}`}\r\n`);
    return { bytes: zip(files.map((f) => ({ name: f.name, data: typeof f.data === 'string' ? utf8(f.data) : f.data }))), manifest };
  }
  function exportView() {
    const pf = preflight();
    const b = (id, label, fn) => h('button', { type: 'button', id, onclick: () => run(fn()) }, label);
    return h('div', { id: 'shot-export' },
      h('h3', {}, 'Export production package'),
      h('ul', { class: 'note' }, h('li', {}, `Scene: ${app.scene.meta?.title || '—'}`), h('li', {}, `Takes: ${pf.takes.join(', ') || '—'}`), h('li', {}, `Shots: ${list().length}`), h('li', {}, `Storyboard images: ${pf.images}${pf.outdated ? ` (${pf.outdated} outdated)` : ''}`), h('li', {}, 'Formats: CSV, JSON, JPEG frames, storyboard PDF, shot-list PDF, manifest')),
      pf.problems.length ? h('ul', { class: 'shot-issues', id: 'export-problems' }, pf.problems.map((p) => h('li', { class: `sev-${p.severity}` }, p.text))) : h('p', { class: 'note' }, 'No problems found.'),
      h('div', { class: 'btn-row' },
        b('export-zip', 'Export Production Package (ZIP)', async () => { const { bytes, manifest } = await packageZip((m) => { st.busy = m; renderBusy(); }); download(new Blob([bytes], { type: 'application/zip' }), `${projSlug()}_production-package.zip`); st.busy = manifest.complete ? 'Package exported.' : `Package exported — incomplete: ${manifest.missing.length} missing image(s), ${manifest.outdatedFrames} outdated, ${manifest.problems.length} problem(s). See README.txt.`; }),
        b('export-csv', 'Shot list CSV', async () => download(new Blob([shotsCsv(list(), ctx())], { type: 'text/csv;charset=utf-8' }), `${projSlug()}_shot-list.csv`)),
        b('export-json', 'Shots JSON', async () => download(new Blob([JSON.stringify(shotsJson(), null, 2)], { type: 'application/json' }), `${projSlug()}_shots.json`)),
        h('select', { id: 'export-pp', 'aria-label': 'Panels per page' }, opts(['2', '3', '6'], '3', ['2 per page', '3 per page', '6 per page'])),
        b('export-sb-pdf', 'Storyboard PDF', async () => { const fails = []; const pdf = await storyboardPdf(Number($('export-pp').value), fails); download(new Blob([pdf], { type: 'application/pdf' }), `${projSlug()}_storyboard.pdf`); if (fails.length) st.busy = `Missing images: ${fails.join(', ')}`; }),
        b('export-list-pdf', 'Shot list PDF', async () => download(new Blob([shotListPdf()], { type: 'application/pdf' }), `${projSlug()}_shot-list.pdf`)),
        b('export-print', 'Print storyboard…', async () => { st.view = 'board'; render(); document.body.classList.add('print-board'); setTimeout(() => { window.print(); document.body.classList.remove('print-board'); }, 200); })),
      h('p', { class: 'note', id: 'export-status', role: 'status' }, st.busy || ''));
  }
  function renderBusy() { const el = $('export-status') || $('shots-status'); if (el) el.textContent = st.busy || ''; }
  async function run(p) { try { st.busy = 'Working…'; renderBusy(); await p; if (st.busy === 'Working…') st.busy = ''; } catch (e) { st.busy = `Failed: ${e.message}`; } render(); }

  function render() {
    renderTimelineOverlay();
    if ($('shots-drawer').hidden) return;
    $('shots-count').textContent = String(list().length);
    for (const b of document.querySelectorAll('#shots-tabs [data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === st.view));
    fill($('shots-body'), st.view === 'board' ? boardView() : st.view === 'export' ? exportView() : listView(), st.view !== 'export' ? h('p', { class: 'note', id: 'shots-status', role: 'status' }, st.busy || '') : null);
  }
  function renderTimelineOverlay() { app.shotRanges = () => list().map((s) => { const ev = evaluate(s.takeId); const r = ev && s.takeId === app.take()?.id ? resolveShot(s, ev.schedule) : null; return r?.ok ? { id: s.id, label: s.number, start: r.start, end: r.end, selected: s.id === st.selected } : null; }).filter(Boolean); app.timelineRender?.(); }

  for (const b of document.querySelectorAll('#shots-tabs [data-view]')) b.onclick = () => { st.view = b.dataset.view; render(); };
  app.on('project', () => { st.selected = null; render(); });
  app.on('scene', render); app.on('take', render);
  return { render, create, fromTimeline, capture, packageZip, storyboardPdf, shotListPdf, get selected() { return sel(); }, select(id) { st.selected = id; render(); }, list };
}
