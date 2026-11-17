// Scene 90 set: the Eibsee Hotel lounge converted into a crisis room.
// Pure data (metres, y up). Built by hand from the reference image in the brief:
// window wall at the back (−z) over the frozen lake, open staircase climbing the
// left rock wall to an upper gallery, long table with ten chairs on a rug in front
// of the glass, boulders and sunken planters breaking through the floor.

export const ROOM = { minX: -12, maxX: 12, minZ: -7, maxZ: 7, height: 7.2 };
export const TABLE = { minX: -3.2, maxX: 4.0, minZ: -3.9, maxZ: -2.5, topY: 0.76, centerZ: -3.2 };
export const GALLERY = { minX: -12, maxX: -8.4, minZ: -7, maxZ: -1.2, y: 3.6 };
export const STAIRS = { x: -11.25, width: 1.3, bottom: [-11.25, 0, 5.4], top: [-11.25, 3.6, -1.2], steps: 18 };
export const DOOR = { x: 9, z: 7, width: 1.8, height: 2.6 };

const CHAIR_X = [-2.4, -1.0, 0.4, 1.8, 3.2];
/** Ten chairs, five on each long side. Window side faces +z, room side faces −z. */
export const CHAIRS = [
  ...CHAIR_X.map((x, i) => ({ id: `chair_w${i + 1}`, side: 'window', position: [x, 0, -4.45], rotationY: 0 })),
  ...CHAIR_X.map((x, i) => ({ id: `chair_r${i + 1}`, side: 'room', position: [x, 0, -1.95], rotationY: Math.PI })),
];

/** Floor footprint of a chair as [minX, minZ, maxX, maxZ]; matches the seat and back built in crisisroom.js. */
export function chairFootprint(c) {
  const f = c.rotationY ? -1 : 1; const z0 = c.position[2] - f * 0.365; const z1 = c.position[2] + f * 0.16;
  return [c.position[0] - 0.25, Math.min(z0, z1), c.position[0] + 0.25, Math.max(z0, z1)];
}

/** Walk-blocking geometry on the main floor. Rects are [minX, minZ, maxX, maxZ]; circles {x, z, r}. */
export const OBSTACLES = [
  { id: 'table', kind: 'rect', rect: [TABLE.minX, TABLE.minZ, TABLE.maxX, TABLE.maxZ], label: 'Conference table' },
  // chairs get a slimmer clearance so actors can step out sideways into the gap next to their chair
  ...CHAIRS.map((c) => ({ id: c.id, kind: 'rect', rect: chairFootprint(c), pad: 0.2, chairId: c.id, label: `Chair ${c.id.slice(6)}` })),
  { id: 'boulder_left', kind: 'circle', x: -7.4, z: 4.6, r: 1.25, h: 1.6, label: 'Boulder (left)' },
  { id: 'boulder_right', kind: 'circle', x: 9.6, z: -4.2, r: 1.45, h: 1.9, label: 'Boulder (right)' },
  { id: 'planter_front', kind: 'rect', rect: [-1.6, 3.0, 1.6, 4.6], h: 0.35, label: 'Sunken planter (front)' },
  { id: 'planter_right', kind: 'rect', rect: [6.8, 1.2, 8.8, 2.8], h: 0.35, label: 'Sunken planter (right)' },
  { id: 'stair_wall', kind: 'rect', rect: [-12, -1.2, -10.5, 5.3], label: 'Staircase (only walkable from its foot)' },
  { id: 'side_table', kind: 'rect', rect: [-7.2, -6.6, -5.8, -5.8], h: 0.9, label: 'Side table (coffee, pastry)' },
];

/** The movable TV/presentation screen. Its default spot is the far end of the table. */
export const SCREEN_DEFAULT = { position: [6.3, 0, -3.2], rotationY: -Math.PI / 2, width: 2.6, height: 1.5, bottom: 0.9 };

/** Named positions in the room's own vocabulary. `facing` is a yaw (0 = +z). */
export const LOCATIONS = {
  head_of_table: { label: 'Head of the table', position: [-3.5, 0, -3.2], facing: Math.PI / 2 },
  at_the_glass: { label: 'At the glass', position: [-1.0, 0, -6.35], facing: Math.PI },
  in_front_of_screen: { label: 'In front of the screen', position: [5.15, 0, -3.2], facing: -Math.PI / 2 },
  screen_pace_north: { label: 'Screen, window end', position: [5.0, 0, -5.3], facing: -Math.PI / 2 },
  screen_pace_south: { label: 'Screen, room end', position: [5.0, 0, -1.0], facing: -Math.PI / 2 },
  foot_of_stairs: { label: 'Foot of the stairs', position: [-11.25, 0, 6.15], facing: Math.PI },
  upper_gallery: { label: 'Up on the gallery', position: [-9.4, 3.6, -3.6], facing: Math.PI / 2, level: 'gallery' },
  entrance: { label: 'Entrance', position: [9, 0, 6.3], facing: Math.PI },
  outside: { label: 'Outside (left the room)', position: [9, 0, 8.2], facing: 0, offstage: true },
  wall_jacks: { label: 'Wall jacks', position: [11.2, 0, -1.6], facing: Math.PI / 2 },
  side_table: { label: 'Side table', position: [-6.5, 0, -5.2], facing: Math.PI },
};

export function locationOf(id) {
  return LOCATIONS[id] || null;
}

/** Gap between neighbouring chairs: actors get in and out of a chair sideways, never through its back. */
export const CHAIR_SIDE_STEP = 0.7;

/** Point on a chair where a seated actor's root sits, and the two side spots used to get in and out. */
export function chairSeat(chairId) {
  const c = CHAIRS.find((ch) => ch.id === chairId);
  if (!c) return null;
  const [x, , z] = c.position;
  return { seat: [x, 0, z], exits: [[x - CHAIR_SIDE_STEP, 0, z], [x + CHAIR_SIDE_STEP, 0, z]],
    facing: c.side === 'window' ? 0 : Math.PI };
}
