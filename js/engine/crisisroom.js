// Scene 90 set, smart-prop meshes and procedural gesture targets. Geometry comes from
// js/core/set90.js so what is drawn is exactly what navigation and IK use.
import * as THREE from 'three';
import { ROOM, TABLE, GALLERY, STAIRS, DOOR, CHAIRS, OBSTACLES, SCREEN_DEFAULT } from '../core/set90.js';
import { gripOf } from '../core/props.js';
import { SCREEN_PARTS, presetFurniture } from '../core/spatial.js';
import { buildCandles, updateCandles } from './candles.js';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true;
  return b;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function tunnelMap() {
  return canvasTexture(512, 296, (g, w, h) => {
    g.fillStyle = '#10161f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5b6470';
    g.beginPath(); g.moveTo(0, h); g.lineTo(150, 90); g.lineTo(260, 30); g.lineTo(330, 70); g.lineTo(420, 40); g.lineTo(w, 120); g.lineTo(w, h); g.fill();
    g.strokeStyle = '#ffb347'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(40, 270); g.lineTo(220, 140); g.lineTo(300, 92); g.stroke();
    g.strokeStyle = '#7fd1ff'; g.beginPath(); g.moveTo(220, 140); g.lineTo(360, 105); g.stroke();
    g.fillStyle = '#ff4d4d'; g.beginPath(); g.arc(208, 150, 10, 0, 7); g.fill();
    g.fillStyle = '#e8edf3'; g.font = 'bold 20px sans-serif';
    g.fillText('Zugspitze — Zahnradbahn', 16, 30);
    g.font = '15px sans-serif';
    g.fillText('Rosi-Tunnel 2,525 m', 330, 130); g.fillText('Schneefernerhaus 2,650 m', 250, 78); g.fillText('Siding 4', 160, 178);
  });
}

function graphs() {
  return canvasTexture(256, 160, (g, w, h) => {
    g.fillStyle = '#f3f5f8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1f6feb'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x < w; x++) { const spike = Math.abs(x - 120) < 3 || Math.abs(x - 150) < 3 ? 40 : 0; g.lineTo(x, 80 + Math.sin(x * 0.3) * 3 - spike); }
    g.stroke(); g.fillStyle = '#333'; g.font = '12px sans-serif'; g.fillText('Schneefernerhaus · 12:20', 8, 16);
  });
}

/** The crisis-room set. Returns a Group; colliders are the data in set90.js. */
export function buildCrisisRoom() {
  const set = new THREE.Group(); set.name = 'set:eibsee_crisis_room';
  const W = ROOM.maxX - ROOM.minX; const D = ROOM.maxZ - ROOM.minZ;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0x6b5a48, { roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; set.add(floor);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.6), mat(0x3d4652));
  rug.rotation.x = -Math.PI / 2; rug.position.set((TABLE.minX + TABLE.maxX) / 2, 0.005, TABLE.centerZ); rug.receiveShadow = true; set.add(rug);
  // window wall: mullions and glass, double height, frozen lake and mountains beyond
  const steel = mat(0x2a2e33, { metalness: 0.5, roughness: 0.5 });
  for (let x = ROOM.minX; x <= ROOM.maxX + 1e-6; x += 2) set.add(box(0.08, ROOM.height, 0.12, steel, x, ROOM.height / 2, ROOM.minZ));
  for (const y of [0.05, 3.6, ROOM.height]) set.add(box(W, 0.1, 0.14, steel, 0, y, ROOM.minZ));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM.height), new THREE.MeshPhysicalMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }));
  glass.position.set(0, ROOM.height / 2, ROOM.minZ); glass.name = 'window-glass'; set.add(glass);
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(240, 120), mat(0xdfe9f2, { roughness: 0.35 }));
  lake.rotation.x = -Math.PI / 2; lake.position.set(0, -0.6, ROOM.minZ - 61); set.add(lake);
  const terrace = box(W, 0.1, 4, mat(0x8d8f91), 0, -0.05, ROOM.minZ - 2); set.add(terrace);
  const forest = mat(0x1f3a2c); const rock = mat(0x6d727a, { flatShading: true }); const snow = mat(0xf4f7fb, { flatShading: true });
  for (let i = 0; i < 60; i++) {
    const x = -110 + i * 3.7 + Math.sin(i * 7.1) * 1.2; const z = ROOM.minZ - 95 - Math.abs(Math.sin(i * 3.3)) * 12;
    const tr = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5 + (i % 4), 6), forest); tr.position.set(x, 2, z); set.add(tr);
  }
  [[-70, 34, 46], [-20, 46, 58], [30, 40, 52], [85, 30, 44]].forEach(([x, hgt, r], i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 7), rock); m.position.set(x, hgt / 2 - 1, ROOM.minZ - 140 - i * 6); set.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, hgt * 0.36, 7), snow); cap.position.set(x, hgt - 1 - hgt * 0.18 + 0.2, ROOM.minZ - 140 - i * 6); set.add(cap);
  });
  // rock wall on the left, plain walls right and front (inward-facing, so the orbit camera can look in)
  const rockWall = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.height, 12, 6), mat(0x55504a, { flatShading: true, roughness: 1 }));
  const pos = rockWall.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(i * 12.9898) * 0.18);
  rockWall.geometry.computeVertexNormals();
  rockWall.rotation.y = Math.PI / 2; rockWall.position.set(ROOM.minX, ROOM.height / 2, 0); rockWall.receiveShadow = true; set.add(rockWall);
  const plaster = mat(0xb9b1a6);
  const right = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.height), plaster); right.rotation.y = -Math.PI / 2; right.position.set(ROOM.maxX, ROOM.height / 2, 0); set.add(right);
  const frontL = DOOR.x - DOOR.width / 2 - ROOM.minX; const frontR = ROOM.maxX - DOOR.x - DOOR.width / 2;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(frontL, ROOM.height), plaster); fl.rotation.y = Math.PI; fl.position.set(ROOM.minX + frontL / 2, ROOM.height / 2, ROOM.maxZ); set.add(fl);
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(frontR, ROOM.height), plaster); fr.rotation.y = Math.PI; fr.position.set(ROOM.maxX - frontR / 2, ROOM.height / 2, ROOM.maxZ); set.add(fr);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.width, ROOM.height - DOOR.height), plaster); lintel.rotation.y = Math.PI; lintel.position.set(DOOR.x, (ROOM.height + DOOR.height) / 2, ROOM.maxZ); set.add(lintel);
  set.add(box(DOOR.width + 0.2, 0.12, 0.2, steel, DOOR.x, DOOR.height, ROOM.maxZ - 0.05));
  const door = box(0.05, DOOR.height, DOOR.width * 0.5, mat(0x4b3a2c), DOOR.x - DOOR.width / 2 + 0.05, DOOR.height / 2, ROOM.maxZ - DOOR.width * 0.25 - 0.02);
  door.rotation.y = -0.9; set.add(door);
  // wall jacks
  const jacks = box(0.04, 0.4, 0.9, mat(0xe8e8e8), ROOM.maxX - 0.03, 0.45, -1.6); set.add(jacks);
  // table, chairs
  const tableStart = set.children.length;
  const wood = mat(0x4a3424, { roughness: 0.55 });
  const tw = TABLE.maxX - TABLE.minX; const td = TABLE.maxZ - TABLE.minZ; const tcx = (TABLE.minX + TABLE.maxX) / 2;
  const top = box(tw, 0.05, td, wood, tcx, TABLE.topY - 0.025, TABLE.centerZ); top.name = 'table-top'; set.add(top);
  for (const x of [TABLE.minX + 0.2, TABLE.maxX - 0.2, tcx]) for (const z of [TABLE.minZ + 0.2, TABLE.maxZ - 0.2]) set.add(box(0.07, TABLE.topY - 0.05, 0.07, steel, x, (TABLE.topY - 0.05) / 2, z));
  groupFurniture('table', set.children.slice(tableStart));
  const fabric = mat(0x23272d);
  for (const c of CHAIRS) {
    const g = new THREE.Group(); g.position.fromArray(c.position); g.rotation.y = c.rotationY; g.name = c.id;
    // the actor's root sits at the chair origin; the seat is under the pelvis, the back behind it
    g.add(box(0.5, 0.08, 0.48, fabric, 0, 0.44, -0.08));
    g.add(box(0.5, 0.55, 0.07, fabric, 0, 0.75, -0.33));
    g.add(box(0.06, 0.44, 0.06, steel, 0, 0.22, -0.08));
    g.add(box(0.5, 0.03, 0.5, steel, 0, 0.02, -0.08));
    set.add(g); groupFurniture(c.id, [g]);
  }
  // stairs to the gallery along the rock wall, gallery slab with glass rail
  const [bx, , bz] = STAIRS.bottom; const [, ty, tz] = STAIRS.top; const run = (bz - tz) / STAIRS.steps; const rise = ty / STAIRS.steps;
  const stone = mat(0x7b746b);
  for (let i = 0; i < STAIRS.steps; i++) set.add(box(STAIRS.width, 0.06, run * 0.95, stone, bx, rise * (i + 1) - 0.03, bz - run * (i + 0.5)));
  const gw = GALLERY.maxX - GALLERY.minX; const gd = GALLERY.maxZ - GALLERY.minZ;
  set.add(box(gw, 0.25, gd, stone, (GALLERY.minX + GALLERY.maxX) / 2, GALLERY.y - 0.125, (GALLERY.minZ + GALLERY.maxZ) / 2));
  const rail = new THREE.MeshPhysicalMaterial({ color: 0xd9ecff, transparent: true, opacity: 0.18, depthWrite: false });
  const r1 = new THREE.Mesh(new THREE.PlaneGeometry(gd, 1.0), rail); r1.rotation.y = Math.PI / 2; r1.position.set(GALLERY.maxX, GALLERY.y + 0.5, (GALLERY.minZ + GALLERY.maxZ) / 2); set.add(r1);
  const r2 = new THREE.Mesh(new THREE.PlaneGeometry(gw - STAIRS.width, 1.0), rail); r2.position.set((GALLERY.minX + STAIRS.width + GALLERY.maxX) / 2, GALLERY.y + 0.5, GALLERY.maxZ); set.add(r2);
  // boulders, planters, side table
  for (const o of OBSTACLES) {
    const start = set.children.length;
    if (o.id.startsWith('boulder')) {
      const b = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 1), rock); b.scale.set(1, o.h / (2 * o.r) * 1.2, 0.9); b.position.set(o.x, o.h / 2 - 0.2, o.z); b.castShadow = true; set.add(b);
    } else if (o.id.startsWith('planter')) {
      const [x0, z0, x1, z1] = o.rect; set.add(box(x1 - x0, o.h, z1 - z0, stone, (x0 + x1) / 2, o.h / 2, (z0 + z1) / 2));
      for (let i = 0; i < 5; i++) { const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 0), forest); bush.position.set(x0 + 0.35 + (i * (x1 - x0 - 0.7)) / 4, o.h + 0.25, (z0 + z1) / 2 + Math.sin(i) * 0.3); set.add(bush); }
    } else if (o.id === 'side_table') {
      const [x0, z0, x1, z1] = o.rect; set.add(box(x1 - x0, 0.05, z1 - z0, wood, (x0 + x1) / 2, o.h - 0.025, (z0 + z1) / 2));
      set.add(box(0.1, o.h - 0.05, 0.1, steel, (x0 + x1) / 2, (o.h - 0.05) / 2, (z0 + z1) / 2));
      for (let i = 0; i < 4; i++) set.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 12), mat(0xf2f2f2)).translateX(x0 + 0.25 + i * 0.25).translateY(o.h + 0.045).translateZ((z0 + z1) / 2));
    }
    if (set.children.length > start) groupFurniture(o.id, set.children.slice(start));
  }
  set.traverse((o) => { if (o.isMesh) o.userData.set = true; });
  return set;

  function groupFurniture(id, objects) {
    const group = new THREE.Group(); group.name = `furniture:${id}`; group.userData.presetId = id;
    for (const object of objects) group.add(object);
    set.add(group);
  }
}

export function syncCrisisRoom(set, scene) {
  for (const group of set.children) if (group.userData.presetId) {
    group.position.fromArray(presetFurniture(scene, group.userData.presetId)?.offset || [0, 0, 0]);
  }
}

function propMesh(p) {
  const g = ['candle', 'candelabrum'].includes(p.kind) ? buildCandles(p.kind, p.mount) : new THREE.Group(); g.name = `prop:${p.id}`;
  const dark = mat(0x15171a, { roughness: 0.4 });
  if (p.kind === 'phone') g.add(box(0.075, 0.012, 0.15, dark, 0, 0.006, 0));
  else if (p.kind === 'radio') { g.add(box(0.065, 0.17, 0.04, dark, 0, 0.085, 0)); g.add(box(0.012, 0.09, 0.012, dark, 0.02, 0.215, 0)); }
  else if (p.kind === 'papers') g.add(box(0.21, 0.025, 0.3, mat(0xf5f3ec), 0, 0.0125, 0));
  else if (p.kind === 'laser') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), mat(0x9aa3ad, { metalness: 0.7 })); c.rotation.x = Math.PI / 2; c.position.y = 0.01; g.add(c); }
  else if (p.kind === 'laptop') {
    g.add(box(0.34, 0.018, 0.24, mat(0x9ea4ab, { metalness: 0.6 }), 0, 0.009, 0));
    const lid = new THREE.Group(); lid.position.set(0, 0.018, -0.12); lid.rotation.x = -0.25;
    lid.add(box(0.34, 0.22, 0.01, mat(0x9ea4ab, { metalness: 0.6 }), 0, 0.11, 0));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshBasicMaterial({ map: graphs() })); scr.position.set(0, 0.11, 0.006); lid.add(scr);
    g.add(lid);
  } else if (p.kind === 'cable') {
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20), mat(0xd9822b)); reel.rotation.z = Math.PI / 2; reel.position.y = 0.22; g.add(reel);
  } else if (p.kind === 'screen') {
    const s = SCREEN_DEFAULT;
    g.add(box(0.08, s.bottom, 0.08, mat(0x222), 0, s.bottom / 2, 0));
    g.add(box(...SCREEN_PARTS.base, mat(0x222), 0, 0.02, 0));
    g.add(box(...SCREEN_PARTS.frame, dark, 0, s.bottom + s.height / 2, 0));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(s.width, s.height), new THREE.MeshBasicMaterial({ map: tunnelMap() }));
    scr.position.set(0, s.bottom + s.height / 2, 0.035); g.add(scr);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.propId = p.id; } });
  return g;
}

export class PropsView {
  constructor(scene3d, props) {
    this.root = new THREE.Group(); this.root.name = 'props';
    this.meshes = new Map(props.map((p) => [p.id, propMesh(p)]));
    this.grips = new Map(props.map((p) => { const g = gripOf(p); return [p.id, { offset: new THREE.Vector3(...g.offset), rot: new THREE.Quaternion().setFromEuler(new THREE.Euler(...g.rotation)) }]; }));
    for (const m of this.meshes.values()) this.root.add(m);
    this.beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff2a2a }));
    this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
    this.cable = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd9822b }));
    this.root.add(this.beam, this.dot, this.cable);
    scene3d.add(this.root);
    this.key = propsKey(props);
  }

  /** Places every prop from the evaluated state; held props follow the owner's palm. */
  update(state, views) {
    const tmp = new THREE.Vector3(); const q = new THREE.Quaternion();
    for (const [id, m] of this.meshes) {
      const p = state.props[id]; if (!p) continue;
      const v = p.owner && views.get(p.owner);
      if (v) {
        v.palmWorld(p.hand || 'r', tmp); m.position.copy(tmp);
        v.bones[`hand_${p.hand || 'r'}`].getWorldQuaternion(q);
        const g = this.grips.get(id); // calibrated grip in the hand bone's frame
        m.quaternion.copy(q).multiply(g.rot); m.position.add(g.offset.clone().applyQuaternion(q));
      } else { m.position.fromArray(p.position); m.rotation.set(0, p.rotationY || 0, 0); }
      updateCandles(m, p);
    }
    // laser: a beam while someone holding the pointer is in a point gesture
    let beam = null;
    const laser = state.props.laser_pointer;
    if (laser?.owner) {
      const g = state.actors[laser.owner]?.gesture;
      if (g?.gesture === 'point' && g.target && (g.phase === 'hold' || (g.phase === 'raise' && g.phaseU > 0.9))) beam = g.target;
    }
    this.beam.visible = this.dot.visible = !!beam;
    if (beam) {
      const from = this.meshes.get('laser_pointer').position; const to = new THREE.Vector3(...beam);
      const tip = from.clone().addScaledVector(to.clone().sub(from).normalize(), 0.075); // the pointer's front end
      this.beam.geometry.setFromPoints([tip, to]);
      this.dot.position.set(...beam);
    }
    // the technician's cable runs from the wall jacks to his hand while he works
    const tech = views.get('technician'); const ts = state.actors.technician;
    this.cable.visible = !!(tech && ts && ts.position[2] < 3);
    if (this.cable.visible) {
      const hand = tech.palmWorld('r', new THREE.Vector3());
      const a = new THREE.Vector3(11.95, 0.35, -1.6); const b = new THREE.Vector3(hand.x, 0.02, hand.z);
      this.cable.geometry.setFromPoints([a, new THREE.Vector3(11.6, 0.02, -1.6), b, hand]);
    }
  }

  dispose() {
    this.root.parent?.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
  }
}

const ease = (u) => u * u * (3 - 2 * u);
const V = (a) => new THREE.Vector3(...a);

/** Table-slam contact point for an actor: on the tabletop in front of him, palm on the wood. */
export function slamContact(actorState, hand = 'r') {
  const [x, , z] = actorState.position; const f = actorState.facing || 0;
  const side = hand === 'r' ? -1 : 1;
  const px = x + Math.sin(f) * 0.45 + Math.cos(f) * side * 0.16; const pz = z + Math.cos(f) * 0.45 - Math.sin(f) * side * 0.16;
  const cx = Math.min(TABLE.maxX - 0.1, Math.max(TABLE.minX + 0.1, px)); const cz = Math.min(TABLE.maxZ - 0.1, Math.max(TABLE.minZ + 0.1, pz));
  return [cx, TABLE.topY + PALM_HALF, cz];
}
export const PALM_HALF = 0.02;

/** Drives ActorView.reach() from a gesture state. Pure function of the evaluated state. */
export function applyGesture(view, st, propRest) {
  const g = st.gesture; if (!g) return null;
  const hand = g.hand || 'r'; const pu = ease(g.phaseU);
  const head = view.headWorld(new THREE.Vector3());
  const yaw = st.facing || 0; const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(hand === 'r' ? -1 : 1);
  if (g.gesture === 'tableSlam') {
    const C = V(g.target || slamContact(st, hand)); C.y = TABLE.topY + PALM_HALF; const R = C.clone().add(new THREE.Vector3(0, 0.45, 0)).addScaledVector(fwd, -0.12);
    if (g.phase === 'raise') view.reach(hand, R, pu);
    else if (g.phase === 'strike') { const u = g.phaseU * g.phaseU; view.reach(hand, R.lerp(C, u), 1); }
    else if (g.phaseU < 0.35) view.reach(hand, C, 1);
    else view.reach(hand, C, 1 - ease((g.phaseU - 0.35) / 0.65));
    return C;
  }
  if (g.gesture === 'reach') {
    const P = V(propRest || g.target || [0, TABLE.topY, 0]).add(new THREE.Vector3(0, 0.03, 0));
    if (g.phase === 'reach') view.reach(hand, P, pu);
    else if (g.phase === 'secure') view.reach(hand, P, 1);
    else {
      const kind = g.propKind;
      const lift = kind === 'phone' ? head.clone().addScaledVector(side, 0.11).addScaledVector(fwd, 0.04).add(new THREE.Vector3(0, -0.03, 0))
        : head.clone().addScaledVector(fwd, 0.32).add(new THREE.Vector3(0, kind === 'papers' ? -0.5 : -0.3, 0));
      view.reach(hand, P.lerp(lift, pu), 1);
    }
    return P;
  }
  if (g.gesture === 'point') {
    const T = V(g.target || [0, 1.5, 0]);
    const sh = view.bones[`upperarm_${hand}`].getWorldPosition(new THREE.Vector3());
    const aim = sh.clone().add(T.clone().sub(sh).normalize().multiplyScalar(0.58));
    const w = g.phase === 'raise' ? pu : g.phase === 'hold' ? 1 : 1 - pu;
    view.reach(hand, aim, w, { maxLean: 0.25 });
    return T;
  }
  if (g.gesture === 'business') {
    const e = g.elapsed || 0; const w = Math.min(1, e / 0.5, Math.max(0, g.remaining ?? 1) / 0.5);
    const T = V(g.target || [0, TABLE.topY, 0]); const s1 = Math.sin(e * Math.PI * 2 * 0.8); const s2 = Math.abs(Math.sin(e * Math.PI * 2 * 2.2));
    let P;
    if (g.business === 'checkPhone') P = propRest === null ? head.clone().addScaledVector(side, 0.11).addScaledVector(fwd, 0.05).add(new THREE.Vector3(0, -0.04 + 0.01 * s1, 0))
      : head.clone().addScaledVector(fwd, 0.3).add(new THREE.Vector3(0, -0.35 + 0.02 * s1, 0));
    else if (g.business === 'shufflePapers') P = T.clone().add(new THREE.Vector3(0.03 * s1, 0.05 + 0.06 * s2, 0));
    else if (g.business === 'typeLaptop') P = T.clone().add(new THREE.Vector3(0.07 * s1, 0.05 + 0.015 * s2, 0)).addScaledVector(fwd, -0.12);
    else P = T.clone().add(new THREE.Vector3(0.12 * s1, 0.05 * s2, 0.06 * Math.cos(e * 3)));
    view.reach(hand, P, w);
    return P;
  }
  if (g.gesture === 'putDown') {
    const T = V(g.target || [0, TABLE.topY, 0]).add(new THREE.Vector3(0, 0.03, 0));
    view.reach(hand, T, g.phase === 'lower' ? pu : 1 - pu);
    return T;
  }
  return null;
}

/** Rebuild key for PropsView: kinds and calibrated grips. */
export const propsKey = (props) => props.map((p) => `${p.id}:${p.kind}:${p.mount || ''}:${JSON.stringify(p.grip || null)}`).join('|');
