// Motion Studio (v10.3): live webcam capture → calibrated retargeting onto a scene actor, recorder with
// countdown, non-destructive review (trim / smoothing / speed / markers), Personal Motion Library and
// assignment of recorded motions as ordinary timeline actions. Webcam video is never stored.
import * as THREE from 'three';
import { h, options, fill } from './dom.js';
import { mediaPipeToBody, regionsVisible, POSE_CONNECTIONS } from '../mocap/landmarks.js';
import { LandmarkFilter } from '../mocap/filter.js';
import { rigDefinitionFromModel, rigSignature } from '../mocap/rig.js';
import { Retargeter } from '../mocap/retarget.js';
import { Calibrator, serializeCalibration } from '../mocap/calibrate.js';
import { motionFromSamples, processed, addMarker, findGaps, validateMotion, clipName, clipMarkersOf, MARKER_TYPES, SMOOTHING, CATEGORIES, MAX_SECONDS } from '../mocap/motion.js';
import { motionStore, registerMotion, unregisterMotion } from '../mocap/library.js';
import { WebcamSource, SyntheticSource, listCameras } from '../mocap/sources.js';
import { processedRoot } from '../mocap/root-motion.js';
import { pathForActor, motionPathReview } from './motionpath.js';
import { printableMarkerHtml } from '../tracking/providers.js';
import { loadAruco } from '../net/vendor.js';

export function initMotionStudio(app) {
  const body = document.getElementById('motion-body');
  const video = h('video', { id: 'mocap-video', muted: true, playsinline: true, class: 'mocap-video' });
  const canvas = h('canvas', { id: 'mocap-overlay', width: 640, height: 480, class: 'mocap-overlay' });
  const st = {
    sourceKind: new URLSearchParams(location.search).get('mocapSource') === 'synthetic' ? 'synthetic' : 'webcam',
    source: null, cameras: [], deviceId: '', status: 'idle', error: '', regions: null, lastFrameAt: 0,
    calibration: null, calibrating: false, calMsg: '', countdown: 3, useCountdown: true, recording: null, counting: 0,
    take: null, review: null, library: [], search: '', selectedMotion: null, msg: '', actorId: null, showSkeleton: true, quick: null,
    marker: { enabled: false, mount: 'chest', markerMm: 150, hfovDeg: 63 }, markerLast: null,
  };
  let def = null; let retarget = null; let calibrator = null; const filter = new LandmarkFilter();
  let quickTimer = null; let recordTimer = null; let recordLimitTimer = null;
  const ensureRig = () => { if (!def) { def = rigDefinitionFromModel(app.lib.characters.m); retarget = new Retargeter(def); calibrator = new Calibrator(def); } };
  const actorId = () => st.actorId || app.selectedId || app.scene.actors[0]?.id;
  const fullBody = () => st.regions && Object.values(st.regions).every(Boolean);
  const context = () => `${app.project.id}/${app.take()?.id}`;
  const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const markerReady = () => !st.marker.enabled || !!(st.markerLast?.position && performance.now() - st.markerLast.timestamp <= 500);

  motionStore.list().then((all) => { st.library = all; render(); }).catch(() => {});

  function onFrame(frame) {
    if (!frame) {
      st.regions = null; st.status = st.source ? 'noBody' : st.status;
      if (st.calibrating) calibrator?.reset();
      if (st.recording) st.recording.lost.push(performance.now());
      app.mocapLive = null; draw(null); renderStatus(); return;
    }
    ensureRig();
    const body0 = mediaPipeToBody(frame); const bodyF = filter.apply(body0);
    if (st.quick && st.calibrating && performance.now() - st.lastFrameAt > 500) calibrator.reset();
    st.regions = regionsVisible(bodyF.visibility, st.quick ? 0.65 : 0.5); st.lastFrameAt = performance.now();
    if (st.calibrating) {
      const ready = !st.quick || (fullBody() && markerReady());
      if (!ready) calibrator.reset();
      const r = ready ? calibrator.addFrame(bodyF) : { status: { message: !markerReady() ? 'Marker #0 auf Brust oder Hüfte zur Kamera zeigen.' : 'Tritt zurück, bis dein ganzer Körper im Bild ist.', progress: 0 } };
      st.calMsg = r.status.message;
      if (r.result) {
        st.calibration = r.result; st.calibrating = false; st.source.holdNeutral?.(false); retarget.reset(); st.status = 'tracking';
        if (st.quick) { st.quick.phase = 'ready'; st.quick.until = performance.now() + 3000; }
        render();
      }
      else { const el = document.getElementById('mocap-cal'); if (el) el.textContent = `${st.calMsg} ${Math.round(r.status.progress * 100)} %`; }
    }
    const dt = 1 / 30;
    const res = retarget.solve(bodyF, st.calibration || undefined, dt);
    app.mocapLive = st.review ? null : { actorId: actorId(), rotations: res.rotations, translations: res.translations };
    st.status = !st.calibration ? 'needsCalibration' : (st.regions.torso && st.regions.armL && st.regions.armR ? 'tracking' : 'limited');
    if (st.recording) {
      const t = (performance.now() - st.recording.t0) / 1000;
      st.recording.samples.push({ t, rotations: res.rotations, hipsY: res.groundOffset || 0, confidence: res.confidence });
      if (t >= MAX_SECONDS) stopRecording();
    }
    draw(frame);
    if (performance.now() - (st.lastRender || 0) > 250) { st.lastRender = performance.now(); renderStatus(); }
  }

  function draw(frame) {
    const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height);
    if (!frame || !st.showSkeleton) return;
    const P = frame.image.map((p) => [(1 - p.x) * canvas.width, p.y * canvas.height, p.visibility ?? 1]); // mirrored like the preview
    c.lineWidth = 3;
    for (const [a, b] of POSE_CONNECTIONS) { const lo = Math.min(P[a][2], P[b][2]) < 0.5; c.strokeStyle = lo ? 'rgba(255,170,60,.6)' : 'rgba(80,220,255,.9)'; c.setLineDash(lo ? [4, 4] : []); c.beginPath(); c.moveTo(P[a][0], P[a][1]); c.lineTo(P[b][0], P[b][1]); c.stroke(); }
  }

  async function startSource({ keepQuickstart = false } = {}) {
    stopSource({ keepQuickstart }); st.error = '';
    const source = st.sourceKind === 'synthetic' ? new SyntheticSource() : new WebcamSource(video, st.marker.enabled ? st.marker : null);
    st.source = source;
    try {
      source.onFrame = (frame) => { if (st.source === source) onFrame(frame); }; st.status = 'starting'; render();
      source.onMarker = (measurement) => { if (st.source === source) onMarker(measurement); };
      await source.start(st.deviceId || undefined);
      if (st.source !== source) { source.stop(); return false; }
      if (st.sourceKind === 'webcam') {
        const cameras = await listCameras();
        if (st.source !== source) return false;
        st.cameras = cameras;
      }
      st.status = st.calibration ? 'tracking' : 'needsCalibration';
    } catch (e) {
      if (st.source !== source) return false;
      st.error = /denied|NotAllowed/i.test(`${e.name} ${e.message}`) ? 'Camera permission was denied. Allow camera access in the browser settings and try again.' : /NotFound|Overconstrained/i.test(e.name || '') ? 'No camera was found.' : `Could not start: ${e.message}`;
      stopSource();
      render(); return false;
    }
    render(); return true;
  }
  function cancelQuickstart() {
    clearInterval(quickTimer); quickTimer = null; st.quick = null;
  }
  function stopSource({ keepQuickstart = false } = {}) {
    if (!keepQuickstart) cancelQuickstart();
    clearTimeout(recordTimer); recordTimer = null; st.counting = 0;
    if (st.recording) stopRecording();
    st.calibrating = false; st.calMsg = ''; st.calibration = null; calibrator?.reset(); filter.reset();
    const source = st.source; st.source = null; source?.stop();
    app.mocapLive = null; app.mocapPlay = null; st.regions = null; st.status = 'idle'; st.markerLast = null;
  }

  async function quickstart(aid = actorId()) {
    if (!app.actor(aid)) return;
    app.showDrawer('motion');
    if (st.quick || st.recording || st.counting || st.review) {
      st.msg = st.review ? 'Prüfe zuerst deine Aufnahme: speichern oder mit „Record again“ verwerfen.' : 'Eine Aufnahme wird bereits vorbereitet oder läuft. Beende sie zuerst.';
      return render();
    }
    st.actorId = aid; st.msg = ''; app.pause();
    const run = { phase: 'starting', until: 0, context: context() }; st.quick = run;
    if (!await startSource({ keepQuickstart: true }) || st.quick !== run) return;
    run.phase = 'position'; run.until = performance.now() + 8000;
    const tick = () => {
      if (st.quick !== run) return;
      const now = performance.now();
      if (run.phase === 'position' && now >= run.until) {
        run.phase = 'calibrate'; calibrate();
      } else if (run.phase === 'ready') {
        if (!fullBody() || !markerReady() || now - st.lastFrameAt > 500) {
          run.phase = 'calibrate'; st.calibration = null; calibrate();
        } else if (now >= run.until) {
          run.phase = 'recording'; beginRecording();
        }
      }
      renderQuickstart(); renderStatus();
    };
    quickTimer = setInterval(tick, 100); render();
    body.scrollTop = 0; document.getElementById('motion-drawer').scrollTop = 0;
  }

  function calibrate() { ensureRig(); calibrator.reset(); st.calibrating = true; st.calMsg = 'Stand upright facing the camera and hold still…'; st.source?.holdNeutral?.(true); render(); }

  function record() {
    if (!st.source || !st.calibration) { st.msg = !st.source ? 'Start the camera first.' : 'Calibrate first.'; return render(); }
    if (!st.useCountdown) return beginRecording();
    st.counting = st.countdown; render();
    const tick = () => { if (!st.counting) return; st.counting -= 1; if (st.counting <= 0) beginRecording(); else { render(); recordTimer = setTimeout(tick, 1000); } };
    recordTimer = setTimeout(tick, 1000);
  }
  function beginRecording() {
    if (!markerReady()) {
      st.counting = 0; st.msg = 'Marker nicht sichtbar. Zeige Marker #0 zur Kamera.';
      if (st.quick) { st.quick.phase = 'calibrate'; calibrate(); }
      return render();
    }
    st.counting = 0; st.recording = { t0: performance.now(), samples: [], lost: [] };
    if (st.marker.enabled) Object.assign(st.recording, { rootOrigin: [...st.markerLast.position], rootConfig: { ...st.marker }, rootSamples: [{ time: 0, position: [0, 0, 0] }] });
    recordLimitTimer = setTimeout(stopRecording, MAX_SECONDS * 1000); render();
  }
  function stopRecording() {
    const wasQuick = !!st.quick; const calibration = st.calibration;
    cancelQuickstart(); clearTimeout(recordTimer); recordTimer = null;
    clearTimeout(recordLimitTimer); recordLimitTimer = null;
    const rec = st.recording; st.recording = null; st.counting = 0;
    if (wasQuick) stopSource();
    if (!rec || rec.samples.length < 5) { st.msg = 'Recording too short.'; return render(); }
    const s = rec.samples;
    const gaps = findGaps(s.map((x) => x.t), s.map((x) => [...x.confidence.values()].reduce((a, b) => a + b, 0) / x.confidence.size));
    for (const at of rec.lost) { const t = (at - rec.t0) / 1000; if (!gaps.some((g) => t >= g.start - 0.2 && t <= g.end + 0.2)) gaps.push({ start: Math.max(0, t - 0.05), end: t + 0.05 }); }
    gaps.sort((a, b) => a.start - b.start);
    const m = motionFromSamples(s, { name: 'New recording', fps: 30, rigSignature: rigSignature(def), calibration: serializeCalibration(calibration), source: st.sourceKind, gaps: mergeGaps(gaps) });
    if (rec.rootOrigin) {
      const samples = [];
      for (const point of rec.rootSamples) {
        const time = Math.max(0, point.time - s[0].t);
        if (time > m.duration) break;
        const p = { time, position: point.position };
        if (samples.length && samples[samples.length - 1].time === time) samples[samples.length - 1] = p; else samples.push(p);
      }
      if (samples.length < 2) samples.push({ time: m.duration, position: null });
      m.root = { version: 1, mount: rec.rootConfig.mount, markerMm: rec.rootConfig.markerMm, hfovDeg: rec.rootConfig.hfovDeg, samples };
      m.edit.path = { enabled: true, yawDeg: 0, scale: 1, offsetX: 0, offsetZ: 0 };
      m.meta.needsReview ||= processedRoot(m).gaps.length > 0;
    }
    st.review = { motion: m, raw: false, playing: false, t: 0 };
    render();
  }
  const mergeGaps = (gs) => gs.reduce((out, g) => { const l = out[out.length - 1]; if (l && g.start <= l.end + 0.1) l.end = Math.max(l.end, g.end); else out.push({ ...g }); return out; }, []);

  function onMarker(measurement) {
    st.markerLast = measurement;
    renderStatus();
    const rec = st.recording;
    if (!rec?.rootOrigin) return;
    const time = (measurement.timestamp - rec.t0) / 1000;
    if (time <= 0 || time > MAX_SECONDS || time <= rec.rootSamples[rec.rootSamples.length - 1].time) return;
    const delta = measurement.position?.map((v, k) => v - rec.rootOrigin[k]);
    rec.rootSamples.push({ time, position: delta ? [delta[0], 0, -delta[2]] : null });
  }

  async function save() {
    const m = st.review.motion; m.revision = (m.revision || 0) + 1;
    // Recorded paths are snapshots in Takes. Editing a shared path asset creates a copy.
    const existing = st.library.find((x) => x.id === m.id);
    if (m.root && existing) {
      m.id = `mo_${uid()}`; m.createdAt = new Date().toISOString(); m.revision = 1;
      if (m.name === existing.name) m.name = `${m.name.slice(0, 110)} (Kopie)`;
    }
    const validation = validateMotion(m); if (!validation.ok) { st.msg = validation.errors.join(' '); return render(); }
    await motionStore.put(m); const r = registerMotion(app, m);
    const name = clipName(m.id);
    // assigned actions copy the markers; re-sync them and recompile with the new duration
    if (r.ok && app.scene.actions.some((a) => a.clip === name)) app.edit((s) => { for (const a of s.actions) if (a.clip === name) a.markers = clipMarkersOf(m); }, { label: `Mocap · update ${m.name}` });
    st.library = await motionStore.list(); st.msg = r.ok ? `Saved “${m.name}” to the Motion Library.` : r.reason; st.review = null; render(); app.emit('library');
  }

  function assign(m, aid = actorId()) {
    const path = m.root && m.edit.path?.enabled ? pathForActor(app, m, aid) : null;
    if (path?.error) { st.msg = path.error; return render(); }
    const r = registerMotion(app, m); if (!r.ok) { st.msg = `${app.actorName(aid)}: ${r.reason}`; return render(); }
    const id = `mocap_${uid()}`;
    app.edit((s) => s.actions.push({ id, actorId: aid, clip: clipName(m.id), start: Math.round(app.time * 100) / 100, speed: 1, repeats: 1, markers: clipMarkersOf(m), source: 'mocap',
      ...(path ? { type: 'walk', trajectory: path.points, to: [...path.points[path.points.length - 1].position], facingDeg: path.facing * 180 / Math.PI, blockingPlanId: id } : {}) }), { label: `Mocap · ${app.actorName(aid)} · ${m.name}${path ? ' + Laufweg' : ''}` });
    st.msg = `${app.actorName(aid)} performs “${m.name}” at ${app.time.toFixed(2)} s (action ${id}).`; render();
    return id;
  }

  function exportMotion(m) {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(m, null, 1)], { type: 'application/json' })), download: `${m.name.replace(/[^\w-]+/g, '-').toLowerCase()}.motion.json` });
    document.body.append(a); a.click(); a.remove();
  }
  async function importMotion(text) {
    let data; try { data = JSON.parse(text); } catch { st.msg = 'Import failed: not JSON.'; return render(); }
    const v = validateMotion(data); if (!v.ok) { st.msg = `Import failed: ${v.errors.join(' ')}`; return render(); }
    if (st.library.some((m) => m.id === v.motion.id)) {
      v.motion.id = `mo_${uid()}`; v.motion.name = `${v.motion.name.slice(0, 110)} (Import)`; v.motion.createdAt = new Date().toISOString();
    }
    try { const r = registerMotion(app, v.motion); if (!r.ok) throw new Error(r.reason); } catch (e) { st.msg = `Import failed: ${e.message}`; return render(); }
    try { await motionStore.put(v.motion); } catch (e) { unregisterMotion(app, v.motion.id); st.msg = `Import failed: could not save (${e.message}).`; return render(); } st.library = await motionStore.list(); st.msg = `Imported “${v.motion.name}”.`; render();
  }
  async function remove(m) {
    const users = app.scene.actions.filter((a) => a.clip === clipName(m.id));
    if (users.length) { st.msg = `“${m.name}” is used by ${users.map((a) => a.id).join(', ')}. Remove those actions first.`; return render(); }
    const name = clipName(m.id);
    const projects = Object.keys(localStorage).filter((k) => k.startsWith('aap.') && k !== 'aap.gripPresets' && (localStorage.getItem(k) || '').includes(`"${name}"`));
    if (projects.length) { st.msg = `“${m.name}” is used by ${projects.length} saved project(s) or take(s). Remove it there first.`; return render(); }
    if (!confirm(`Delete “${m.name}” from the Motion Library?`)) return;
    await motionStore.remove(m.id); unregisterMotion(app, m.id); st.library = await motionStore.list(); render();
  }

  const STATUS = { idle: 'Camera off', starting: 'Starting…', needsCalibration: 'Calibration needed', tracking: 'Body detected', limited: 'Tracking limited', noBody: 'No body detected' };
  function statusChips() {
    const chips = [STATUS[st.status] || st.status];
    if (st.marker.enabled) chips.push(markerReady() ? 'Marker erkannt · Laufweg bereit' : st.markerLast?.reason === 'small' ? 'Marker zu klein · größer drucken oder näher zur Kamera' : st.markerLast?.reason === 'body' ? 'Für Brustkorrektur Schultern und Hüfte sichtbar halten' : 'Marker #0 flach zur Kamera zeigen');
    if (st.recording) chips.unshift(`● Recording ${((performance.now() - st.recording.t0) / 1000).toFixed(1)} s`);
    if (st.counting) chips.unshift(`Recording in ${st.counting}…`);
    if (st.review) chips.push('Ready for review');
    const lim = st.regions ? Object.entries(st.regions).filter(([, v]) => !v).map(([k]) => k) : [];
    return h('div', { class: 'mocap-status', id: 'mocap-status', role: 'status' }, ...chips.map((c) => h('span', { class: `chip ${/Recording/.test(c) ? 'rec' : ''}` }, c)), lim.length && st.source ? h('span', { class: 'chip warn' }, `not visible: ${lim.join(', ')}`) : null);
  }
  function renderStatus() { const el = document.getElementById('mocap-status'); if (el) el.replaceWith(statusChips()); }

  function quickstartPanel() {
    const q = st.quick; const phase = q?.phase || 'idle';
    const seconds = q ? Math.max(1, Math.ceil((q.until - performance.now()) / 1000)) : 0;
    const elapsed = st.recording ? Math.floor((performance.now() - st.recording.t0) / 1000) : 0;
    const title = { idle: 'Deine Bewegung aufnehmen', starting: 'Kamera wird vorbereitet …', position: `Tritt zurück · ${seconds}`, calibrate: !markerReady() ? 'Zeig Marker #0 zur Kamera' : fullBody() ? 'Steh aufrecht und halte kurz still' : 'Bring deinen ganzen Körper ins Bild', ready: `Aufnahme in ${seconds}`, recording: `● Aufnahme · ${elapsed} s` }[phase];
    return h('section', { id: 'mocap-quickstart-panel', class: 'mocap-quickstart', dataset: { phase }, 'aria-label': 'Motion Quickstart' },
      h('p', { class: 'eyebrow' }, `QUICKSTART · ${app.actorName(actorId())}`),
      h('p', { class: 'mocap-quick-title', role: 'status' }, title),
      h('p', { class: 'note' }, q ? (phase === 'recording' ? 'Bewege dich jetzt. Nach spätestens 30 Sekunden kannst du die Aufnahme prüfen.' : 'Kopf, Hände und Füße sichtbar halten. Kalibrierung und Aufnahmestart laufen automatisch.') : '8 Sekunden zum Zurücktreten → automatisch kalibrieren → 3 Sekunden Countdown → aufnehmen.'),
      q ? h('button', { type: 'button', id: 'mocap-quick-cancel', class: phase === 'recording' ? 'danger' : 'ghost', onclick: () => { stopSource(); render(); } }, phase === 'recording' ? '■ Aufnahme beenden' : 'Abbrechen')
        : h('button', { type: 'button', id: 'mocap-quickstart', class: 'accent', disabled: !!st.recording || !!st.counting || !!st.review || !app.actor(actorId()), onclick: () => quickstart() }, 'Quickstart starten'));
  }
  function renderQuickstart() {
    const el = document.getElementById('mocap-quickstart-panel');
    // Keep the cancel/stop button focused while updating the countdown.
    if (el) {
      const next = quickstartPanel();
      el.dataset.phase = next.dataset.phase;
      for (const selector of ['.mocap-quick-title', '.note']) {
        const current = el.querySelector(selector); const value = next.querySelector(selector).textContent;
        if (current.textContent !== value) current.textContent = value;
      }
    }
  }

  function reviewPanel() {
    const r = st.review; const m = r.motion; const p = processed(m, { raw: r.raw });
    const set = (patch) => { Object.assign(m.edit, patch); render(); };
    const num = (label, v, min, max, step, on, id) => h('label', { class: 'field-inline' }, `${label} `, h('input', { type: 'number', id, value: v, min, max, step, onchange: (e) => on(Number(e.target.value)) }));
    return h('section', { class: 'mocap-review', id: 'mocap-review' },
      h('h3', {}, 'Review'),
      m.gaps.length ? h('p', { class: 'note warn', id: 'mocap-gaps' }, `Tracking was lost ${m.gaps.length}× (${m.gaps.map((g) => `${g.start.toFixed(1)}–${g.end.toFixed(1)} s`).join(', ')}). The recording is flagged for review; lost bones hold their last pose.`) : null,
      h('p', { class: 'fineprint' }, `Captured ${m.duration.toFixed(2)} s · ${m.raw.times.length} samples · processed ${p.duration.toFixed(2)} s`),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'mocap-preview', onclick: () => {
          const path = m.root && m.edit.path?.enabled && !r.raw ? pathForActor(app, m, actorId()) : null;
          if (path?.error) { st.msg = path.error; return render(); }
          app.mocapPreview?.(m, { raw: r.raw, actorId: actorId(), path });
        } }, '▶ Preview on actor'),
        h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', id: 'mocap-raw', checked: r.raw, onchange: (e) => { r.raw = e.target.checked; render(); } }), ' Show raw capture')),
      num('Trim start', m.edit.trimStart, 0, m.duration, 0.05, (v) => set({ trimStart: Math.min(v, m.edit.trimEnd - 0.1) }), 'mocap-trim-start'),
      num('Trim end', m.edit.trimEnd, 0, m.duration, 0.05, (v) => set({ trimEnd: Math.max(v, m.edit.trimStart + 0.1) }), 'mocap-trim-end'),
      h('label', { class: 'field-inline' }, 'Smoothing ', h('select', { id: 'mocap-smoothing', onchange: (e) => set({ smoothing: e.target.value }) }, options(Object.keys(SMOOTHING).map((k) => [k, k[0].toUpperCase() + k.slice(1)]), m.edit.smoothing))),
      num('Speed', m.edit.speed, 0.25, 4, 0.05, (v) => set({ speed: v }), 'mocap-speed'),
      motionPathReview(app, m, actorId(), render),
      h('h4', {}, 'Markers'),
      h('ul', { class: 'mocap-markers' }, ...m.markers.map((k) => h('li', { 'data-marker': k.id }, `${k.type} · ${k.label} @ `,
        h('input', { type: 'number', value: k.time, step: 0.05, min: 0, max: m.duration, 'aria-label': `Time of ${k.label}`, onchange: (e) => { k.time = Math.min(m.duration, Math.max(0, Number(e.target.value))); render(); } }), ' s ',
        h('button', { type: 'button', class: 'ghost', 'aria-label': `Delete marker ${k.label}`, onclick: () => { m.markers = m.markers.filter((x) => x !== k); render(); } }, '✕')))),
      h('div', { class: 'btn-row' },
        h('select', { id: 'mocap-marker-type' }, options(MARKER_TYPES.map((t) => [t, t]), 'contact')),
        h('input', { id: 'mocap-marker-label', placeholder: 'label (e.g. phone contact)' }),
        h('input', { id: 'mocap-marker-time', type: 'number', step: 0.05, value: (m.edit.trimStart + m.edit.trimEnd) / 2, 'aria-label': 'Marker time (s, capture time)' }),
        h('button', { type: 'button', id: 'mocap-marker-add', onclick: () => { addMarker(m, { type: document.getElementById('mocap-marker-type').value, label: document.getElementById('mocap-marker-label').value.trim() || undefined, time: Number(document.getElementById('mocap-marker-time').value) }); render(); } }, '+ Marker')),
      h('h4', {}, 'Save'),
      h('label', { class: 'field-inline' }, 'Name ', h('input', { id: 'mocap-name', value: m.name, oninput: (e) => { m.name = e.target.value.slice(0, 120); } })),
      h('label', { class: 'field-inline' }, 'Category ', h('select', { id: 'mocap-category', onchange: (e) => { m.meta.category = e.target.value; } }, options(CATEGORIES.map((c) => [c, c]), m.meta.category))),
      h('label', { class: 'field-inline' }, 'Descriptors ', h('input', { id: 'mocap-descriptors', value: m.meta.descriptors.join(', '), placeholder: 'hesitant, nervous', oninput: (e) => { m.meta.descriptors = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); } })),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'accent', id: 'mocap-save', onclick: save }, 'Save to Library'), h('button', { type: 'button', class: 'ghost', id: 'mocap-discard', onclick: () => { st.review = null; render(); } }, 'Record again')));
  }

  function libraryPanel() {
    const q = st.search.toLowerCase();
    const list = st.library.filter((m) => !q || [m.name, m.meta.category, ...(m.meta.descriptors || [])].join(' ').toLowerCase().includes(q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return h('section', { class: 'mocap-library', id: 'mocap-library' }, h('h3', {}, 'Motion Library'),
      h('div', { class: 'btn-row' }, h('input', { id: 'mocap-search', type: 'search', placeholder: 'Search name, category, descriptor', value: st.search, oninput: (e) => { st.search = e.target.value; render(); document.getElementById('mocap-search')?.focus(); } }),
        h('label', { class: 'ghost-btn' }, 'Import…', h('input', { type: 'file', id: 'mocap-import', accept: '.json,application/json', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (f) await importMotion(await f.text()); } }))),
      list.length ? h('ul', { class: 'mocap-cards' }, ...list.map((m) => h('li', { 'data-motion': m.id, class: 'mocap-card' },
        h('strong', {}, m.name), h('span', { class: 'fineprint' }, ` ${m.meta.category} · ${processed(m).duration.toFixed(1)} s · ${m.markers.length} marker(s)${m.meta.descriptors?.length ? ` · ${m.meta.descriptors.join(', ')}` : ''}`),
        m.meta.needsReview ? h('span', { class: 'chip warn' }, 'needs review') : null,
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'mocap-assign', onclick: () => assign(m) }, `Assign to ${app.actorName(actorId())} at ${app.time.toFixed(1)} s`),
          h('button', { type: 'button', class: 'ghost', disabled: !!st.quick || !!st.recording, onclick: () => { st.review = { motion: structuredClone(m), raw: false }; render(); } }, 'Edit'),
          h('button', { type: 'button', class: 'ghost mocap-export', onclick: () => exportMotion(m) }, 'Export'),
          h('button', { type: 'button', class: 'ghost danger', onclick: () => remove(m) }, 'Delete'))))) : h('p', { class: 'fineprint' }, 'No recorded motions yet.'));
  }

  function markerSettings() {
    const locked = !!st.source || !!st.recording || !!st.quick;
    const number = (label, key, min, max) => h('label', { class: 'field-inline' }, `${label} `,
      h('input', { id: `mocap-marker-${key}`, type: 'number', value: st.marker[key], min, max, disabled: locked, onchange: (e) => {
        const n = Number(e.target.value); if (Number.isFinite(n)) st.marker[key] = Math.min(max, Math.max(min, n)); render();
      } }));
    return h('section', { class: 'mocap-marker-settings' },
      h('label', { class: 'field-inline' }, h('input', { id: 'mocap-track-path', type: 'checkbox', checked: st.marker.enabled, disabled: locked || st.sourceKind !== 'webcam', onchange: (e) => { st.marker.enabled = e.target.checked; render(); } }), ' Laufweg mit ArUco-Marker aufnehmen'),
      h('details', {}, h('summary', {}, 'Marker vorbereiten'),
        h('p', { class: 'note' }, 'Marker #0 flach auf einer festen Karte befestigen. Kamera fest und möglichst waagerecht aufstellen; Marker sichtbar halten. Körper und Laufweg werden lokal aus demselben Kamerabild erfasst. Gelbe Kreuze werden nicht erkannt.'),
        h('div', { class: 'btn-row' }, number('Schwarze Markerkante (mm)', 'markerMm', 50, 300), number('Horizontaler Kamerabildwinkel ° (geschätzt)', 'hfovDeg', 30, 120),
          h('label', { class: 'field-inline' }, 'Befestigung ', h('select', { id: 'mocap-marker-mount', disabled: locked, onchange: (e) => { st.marker.mount = e.target.value; render(); } }, options([['chest', 'Brust · mit näherungsweiser Hüftkorrektur'], ['hip', 'Hüfte']], st.marker.mount)))),
        h('p', { class: 'fineprint' }, 'Bekannte Markergröße liefert den Maßstab; ein geschätzter Bildwinkel liefert nur ungefähre Meterwerte. Brustkorrektur verringert den Einfluss von Vorbeugen. Fehlende Beine werden dadurch nicht erfasst.'),
        h('button', { type: 'button', id: 'mocap-print-marker', onclick: async () => {
          const { AR } = await loadAruco();
          const paper = st.marker.markerMm <= 150 ? 'A4' : st.marker.markerMm <= 210 ? 'A3' : 'A2';
          const html = (await printableMarkerHtml({ AR, markerMm: st.marker.markerMm })).replaceAll('Viewfinder', 'Motion')
            .replace('@page{size:A4;margin:12mm}', `@page{size:${paper};margin:10mm}`).replace('</h1>', `</h1><p>Paper: <b>${paper}</b>. Print at 100% / actual size.</p>`);
          const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
          const a = h('a', { href: url, download: 'motion-marker-0.html' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        } }, 'Marker-Druckvorlage herunterladen')));
  }

  function render() {
    if (!body || document.getElementById('motion-drawer')?.hidden) return;
    const actors = app.scene.actors.map((a) => [a.id, a.name]);
    fill(body,
      h('p', { class: 'fineprint' }, 'Perform a movement in front of your webcam; the selected actor follows live. Pose tracking runs locally in this browser (MediaPipe, ~10 MB model + runtime from Google/jsDelivr on first use). Video is never stored or uploaded.'),
      st.error ? h('p', { class: 'note error', role: 'alert', id: 'mocap-error' }, st.error) : null,
      st.msg ? h('p', { class: 'note', id: 'mocap-msg' }, st.msg) : null,
      markerSettings(),
      quickstartPanel(),
      h('div', { class: 'btn-row' },
        h('label', { class: 'field-inline' }, 'Actor ', h('select', { id: 'mocap-actor', disabled: !!st.quick || !!st.recording || !!st.counting, onchange: (e) => { st.actorId = e.target.value; render(); } }, options(actors, actorId()))),
        h('label', { class: 'field-inline' }, 'Source ', h('select', { id: 'mocap-source', disabled: !!st.quick, onchange: (e) => { st.sourceKind = e.target.value; if (st.sourceKind !== 'webcam') st.marker.enabled = false; stopSource(); render(); } }, options([['webcam', 'Webcam'], ['synthetic', 'Synthetic performance (demo)']], st.sourceKind))),
        st.cameras.length > 1 ? h('select', { id: 'mocap-camera', disabled: !!st.quick, onchange: (e) => { st.deviceId = e.target.value; startSource(); } }, options(st.cameras.map((c, i) => [c.deviceId, c.label || `Camera ${i + 1}`]), st.deviceId)) : null,
        st.source ? h('button', { type: 'button', id: 'mocap-stop-camera', onclick: () => { stopSource(); render(); } }, 'Stop camera') : h('button', { type: 'button', class: 'accent', id: 'mocap-start', onclick: startSource }, st.sourceKind === 'webcam' ? 'Enable camera' : 'Start')),
      statusChips(),
      h('div', { class: st.quick ? 'mocap-live mocap-guided' : 'mocap-live' }, h('div', { class: 'mocap-cam' }, video, canvas)),
      h('div', { class: 'btn-row mocap-recorder' },
        h('button', { type: 'button', id: 'mocap-calibrate', disabled: !st.source || !!st.quick || !!st.recording || !!st.counting, onclick: calibrate }, st.calibration ? 'Recalibrate' : 'Calibrate'),
        st.recording || st.counting ? h('button', { type: 'button', class: 'danger', id: 'mocap-stop', onclick: stopRecording }, '■ Stop') : h('button', { type: 'button', class: 'accent', id: 'mocap-record', disabled: !st.source || !st.calibration || !!st.review || !!st.quick, onclick: record }, '● Record'),
        h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', id: 'mocap-countdown', checked: st.useCountdown, onchange: (e) => { st.useCountdown = e.target.checked; } }), ' 3 s countdown'),
        h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', checked: st.showSkeleton, onchange: (e) => { st.showSkeleton = e.target.checked; } }), ' Skeleton overlay')),
      st.calibrating || st.calMsg ? h('p', { class: 'fineprint', id: 'mocap-cal' }, st.calibrating ? st.calMsg : (st.calibration ? (st.calibration.legsTracked ? 'Calibrated (full body).' : 'Calibrated (upper body only).') : st.calMsg)) : null,
      st.review ? reviewPanel() : null,
      libraryPanel());
  }

  app.on('scene', () => {
    if (st.quick && (st.quick.context !== context() || !app.actor(actorId()))) stopSource();
    if (!document.getElementById('motion-drawer')?.hidden) render();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st.quick) { stopSource(); render(); } });
  return { render, quickstart, startSource, stopSource, calibrate, record, stop: stopRecording, save, assign, importMotion, exportMotion, state: st, diagnostics: () => ({ resets: calibrator?.resets, lastDeviation: calibrator?.lastDeviation, samples: calibrator?.samples.length }), library: () => st.library, close: () => { stopSource(); } };
}
