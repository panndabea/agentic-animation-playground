// Left sidebar: the real clip library (search, categories, favourites) and the
// clip player strip for the selected actor.
import { CATEGORIES, searchClips } from '../core/catalog.js';
import { h, fmt } from './dom.js';

export function initGallery(app) {
  const $ = (id) => document.getElementById(id);
  const clips = app.lib.clips;
  let category = 'All';
  let query = '';

  function chips() {
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, clips.filter((x) => x.category === c).length]));
    const all = [['All', clips.length], ['Favorites', clips.filter((c) => app.favorites.has(c.name)).length],
      ...CATEGORIES.filter((c) => counts[c]).map((c) => [c, counts[c]])];
    $('category-chips').replaceChildren(...all.map(([c, n]) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(c === category),
      onclick: () => { category = c; chips(); list(); },
    }, c === 'Favorites' ? `★ ${n}` : `${c} ${n}`)));
  }

  function list() {
    const items = searchClips(clips, { query, category, favorites: app.favorites });
    const current = app.actor(app.selectedId)?.currentAnimation;
    const real = clips.filter((c) => c.name !== 'A_TPose').length;
    $('clip-count').textContent = items.length === clips.length
      ? `${real} clips + T-pose` : `${items.length} of ${clips.length}`;
    $('clip-list').replaceChildren(...items.map((c) => {
      const fav = app.favorites.has(c.name);
      const li = h('li', {
        class: 'clip-item', tabindex: '0', role: 'option', 'aria-selected': String(c.name === current), dataset: { clip: c.name },
        title: `${c.name} — ${fmt(c.duration)} s — ${c.pack}. Click to play on ${app.actorName(app.selectedId)}.`,
        onclick: () => app.setBaseClip(app.selectedId, c.name),
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.setBaseClip(app.selectedId, c.name); } },
      },
      h('span', { class: 'nm' }, c.name, app.clipMarkers[c.name] ? h('span', { class: 'marker-dot', title: `Default marker: ${app.clipMarkers[c.name].map((m) => m.id).join(', ')}` }, '◆') : null),
      h('span', { class: 'meta' }, `${fmt(c.duration)}s`),
      h('span', {},
        h('button', { type: 'button', class: 'fav', 'aria-pressed': String(fav), 'aria-label': `${fav ? 'Unfavourite' : 'Favourite'} ${c.name}`,
          onclick: (e) => { e.stopPropagation(); app.toggleFavorite(c.name); } }, fav ? '★' : '☆'),
        h('button', { type: 'button', class: 'fav', 'aria-label': `Add ${c.name} to the timeline at the playhead`, title: 'Add as timed action at playhead',
          onclick: (e) => { e.stopPropagation(); app.addActionAtPlayhead(c.name); } }, '+')),
      h('span', { class: 'sub' }, `${c.category} · ${c.pack} · ${c.loop ? 'loop' : 'one-shot'}`));
      return li;
    }));
  }

  $('clip-search').addEventListener('input', (e) => { query = e.target.value; list(); });
  app.on('favorites', () => { chips(); list(); });
  app.on('select', list);
  app.on('scene', list);
  chips();
  list();

  // ---- clip player ----
  const play = $('cp-play'); const restart = $('cp-restart'); const prog = $('cp-progress');
  const loop = $('cp-loop'); const speed = $('cp-speed'); const speedOut = $('cp-speed-out');
  let scrubbing = false;
  play.onclick = () => { const r = app.runtime(app.selectedId); r.paused = !r.paused; };
  restart.onclick = () => { app.setBaseClock(app.selectedId, 0); app.runtime(app.selectedId).paused = false; };
  loop.onchange = () => app.edit((s) => { s.actors.find((a) => a.id === app.selectedId).loop = loop.checked; });
  speed.addEventListener('pointerdown', () => app.checkpoint());
  speed.addEventListener('keydown', () => app.checkpoint(), { once: false });
  speed.oninput = () => {
    const v = Number(speed.value);
    app.edit((s) => { s.actors.find((a) => a.id === app.selectedId).speed = v; }, { record: false });
  };
  prog.addEventListener('pointerdown', () => { scrubbing = true; });
  prog.addEventListener('pointerup', () => { scrubbing = false; });
  prog.oninput = () => {
    const a = app.actor(app.selectedId);
    const r = app.runtime(a.id);
    const d = app.clipDuration(a.currentAnimation) || 1;
    app.setBaseClock(a.id, Number(prog.value) * Math.max(0, d - 1e-3));
    r.paused = true;
  };

  app.on('frame', () => {
    const a = app.actor(app.selectedId);
    if (!a) return;
    const st = app.states.get(a.id);
    const r = app.runtime(a.id);
    const driven = !!(st && (st.clip || st.frozenBy));
    const player = play.closest('.clip-player');
    player.classList.toggle('driven', driven);
    let name; let t; let d;
    if (st?.clip) { name = `${st.clip}`; t = st.localTime; d = app.clipDuration(st.clip); }
    else { name = a.currentAnimation; t = app.baseLocalTime(a.id); d = app.clipDuration(a.currentAnimation) || 1; }
    $('cp-clip').textContent = driven ? `${name} (timeline${st.frozenBy ? ', frozen' : ''})` : name;
    $('cp-time').textContent = `${fmt(t)} / ${fmt(d)} s`;
    if (!scrubbing) prog.value = String(d ? t / d : 0);
    prog.disabled = driven;
    play.textContent = r.paused ? '▶' : '❚❚';
    play.setAttribute('aria-label', r.paused ? 'Play clip' : 'Pause clip');
    if (loop.checked !== a.loop) loop.checked = a.loop;
    if (document.activeElement !== speed && Number(speed.value) !== a.speed) speed.value = String(a.speed);
    speedOut.textContent = `${fmt(a.speed)}×`;
  });
}
