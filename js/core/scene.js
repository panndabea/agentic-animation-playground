// Scene data model helpers: demos, actor creation, serialization, persistence.
import { MAX_ACTORS } from './schedule.js';
import { scene90 } from './scene90.js';
import { validateScene } from './validate.js';
import { presetCamera, makeCamera } from './camera.js';

export const FORMAT = 'agentic-animation-playground/scene';
export const FORMAT_VERSION = 2;
export const ACTOR_COLORS = ['#f2b13c', '#4fb3f2', '#ef6b9a', '#6fd38a', '#b48cf2', '#f2803c', '#3cd6c8', '#d6d23c', '#8a9bf2', '#f26b6b', '#a3d65c', '#c98af2'];
const SCENE_KEY = 'aap.scene.v1';
const FAV_KEY = 'aap.favorites.v1';

const actor = (id, name, o = {}) => ({
  id, name, personality: '', emotion: 'neutral', character: 'm', currentAnimation: 'Idle_Loop',
  speed: 1, loop: true, position: [0, 0, 0], rotation: [0, 0, 0], ...o,
});

function trio(withRules) {
  const s = {
    meta: { title: withRules ? 'Demo B · Group reaction' : 'Demo C · AI Director', demo: withRules ? 'group' : 'director',
      description: withRules
        ? 'Lena strikes (Punch_Cross). Its "impact" marker drives two different reactions: Tom is knocked back (Hit_Knockback) and then looks at Lena; Mara turns her head to Lena and shakes it (Idle_No_Loop).'
        : 'Lena strikes at 1.0 s; the "impact" marker exists, but nobody reacts yet. Ask the AI Director to direct Tom and Mara.' },
    actors: [
      actor('lena', 'Lena', { character: 'f', personality: 'forceful, impatient', emotion: 'angry', position: [0, 0, -0.9] }),
      actor('tom', 'Tom', { personality: 'jumpy, easily startled', emotion: 'nervous', currentAnimation: 'Idle_Talking_Loop', position: [-1.7, 0, 0.7], rotation: [0, 2.28, 0] }),
      actor('mara', 'Mara', { character: 'f', personality: 'skeptical, hard to impress', currentAnimation: 'Idle_FoldArms_Loop', position: [1.7, 0, 0.7], rotation: [0, -2.28, 0] }),
    ],
    actions: [
      { id: 'lena_strike', actorId: 'lena', clip: 'Punch_Cross', start: 1, speed: 1, repeats: 1,
        markers: [{ id: 'impact', label: 'Impact', normalizedTime: 0.283 }] },
    ],
    rules: [],
  };
  s.cameras = [
    presetCamera('master_wide', s, null, { id: 'camera_01' }),
    presetCamera('medium', s, 'lena', { id: 'camera_02' }),
    presetCamera('reaction', s, 'tom', { id: 'camera_03' }),
    presetCamera('close_up', s, 'mara', { id: 'camera_04' }),
  ];
  if (withRules) {
    s.rules = [
      { id: 'tom_flinch', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'tom',
        reaction: { type: 'playAnimation', animation: 'Hit_Knockback', speed: 1 }, delayMs: 0, source: 'demo' },
      { id: 'tom_stare', trigger: { actorId: 'tom', actionId: 'rx:tom_flinch', event: 'complete' }, targetActorId: 'tom',
        reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 2500 }, delayMs: 0, source: 'demo' },
      { id: 'mara_look', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'mara',
        reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 3200 }, delayMs: 150, source: 'demo' },
      { id: 'mara_no', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'mara',
        reaction: { type: 'playAnimation', animation: 'Idle_No_Loop', speed: 1 }, delayMs: 500, source: 'demo' },
    ];
  }
  return s;
}

/** Empty stage: neutral grid, basic light, one default camera, nothing else. */
export function blankScene() {
  return { meta: { title: 'Empty stage', demo: 'blank' }, actors: [], actions: [], rules: [], props: [], setPieces: [],
    cameras: [makeCamera({ id: 'cam_1', name: 'Camera 1', position: [0, 1.6, 6], rotation: [-0.05, 0, 0], focalLengthMm: 35 })] };
}

export function demoScene(name) {
  if (name === 'blank') return blankScene();
  if (name === 'scene90') return scene90();
  if (name === 'group') return trio(true);
  if (name === 'director') return trio(false);
  return {
    meta: { title: 'Demo A · Animation gallery', demo: 'gallery', description: 'One mannequin. Pick any clip on the left.' },
    actors: [actor('a1', 'Actor 1')],
    actions: [],
    rules: [],
    cameras: [],
  };
}

export function colorOf(scene, id) {
  const i = scene.actors.findIndex((a) => a.id === id);
  return ACTOR_COLORS[(i < 0 ? 0 : i) % ACTOR_COLORS.length];
}

export function addActor(scene) {
  if (scene.actors.length >= MAX_ACTORS) return null;
  let n = 1;
  while (scene.actors.some((a) => a.id === `a${n}`)) n++;
  const slots = [0, -1.6, 1.6, -3.2, 3.2];
  const x = slots.find((sx) => !scene.actors.some((a) => Math.abs(a.position[0] - sx) < 0.6 && Math.abs(a.position[2] - 1.6) < 0.6)) ?? 0;
  const a = actor(`a${n}`, `Actor ${n}`, { position: [x, 0, 1.6], character: n % 2 ? 'm' : 'f' });
  scene.actors.push(a);
  return a;
}

/** Removes an actor plus every action and rule that references it. Returns counts. */
export function removeActor(scene, id) {
  const actions = scene.actions.filter((a) => a.actorId === id || a.targetActorId === id).map((a) => a.id);
  const before = scene.rules.length;
  const dead = new Set(actions);
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of scene.rules) {
      const hit = r.targetActorId === id || r.trigger.actorId === id || dead.has(r.trigger.actionId)
        || (r.reaction.type === 'lookAt' && r.reaction.targetActorId === id);
      if (hit && !dead.has(`rx:${r.id}`)) { dead.add(`rx:${r.id}`); changed = true; }
    }
  }
  scene.rules = scene.rules.filter((r) => !dead.has(`rx:${r.id}`));
  scene.actions = scene.actions.filter((a) => a.actorId !== id && a.targetActorId !== id);
  scene.actors = scene.actors.filter((a) => a.id !== id);
  return { actions: actions.length, rules: before - scene.rules.length };
}

/** Export payload. Only whitelisted scene fields — never credentials. */
export const V2_KEYS = ['dialogue', 'props', 'notes', 'constraints', 'groups', 'changes', 'setPieces', 'locations', 'voices', 'alignments'];
export const ACTOR_KEYS = ['id', 'name', 'personality', 'emotion', 'character', 'currentAnimation', 'speed', 'loop', 'position', 'rotation', 'role', 'posture', 'chair', 'business', 'visible'];
export function serialize(scene) {
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    meta: { ...scene.meta },
    actors: scene.actors.map((a) => Object.fromEntries(ACTOR_KEYS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]))),
    actions: scene.actions,
    rules: scene.rules,
    cameras: scene.cameras || [],
    ...Object.fromEntries(V2_KEYS.filter((k) => scene[k] !== undefined).map((k) => [k, scene[k]])),
  };
}

export function saveScene(scene) {
  try { localStorage.setItem(SCENE_KEY, JSON.stringify(serialize(scene))); } catch { /* quota or private mode */ }
}

export function loadSavedScene(clipDuration) {
  try {
    const raw = localStorage.getItem(SCENE_KEY);
    if (!raw) return null;
    const res = validateScene(JSON.parse(raw), clipDuration);
    return res.ok ? res.scene : null;
  } catch { return null; }
}

export function loadFavorites() {
  try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY)) || []); } catch { return new Set(); }
}
export function saveFavorites(set) {
  localStorage.setItem(FAV_KEY, JSON.stringify([...set]));
}
export function clearSaved() {
  localStorage.removeItem(SCENE_KEY);
  localStorage.removeItem(FAV_KEY);
}
