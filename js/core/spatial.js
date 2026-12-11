// Derived floor geometry, never a second scene model. Renderer, navigation and
// editor footprints read the same local shapes and canonical object transforms.
import { ROOM, TABLE, OBSTACLES, GALLERY, STAIRS, CHAIRS, chairSeat, SCREEN_DEFAULT, LOCATIONS } from './set90.js';
import { HALL_PARTS, HALL_MARKS } from './banquet-hall.js';

export const STAGE_GROUND = { radius: 12, gridSize: 20, bounds: { minX: -13, maxX: 13, minZ: -13, maxZ: 13 } };
const b = (size, position, material = 'body') => ({ size, position, material });
const legs = (xs, zs, size, y, material = 'body') => xs.flatMap((x) => zs.map((z) => b(size, [x, y, z], material)));
export const PIECE_PARTS = {
  table: [b([2.4, .06, 1.1], [0, .74, 0]), ...legs([-1.1, 1.1], [-.45, .45], [.06, .72, .06], .36)],
  chair: [b([.46, .06, .46], [0, .46, 0]), b([.46, .5, .06], [0, .74, -.2]), ...legs([-.2, .2], [-.2, .2], [.04, .44, .04], .22)],
  side_table: [b([.8, .7, .45], [0, .35, 0])],
  planter: [b([.5, .45, .5], [0, .225, 0])],
  wall: [b([4, 2.8, .15], [0, 1.4, 0])],
  room: [b([9, .02, 7], [0, .01, 0], 'floor'), b([9, 3, .15], [0, 1.5, -3.5]), b([.15, 3, 7], [-4.5, 1.5, 0]), b([.15, 3, 7], [4.5, 1.5, 0])],
};
export const PLANTER_LEAF = { radius: .42, y: .85 };
export const PLACEHOLDER_SIZE = .5;
export const SCREEN_PARTS = { base: [.9, .04, .6], frame: [SCREEN_DEFAULT.width + .06, SCREEN_DEFAULT.height + .06, .06] };

/** Local X/Z point → world, using the same Y-rotation convention as Three.js. */
export function floorTransform(point, object) {
  const [sx, , sz] = object.scale || [1, 1, 1]; const [x, , z] = object.position || [0, 0, 0]; const a = object.rotationY || 0;
  const px = point[0] * sx; const pz = point[1] * sz;
  return [x + Math.cos(a) * px + Math.sin(a) * pz, z - Math.sin(a) * px + Math.cos(a) * pz];
}
function projectedBox(part, object, id, label) {
  const [w, , d] = part.size; const [x, , z] = part.position;
  return { id, label, kind: 'polygon', points: [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]].map((p) => floorTransform(p, object)) };
}
function footprint(parts, object, id, label) {
  const x0 = Math.min(...parts.map((p) => p.position[0] - p.size[0] / 2)); const x1 = Math.max(...parts.map((p) => p.position[0] + p.size[0] / 2));
  const z0 = Math.min(...parts.map((p) => p.position[2] - p.size[2] / 2)); const z1 = Math.max(...parts.map((p) => p.position[2] + p.size[2] / 2));
  return projectedBox(b([x1 - x0, 0, z1 - z0], [(x0 + x1) / 2, 0, (z0 + z1) / 2]), object, id, label);
}
export function hasCrisisRoom(scene) { return scene?.meta?.set === 'eibsee_crisis_room'; }
export const PRESET_FURNITURE_IDS = OBSTACLES.filter((o) => o.id !== 'stair_wall').map((o) => o.id);

/** Preset furniture keeps its original meshes; canonical setPieces hold placements. */
export function presetFurniture(scene, id) {
  if (!hasCrisisRoom(scene)) return null;
  const o = OBSTACLES.find((o) => o.id === id && o.id !== 'stair_wall');
  if (!o) return null;
  const chair = CHAIRS.find((c) => c.id === id);
  const origin = chair?.position || (o.kind === 'circle' ? [o.x, 0, o.z] : [(o.rect[0] + o.rect[2]) / 2, 0, (o.rect[1] + o.rect[3]) / 2]);
  const saved = scene.setPieces?.find((p) => p.kind === 'preset_placement' && p.presetId === id);
  const position = saved?.position || origin;
  return { id, label: o.label, position, origin, offset: [position[0] - origin[0], 0, position[2] - origin[2]] };
}
export function tableOf(scene) {
  const [x, , z] = presetFurniture(scene, 'table')?.offset || [0, 0, 0];
  return { ...TABLE, minX: TABLE.minX + x, maxX: TABLE.maxX + x, minZ: TABLE.minZ + z, maxZ: TABLE.maxZ + z, centerZ: TABLE.centerZ + z };
}

/** Preset landmarks exist only with that set; screen marks follow its actual pose. */
export function builtInLocations(scene) {
  const hall = scene?.setPieces?.find((p) => p.kind === 'banquet_hall');
  if (hall) return Object.fromEntries(Object.entries(HALL_MARKS).map(([id, mark]) => {
    const [x, z] = floorTransform([mark.position[0], mark.position[2]], hall);
    return [id, { ...mark, position: [x, hall.position[1], z], facing: mark.facing + (hall.rotationY || 0) }];
  }));
  if (!hasCrisisRoom(scene)) return {};
  const out = { ...LOCATIONS }; const screen = scene.props?.find((p) => p.kind === 'screen');
  for (const [locationId, furnitureId] of [['head_of_table', 'table'], ['side_table', 'side_table']]) {
    const [dx, , dz] = presetFurniture(scene, furnitureId).offset; const l = out[locationId];
    out[locationId] = { ...l, position: [l.position[0] + dx, l.position[1], l.position[2] + dz] };
  }
  for (const id of ['in_front_of_screen', 'screen_pace_north', 'screen_pace_south']) {
    if (!screen) { delete out[id]; continue; }
    const original = LOCATIONS[id]; const dx = original.position[0] - SCREEN_DEFAULT.position[0]; const dz = original.position[2] - SCREEN_DEFAULT.position[2];
    const a = (screen.rotationY || 0) - SCREEN_DEFAULT.rotationY;
    const round = (n) => Math.round(n * 1000) / 1000;
    out[id] = { ...original, position: [round(screen.position[0] + Math.cos(a) * dx + Math.sin(a) * dz), 0, round(screen.position[2] - Math.sin(a) * dx + Math.cos(a) * dz)], facing: original.facing + a };
  }
  return out;
}

export function spatialOf(scene) {
  const crisis = hasCrisisRoom(scene);
  const bounds = { ...(crisis ? ROOM : STAGE_GROUND.bounds) };
  const obstacles = crisis ? OBSTACLES.map((o) => {
    const furniture = presetFurniture(scene, o.id); const [x, , z] = furniture?.offset || [0, 0, 0];
    return { ...o, ...(furniture ? { presetId: o.id } : {}), ...(o.kind === 'rect' ? { rect: [o.rect[0] + x, o.rect[1] + z, o.rect[2] + x, o.rect[3] + z] } : { x: o.x + x, z: o.z + z }) };
  }) : [];
  const floors = crisis ? [{ id: 'set-floor', kind: 'rect', rect: [ROOM.minX, ROOM.minZ, ROOM.maxX, ROOM.maxZ] }]
    : [{ id: 'stage-floor', kind: 'circle', x: 0, z: 0, r: STAGE_GROUND.radius }];
  const chairs = crisis ? CHAIRS.map((c) => {
    const [x, , z] = presetFurniture(scene, c.id).offset; const seat = chairSeat(c.id);
    const move = (p) => [p[0] + x, p[1], p[2] + z];
    return { ...c, ...seat, position: move(c.position), seat: move(seat.seat), exits: seat.exits.map(move) };
  }) : [];
  const display = [...obstacles];
  for (const p of scene?.setPieces || []) {
    if (p.kind === 'preset_placement') continue;
    if (p.kind === 'banquet_hall') {
      for (const part of HALL_PARTS) {
        const shape = projectedBox(part, p, `${p.id}_${part.id}`, p.name || 'Festsaal');
        if (part.material === 'floor') floors.push(shape);
        else if (part.position[1] - part.size[1] / 2 < .4) { obstacles.push(shape); display.push({ ...shape, pieceId: p.id }); }
      }
      continue;
    }
    const parts = PIECE_PARTS[p.kind]; const label = p.name || p.label || p.kind;
    if (!parts) {
      display.push({ ...projectedBox(b([PLACEHOLDER_SIZE, 0, PLACEHOLDER_SIZE], [0, 0, 0]), p, p.id, label), placeholder: true }); continue;
    }
    if (p.kind === 'room') {
      floors.push(projectedBox(parts[0], p, p.id, label));
      for (const [i, part] of parts.slice(1).entries()) {
        const wall = projectedBox(part, p, `${p.id}_wall${i}`, label); obstacles.push(wall); display.push({ ...wall, pieceId: p.id });
      }
    } else {
      const shape = footprint(parts, p, p.id, label);
      if (p.kind === 'planter') {
        // The leaf mesh is centred on the same local root as the pot.
        shape.points = Array.from({ length: 20 }, (_, i) => floorTransform([Math.sin(i * Math.PI / 10) * PLANTER_LEAF.radius, Math.cos(i * Math.PI / 10) * PLANTER_LEAF.radius], p));
      }
      if (p.kind === 'chair') {
        const seat = [...(p.position || [0, 0, 0])]; const exits = [-.7, .7].map((x) => { const q = floorTransform([x, 0], p); return [q[0], seat[1], q[1]]; });
        chairs.push({ id: p.id, position: seat, seat, exits, facing: p.rotationY || 0 });
        shape.chairId = p.id; shape.pad = .2;
      }
      obstacles.push(shape); display.push({ ...shape, pieceId: p.id });
    }
  }
  for (const p of scene?.props || []) if (p.kind === 'screen') {
    for (const [name, size] of Object.entries(SCREEN_PARTS)) {
      const shape = projectedBox(b(size, [0, 0, 0]), p, `${p.id}_${name}`, p.label || 'Screen');
      obstacles.push(shape); display.push({ ...shape, propId: p.id });
    }
  }
  return { bounds, bounded: crisis, floors, obstacles, display, chairs, gallery: crisis ? GALLERY : null, stairs: crisis ? STAIRS : null };
}

/** Actual footprint hit-test, including rotated/scaled polygon edges and clearance. */
export function insideFootprint(o, x, z, pad = 0) {
  if (pad > 0 && o.pad !== undefined) pad = o.pad;
  if (o.kind === 'rect') { const [a, b, c, d] = o.rect; return x > a - pad && x < c + pad && z > b - pad && z < d + pad; }
  if (o.kind === 'circle') return Math.hypot(x - o.x, z - o.z) < o.r + pad;
  let inside = false;
  for (let i = 0, j = o.points.length - 1; i < o.points.length; j = i++) {
    const [ax, az] = o.points[i]; const [bx, bz] = o.points[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    const dx = bx - ax; const dz = bz - az; const l = dx * dx + dz * dz;
    const u = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
    if (Math.hypot(x - ax - dx * u, z - az - dz * u) < Math.max(pad, 1e-8)) return true;
  }
  return inside;
}

export function sceneChair(scene, id) { return spatialOf(scene).chairs.find((c) => c.id === id) || null; }
