// Project = screenplay revisions + breakdown + review state + asset mapping + the
// one canonical scene. Stored per project in localStorage; never holds credentials.
import { serialize } from './scene.js';
import { validateScene } from './validate.js';
import { validateTakes, ensureTakes } from './takes.js';
import { parseScreenplay } from './screenplay.js';

export const PROJECT_FORMAT = 'agentic-animation-playground/project';
const INDEX = 'aap.projects.v1';
const ACTIVE = 'aap.project.active';
const KEY = (id) => `aap.project.${id}`;
const store = () => globalThis.localStorage;
const now = () => new Date().toISOString();
const uid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function createProject({ title, kind = 'blank', text = '', template = null, scene }) {
  const p = { id: uid(), title: title || 'Untitled project', kind, template, createdAt: now(), updatedAt: now(),
    script: { revisions: [], currentId: null }, sceneId: null, breakdown: null, review: {}, mappings: {}, scene: scene ? serialize(scene) : null };
  if (text) addRevision(p, text, 'Original');
  return p;
}

export const currentRevision = (p) => p.script.revisions.find((r) => r.id === p.script.currentId) || null;

/** Adds a revision (the original stays untouched). Marks the breakdown outdated. → revision or null if unchanged. */
export function addRevision(p, text, note = '') {
  const cur = currentRevision(p);
  if (cur && cur.text === text) return null;
  const rev = { id: `r${p.script.revisions.length + 1}`, text, note: note.slice(0, 200), createdAt: now(), parentId: cur?.id || null };
  p.script.revisions.push(rev);
  p.script.currentId = rev.id;
  const scenes = parseScreenplay(text).scenes;
  if (!scenes.some((s) => s.id === p.sceneId)) p.sceneId = scenes[0]?.id || null;
  if (p.breakdown && p.breakdown.revisionId !== rev.id) p.breakdown.outdated = true;
  return rev;
}

export function sceneOf(p) {
  const rev = currentRevision(p);
  if (!rev) return null;
  const { scenes } = parseScreenplay(rev.text);
  return scenes.find((s) => s.id === p.sceneId) || scenes[0] || null;
}

/** Compares two breakdowns by element id/name. → { added, removed, changed } per section. */
export function diffBreakdowns(a, b) {
  const out = [];
  for (const k of ['characters', 'setElements', 'props', 'actions', 'dialogue', 'findings']) {
    const key = (x) => x.id;
    const A = new Map((a?.[k] || []).map((x) => [key(x), x])); const B = new Map((b?.[k] || []).map((x) => [key(x), x]));
    for (const [id, x] of B) if (!A.has(id)) out.push({ section: k, id, change: 'added', item: x });
      else if (JSON.stringify(strip(A.get(id))) !== JSON.stringify(strip(x))) out.push({ section: k, id, change: 'changed', item: x, before: A.get(id) });
    for (const [id, x] of A) if (!B.has(id)) out.push({ section: k, id, change: 'removed', item: x });
  }
  return out;
}
const strip = (x) => { const { evidence, status, ...rest } = x; return { ...rest, ev: (evidence || []).map((e) => e.excerpt) }; };

// ---- storage ------------------------------------------------------------
export function listProjects() {
  try { return JSON.parse(store().getItem(INDEX)) || []; } catch { return []; }
}
export function saveProject(p) {
  p.updatedAt = now();
  try {
    store().setItem(KEY(p.id), JSON.stringify(p));
    const idx = listProjects().filter((x) => x.id !== p.id);
    idx.unshift({ id: p.id, title: p.title, kind: p.kind, updatedAt: p.updatedAt, actors: p.scene?.actors?.length || 0 });
    store().setItem(INDEX, JSON.stringify(idx.slice(0, 30)));
    return true;
  } catch { return false; }
}
export function loadProject(id) {
  try { const p = JSON.parse(store().getItem(KEY(id))); return p?.id ? p : null; } catch { return null; }
}
export function deleteProject(id) {
  store().removeItem(KEY(id));
  store().setItem(INDEX, JSON.stringify(listProjects().filter((x) => x.id !== id)));
  if (activeProjectId() === id) store().removeItem(ACTIVE);
}
export const activeProjectId = () => { try { return store().getItem(ACTIVE); } catch { return null; } };
export const setActiveProject = (id) => { try { store().setItem(ACTIVE, id); } catch { /* private mode */ } };

// ---- file export / import (whitelisted; no keys, no settings) ----------
const TAKE_KEYS = ['id', 'label', 'name', 'description', 'baseTakeId', 'sceneRevision', 'createdAt', 'updatedAt', 'notes', 'rev', 'operations', 'log'];
const cleanTake = (t) => Object.fromEntries(TAKE_KEYS.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
function exportTakes(takes) { return { activeId: takes.activeId, list: takes.list.map(cleanTake) }; }
export function exportProject(p, scene) {
  return { format: PROJECT_FORMAT, version: 1, exportedAt: now(), id: p.id, title: p.title, kind: p.kind, template: p.template,
    script: p.script, sceneId: p.sceneId, breakdown: p.breakdown, review: p.review, mappings: p.mappings, scene: serialize(scene), ...(p.takes ? { takes: exportTakes(p.takes) } : {}), ...(p.shots?.list?.length ? { shots: JSON.parse(JSON.stringify(p.shots)) } : {}), ...(p.healthAcks ? { healthAcks: p.healthAcks } : {}) };
}
export function importProject(data, clipDuration) {
  if (data?.format === 'agentic-animation-playground/scene') {
    const res = validateScene(data, clipDuration);
    if (!res.ok) return res;
    return { ok: true, warnings: res.warnings, project: createProject({ title: data.meta?.title || 'Imported scene', kind: 'import', scene: res.scene }), scene: res.scene };
  }
  if (data?.format !== PROJECT_FORMAT) return { ok: false, errors: ['Not a project or scene file.'] };
  const res = validateScene(data.scene, clipDuration);
  if (!res.ok) return { ok: false, errors: res.errors };
  const revs = Array.isArray(data.script?.revisions) ? data.script.revisions.filter((r) => typeof r?.text === 'string' && /^r\d+$/.test(r.id)) : [];
  const p = createProject({ title: String(data.title || 'Imported project').slice(0, 80), kind: data.kind === 'example' ? 'example' : 'import', scene: res.scene, template: ['scene90', 'macbeth'].includes(data.template) ? data.template : null });
  p.script = { revisions: revs.map((r) => ({ id: r.id, text: r.text, note: String(r.note || '').slice(0, 200), createdAt: r.createdAt, parentId: r.parentId || null })), currentId: revs.some((r) => r.id === data.script.currentId) ? data.script.currentId : revs.at(-1)?.id || null };
  p.sceneId = typeof data.sceneId === 'string' ? data.sceneId : null;
  p.breakdown = data.breakdown && typeof data.breakdown === 'object' ? data.breakdown : null;
  p.review = data.review && typeof data.review === 'object' ? data.review : {};
  p.mappings = data.mappings && typeof data.mappings === 'object' ? data.mappings : {};
  const warnings = [...res.warnings];
  if (data.takes !== undefined) {
    const takes = JSON.parse(JSON.stringify(data.takes));
    const v = validateTakes(takes, res.scene);
    if (v.errors.length) return { ok: false, errors: v.errors.map((e) => `Takes: ${e}`) };
    warnings.push(...v.warnings);
    p.takes = { activeId: takes.activeId, list: takes.list.map(cleanTake) };
  }
  ensureTakes(p, res.scene);
  if (data.shots && Array.isArray(data.shots.list)) {
    const ids = new Set(p.takes.list.map((t) => t.id));
    const bound = (b) => (b && typeof b === 'object' ? b : { type: 'invalid' });
    const list = data.shots.list.filter((s) => s && typeof s.id === 'string' && typeof s.number === 'string').map((s0) => {
      const s = JSON.parse(JSON.stringify(s0));
      return { ...s, name: String(s.name || s.number), subjectIds: Array.isArray(s.subjectIds) ? s.subjectIds.map(String) : [], notes: s.notes && typeof s.notes === 'object' ? s.notes : {},
        start: bound(s.start), end: bound(s.end), status: String(s.status || 'Draft'), description: String(s.description || ''),
        frames: (Array.isArray(s.frames) ? s.frames : []).filter((f) => f && typeof f.id === 'string').map((f) => ({ ...f, imageKey: null, annotations: Array.isArray(f.annotations) ? f.annotations : [], alternates: [] })) };
    });
    for (const s of list) {
      if (s.takeId && !ids.has(s.takeId)) warnings.push(`Shot ${s.number}: take "${s.takeId}" is not in this project.`);
      if ((s.frames || []).length) warnings.push(`Shot ${s.number}: storyboard images are not part of a project file — recapture them or use the production package.`);
    }
    p.shots = { list, storyboardOrder: Array.isArray(data.shots.storyboardOrder) ? data.shots.storyboardOrder.filter((x) => typeof x === 'string') : null, requiredEvents: [] };
  }
  if (data.healthAcks && typeof data.healthAcks === 'object') p.healthAcks = JSON.parse(JSON.stringify(data.healthAcks));
  return { ok: true, warnings, project: p, scene: res.scene };
}
