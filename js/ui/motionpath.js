import { h } from './dom.js';
import { mappedRoot } from '../mocap/root-motion.js';
import { trajectoryError, trajectoryLength, trajectorySpaceError } from '../core/trajectory.js';
import { createNavigation } from '../core/nav.js';
import { evaluateSceneAt } from '../core/evaluate.js';

export function pathForActor(app, motion, actorId) {
  const actor = app.actor(actorId); const state = evaluateSceneAt(app.schedule, app.scene, app.time).actors[actorId];
  if (!actor) return { points: [], error: 'Wähle eine Figur.' };
  const path = mappedRoot(motion, state?.position || actor.position, state?.facing ?? actor.rotation?.[1] ?? 0);
  const error = path.gaps.length ? 'Marker-Lücken im gewählten Ausschnitt. Ausschnitt kürzen oder „Laufweg übernehmen“ ausschalten.'
    : trajectoryError(path.points, path.duration) || trajectorySpaceError(path.points, createNavigation(app.scene));
  return { ...path, error };
}

export function motionPathReview(app, motion, actorId, render) {
  if (!motion.root) return null;
  const edit = motion.edit.path ||= { enabled: true, scale: 1, yawDeg: 0, offsetX: 0, offsetZ: 0 };
  const path = pathForActor(app, motion, actorId);
  const field = (label, key, min, max, step) => h('label', { class: 'field-inline' }, `${label} `,
    h('input', { id: `mocap-path-${key}`, type: 'number', value: edit[key], min, max, step, onchange: (e) => {
      const value = Number(e.target.value); if (Number.isFinite(value)) edit[key] = Math.min(max, Math.max(min, value)); render();
    } }));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 360 200'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Aufgenommener Laufweg von oben'); svg.classList.add('mocap-path-map');
  const points = path.points;
  if (points.length) {
    const xs = points.map((p) => p.position[0]); const zs = points.map((p) => p.position[2]);
    const minX = Math.min(...xs); const minZ = Math.min(...zs);
    const scale = Math.min(320 / Math.max(0.5, Math.max(...xs) - minX), 160 / Math.max(0.5, Math.max(...zs) - minZ));
    const at = (p) => [20 + (p.position[0] - minX) * scale, 180 - (p.position[2] - minZ) * scale];
    const groups = [[]];
    for (let i = 0; i < points.length; i++) {
      if (i && path.gaps.some((g) => g.start < points[i].time && g.end > points[i - 1].time)) groups.push([]);
      groups[groups.length - 1].push(points[i]);
    }
    for (const group of groups) {
      const line = document.createElementNS(svg.namespaceURI, 'polyline');
      line.setAttribute('points', group.map((p) => at(p).join(',')).join(' ')); line.setAttribute('fill', 'none'); line.setAttribute('stroke', path.error ? '#ff9a93' : '#f2b13c'); line.setAttribute('stroke-width', '3'); svg.append(line);
    }
    for (const [p, text] of [[points[0], 'A'], [points[points.length - 1], 'B']]) {
      const [x, y] = at(p); const label = document.createElementNS(svg.namespaceURI, 'text'); label.setAttribute('x', x); label.setAttribute('y', y - 7); label.setAttribute('fill', '#fff'); label.textContent = text; svg.append(label);
    }
  }
  return h('section', { id: 'mocap-path-review' }, h('h4', {}, 'Aufgenommener Laufweg'),
    h('label', { class: 'field-inline' }, h('input', { type: 'checkbox', id: 'mocap-path-enabled', checked: edit.enabled, onchange: (e) => { edit.enabled = e.target.checked; render(); } }), ' Laufweg übernehmen'),
    h('p', { class: 'note' }, `${points.length ? trajectoryLength(points).toFixed(2) : '0'} m · Marker-Messung mit geschätztem Kamerabildwinkel. Brustkorrektur ist näherungsweise.`),
    svg, path.error ? h('p', { class: 'note warn', id: 'mocap-path-error', role: 'status' }, path.error) : null,
    h('div', { class: 'btn-row' }, field('Richtung °', 'yawDeg', -180, 180, 5), field('Maßstab', 'scale', 0.1, 5, 0.1),
      field('Startversatz X (m)', 'offsetX', -26, 26, 0.1), field('Startversatz Z (m)', 'offsetZ', -26, 26, 0.1)),
    h('p', { class: 'fineprint' }, 'A liegt an der aktuellen Figurenposition plus Startversatz. Ein Versatz setzt die Figur zu Beginn der Aktion an diese Position. Ausrichtung und Maßstab werden vor dem Zuweisen geprüft. Nur ebener Bühnenboden; keine automatische Fußverriegelung.'),
    h('p', { class: 'fineprint' }, 'Bearbeitete Bibliotheksaufnahmen werden als Kopie gespeichert. Bereits zugewiesene Aufnahmen und Laufwege bleiben erhalten.'));
}
