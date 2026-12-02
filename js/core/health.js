// Scene Health: spatial, temporal and capability findings for the compiled scene.
// Findings only describe problems and offer resolutions (as ordinary directions that
// go through validation and the proposal preview). Nothing is corrected silently.
import { createNavigation } from './nav.js';
import { CAPABILITIES } from './blocking.js';

const BODY = new Set(['playAnimation', 'walk', 'gesture', 'turn']);
const EPS = 0.05;

function classify(w) {
  if (/unknown location|unknown chair|unknown actor|unknown look-at|unknown prop/.test(w)) return ['spatial', 'Unavailable target'];
  if (/No walkable route|No route avoids/.test(w)) return ['spatial', 'Blocked path'];
  if (/is not loaded|unknown clip|unknown gesture/.test(w)) return ['capability', 'Missing animation'];
  if (/not found|never reaches|does not exist|does not happen/.test(w)) return ['timing', 'Missing dependent event'];
  if (/would jump|not standing at the table|cannot reach/.test(w)) return ['spatial', 'Impossible spatial relationship'];
  if (/frozen by|skipped|interrupted/.test(w)) return ['timing', 'Conflicts with a higher-priority reaction'];
  if (/clamped/.test(w)) return ['timing', 'Timing clamped'];
  return ['timing', 'Schedule warning'];
}
const actorOfWarning = (w, scene) => scene.actors.find((a) => w.includes(a.id))?.id || null;
const actionOfWarning = (w, scene) => (scene.actions || []).find((a) => w.includes(a.id))?.id || null;

/** All findings for scene + its compiled schedule. Each finding: { id, severity, kind, title, text, actorId, actionId, resolutions }. */
export function sceneHealth(scene, schedule) {
  const { obstacleAt, chairSeat, geometry } = createNavigation(scene);
  const CHAIRS = geometry.chairs;
  const out = [];
  const add = (f) => out.push({ severity: 'warning', resolutions: [], actorId: null, actionId: null, ...f, id: `h${out.length + 1}` });
  const name = (id) => scene.actors.find((a) => a.id === id)?.name || id;
  const actionIds = new Set((scene.actions || []).map((a) => a.id));
  const placed = new Set(schedule.segments.map((s) => s.id));

  for (const w of schedule.warnings || []) {
    const [kind, title] = classify(w);
    const m = /trigger action (\S+) not found/.exec(w);
    if (m && actionIds.has(m[1]) && !placed.has(m[1])) {
      add({ kind: 'timing', severity: 'error', title: 'Circular or unresolved dependency', text: `${w}: ${m[1]} itself never starts, so its dependants wait forever.`, actorId: actorOfWarning(w, scene), actionId: actionOfWarning(w, scene) });
      continue;
    }
    add({ kind, title, text: w, actorId: actorOfWarning(w, scene), actionId: actionOfWarning(w, scene) });
  }

  // destinations and paths
  for (const s of schedule.segments) {
    if (s.type !== 'walk' || s.suppressed) continue;
    const end = s.path[s.path.length - 1];
    const o = end[1] < 0.5 && !s.to?.chair ? obstacleAt(end[0], end[2]) : null;
    if (o) {
      add({ kind: 'spatial', severity: 'error', title: 'Destination inside an obstacle', text: `${name(s.actorId)}'s walk ${s.id} ends inside ${o?.id || 'an obstacle'}.`, actorId: s.actorId, actionId: s.id });
    }
    if (s.path.some((p, i) => i && Math.abs(p[1] - s.path[i - 1][1]) > 0.01)) {
      add({ kind: 'capability', severity: 'info', title: 'Stairs: placeholder animation', text: `${name(s.actorId)} climbs the stairs in ${s.id}. ${CAPABILITIES.stairs.note}.`, actorId: s.actorId, actionId: s.id });
    }
    if (s.interruptedAt !== undefined && s.interruptedBy) {
      add({ kind: 'timing', severity: 'info', title: 'Movement interrupted', text: `${name(s.actorId)} stops ${s.id} at ${s.interruptedAt.toFixed(2)} s because of ${s.interruptedBy}.`, actorId: s.actorId, actionId: s.id });
    }
    if (s.targetActorId && s.targetMovedM > 0.25) {
      add({ kind: 'spatial', severity: 'warning', title: 'Target moves during approach', actorId: s.actorId, actionId: s.id,
        text: `${name(s.targetActorId)} moves ${s.targetMovedM.toFixed(2)} m while ${name(s.actorId)} approaches. The route keeps the target position sampled at ${s.start.toFixed(2)} s.` });
    }
  }

  // incompatible overlapping body actions of one actor (e.g. a walk that has not finished when the next step starts)
  const byActor = new Map();
  for (const s of schedule.segments) if (BODY.has(s.type) && !s.suppressed && s.kind === 'source') (byActor.get(s.actorId) || byActor.set(s.actorId, []).get(s.actorId)).push(s);
  for (const [actorId, segs] of byActor) {
    segs.sort((a, b) => a.start - b.start);
    for (let i = 1; i < segs.length; i++) {
      const a = segs[i - 1]; const b = segs[i];
      if (b.start < a.end - EPS && a.type !== 'gesture' && b.type !== 'gesture') {
        const late = a.end - b.start;
        const res = [{ label: `Start ${b.id} after ${a.id} completes`, direction: { patches: [{ actionId: b.id, set: { anchor: { actionId: a.id, event: 'complete' } } }] } }];
        if (a.type === 'walk' && !a.trajectory) {
          const need = Math.min(2.5, (a.pathLength || 0) / Math.max(0.3, b.start - a.start));
          if (need <= 2.5 && need > a.walkSpeed) res.push({ label: `Walk faster (${need.toFixed(2)} m/s) so ${a.id} finishes in time`, direction: { patches: [{ actionId: a.id, set: { speedMps: Math.round(need * 100 + 5) / 100 } }] } });
        }
        add({ kind: 'timing', severity: 'error', title: a.type === 'walk' ? 'Movement cannot finish in time' : 'Overlapping actions', actorId, actionId: b.id,
          text: `${name(actorId)}: ${b.id} starts ${late.toFixed(2)} s before ${a.id} ends (${a.end.toFixed(2)} s).`, resolutions: res });
      }
    }
  }

  // seat occupancy: at most one actor per chair at a time
  const sitting = [];
  for (const a of scene.actors) {
    const ch = CHAIRS.find((c) => { const st = chairSeat(c.id); return st && Math.hypot(st.seat[0] - (a.position || [0, 0, 0])[0], st.seat[2] - (a.position || [0, 0, 0])[2]) < 0.3; });
    if (ch && a.posture === 'sitting') sitting.push({ actorId: a.id, chair: ch.id, from: 0 });
  }
  for (const s of [...schedule.segments].filter((x) => x.seat && x.posture === 'sitting').sort((x, y) => x.start - y.start)) sitting.push({ actorId: s.actorId, chair: s.seat, from: s.start, actionId: s.id });
  const leaves = schedule.segments.filter((s) => s.type === 'walk' || s.posture === 'standing');
  for (const o of sitting) o.to = Math.min(...leaves.filter((s) => s.actorId === o.actorId && s.start >= o.from + EPS).map((s) => s.start), Infinity);
  for (let i = 0; i < sitting.length; i++) for (let j = i + 1; j < sitting.length; j++) {
    const a = sitting[i]; const b = sitting[j];
    if (a.chair === b.chair && a.actorId !== b.actorId && a.from < b.to - EPS && b.from < a.to - EPS) {
      const busy = new Set(sitting.filter((x) => x.from < b.to && b.from < x.to).map((x) => x.chair));
      const free = CHAIRS.map((c) => c.id).filter((c) => !busy.has(c)).slice(0, 3);
      add({ kind: 'spatial', severity: 'error', title: 'Seat already occupied', actorId: b.actorId, actionId: b.actionId || null,
        text: `${name(b.actorId)} sits in ${b.chair}, which ${name(a.actorId)} occupies.`,
        resolutions: b.actionId ? free.map((c) => ({ label: `Use ${c} instead`, direction: { replaceSeat: { actionId: b.actionId, chair: c } } })) : [] });
    }
  }
  return out;
}

/** Turn a finding resolution into a direction for the normal proposal flow. */
export function resolutionDirection(scene, finding, res) {
  const d = res.direction;
  if (d.replaceSeat) {
    const act = scene.actions.find((a) => a.id === d.replaceSeat.actionId);
    const walk = scene.actions.find((a) => a.actorId === act.actorId && a.type === 'walk' && a.to === act.seat && a.id === act.anchor?.actionId);
    const actions = [{ ...act, seat: d.replaceSeat.chair }];
    if (walk) actions.push({ ...walk, to: d.replaceSeat.chair });
    return { note: { text: `Scene Health: ${res.label} (${finding.title}).` }, actions, baseRevision: scene.meta?.revision || 0 };
  }
  return { note: { text: `Scene Health: ${res.label} (${finding.title}).` }, ...d, baseRevision: scene.meta?.revision || 0 };
}
