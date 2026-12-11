// Library set pieces (furniture, architecture) and labelled placeholders for
// screenplay elements without an asset. Placeholders are deliberately crude.
import * as THREE from 'three';
import { PIECE_PARTS, PLANTER_LEAF, PLACEHOLDER_SIZE } from '../core/spatial.js';
import { buildBanquetHall } from './banquet-hall.js';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };

function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#0e1116e6'; g.fillRect(0, 0, 512, 96);
  g.strokeStyle = '#f0a14a'; g.lineWidth = 6; g.setLineDash([18, 10]); g.strokeRect(3, 3, 506, 90);
  g.fillStyle = '#f0a14a'; g.font = '600 26px system-ui, sans-serif'; g.fillText('PLACEHOLDER', 18, 36);
  g.fillStyle = '#dfe5ec'; g.font = '28px system-ui, sans-serif'; g.fillText(text.slice(0, 30), 18, 76);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(1.4, 0.26, 1); s.renderOrder = 5;
  return s;
}

const BUILD = {
  banquet_hall: buildBanquetHall,
  placeholder: (p) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(PLACEHOLDER_SIZE, PLACEHOLDER_SIZE, PLACEHOLDER_SIZE), new THREE.MeshBasicMaterial({ color: 0xf0a14a, wireframe: true }));
    m.position.y = 0.25; g.add(m);
    const s = label(p.label || p.name || 'Unmapped element'); s.position.y = 0.8; g.add(s);
    return g;
  },
};
// Replace library mesh dimensions with the shared local geometry definitions.
for (const [kind, parts] of Object.entries(PIECE_PARTS)) BUILD[kind] = () => {
  const g = new THREE.Group();
  const body = mat(({ table: 0x6b4f3a, chair: 0x30363f, side_table: 0x4a3a2c, planter: 0x3a3f46 })[kind] || 0x8c8478, kind === 'room' ? { side: THREE.DoubleSide } : {});
  const floor = kind === 'room' ? mat(0x5a4a3c) : body;
  for (const p of parts) g.add(box(...p.size, p.material === 'floor' ? floor : body, ...p.position));
  if (kind === 'planter') {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(PLANTER_LEAF.radius, 0), mat(0x3d6b3a, { flatShading: true })); leaf.position.y = PLANTER_LEAF.y; g.add(leaf);
  }
  return g;
};
export const PIECE_KINDS = [...Object.keys(PIECE_PARTS), 'banquet_hall', 'placeholder'];

export class SetPiecesView {
  constructor(scene3d) { this.root = new THREE.Group(); this.root.name = 'set-pieces'; scene3d.add(this.root); this.objs = new Map(); }

  sync(pieces = []) {
    pieces = pieces.filter((p) => p.kind !== 'preset_placement');
    const want = new Map(pieces.map((p) => [p.id, p]));
    for (const [id, o] of this.objs) if (!want.has(id) || o.userData.kind !== want.get(id).kind || o.userData.label !== (want.get(id).label || want.get(id).name)) { this.root.remove(o); dispose(o); this.objs.delete(id); }
    for (const p of pieces) {
      let o = this.objs.get(p.id);
      if (!o) {
        o = (BUILD[p.kind] || BUILD.placeholder)(p);
        o.userData = { kind: p.kind, label: p.label || p.name, pieceId: p.id };
        o.traverse((x) => { x.userData.pieceId = p.id; if (x.isMesh) { x.castShadow = p.kind !== 'placeholder'; x.receiveShadow = true; } });
        this.root.add(o); this.objs.set(p.id, o);
      }
      if (!o.userData.dragging) {
        o.position.fromArray(p.position);
        o.rotation.set(0, p.rotationY || 0, 0);
        o.scale.fromArray(p.scale || [1, 1, 1]);
      }
    }
  }
  object(id) { return this.objs.get(id) || null; }
  pickables() { return [...this.objs.values()]; }
}
function dispose(o) { o.traverse((x) => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } }); }
