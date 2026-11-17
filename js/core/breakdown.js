// AI scene breakdown: prompt, schema validation and evidence verification.
// The model proposes; nothing here edits the screenplay. Excerpts are re-located
// in the exact revision text, so references are never taken on trust.
import { locate } from './screenplay.js';
import { matchAsset } from './assets.js';

export const CLASSES = ['explicit', 'inferred', 'unresolved'];
export const FINDING_TYPES = ['missing_information', 'count_ambiguity', 'potential_contradiction', 'ambiguous_reference', 'asset_availability'];
export const SECTIONS = [['characters', 'Cast'], ['location', 'Location'], ['setElements', 'Set'], ['props', 'Props'], ['dialogue', 'Dialogue'], ['actions', 'Actions'], ['findings', 'Findings']];

export function breakdownMessages(sceneText, { heading = '', context = '' } = {}) {
  const system = `You are a script supervisor preparing a previs breakdown. Read ONE screenplay scene and return ONE JSON object, nothing else:
{"scene":{"title":string,"location":{"name":string,"interior":boolean,"description":string,"evidence":[{"excerpt":string}],"classification":"explicit|inferred|unresolved"}},
 "characters":[{"id":snake_id,"name":string,"kind":"individual|group","count":number|null,"speaking":boolean,"description":string,"actions":[string],"evidence":[{"excerpt":string}],"classification":...}],
 "setElements":[{"id","name","description","evidence","classification"}],
 "props":[{"id","name","usedBy":[character ids],"actions":[string],"evidence","classification"}],
 "dialogue":[{"id","speaker":character id,"text":first words of the line,"evidence","classification":"explicit"}],
 "actions":[{"id","actor":character id|null,"description","kind":"business|entrance|exit|interaction|beat","evidence","classification"}],
 "findings":[{"id","type":"missing_information|count_ambiguity|potential_contradiction|ambiguous_reference","severity":"review|info","title","description","sourceReferences":[{"excerpt"}],"affected":[ids],"classification","suggestedAction"}]}
Rules:
- Every "excerpt" must be copied character-for-character from the scene text (short, 3-25 words). Never paraphrase an excerpt.
- "explicit" = directly stated in the text; "inferred" = your interpretation; "unresolved" = insufficient or conflicting information. Never present inference as explicit.
- Groups stay groups (kind "group", with count if stated). Never invent names for unnamed members.
- Report possible inconsistencies (e.g. stated headcounts vs identifiable roles) as findings. Do not resolve them and do not invent characters to fix them.
- Do not report missing 3D assets; that is checked separately.
- No confidence percentages.`;
  const user = `${context ? `Supporting context:\n${context}\n\n` : ''}Scene ${heading}:\n"""\n${sceneText}\n"""`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

const slug = (s, i, p) => (String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || `${p}_${i + 1}`);
const str = (v, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v) => (Array.isArray(v) ? v : []);

/** Validates model JSON against the schema. → { ok, breakdown?, errors, warnings } */
export function validateBreakdown(raw, { text, range = [0, text.length], revisionId, model = '', origin = 'ai' }) {
  const errors = []; const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['The response is not a JSON object.'], warnings };
  if (!['characters', 'props', 'setElements', 'actions', 'dialogue', 'findings'].some((k) => Array.isArray(raw[k]))) {
    return { ok: false, errors: ['The response has none of the expected lists (characters, props, setElements, actions, dialogue, findings).'], warnings };
  }
  const ids = new Set();
  const evidenceOf = (list, where) => arr(list).slice(0, 6).map((ev) => {
    const excerpt = str(typeof ev === 'string' ? ev : ev?.excerpt, 400);
    if (!excerpt) return null;
    const r = locate(text, excerpt, range[0]);
    if (!r || r[1] > range[1] + 1) { warnings.push(`${where}: excerpt not found in the screenplay: “${excerpt.slice(0, 60)}”`); return { excerpt, located: false }; }
    return { excerpt, start: r[0], end: r[1], located: true };
  }).filter(Boolean);
  const item = (o, i, prefix, extra) => {
    let id = slug(o?.id || o?.name || o?.title, i, prefix);
    while (ids.has(id)) id += '_x';
    ids.add(id);
    let classification = CLASSES.includes(o?.classification) ? o.classification : 'unresolved';
    if (!CLASSES.includes(o?.classification)) warnings.push(`${prefix} ${id}: missing classification, shown as unresolved.`);
    const evidence = evidenceOf(o?.evidence || o?.sourceReferences, `${prefix} ${id}`);
    return { id, classification, evidence, evidenceStatus: !evidence.length ? 'none' : evidence.every((e) => e.located) ? 'verified' : 'not-found', origin, status: 'open', ...extra(o) };
  };
  const characters = arr(raw.characters).slice(0, 40).map((o, i) => item(o, i, 'character', (c) => ({
    name: str(c.name, 80) || `Character ${i + 1}`, kind: c.kind === 'group' ? 'group' : 'individual', count: Number.isFinite(c.count) ? c.count : null,
    speaking: !!c.speaking, description: str(c.description), actions: arr(c.actions).map((a) => str(a, 200)).filter(Boolean).slice(0, 12) })));
  const charIds = new Set(characters.map((c) => c.id));
  const ref = (v) => (charIds.has(slug(v, 0, 'c')) ? slug(v, 0, 'c') : characters.find((c) => c.name.toLowerCase() === String(v || '').toLowerCase())?.id || null);
  const loc = raw.scene?.location || {};
  const breakdown = {
    revisionId, model, origin, createdAt: new Date().toISOString(),
    scene: { title: str(raw.scene?.title, 120) },
    location: item({ ...loc, id: 'location' }, 0, 'location', (l) => ({ name: str(l.name, 120) || 'Unnamed location', interior: l.interior !== false, description: str(l.description) })),
    characters,
    setElements: arr(raw.setElements).slice(0, 40).map((o, i) => item(o, i, 'set', (s) => ({ name: str(s.name, 80) || `Set element ${i + 1}`, description: str(s.description) }))),
    props: arr(raw.props).slice(0, 40).map((o, i) => item(o, i, 'prop', (p) => ({ name: str(p.name, 80) || `Prop ${i + 1}`, usedBy: arr(p.usedBy).map(ref).filter(Boolean), actions: arr(p.actions).map((a) => str(a, 200)).filter(Boolean).slice(0, 8) }))),
    dialogue: arr(raw.dialogue).slice(0, 80).map((o, i) => item(o, i, 'line', (d) => ({ speaker: ref(d.speaker), speakerName: str(d.speaker, 80), text: str(d.text, 300) }))),
    actions: arr(raw.actions).slice(0, 80).map((o, i) => item(o, i, 'action', (a) => ({ actor: ref(a.actor), description: str(a.description, 300), kind: str(a.kind, 20) || 'business' }))),
    findings: arr(raw.findings).slice(0, 30).map((o, i) => item(o, i, 'finding', (f) => ({
      type: FINDING_TYPES.includes(f.type) && f.type !== 'asset_availability' ? f.type : 'ambiguous_reference', severity: f.severity === 'info' ? 'info' : 'review',
      title: str(f.title, 120) || 'Finding', description: str(f.description), affected: arr(f.affected).map((x) => str(x, 60)).filter(Boolean), suggestedAction: str(f.suggestedAction, 300) }))),
  };
  if (!characters.length) warnings.push('No characters were identified.');
  return { ok: true, breakdown, errors, warnings };
}

/** Asset availability is a library fact, computed locally and kept apart from content findings. */
export function assetFindings(breakdown, mappings = {}) {
  const out = [];
  const check = (kind, el) => {
    const m = mappings[el.id];
    const asset = m?.assetId === 'placeholder' ? null : m?.assetId ? { id: m.assetId } : matchAsset(kind, el);
    if (!asset) out.push({ id: `asset_${el.id}`, type: 'asset_availability', severity: 'info', origin: 'library', classification: 'explicit', status: 'open',
      title: `Asset not found: ${el.name}`, description: `No matching 3D asset in the library for “${el.name}”. Assembly uses a labelled placeholder, or pick an asset manually.`, affected: [el.id], evidence: el.evidence, evidenceStatus: el.evidenceStatus, suggestedAction: 'Pick a library asset, keep the placeholder, or leave it out.' });
  };
  for (const p of breakdown.props) check('prop', p);
  for (const s of breakdown.setElements) check('set', s);
  return out;
}
