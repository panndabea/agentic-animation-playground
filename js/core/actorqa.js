// Actor Q&A: a director asks one virtual actor about its performance. The model
// answers in plain text from the scene data; answers never change the scene.
import { effectiveScene } from './schedule.js';

const fmt = (t) => `${Number(t).toFixed(2)} s`;

export function actorContext(scene0, schedule, actorId) {
  const scene = effectiveScene(scene0); // what playback uses: disabled notes dropped, delay patches applied
  const a = scene.actors.find((x) => x.id === actorId);
  if (!a) return null;
  const name = (id) => scene.actors.find((x) => x.id === id)?.name || id;
  const groupsOf = Object.entries(scene.groups || {}).filter(([, ids]) => ids.includes(actorId)).map(([g]) => g);
  const segs = (schedule?.segments || []).filter((s) => s.actorId === actorId).slice(0, 40).map((s) => ({
    id: s.id, kind: s.kind, type: s.type || 'clip', clip: s.clip, gesture: s.gesture, start: fmt(s.start), end: fmt(s.end),
    ...(s.ruleId ? { becauseOfRule: s.ruleId } : {}), ...(s.cause ? { triggeredBy: s.cause } : {}),
  }));
  const rules = (scene.rules || []).filter((r) => r.enabled !== false && (r.targetActorId === actorId || r.targetActorIds?.includes(actorId)
    || r.targetGroup === 'all' || groupsOf.includes(r.targetGroup))).map((r) => ({
    id: r.id, trigger: r.trigger, reaction: r.reaction, onlyIf: r.onlyIf, delayMs: r.actorDelayMs?.[actorId] ?? r.offsetMs ?? r.delayMs ?? 0, label: r.label,
  }));
  const notes = (scene.notes || []).filter((n) => n.enabled !== false).filter((n) => !n.scope || n.scope.group === 'all' || groupsOf.includes(n.scope.group) || n.scope.actors?.includes(actorId)
    || JSON.stringify(n.patches || []).includes(`"${actorId}"`)).map((n) => ({ text: n.text }));
  const lines = (scene.dialogue || []).filter((l) => (l.speaker ?? l.actorId) === actorId).map((l) => ({ id: l.id, text: l.text }));
  const keyEvents = (schedule?.events || []).filter((e) => e.kind === 'marker' && /impact|slam/.test(e.name)).slice(0, 12)
    .map((e) => ({ id: e.name, actor: name(e.actorId), time: fmt(e.time) }));
  return { actor: { id: a.id, name: a.name, role: a.role, personality: a.personality, emotion: a.emotion, groups: groupsOf },
    lines, performance: segs, reactionRules: rules, directorNotes: notes, keyEvents };
}

export function buildActorQuestion(scene, schedule, actorId, question) {
  const ctx = actorContext(scene, schedule, actorId);
  if (!ctx) throw new Error(`Unknown actor ${actorId}`);
  const system = [
    `You are ${ctx.actor.name}${ctx.actor.role ? `, ${ctx.actor.role}` : ''}, a virtual actor in a film previsualisation${scene.meta?.title ? ` of ${scene.meta.title}` : ''}.`,
    'The director asks you about your performance. Answer in character but accurately, in 1–4 sentences, in the language of the question.',
    'Only describe what the scene data below says you do (your lines, timed performance, reaction rules and director notes). If something is not in the data, say you have no direction for it.',
    'You cannot change the scene. If the director asks for a change, tell them to give it as a direction. Plain text only, no JSON.',
    '', 'Scene data:', JSON.stringify(ctx),
  ].join('\n');
  return [{ role: 'system', content: system }, { role: 'user', content: String(question).slice(0, 1000) }];
}
