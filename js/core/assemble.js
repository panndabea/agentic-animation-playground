// Breakdown → Stage. A separate mapping layer decides which library asset stands
// for each semantic element. Scene 90 uses its predefined, tested template; other
// screenplays are assembled additively into the current scene.
import { demoScene } from './scene.js';
import { MAX_ACTORS } from './schedule.js';
import { matchAsset, assetById } from './assets.js';
import { OFFICIALS } from './scene90.js';

const norm = (s) => String(s || '').toLowerCase().replace(/^dr\.?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SCENE90_PROPS = { phone: ['phone_police', 'phone_fire', 'phone_redcross'], radio: ['radio_rothier', 'radio_bierpriegl'], papers: ['papers'], laser: ['laser_pointer'], laptop: ['laptop'], cable: ['cable_reel'], screen: ['screen'] };
const SCENE90_SET = new Set(['table', 'chair', 'side_table', 'planter']);

/** Mapping proposal for every breakdown element. Manual choices in `mappings` win. */
export function proposeMappings(breakdown, mappings = {}) {
  const out = {};
  const put = (kind, el) => {
    const m = mappings[el.id];
    if (m?.decided) { out[el.id] = m; return; }
    if (kind === 'character' && el.kind === 'group') { out[el.id] = { kind, status: 'group', assetId: null }; return; }
    const a = matchAsset(kind, el);
    out[el.id] = { kind, status: a ? 'matched' : 'missing', assetId: a?.id || null };
  };
  put('location', breakdown.location);
  breakdown.characters.forEach((c) => put('character', c));
  breakdown.setElements.forEach((s) => put('set', s));
  breakdown.props.forEach((p) => put('prop', p));
  return out;
}

let pieceN = 0;
const pieceId = (scene, base) => { let id; do id = `${base}_${++pieceN}`.slice(0, 60); while ((scene.setPieces || []).some((p) => p.id === id) || (scene.props || []).some((p) => p.id === id)); return id; };

function placeholder(scene, el, kind, i) {
  scene.setPieces ||= [];
  const id = pieceId(scene, `ph_${el.id}`);
  scene.setPieces.push({ id, kind: 'placeholder', name: el.name, label: kind === 'group' ? `Group · ${el.name}${el.count ? ` (${el.count})` : ''}` : el.name,
    sourceId: el.id, position: [-4 + (i % 5) * 1.1, 0, 3.2 + Math.floor(i / 5) * 0.9], rotationY: 0, scale: [1, 1, 1] });
  return id;
}

/** → { scene, links: { elementId: [sceneIds] }, report: [{ id, name, section, status, target }] } */
export function assemble({ project, breakdown, mappings, baseScene, parsedScene }) {
  const maps = proposeMappings(breakdown, mappings);
  const report = []; const links = {};
  const note = (el, section, status, target) => { report.push({ id: el.id, name: el.name, section, status, target }); if (target) links[el.id] = [].concat(target); };
  let ph = 0;
  const useTemplate = project.template === 'scene90';
  const scene = useTemplate ? demoScene('scene90') : structuredClone(baseScene);
  scene.meta = { ...scene.meta, template: useTemplate ? 'scene90' : undefined };
  scene.setPieces ||= [];
  scene.props ||= [];

  // 1. location
  const locAsset = maps.location?.assetId && assetById(maps.location.assetId);
  if (useTemplate) note(breakdown.location, 'location', 'template', 'set:eibsee_crisis_room');
  else if (locAsset?.environment === 'eibsee_crisis_room') { scene.meta.set = 'eibsee_crisis_room'; note(breakdown.location, 'location', 'matched', 'set:eibsee_crisis_room'); }
  else note(breakdown.location, 'location', locAsset ? 'matched' : 'missing', locAsset ? `set:${locAsset.environment}` : null);

  // 2-4. cast
  const byName = (name) => scene.actors.find((a) => norm(a.name) === norm(name) || a.id === norm(name).replace(/ /g, '_'));
  let slot = 0;
  for (const c of breakdown.characters) {
    const m = maps[c.id];
    if (m.status === 'omit') { note(c, 'characters', 'omitted'); continue; }
    if (c.kind === 'group') {
      const members = useTemplate && /official/i.test(c.name) ? OFFICIALS.filter((id) => scene.actors.some((a) => a.id === id)) : [];
      if (members.length) note(c, 'characters', 'template-group', members.map((id) => `actor:${id}`));
      else note(c, 'characters', 'group-placeholder', `piece:${placeholder(scene, c, 'group', ph++)}`);
      continue;
    }
    const existing = (m.actorId && scene.actors.find((a) => a.id === m.actorId)) || byName(c.name);
    if (existing) { note(c, 'characters', useTemplate ? 'template' : 'linked', `actor:${existing.id}`); continue; }
    if (scene.actors.length >= MAX_ACTORS) { note(c, 'characters', 'limit', `piece:${placeholder(scene, c, 'character', ph++)}`); continue; }
    const asset = assetById(m.assetId) || assetById('actor_mannequin_m');
    let id = norm(c.name).replace(/ /g, '_').slice(0, 30) || `actor_${scene.actors.length + 1}`;
    while (scene.actors.some((a) => a.id === id)) id += '_2';
    const ang = Math.PI * (0.15 + 0.7 * ((slot++ % 7) / 6));
    const pos = [Math.round(-Math.cos(ang) * 2.6 * 100) / 100, 0, Math.round((-Math.sin(ang) * 1.6 + 0.4) * 100) / 100];
    scene.actors.push({ id, name: c.name.slice(0, 40), personality: c.description.slice(0, 200), emotion: 'neutral', character: asset.character || 'm',
      currentAnimation: 'Idle_Loop', speed: 1, loop: true, position: pos, rotation: [0, Math.atan2(-pos[0], -pos[2] + 0.4), 0], role: 'from screenplay' });
    note(c, 'characters', 'created', `actor:${id}`);
  }

  // 5. set elements and props
  const place = (el, section) => {
    const m = maps[el.id];
    if (m.status === 'omit') return note(el, section, 'omitted');
    const asset = m.status === 'placeholder' ? null : assetById(m.assetId);
    if (useTemplate) {
      if (asset?.prop && SCENE90_PROPS[asset.prop]) return note(el, section, 'template', SCENE90_PROPS[asset.prop].map((id) => `prop:${id}`));
      if (asset?.piece && SCENE90_SET.has(asset.piece)) return note(el, section, 'template', 'set:eibsee_crisis_room');
    }
    if (!asset) return note(el, section, 'placeholder', `piece:${placeholder(scene, el, 'item', ph++)}`);
    const i = scene.setPieces.length + scene.props.length;
    const pos = [-2 + (i % 6) * 0.8, 0, -1.6 - Math.floor(i / 6) * 0.8];
    if (asset.prop) {
      const id = pieceId(scene, el.id);
      scene.props.push({ id, kind: asset.prop, label: el.name, position: [pos[0], asset.prop === 'screen' ? 0 : 0.76, pos[2]], sourceId: el.id });
      return note(el, section, 'matched', `prop:${id}`);
    }
    const id = pieceId(scene, el.id);
    scene.setPieces.push({ id, kind: asset.piece, name: el.name, sourceId: el.id, assetId: asset.id, position: pos, rotationY: 0, scale: [1, 1, 1] });
    return note(el, section, 'matched', `piece:${id}`);
  };
  breakdown.setElements.forEach((s) => place(s, 'setElements'));
  breakdown.props.forEach((p) => place(p, 'props'));

  // 8. dialogue from the parsed screenplay (exact text), only when the scene has none yet
  if (!useTemplate && !(scene.dialogue || []).length && parsedScene) {
    const speakerOf = (name) => { const c = breakdown.characters.find((x) => norm(x.name) === norm(name) || norm(x.name).split(' ').includes(norm(name))); return c && links[c.id]?.[0]?.startsWith('actor:') ? links[c.id][0].slice(6) : null; };
    let n = 0;
    scene.dialogue = parsedScene.elements.filter((e) => e.type === 'dialogue').map((e) => ({ e, sp: speakerOf(e.speaker) })).filter((x) => x.sp)
      .map(({ e, sp }) => ({ id: `l${String(++n).padStart(2, '0')}`, speaker: sp, text: e.text.slice(0, 600), sourceStart: e.start, sourceEnd: e.end }));
    if (!scene.dialogue.length) delete scene.dialogue;
  }
  if (!scene.props.length) delete scene.props;
  return { scene, links, report, mappings: maps };
}
