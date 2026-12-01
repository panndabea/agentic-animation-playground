// Scene Health v9: a registry of deterministic checks over one evaluated take. Every check reports a
// status (passed / warning / error / unverified / notChecked) and evidence-backed findings. Checks never
// change the scene; suggested fixes are ordinary directions that go through validation and confirmation.
import { sceneHealth } from './health.js';
import { evaluateSceneAt } from './evaluate.js';
import { createNavigation } from './nav.js';
import { validateTakes } from './takes.js';
import { validateScene } from './validate.js';
import { serialize } from './scene.js';
import { phasesOf, effectiveScene } from './schedule.js';
import { shotIssues } from './shots.js';
import { tokenize, timingFor } from './voice.js';

export const STATUS = ['passed', 'warning', 'error', 'unverified', 'notChecked'];
export const AREAS = {
  structure: { label: 'Scene Structure', cats: ['script', 'takes'] },
  movement: { label: 'Movement', cats: ['blocking'] },
  animation: { label: 'Animation', cats: ['animation'] },
  interactions: { label: 'Interactions', cats: ['props'] },
  events: { label: 'Events', cats: ['timeline'] },
  playback: { label: 'Playback', cats: ['playback'] },
  cameras: { label: 'Cameras', cats: ['cameras'] },
  shots: { label: 'Shots', cats: ['shots'] },
  persistence: { label: 'Persistence', cats: ['persistence'] },
};
export const CATEGORY_LABEL = { script: 'Script & Breakdown', blocking: 'Blocking & Movement', animation: 'Animation & Actor State', props: 'Smart Props', timeline: 'Timeline & Events', playback: 'Playback determinism', cameras: 'Cameras', dialogue: 'Dialogue & Voices', shots: 'Shot Planning', takes: 'Takes & Project', persistence: 'Persistence' };

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const r3 = (v) => Math.round(v * 1000) / 1000;
const DEG = Math.PI / 180;
export const CRITICAL = /table_slam\.impact|\.secured$|on_target|\.contact$/;

function finding(check, f, ctx) {
  const entities = { actors: [], props: [], actions: [], rules: [], cameras: [], ...(f.entities || {}) };
  if (f.actorId && !entities.actors.includes(f.actorId)) entities.actors.push(f.actorId);
  if (f.actionId && !entities.actions.includes(f.actionId)) entities.actions.push(f.actionId);
  return {
    severity: 'warning', resolutions: [], evidence: [], provenance: 'deterministic', time: null, ...f, entities,
    id: `${check.id}:${hash(`${f.key || ''}|${f.title}|${f.text}`)}`, checkId: check.id, category: check.category,
    takeId: ctx.take?.id || null, revision: ctx.revision,
  };
}

/** Camera-space projection of a world point: { inFrame, behind, ndc:[x,y], dist }. Pure math (no renderer). */
export function projectToCamera(cam, p) {
  const [pitch, yaw, roll] = cam.rotation || [0, 0, 0];
  let x = p[0] - cam.position[0]; let y = p[1] - cam.position[1]; let z = p[2] - cam.position[2];
  let c = Math.cos(-yaw); let s = Math.sin(-yaw); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(-pitch); s = Math.sin(-pitch); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(-roll); s = Math.sin(-roll); [x, y] = [x * c - y * s, x * s + y * c];
  const depth = -z;
  const dist = Math.hypot(x, y, z);
  if (depth <= (cam.near || 0.05)) return { inFrame: false, behind: true, ndc: null, dist };
  const tv = cam.sensorHeightMm / (2 * cam.focalLengthMm); const th = cam.sensorWidthMm / (2 * cam.focalLengthMm);
  const ndc = [x / depth / th, y / depth / tv];
  return { inFrame: Math.abs(ndc[0]) <= 1 && Math.abs(ndc[1]) <= 1 && depth <= (cam.far || 200), behind: false, ndc: ndc.map(r3), dist: r3(dist) };
}

const fromLegacy = (kinds) => (ctx) => ({ findings: ctx.legacy().filter((f) => kinds.includes(f.kind)).map((f) => ({ ...f, key: f.text })) });
const camLabel = (c) => c.setupId || c.name || c.id;

export const CHECKS = [
  { id: 'script.references', category: 'script', title: 'Script & breakdown references', mandatory: false,
    run(ctx) {
      const { scene, project } = ctx; const out = [];
      const actors = new Set(scene.actors.map((a) => a.id));
      for (const l of scene.dialogue || []) if (l.speaker && !actors.has(l.speaker)) out.push({ severity: 'error', title: 'Dialogue speaker missing', text: `Line ${l.id} is spoken by “${l.speaker}”, who is not in the scene.`, key: l.id, evidence: [`dialogue ${l.id}.speaker = ${l.speaker}`] });
      const bd = project?.breakdown;
      if (!bd) return { findings: out, status: out.length ? undefined : 'notChecked', reason: 'No breakdown in this project — script coverage was not checked.' };
      const names = scene.actors.map((a) => a.name.toLowerCase());
      for (const c of bd.characters || []) if (c.kind !== 'group' && !names.some((n) => n.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(n))) out.push({ title: 'Character missing from stage', text: `Breakdown character “${c.name}” has no actor on the stage.`, key: c.id, evidence: ['breakdown.characters', `stage actors: ${scene.actors.length}`] });
      const stageProps = [...(scene.props || []).map((p) => `${p.name || ''} ${p.kind || ''} ${p.id}`), ...(scene.setPieces || []).map((p) => `${p.name || ''} ${p.type || ''} ${p.id}`)].join(' | ').toLowerCase();
      for (const p of bd.props || []) { const w = p.name.toLowerCase().split(/\s+/).filter((x) => x.length > 3); if (w.length && !w.some((x) => stageProps.includes(x.replace(/s$/, '')))) out.push({ severity: 'info', title: 'Script prop not on stage', text: `“${p.name}” is in the breakdown but not assembled on the stage.`, key: p.id, evidence: ['breakdown.props'] }); }
      for (const f of bd.findings || []) if (project.review?.[f.id]?.status !== 'resolved' && f.severity !== 'info') out.push({ severity: 'info', title: 'Unresolved breakdown finding', text: `${f.title}${f.description ? ` — ${f.description}` : ''}`, key: f.id, evidence: ['breakdown.findings'] });
      if (bd.outdated) out.push({ title: 'Breakdown outdated', text: 'The screenplay changed since the breakdown was made.', key: 'outdated' });
      return { findings: out };
    } },
  { id: 'blocking.paths', category: 'blocking', title: 'Destinations, paths, seats and movement timing', mandatory: true, run: fromLegacy(['spatial']) },
  { id: 'blocking.separation', category: 'blocking', title: 'Actor separation (sampled every 0.25 s)', mandatory: false,
    run(ctx) {
      const { scene, schedule } = ctx; const out = []; const seen = new Set();
      const end = Math.min(schedule.duration || 0, 300); const ids = scene.actors.map((a) => a.id);
      for (let t = 0; t <= end; t += 0.25) {
        const st = evaluateSceneAt(schedule, scene, t).actors;
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = st[ids[i]]; const b = st[ids[j]]; const k = `${ids[i]}|${ids[j]}`;
          if (!a || !b || seen.has(k) || Math.abs(a.position[1] - b.position[1]) > 0.5) continue;
          const d = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
          if (d < 0.3) { seen.add(k); out.push({ title: 'Actors overlap', text: `${ids[i]} and ${ids[j]} are ${d.toFixed(2)} m apart at ${t.toFixed(2)} s.`, key: k, time: t, provenance: 'approximate', entities: { actors: [ids[i], ids[j]] }, evidence: [`centre distance ${d.toFixed(3)} m < 0.30 m`, 'sampled every 0.25 s; body volumes approximated as 0.15 m circles'] }); }
        }
      }
      return { findings: out };
    } },
  { id: 'animation.clips', category: 'animation', title: 'Animation clips and capabilities', mandatory: true,
    run(ctx) {
      if (!ctx.clipDuration) return { status: 'unverified', reason: 'Animation library not loaded.', findings: [] };
      const out = ctx.legacy().filter((f) => f.kind === 'capability').map((f) => ({ ...f, key: f.text }));
      for (const a of ctx.scene.actors) if (a.currentAnimation && ctx.clipDuration(a.currentAnimation) === undefined) out.push({ severity: 'error', title: 'Missing animation clip', text: `${a.name}: clip “${a.currentAnimation}” is not in the library.`, actorId: a.id, key: a.id });
      for (const x of effectiveScene(ctx.scene).actions || []) for (const clip of [x.clip, x.animation].filter(Boolean)) if (ctx.clipDuration(clip) === undefined) out.push({ severity: 'error', title: 'Missing animation clip', text: `Action ${x.id}: clip “${clip}” is not in the library.`, actorId: x.actorId, actionId: x.id, key: `${x.id}:${clip}` });
      return { findings: out };
    } },
  { id: 'props.interactions', category: 'props', title: 'Prop pickups, contact markers and ownership', mandatory: true,
    run(ctx) {
      const { scene, schedule } = ctx; const out = [];
      const ev = new Set(schedule.events.map((e) => e.id));
      for (const a of scene.actions || []) {
        if (a.type !== 'gesture' || !a.propId || !/reach|pick/i.test(a.gesture || '')) continue;
        const markers = phasesOf(a).map((p) => p.marker).filter(Boolean);
        const miss = ['contact', 'secured'].filter((m) => !markers.includes(m));
        if (miss.length) out.push({ severity: 'error', title: 'Pickup without contact marker', actorId: a.actorId, actionId: a.id, key: a.id, entities: { props: [a.propId] }, time: schedule.segById?.get(a.id)?.start ?? null,
          text: `${a.actorId} picks up ${a.propId} in ${a.id}, but its phases have no ${miss.join(' / ')} marker. Ownership cannot change; no pickup time is guessed.`, evidence: [`phase markers of ${a.id}: ${markers.join(', ') || 'none'}`] });
      }
      for (const w of schedule.warnings || []) if (/prop|pick|hand|owner|put down|release|surface/i.test(w)) {
        const actorId = scene.actors.find((a) => w.includes(a.id))?.id || null; const actionId = (scene.actions || []).find((a) => w.includes(a.id))?.id || null;
        out.push({ severity: /owned by|cannot|fail|not hold|occupied|out of reach|too far|in the air/i.test(w) ? 'error' : 'warning', title: /owned by/i.test(w) ? 'Ownership conflict' : 'Prop interaction problem', text: w, key: w, actorId, actionId,
          entities: { props: (scene.props || []).filter((p) => w.includes(p.id)).map((p) => p.id) }, evidence: ['schedule compile warning'] });
      }
      return { findings: out };
    } },
  { id: 'timeline.references', category: 'timeline', title: 'Event references, markers and durations', mandatory: true,
    run(ctx) {
      const { schedule } = ctx; const scene = effectiveScene(ctx.scene); const out = [];
      const known = (id) => schedule.segById.has(id) || (scene.actions || []).some((a) => a.id === id);
      for (const r of scene.rules || []) {
        if (r.enabled === false) continue;
        const tr = r.trigger || {};
        if (tr.actionId && !known(tr.actionId)) { out.push({ severity: 'error', title: 'Broken reaction rule', text: `Rule ${r.id} listens to action “${tr.actionId}”, which does not exist.`, key: r.id, entities: { rules: [r.id] }, evidence: [`rule.trigger.actionId = ${tr.actionId}`] }); continue; }
        if (tr.actionId && tr.event && !['start', 'complete', 'end'].includes(tr.event) && !schedule.events.some((e) => e.segmentId === tr.actionId && e.event === tr.event)) {
          const markers = [...new Set(schedule.events.filter((e) => e.segmentId === tr.actionId && !['start', 'complete'].includes(e.event)).map((e) => e.event))];
          out.push({ severity: 'error', title: 'Broken reaction rule', text: `Rule ${r.id} waits for marker “${tr.event}” on ${tr.actionId}, which has no such marker.`, key: r.id, actionId: tr.actionId, entities: { rules: [r.id] },
            evidence: [`markers of ${tr.actionId}: ${markers.join(', ') || 'none'}`],
            resolutions: markers.slice(0, 3).map((m) => ({ label: `Listen to “${m}” instead`, direction: { removeRules: [r.id], rules: [{ ...r, trigger: { ...tr, event: m } }] } })) });
        }
      }
      for (const a of scene.actions || []) for (const p of a.phases || []) if (p.duration !== undefined && !(Number.isFinite(p.duration) && p.duration > 0)) out.push({ severity: 'error', title: 'Invalid phase duration', text: `${a.id}: phase “${p.id}” has duration ${p.duration}.`, actionId: a.id, actorId: a.actorId, key: `${a.id}:${p.id}` });
      out.push(...ctx.legacy().filter((f) => f.kind === 'timing').map((f) => ({ ...f, key: f.text })));
      return { findings: out };
    } },
  { id: 'playback.determinism', category: 'playback', title: 'Forward, direct and backward evaluation agree', mandatory: true, full: true,
    run(ctx) {
      const { scene, schedule } = ctx; const out = [];
      const sig = (st) => JSON.stringify([Object.entries(st.actors).map(([id, a]) => [id, a.position.map(r3), r3(a.facing || 0), a.segmentId || null, !!a.frozenBy]), Object.entries(st.props).map(([id, p]) => [id, p.owner || null, (p.position || []).map(r3)])]);
      const times = [...new Set(schedule.events.filter((e) => CRITICAL.test(e.name || '')).map((e) => r3(e.time + 0.05)).concat([0, r3((schedule.duration || 0) / 2), r3(schedule.duration || 0)]))].slice(0, 12);
      for (const T of times) {
        const direct = sig(evaluateSceneAt(schedule, scene, T));
        let fwd = null; for (let t = 0; t <= T; t += Math.max(0.5, T / 20)) evaluateSceneAt(schedule, scene, t); fwd = sig(evaluateSceneAt(schedule, scene, T));
        evaluateSceneAt(schedule, scene, (schedule.duration || 0) + 1); const back = sig(evaluateSceneAt(schedule, scene, T));
        if (fwd !== direct || back !== direct) out.push({ severity: 'error', title: 'Non-deterministic evaluation', text: `State at ${T.toFixed(2)} s differs between ${fwd !== direct ? 'forward playback' : 'backward scrubbing'} and direct seeking.`, key: String(T), time: T });
      }
      return { findings: out, evidence: [`compared ${times.length} times: ${times.map((t) => t.toFixed(2)).join(', ')} s (positions to 1 mm)`] };
    } },
  { id: 'cameras.geometry', category: 'cameras', title: 'Camera metadata and placement', mandatory: false,
    run(ctx) {
      const cams = ctx.scene.cameras || []; const out = [];
      if (!cams.length) return { status: 'notChecked', reason: 'No cameras in this scene.', findings: [] };
      for (const c of cams) {
        if (!(c.focalLengthMm >= 6 && c.focalLengthMm <= 800) || !(c.sensorWidthMm > 0 && c.sensorHeightMm > 0)) out.push({ severity: 'error', title: 'Invalid lens or sensor', text: `${camLabel(c)}: focal ${c.focalLengthMm} mm, sensor ${c.sensorWidthMm} × ${c.sensorHeightMm} mm.`, key: c.id, entities: { cameras: [c.id] } });
        const o = c.position[1] < 1.0 ? createNavigation(ctx.scene).obstacleAt(c.position[0], c.position[2]) : null;
        if (o) out.push({ title: 'Camera inside set geometry', text: `${camLabel(c)} stands inside ${o.id || 'an obstacle'}.`, key: c.id, entities: { cameras: [c.id] }, provenance: 'approximate' });
      }
      return { findings: out };
    } },
  { id: 'cameras.coverage', category: 'cameras', title: 'Critical events are framed by at least one camera', mandatory: false, full: true,
    run(ctx) {
      const { scene, schedule } = ctx; const cams = (scene.cameras || []).filter((c) => c.enabled !== false); const out = []; const evidence = [];
      if (!cams.length) return { status: 'notChecked', reason: 'No enabled cameras in this scene.', findings: [] };
      const evs = schedule.events.filter((e) => CRITICAL.test(e.name || '') && e.actorId).slice(0, 16);
      if (!evs.length) return { status: 'notChecked', reason: 'No critical events (impact, contact, secured, on target) in this take.', findings: [] };
      for (const e of evs) {
        const st = evaluateSceneAt(schedule, scene, e.time).actors[e.actorId];
        if (!st) continue;
        const p = [st.position[0], st.position[1] + (/impact|contact|secured/.test(e.name) ? 0.85 : 1.4), st.position[2]];
        const seen = cams.map((c) => [c, projectToCamera(c, p)]).filter(([, r]) => r.inFrame);
        evidence.push(`${e.name} @ ${e.time.toFixed(2)} s: ${seen.length ? seen.map(([c]) => camLabel(c)).join(', ') : 'no camera'}`);
        if (!seen.length) out.push({ title: 'Critical event not covered', text: `No camera frames ${e.name} at ${e.time.toFixed(2)} s.`, key: e.name, time: e.time, actorId: e.actorId, entities: { cameras: cams.map((c) => c.id) }, provenance: 'approximate', eventId: e.id,
          evidence: cams.map((c) => { const r = projectToCamera(c, p); return `${camLabel(c)}: ${r.behind ? 'behind camera' : `outside frame (ndc ${r.ndc.join(', ')})`}`; }) });
      }
      return { findings: out, evidence };
    } },
  { id: 'cameras.occlusion', category: 'cameras', title: 'Occlusion of framed subjects', mandatory: false,
    run: () => ({ status: 'unverified', reason: 'Occlusion is not ray-tested: a subject inside the frustum may still be hidden behind set geometry or other actors.', findings: [] }) },
  { id: 'takes.integrity', category: 'takes', title: 'Take parents, overrides and revisions', mandatory: true,
    run(ctx) {
      const out = (ctx.stale || []).map((s) => ({ title: 'Outdated take override', text: `${s.target}: ${s.reason}. Not applied.`, key: s.target, evidence: ['override `before` ≠ current base value'] }));
      if (!ctx.project?.takes) return { findings: out, status: out.length ? undefined : 'notChecked', reason: 'No takes in this project.' };
      const v = validateTakes(ctx.project.takes, ctx.base || ctx.scene);
      for (const e of v.errors || []) out.push({ severity: 'error', title: 'Invalid take data', text: e, key: e });
      return { findings: out };
    } },
  { id: 'shots.references', category: 'shots', title: 'Shots: cameras, takes, event anchors, storyboard freshness', mandatory: false,
    run(ctx) {
      const list = ctx.project?.shots?.list || [];
      if (!list.length) return { status: 'notChecked', reason: 'No shots planned.', findings: [] };
      if (!ctx.evaluateTake) return { status: 'unverified', reason: 'Takes could not be evaluated.', findings: [] };
      const takes = ctx.project.takes?.list || [];
      const out = [];
      for (const s of list) {
        const ev = ctx.evaluateTake(s.takeId);
        for (const x of shotIssues(s, { cameras: ev?.scene.cameras || ctx.scene.cameras || [], takes, evaluate: ctx.evaluateTake, revision: ctx.revision })) {
          out.push({ severity: x.severity, title: x.title, text: x.text, key: `${s.id}|${x.frameId || ''}`, provenance: x.provenance || 'deterministic', entities: { shots: [s.id], cameras: s.cameraSetupId ? [s.cameraSetupId] : [] } });
        }
      }
      return { findings: out, evidence: [`${list.length} shot(s), ${list.reduce((n, s) => n + (s.frames || []).length, 0)} storyboard frame(s)`] };
    } },
  { id: 'motion.recorded', category: 'animation', title: 'Recorded motions (Motion Studio): assets, review status and markers', mandatory: false,
    run(ctx) {
      const scene = effectiveScene(ctx.scene); const out = [];
      const uses = (scene.actions || []).filter((a) => typeof a.clip === 'string' && a.clip.startsWith('mocap:'));
      if (!uses.length) return { findings: [], status: 'notChecked', reason: 'No recorded motion is used in this scene.' };
      if (!ctx.clipInfo) return { findings: [], status: 'notChecked', reason: 'Motion library not available.' };
      for (const a of uses) {
        const info = ctx.clipInfo(a.clip); const name = scene.actors.find((x) => x.id === a.actorId)?.name || a.actorId;
        if (!info) { out.push({ severity: 'error', title: 'Recorded motion missing', text: `${a.id} (${name}) uses ${a.clip}, which is not in this browser's Motion Library. Import the motion file.`, key: `missing:${a.id}`, entities: { actors: [a.actorId], actions: [a.id] } }); continue; }
        if (info.needsReview) out.push({ title: 'Recorded motion needs review', text: `“${info.label}” (${a.id}, ${name}) has tracking gaps; lost bones held their last pose.`, key: `review:${a.id}`, entities: { actors: [a.actorId], actions: [a.id] } });
      }
      return { findings: out, evidence: [`${uses.length} recorded-motion action(s)`] };
    } },
  { id: 'dialogue.voices', category: 'dialogue', title: 'Dialogue voices, generated audio, word timing and dialogue cues', mandatory: false,
    run(ctx) {
      const { schedule } = ctx; const scene = effectiveScene(ctx.scene); const out = []; const v = ctx.voice;
      const lines = schedule.lines || []; const byId = new Map(lines.map((l) => [l.id, l]));
      const name = (id) => scene.actors.find((a) => a.id === id)?.name || id;
      for (const id of new Set(lines.map((l) => l.speaker).filter(Boolean))) {
        const a = scene.voices?.[id];
        if (!a) out.push({ severity: 'info', title: 'No voice assignment', text: `${name(id)} has no voice assignment and uses the defaults.`, key: `assign:${id}`, entities: { actors: [id] } });
        else if (v?.mode === 'browser' && a.browser?.voiceURI && v.browserVoices?.length && !v.browserVoices.includes(a.browser.voiceURI)) out.push({ title: 'Browser voice unavailable', text: `${name(id)}’s voice “${a.browser.voiceURI}” is not installed here; the browser default is used.`, key: `bv:${id}`, entities: { actors: [id] } });
      }
      const refs = [...(scene.actions || []).map((a) => [a.id, a.anchor]), ...(scene.rules || []).filter((r) => r.enabled !== false).map((r) => [r.id, r.trigger])];
      for (const [id, ref] of refs) {
        if (!ref?.lineId || !Number.isInteger(ref.word)) continue;
        const l = byId.get(ref.lineId);
        if (!l) out.push({ severity: 'error', title: 'Dialogue cue: line missing', text: `${id} is cued on line ${ref.lineId}, which no longer exists.`, key: `cue:${id}` });
        else if (ref.word < 0 || ref.word >= tokenize(l.text).length) out.push({ severity: 'error', title: 'Dialogue cue: word missing', text: `${id} is cued on word ${ref.word + 1} of line ${l.id}, which only has ${tokenize(l.text).length} words after revision.`, key: `cue:${id}`, time: l.start });
      }
      const sorted = [...lines].sort((a, b) => a.start - b.start);
      for (let i = 1; i < sorted.length; i++) if (sorted[i].start < sorted[i - 1].end - 0.05 && sorted[i].speaker !== sorted[i - 1].speaker) out.push({ severity: 'info', title: 'Overlapping dialogue', text: `Lines ${sorted[i - 1].id} and ${sorted[i].id} overlap; only one voice plays at a time on this device (the later line wins).`, key: `ov:${sorted[i].id}`, time: sorted[i].start });
      if (!v) return { findings: out, status: out.length ? undefined : 'notChecked', reason: 'Voice runtime not available — audio was not checked.' };
      if (v.mode === 'generated') {
        const missing = lines.filter((l) => v.status(l) === 'none' || v.status(l) === 'failed');
        const outdated = lines.filter((l) => v.status(l) === 'outdated');
        if (missing.length) out.push({ title: 'Generated audio missing', text: `${missing.length} line(s) have no generated audio (e.g. ${missing.slice(0, 3).map((l) => l.id).join(', ')}).`, key: 'gen:missing', evidence: missing.slice(0, 8).map((l) => `${l.id} · ${v.status(l)}`) });
        if (outdated.length) out.push({ title: 'Generated audio outdated', text: `${outdated.length} clip(s) were generated for an earlier text or voice.`, key: 'gen:outdated', evidence: outdated.slice(0, 8).map((l) => l.id) });
        for (const l of lines) {
          const c = v.clip(l); if (!c) continue;
          if (c.duration > l.duration + 0.3) out.push({ title: 'Audio longer than the dialogue slot', text: `${l.id}: audio ${c.duration.toFixed(2)} s, timeline slot ${l.duration.toFixed(2)} s. The timeline is not changed automatically.`, key: `dur:${l.id}`, time: l.start, evidence: [`audio ${c.duration.toFixed(2)} s`, `slot ${l.duration.toFixed(2)} s`] });
          if (c.alignment && timingFor(l.text, c.duration, c.alignment).quality === 'estimated') out.push({ title: 'Invalid word timings', text: `${l.id}: stored word timings do not match the text and are ignored (estimated timing is shown).`, key: `al:${l.id}` });
        }
        const est = lines.filter((l) => v.clip(l) && !v.clip(l).alignment).length;
        if (est) out.push({ severity: 'info', title: 'Word timing estimated', text: `${est} generated clip(s) have no word alignment; highlighting is estimated from the real audio duration.`, key: 'gen:estimated' });
      }
      return { findings: out };
    } },
  { id: 'persistence.roundtrip', category: 'persistence', title: 'Scene survives save & reload', mandatory: true,
    run(ctx) {
      if (!ctx.clipDuration) return { status: 'unverified', reason: 'Animation library not loaded.', findings: [] };
      const r = validateScene(JSON.parse(JSON.stringify(serialize(ctx.scene))), ctx.clipDuration);
      if (!r.ok) return { findings: [{ severity: 'error', title: 'Scene does not reload', text: r.errors.join('; '), key: 'reload' }] };
      const lost = ['actors', 'actions', 'rules', 'props', 'cameras'].filter((k) => (r.scene[k] || []).length !== (ctx.scene[k] || []).length);
      return { findings: lost.map((k) => ({ title: 'Data lost on reload', text: `${k}: ${(ctx.scene[k] || []).length} → ${(r.scene[k] || []).length} after save & reload.`, key: k })) };
    } },
];

/** Runs every registered check (full checks only when `full`). Never mutates the scene. */
export function runChecks(ctx) {
  const before = JSON.stringify(ctx.scene);
  let legacy = null;
  const c = { ...ctx, revision: ctx.revision ?? (Number(ctx.scene.meta?.revision) || 0), legacy: () => (legacy ||= sceneHealth(ctx.scene, ctx.schedule)) };
  const checks = []; const findings = [];
  for (const check of CHECKS) {
    if (check.full && !ctx.full) { checks.push({ id: check.id, category: check.category, title: check.title, mandatory: check.mandatory, status: 'notChecked', reason: 'Runs with “Run full check”.', count: 0 }); continue; }
    let res;
    try { res = check.run(c) || {}; } catch (e) { res = { status: 'unverified', reason: `Check failed to run: ${e.message}`, findings: [] }; }
    const fs = (res.findings || []).map((f) => finding(check, f, c));
    const acked = (f) => f.severity !== 'error' && ctx.acks?.[f.id];
    const live = fs.filter((f) => !acked(f));
    const status = res.status || (live.some((f) => f.severity === 'error') ? 'error' : live.some((f) => f.severity === 'warning') ? 'warning' : 'passed');
    for (const f of fs) f.acknowledged = !!acked(f);
    checks.push({ id: check.id, category: check.category, title: check.title, mandatory: check.mandatory, status, reason: res.reason || null, evidence: res.evidence || [], count: fs.length });
    findings.push(...fs);
  }
  const seen = new Set();
  const unique = findings.filter((f) => (seen.has(f.id) ? false : seen.add(f.id)));
  if (JSON.stringify(ctx.scene) !== before) throw new Error('Scene Health mutated the scene');
  return { at: new Date().toISOString(), full: !!ctx.full, takeId: ctx.take?.id || null, takeLabel: ctx.take?.label || null, revision: c.revision, hash: hash(before), checks, findings: unique, readiness: readiness(checks, unique) };
}

/** Ready only when every mandatory check passed and nothing is unverified; a mandatory error is Not Ready. */
export function readiness(checks, findings = []) {
  const areas = Object.entries(AREAS).map(([id, a]) => {
    const cs = checks.filter((c) => a.cats.includes(c.category));
    const st = cs.some((c) => c.status === 'error') ? 'error' : cs.some((c) => c.status === 'warning') ? 'warning' : cs.some((c) => c.status === 'unverified' || c.status === 'notChecked') ? 'unverified' : 'passed';
    return { id, label: a.label, status: cs.length ? st : 'notChecked', checks: cs.map((c) => c.id) };
  });
  const result = checks.some((c) => c.mandatory && c.status === 'error') ? 'Not Ready'
    : checks.some((c) => c.status !== 'passed') ? 'Needs Review' : 'Ready';
  return { result, areas, acknowledged: findings.filter((f) => f.acknowledged).map((f) => f.id) };
}

export const sceneHash = (scene) => hash(JSON.stringify(scene));

/** Health difference between two reports: introduced / resolved / unchanged (by finding title+text, not id, so take ids don't matter). */
export function compareHealth(a, b) {
  const key = (f) => `${f.checkId}|${f.title}|${f.text}`;
  const ka = new Map(a.findings.map((f) => [key(f), f])); const kb = new Map(b.findings.map((f) => [key(f), f]));
  return {
    introduced: b.findings.filter((f) => !ka.has(key(f))),
    resolved: a.findings.filter((f) => !kb.has(key(f))),
    unchanged: b.findings.filter((f) => ka.has(key(f))),
    unverified: b.checks.filter((c) => c.status === 'unverified' || c.status === 'notChecked').map((c) => c.id),
  };
}
