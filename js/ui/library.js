// Left drawer: scene hierarchy and searchable asset library; floating inspector
// with transform gizmo for set pieces and props. Animations stay in their own tab.
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { h, fill } from './dom.js';
import { ASSETS, ASSET_CATEGORIES, assetById } from '../core/assets.js';
import { capabilitiesOf, kindOf, gripOf, BUSINESS } from '../core/props.js';
import { MAX_ACTORS } from '../core/schedule.js';

const $ = (id) => document.getElementById(id);
const r2 = (v) => Math.round(v * 100) / 100;

export function initLibrary(app) {
  const stage = app.stage;
  const tc = new TransformControls(stage.camera, stage.renderer.domElement);
  tc.setSize(0.8);
  const helper = tc.getHelper();
  stage.scene.add(helper);
  (app.editorExtras ||= []).push(helper);
  let tool = 'translate'; let query = ''; let pane = 'animations';

  const findItem = (id) => (app.scene.setPieces || []).find((p) => p.id === id) || (app.scene.props || []).find((p) => p.id === id);
  const isProp = (id) => (app.scene.props || []).some((p) => p.id === id);
  const uniq = (base) => { let n = 1; const used = new Set([...(app.scene.setPieces || []), ...(app.scene.props || [])].map((x) => x.id)); while (used.has(`${base}_${n}`)) n++; return `${base}_${n}`; };

  tc.addEventListener('dragging-changed', (e) => { stage.controls.enabled = !e.value; if (e.value) app.checkpoint(); const o = tc.object; if (o) o.userData.dragging = e.value; });
  tc.addEventListener('objectChange', () => {
    const id = app.selectedPiece; const o = tc.object; if (!id || !o) return;
    const prop = isProp(id);
    app.edit((s) => {
      const it = (prop ? s.props : s.setPieces).find((x) => x.id === id); if (!it) return;
      it.position = [r2(o.position.x), prop ? it.position[1] : 0, r2(o.position.z)];
      if (!prop) { it.rotationY = r2(o.rotation.y); it.scale = o.scale.toArray().map((v) => Math.max(0.1, r2(v))); } else it.rotationY = r2(o.rotation.y);
    }, { record: false });
  });

  function add(asset, at) {
    const pos = at ? [r2(at.x), 0, r2(at.z)] : [r2((Math.random() - 0.5) * 3), 0, r2((Math.random() - 0.5) * 2)];
    if (asset.category === 'Actors') {
      if (app.scene.actors.length >= MAX_ACTORS) return app.toast(`At most ${MAX_ACTORS} actors.`, true);
      app.addActor();
      const id = app.selectedId;
      app.edit((s) => { const a = s.actors.find((x) => x.id === id); a.character = asset.character; a.position = pos; }, { record: false });
      return app.toast(`Added ${app.actorName(id)} — drag in the viewport to move, pick an animation in Animations.`);
    }
    if (asset.environment) {
      app.edit((s) => { if (asset.environment === 'studio') delete s.meta.set; else s.meta.set = asset.environment; });
      return app.toast(`Environment: ${asset.label}`);
    }
    if (asset.category === 'Cameras') return $('btn-cam-add').click();
    let id;
    if (asset.prop) app.edit((s) => { s.props ||= []; id = uniq(asset.prop); s.props.push({ id, kind: asset.prop, label: asset.label, position: [pos[0], asset.prop === 'screen' ? 0 : 0.76, pos[2]] }); });
    else app.edit((s) => { s.setPieces ||= []; id = uniq(asset.piece); s.setPieces.push({ id, kind: asset.piece, name: asset.label, assetId: asset.id, position: pos, rotationY: 0, scale: [1, 1, 1] }); });
    app.selectPiece(id);
    app.toast(`Added ${asset.label}. Use the gizmo to move, rotate or scale.`);
  }
  app.addAsset = (assetId, at) => add(assetById(assetId), at);

  // drag from the library onto the viewport
  const vp = $('viewport');
  vp.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-asset')) e.preventDefault(); });
  vp.addEventListener('drop', (e) => { const id = e.dataTransfer.getData('text/x-asset'); if (!id) return; e.preventDefault(); add(assetById(id), stage.groundPoint(e)); });

  function renderLibrary() {
    const q = query.toLowerCase();
    const list = ASSETS.filter((a) => !q || `${a.label} ${a.category} ${a.keywords.join(' ')}`.toLowerCase().includes(q));
    const clips = app.lib.clips.filter((c) => q && c.name.toLowerCase().includes(q)).slice(0, 8);
    fill($('asset-lib'), 
      h('input', { type: 'search', id: 'asset-search', value: query, placeholder: 'Search assets (table, phone, room…)', 'aria-label': 'Search asset library', oninput: (e) => { query = e.target.value; renderLibrary(); $('asset-search').focus(); } }),
      ...ASSET_CATEGORIES.map((cat) => {
        const items = cat === 'Animations' ? null : list.filter((a) => a.category === cat);
        if (cat === 'Animations') return h('section', { class: 'lib-cat' }, h('h3', {}, cat), clips.length ? h('ul', {}, clips.map((c) => h('li', {}, h('button', { type: 'button', class: 'lib-item', onclick: () => app.selectedId ? app.setBaseClip(app.selectedId, c.name) : app.toast('Select an actor first.', true) }, c.name)))) : null,
          h('button', { type: 'button', class: 'ghost', onclick: () => show('animations') }, `Browse all ${app.lib.clips.length} clips →`));
        if (!items.length) return null;
        return h('section', { class: 'lib-cat' }, h('h3', {}, cat), h('ul', {}, items.map((a) => h('li', {},
          h('button', { type: 'button', class: 'lib-item', draggable: 'true', dataset: { asset: a.id }, title: 'Click to add, or drag into the viewport',
            ondragstart: (e) => e.dataTransfer.setData('text/x-asset', a.id), onclick: () => add(a) }, a.label)))));
      }).filter(Boolean),
      h('p', { class: 'fineprint' }, 'Furniture and architecture are simple procedural shapes. Props use the Scene 90 prop models; they can be held through reach actions. Snapping is not implemented.'));
  }

  function renderTree() {
    const s = app.scene; const sel = (on) => (on ? ' on' : '');
    const group = (label, items) => h('li', {}, h('span', { class: 'tree-h' }, `${label} (${items.length})`), items.length ? h('ul', {}, items) : null);
    const item = (text, on, onclick, extra) => h('li', {}, h('button', { type: 'button', class: `tree-item${sel(on)}`, onclick }, text, extra));
    fill($('scene-tree'), h('ul', { class: 'tree', 'aria-label': 'Scene hierarchy' },
      h('li', {}, h('strong', {}, s.meta?.title || app.project?.title || 'Scene')),
      group('Location', [item(s.setPieces?.some((p) => p.kind === 'banquet_hall') ? 'Nächtlicher Festsaal' : s.meta?.set === 'eibsee_crisis_room' ? 'Eibsee crisis room' : 'Neutral studio', false, () => show('library'))]),
      group('Characters', s.actors.map((a) => item(a.name, a.id === app.selectedId, () => app.select(a.id), h('span', { class: 'dot', style: { background: app.actorColor(a.id) } })))),
      group('Props', (s.props || []).map((p) => item(p.label || p.id, p.id === app.selectedPiece, () => app.selectPiece(p.id)))),
      group('Set pieces', (s.setPieces || []).filter((p) => p.kind !== 'preset_placement').map((p) => item(p.kind === 'placeholder' ? `⚠ ${p.label || p.name}` : p.name, p.id === app.selectedPiece, () => app.selectPiece(p.id)))),
      group('Cameras', (s.cameras || []).map((c) => item(c.name, c.id === app.selectedCameraId, () => { app.studio.selectCamera(c.id); app.studio.showPanel('cameras'); }))),
      group('Actions', s.actions.slice(0, 40).map((x) => item(`${app.actorName(x.actorId)} · ${x.semantic || x.gesture || x.clip || x.type || x.id}`, x.id === app.selectedSeg, () => app.selectSeg(x.id))))));
  }

  // Smart prop details: capabilities, state at the playhead, its actions and contextual directions
  function propInfo(it) {
    const st = app.sceneState?.props?.[it.id] || {};
    const caps = capabilitiesOf(it); const kind = kindOf(it);
    const acts = app.scene.actions.filter((a) => a.propId === it.id);
    const notes = (app.scene.notes || []).filter((n) => acts.some((a) => a.noteId === n.id));
    const actorSel = h('select', { id: 'prop-actor', 'aria-label': 'Actor' }, app.scene.actors.map((a) => h('option', { value: a.id, selected: a.id === (st.owner || app.selectedId) }, a.name)));
    if (caps.includes('light')) {
      const cue = (lit) => app.proposeDirection({ summary: `${it.label || it.id}: ${lit ? 'anzünden' : 'löschen'}`,
        actions: [{ id: `candle_${Date.now().toString(36)}`, actorId: actorSel.value, type: 'propState', propId: it.id, lit, start: Math.round(app.time * 100) / 100, label: `${it.label || it.id} ${lit ? 'anzünden' : 'löschen'}` }] }, 'json');
      return h('div', { class: 'prop-info' }, h('p', { id: 'candle-state' }, (st.lit ?? it.lit !== false) ? 'Kerze brennt' : 'Kerze ist aus'),
        h('label', { class: 'field-inline' }, h('input', { id: 'candle-initial-lit', type: 'checkbox', checked: it.lit !== false, onchange: (e) => app.edit((s) => { s.props.find((p) => p.id === it.id).lit = e.target.checked; }) }), 'Zu Beginn angezündet'),
        h('p', { class: 'note' }, 'Leuchter über Position und Höhe umstellen. Lichtänderungen am Abspielkopf werden zuerst zur Vorschau geöffnet.'),
        actorSel, h('div', { class: 'btn-row' },
          h('button', { id: 'prop-light', type: 'button', disabled: !app.scene.actors.length, onclick: () => cue(true) }, 'Am Abspielkopf anzünden'),
          h('button', { id: 'prop-extinguish', type: 'button', disabled: !app.scene.actors.length, onclick: () => cue(false) }, 'Am Abspielkopf löschen')));
    }
    const propose = (label, steps) => {
      const actorId = actorSel.value; const name = app.actorName(actorId);
      app.proposeDirection({ summary: `${name}: ${label}.`, note: { text: `${name}: ${label}.`, scope: { actors: [actorId] } },
        blocking: [{ actorId, id: `prop_${Date.now().toString(36)}`, start: Math.round(app.time * 100) / 100, steps }] }, 'json');
    };
    const btn = (cap, text, steps) => (caps.includes(cap) ? h('button', { type: 'button', id: `prop-${cap}`, onclick: () => propose(text, steps) }, text) : null);
    const g = gripOf(it);
    const grip = (k, i, label) => h('label', { class: 'field-inline' }, label, h('input', { type: 'number', step: k === 'offset' ? 0.01 : 5, style: { width: '56px' },
      value: String(k === 'offset' ? g.offset[i] : Math.round(g.rotation[i] * 180 / Math.PI)),
      onchange: (e) => app.edit((s) => { const x = s.props.find((y) => y.id === it.id); const cur = gripOf(x); const v = Number(e.target.value) || 0;
        cur[k] = [...cur[k]]; cur[k][i] = k === 'offset' ? v : v * Math.PI / 180; x.grip = { offset: cur.offset, rotation: cur.rotation }; }) }));
    return h('div', { class: 'prop-info' },
      h('p', {}, `${it.kind || 'prop'} · ${kind?.type || 'static'} · `, h('strong', {}, st.owner ? `held by ${app.actorName(st.owner)} (${st.hand === 'l' ? 'left' : 'right'} hand)` : 'resting')),
      h('p', { class: 'muted' }, 'Can: ', caps.length ? caps.join(', ') : 'no interactions'),
      acts.length ? h('ul', { class: 'prop-acts' }, acts.map((a) => h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => app.selectSeg(a.id) }, `${app.actorName(a.actorId)} · ${a.semantic || a.gesture}`)))) : null,
      notes.length ? h('p', { class: 'muted' }, 'Notes: ', notes.map((n) => `“${n.text}”`).join(' ')) : null,
      caps.length ? h('div', { class: 'row' }, actorSel) : null,
      h('div', { class: 'btn-row', role: 'toolbar', 'aria-label': 'Prop actions' },
        btn('pickUp', 'Pick up', [{ type: 'pickUp', target: it.id }]),
        st.owner ? btn('putDown', 'Put down', [{ type: 'putDown', target: it.id }]) : null,
        st.owner ? btn('point', 'Point at screen', [{ type: 'pointAt', target: (app.scene.props || []).find((x) => x.kind === 'screen')?.id || 'screen' }]) : null,
        (kind?.business || []).map((b) => btn(b, BUSINESS[b].label, [{ type: 'business', business: b, target: it.id, durationMs: 4000 }]))),
      caps.includes('hold') ? h('details', { class: 'prop-grip' }, h('summary', {}, 'Grip calibration'),
        h('div', { class: 'row' }, grip('offset', 0, 'X'), grip('offset', 1, 'Y'), grip('offset', 2, 'Z')),
        h('div', { class: 'row' }, grip('rotation', 0, 'Rx°'), grip('rotation', 1, 'Ry°'), grip('rotation', 2, 'Rz°')),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', onclick: () => { const all = JSON.parse(localStorage.getItem('aap.gripPresets') || '{}'); all[`${it.kind}@ual`] = gripOf(it); localStorage.setItem('aap.gripPresets', JSON.stringify(all)); app.toast(`Saved grip preset for ${it.kind}.`); } }, 'Save preset'),
          h('button', { type: 'button', onclick: () => { const pr = JSON.parse(localStorage.getItem('aap.gripPresets') || '{}')[`${it.kind}@ual`]; if (!pr) { app.toast('No preset saved for this prop kind.'); return; } app.edit((s) => { s.props.find((y) => y.id === it.id).grip = pr; }); } }, 'Apply preset'))) : null);
  }

  function renderPiece() {
    const box = $('piece-panel');
    const it = app.selectedPiece && findItem(app.selectedPiece);
    const o = it && (isProp(it.id) ? app.propsView?.meshes.get(it.id) : app.pieces.object(it.id));
    if (!it || !o || app.studio.mode !== 'stage') { box.hidden = true; tc.detach(); return; }
    tc.attach(o); tc.setMode(isProp(it.id) && tool === 'scale' ? 'translate' : tool);
    tc.showY = tool !== 'translate'; tc.showX = tool !== 'rotate'; tc.showZ = tool !== 'rotate';
    const prop = isProp(it.id);
    const setNum = (k, i, v) => app.edit((s) => { const x = (prop ? s.props : s.setPieces).find((y) => y.id === it.id); if (k === 'rotationY') x.rotationY = v * Math.PI / 180; else x[k][i] = v; });
    const num = (label, v, on) => h('label', { class: 'field-inline' }, label, h('input', { type: 'number', step: 0.1, value: String(r2(v)), style: { width: '62px' }, onchange: (e) => on(Number(e.target.value) || 0) }));
    box.hidden = false;
    fill(box, 
      h('div', { class: 'panel-head' }, h('h2', {}, prop ? 'Prop' : it.kind === 'placeholder' ? 'Placeholder' : 'Set piece'), h('button', { type: 'button', class: 'ghost', 'aria-label': 'Close', onclick: () => app.selectPiece(null) }, '✕')),
      h('p', {}, h('strong', {}, it.label || it.name || it.id), h('span', { class: 'muted mono' }, ` ${it.id}`)),
      it.kind === 'placeholder' ? h('p', { class: 'note warn' }, 'Asset not found. This placeholder only marks the position of a screenplay element and supports no interactions. Pick an asset in Breakdown.') : null,
      prop ? propInfo(it) : null,
      it.sourceId ? h('p', { class: 'note' }, `From the screenplay element “${it.sourceId}”.`) : null,
      h('div', { class: 'row' }, num('X', it.position[0], (v) => setNum('position', 0, v)), prop ? num('Höhe', it.position[1], (v) => setNum('position', 1, v)) : null, num('Z', it.position[2], (v) => setNum('position', 2, v)), num('Rot °', (it.rotationY || 0) * 180 / Math.PI, (v) => setNum('rotationY', 0, v))),
      !prop ? h('div', { class: 'row' }, num('Scale', (it.scale || [1, 1, 1])[0], (v) => app.edit((s) => { s.setPieces.find((y) => y.id === it.id).scale = [v, v, v].map((x) => Math.max(0.1, x)); }))) : null,
      h('div', { class: 'btn-row', role: 'toolbar', 'aria-label': 'Transform' },
        ['translate', 'rotate', ...(prop ? [] : ['scale'])].map((m) => h('button', { type: 'button', 'aria-pressed': String(tool === m), onclick: () => { tool = m; renderPiece(); } }, { translate: 'Move', rotate: 'Rotate', scale: 'Scale' }[m]))),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', id: 'piece-dup', onclick: () => { let id; app.edit((s) => { const list = prop ? s.props : s.setPieces; const src = list.find((y) => y.id === it.id); id = uniq(it.id.replace(/_\d+$/, '')); list.push({ ...structuredClone(src), id, position: [src.position[0] + 0.6, src.position[1], src.position[2] + 0.3] }); }); app.selectPiece(id); } }, 'Duplicate'),
        h('button', { type: 'button', class: 'danger', id: 'piece-del', onclick: () => { app.edit((s) => { if (prop) s.props = s.props.filter((y) => y.id !== it.id); else s.setPieces = s.setPieces.filter((y) => y.id !== it.id); }); app.selectPiece(null); app.toast('Deleted. Ctrl+Z undoes.'); } }, 'Delete')));
  }

  function show(name) {
    if (app.workflow) {
      document.body.classList.add('library-open');
      $('workflow-library').setAttribute('aria-expanded', 'true');
    }
    pane = name;
    for (const k of ['scene', 'library', 'animations']) { $(`left-${k}`).hidden = k !== name; $(`ltab-${k}`).setAttribute('aria-selected', String(k === name)); }
    if (name === 'library') renderLibrary();
    if (name === 'scene') renderTree();
  }
  for (const k of ['scene', 'library', 'animations']) $(`ltab-${k}`).onclick = () => show(k);
  app.on('scene', () => { if (pane === 'scene') renderTree(); if (app.selectedPiece && !findItem(app.selectedPiece)) app.selectPiece(null); else renderPiece(); });
  app.on('select', () => { if (pane === 'scene') renderTree(); });
  app.on('piece', () => { renderPiece(); if (pane === 'scene') renderTree(); });
  app.on('frame', () => {
    const el = $('candle-state'); const state = app.sceneState?.props?.[app.selectedPiece];
    if (!el || state?.lit === undefined) return;
    const text = state.lit ? 'Kerze brennt' : 'Kerze ist aus';
    if (el.textContent !== text) el.textContent = text;
  });
  app.on('mode', renderPiece);
  show(app.scene.actors.length || !app.project || app.project.kind !== 'blank' ? 'animations' : 'library');
  return { show, gizmoBusy: () => tc.dragging || (tc.object && tc.axis !== null), renderPiece };
}
