// Shared architecture: the renderer and navigation consume these same solids.
// A preset is ordinary canonical setPieces/props, never a second room model.
export const HALL = { width: 14, depth: 12, height: 6, doorZ: 3.4, doorWidth: 2 };
const box = (id, size, position, material = 'stone') => ({ id, size, position, material });
export const HALL_PARTS = [
  box('floor', [14, .16, 12], [0, -.08, 0], 'floor'),
  box('corridor', [2.4, .16, 2.4], [-8, -.08, 3.4], 'floor'),
  box('back_base', [14, 2.2, .4], [0, 1.1, -6]),
  box('back_top', [14, .9, .4], [0, 5.55, -6]),
  ...[[-6.3, 1.4], [-3, 1.8], [0, 1.8], [3, 1.8], [6.3, 1.4]].map(([x, w], i) => box(`back_pier_${i}`, [w, 2.9, .4], [x, 3.65, -6])),
  box('right_wall', [.4, 6, 12], [7, 3, 0]),
  box('left_back', [.4, 6, 8.4], [-7, 3, -1.8]),
  box('left_front', [.4, 6, 1.6], [-7, 3, 5.2]),
  box('portal_lintel', [.5, 2.8, 2], [-7, 4.6, 3.4]),
  // The front is rendered as an inward-facing cutaway plane, but remains solid.
  box('front_wall', [14, 6, .3], [0, 3, 6], 'cutaway'),
  ...[-4.5, -1.5, 1.5, 4.5].flatMap((z, i) => [-1, 1].map((s) => box(`pilaster_${i}_${s}`, [.5, 5.8, .65], [s * 6.7, 2.9, z]))),
  ...[-4, -1, 2, 5].map((z, i) => box(`beam_${i}`, [14, .32, .3], [0, 5.7, z], 'wood')),
  box('hearth', [1, .2, 2.3], [6.4, .1, -1], 'stone'),
  box('hearth_north', [.8, 1.8, .35], [6.6, .9, -2]),
  box('hearth_south', [.8, 1.8, .35], [6.6, .9, 0]),
  box('mantel', [1.1, .2, 2.5], [6.4, 1.9, -1]),
];

export const HALL_MARKS = {
  hall_portal: { label: 'Hauptportal', position: [-6.25, 0, 3.4], facing: Math.PI / 2 },
  hall_niche: { label: 'Türnische · vertraulicher Bericht', position: [-4.8, 0, 3.2], facing: -Math.PI / 2 },
  hall_exit: { label: 'Korridor · Abgang', position: [-8.1, 0, 3.4], facing: -Math.PI / 2, offstage: true },
  hall_service: { label: 'Bedienungsbereich', position: [-4.3, 0, -2.6], facing: Math.PI / 2 },
};

export function banquetHallPreset() {
  return {
    setPieces: [{ id: 'hall_shell', kind: 'banquet_hall', name: 'Festsaal · schottische Festung', position: [0, 0, 0], rotationY: 0, scale: [1, 1, 1] }],
    props: [
      ...[-1.5, 0, 1.4].map((x, i) => ({ id: `banquet_candelabrum_${i}`, kind: 'candelabrum', label: `Tischleuchter ${i + 1}`, position: [x, .77, 0], lit: true })),
      { id: 'banquo_candle', kind: 'candle', label: 'Kerze an Banquos Platz', position: [2.1, .77, -.25], lit: true },
      ...[-1, 1].map((s) => ({ id: `wall_candle_${s < 0 ? 'west' : 'east'}`, kind: 'candle', mount: 'wall', rotationY: s * Math.PI / 2, label: `Wandkerze ${s < 0 ? 'West' : 'Ost'}`, position: [s * 6.35, 2.1, -3.4], lit: true })),
    ],
  };
}

export function flameIntensity(id, t) {
  const phase = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) / 37;
  return .9 + .065 * Math.sin(t * 7.3 + phase) + .035 * Math.sin(t * 13.1 + phase * 2);
}
