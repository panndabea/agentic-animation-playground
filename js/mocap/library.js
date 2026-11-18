// Personal Motion Library (v10.3): recorded motions in IndexedDB (`aap-motion`), registered at
// runtime as ordinary animation clips so the schedule, seeking, takes and cameras play them.
import { toAnimationClip, clipMarkersOf, clipName, compatibility } from './motion.js';
import { rigDefinitionFromModel } from './rig.js';

const DB = 'aap-motion'; const STORE = 'motions';
let dbp = null;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); }); };

export const motionStore = {
  list: () => tx('readonly', (s) => s.getAll()),
  get: (id) => tx('readonly', (s) => s.get(id)),
  put: (m) => tx('readwrite', (s) => s.put(JSON.parse(JSON.stringify(m)))),
  remove: (id) => tx('readwrite', (s) => s.delete(id)),
};

/** Registers (or re-registers) a motion as clip `mocap:<id>` in the app's clip library. */
export function registerMotion(app, m) {
  const model = app.lib.characters.m;
  const def = rigDefinitionFromModel(model);
  const comp = compatibility(m, def);
  if (!comp.ok) return { ok: false, reason: `Skeleton is missing ${comp.missing.join(', ')}.` };
  const hips = def.bones.find((b) => b.name === 'pelvis')?.translation || null;
  const clip = toAnimationClip(m, hips);
  const name = clipName(m.id);
  const info = { name, label: m.name, duration: clip.duration, pack: 'Mocap', category: 'mocap', loop: false, clip, mocap: true, needsReview: !!m.meta?.needsReview };
  const prev = app.lib.clipMap.get(name);
  if (prev) { app.lib.clips.splice(app.lib.clips.indexOf(prev), 1); for (const v of app.views?.values?.() || []) v.mixer?.uncacheClip?.(prev.clip); }
  app.lib.clipMap.set(name, info); app.lib.clips.push(info);
  app.clipMarkers[name] = clipMarkersOf(m);
  return { ok: true, info };
}
export function unregisterMotion(app, id) {
  const name = clipName(id); const prev = app.lib.clipMap.get(name);
  if (!prev) return;
  app.lib.clipMap.delete(name); app.lib.clips.splice(app.lib.clips.indexOf(prev), 1); delete app.clipMarkers[name];
}
export async function loadLibraryInto(app) {
  const all = await motionStore.list().catch(() => []);
  for (const m of all) {
    try { registerMotion(app, m); } catch (e) { console.warn(`Motion ${m?.id} could not be loaded: ${e.message}`); }
  }
  return all;
}
