// Smart props: what each kind of prop can do, how it is held and where it may rest.
// Capabilities list only interactions the scheduler and renderer actually implement.
import { TABLE, OBSTACLES, SCREEN_DEFAULT } from './set90.js';
import { tableOf, spatialOf, insideFootprint, PIECE_PARTS } from './spatial.js';

/** Interactions per prop kind. Every capability maps to a gesture or business below. */
export const PROP_KINDS = {
  candle: { type: 'fixture', capabilities: ['light', 'extinguish'], business: [] },
  candelabrum: { type: 'fixture', capabilities: ['light', 'extinguish'], business: [] },
  phone: { type: 'handheld', capabilities: ['reach', 'pickUp', 'hold', 'putDown', 'checkPhone'], business: ['checkPhone'] },
  radio: { type: 'handheld', capabilities: ['reach', 'pickUp', 'hold', 'putDown', 'checkPhone'], business: ['checkPhone'] },
  laser: { type: 'handheld', capabilities: ['pickUp', 'hold', 'point', 'putDown'], business: [] },
  papers: { type: 'handheld', capabilities: ['pickUp', 'hold', 'shufflePapers', 'drop', 'collect', 'putDown'], business: ['shufflePapers'] },
  laptop: { type: 'device', capabilities: ['approach', 'typeLaptop'], business: ['typeLaptop'] },
  cable: { type: 'equipment', capabilities: ['holdEndpoint', 'cableWork'], business: ['cableWork'] },
  screen: { type: 'fixture', capabilities: ['lookAtTarget', 'pointTarget'], business: [] },
};
/** Built-in interaction surfaces of the set (not props in scene.props). */
export const FIXTURES = {
  table: { label: 'Conference table', capabilities: ['supportSurface', 'contactTarget', 'tableSlam'] },
  chair: { label: 'Chair', capabilities: ['sit', 'stand', 'occupancy'] },
};
/** Business actions: procedural arm loops, labelled as such. */
export const BUSINESS = {
  checkPhone: { label: 'check phone', needsHeld: ['phone', 'radio'], note: 'procedural: hand to ear/face with a small loop; no phone clip' },
  shufflePapers: { label: 'shuffle papers', needs: ['papers'], note: 'procedural: hand taps the stack on the table; no paper clip' },
  typeLaptop: { label: 'type on laptop', needs: ['laptop'], note: 'procedural: hand moves over the keyboard; no typing clip' },
  cableWork: { label: 'work on cables', needs: ['cable'], note: 'procedural: hand works at floor level near the wall jacks; no cable clip' },
};
/** How far (m, horizontal) an actor can reach without walking. */
export const REACH_M = 1.0;
/** Default grip per kind in the hand bone's frame (m, rad). Calibrated values live on the prop. */
export const GRIPS = {
  phone: { offset: [0, 0, 0], rotation: [0, 0, 0] },
  radio: { offset: [0, 0, 0], rotation: [0, 0, 0] },
  laser: { offset: [0, 0, 0], rotation: [0, 0, 0] },
  papers: { offset: [0, 0, 0], rotation: [0, 0, 0] },
};

export const kindOf = (prop) => PROP_KINDS[prop?.kind] || null;
export const capabilitiesOf = (prop) => kindOf(prop)?.capabilities || [];
export const can = (prop, cap) => capabilitiesOf(prop).includes(cap);
export const gripOf = (prop) => ({ ...(GRIPS[prop?.kind] || { offset: [0, 0, 0], rotation: [0, 0, 0] }), ...(prop?.grip || {}) });

/** The surface a point rests on: table top, side table, floor, or null when it would float or intersect. */
export function surfaceAt(p, scene) {
  const table = scene ? tableOf(scene) : TABLE;
  const [x, y, z] = p;
  if (scene) {
    const geometry = spatialOf(scene);
    for (const piece of scene.setPieces || []) {
      if (!['table', 'side_table'].includes(piece.kind)) continue;
      const shape = geometry.obstacles.find((o) => o.id === piece.id);
      if (!shape || !insideFootprint(shape, x, z)) continue;
      const top = piece.position[1] + Math.max(...PIECE_PARTS[piece.kind].map((s) => s.position[1] + s.size[1] / 2)) * (piece.scale?.[1] ?? 1);
      return Math.abs(y - top) < .06 ? { id: piece.id, y: top } : null;
    }
  }
  if ((!scene || scene.meta?.set === 'eibsee_crisis_room') && x >= table.minX && x <= table.maxX && z >= table.minZ && z <= table.maxZ) return Math.abs(y - table.topY) < 0.06 ? { id: 'table', y: table.topY } : null;
  const side = (scene ? spatialOf(scene).obstacles : OBSTACLES).find((o) => o.id === 'side_table' && o.kind === 'rect');
  if (side) {
    const [x0, z0, x1, z1] = side.rect;
    if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1)) return Math.abs(y - side.h) < 0.06 ? { id: 'side_table', y: side.h } : null;
  }
  return Math.abs(y) < 0.06 ? { id: 'floor', y: 0 } : null;
}

/** A world point to aim a pointing gesture at: the screen's picture centre, an actor's head, or a prop. */
export function pointTargetOf(scene, id) {
  const p = (scene.props || []).find((x) => x.id === id);
  if (p?.kind === 'screen') {
    const r = p.rotationY ?? SCREEN_DEFAULT.rotationY;
    return [p.position[0] + Math.sin(r) * 0.05, SCREEN_DEFAULT.bottom + SCREEN_DEFAULT.height / 2, p.position[2] + Math.cos(r) * 0.05].map((v) => Math.round(v * 1000) / 1000);
  }
  if (p) return [...p.position];
  const a = (scene.actors || []).find((x) => x.id === id);
  if (a) return [a.position?.[0] || 0, 1.6, a.position?.[2] || 0];
  return null;
}
