// Virtual cameras in the shared Three.js scene: one PerspectiveCamera per scene
// camera plus an editor gizmo (never rendered into monitors or captures).
import * as THREE from 'three';
import { fovFromFocal } from '../core/camera.js';

const COLOR = 0xaab6c4;
const SEL = 0xf2b13c;
const FRUSTUM_DEPTH = 3.5;

function gizmoGeometry() {
  const p = [];
  const box = (x0, y0, z0, x1, y1, z1) => {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) p.push(...c[a], ...c[b]);
  };
  box(-0.1, -0.08, 0.02, 0.1, 0.08, 0.3); // body behind the lens
  const L = 0.2; const w = 0.12; const hh = 0.08; // lens hood towards -Z (viewing direction)
  for (const [x, y] of [[-w, -hh], [w, -hh], [w, hh], [-w, hh]]) p.push(0, 0, 0.02, x, y, -L);
  p.push(-w, -hh, -L, w, -hh, -L, w, -hh, -L, w, hh, -L, w, hh, -L, -w, hh, -L, -w, hh, -L, -w, -hh, -L);
  p.push(-0.05, hh + 0.02, -L, 0.05, hh + 0.02, -L, 0.05, hh + 0.02, -L, 0, hh + 0.07, -L, 0, hh + 0.07, -L, -0.05, hh + 0.02, -L); // "up" marker
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}

export class CameraRig {
  constructor(scene) {
    this.entries = new Map();
    this.root = new THREE.Group();
    this.root.name = 'camera-gizmos';
    scene.add(this.root);
    this.geo = gizmoGeometry();
    this.pickGeo = new THREE.BoxGeometry(0.34, 0.28, 0.6).translate(0, 0, 0.02);
    this.proxy = new THREE.PerspectiveCamera();
    this.frustum = new THREE.CameraHelper(this.proxy);
    this.frustum.setColors(new THREE.Color(SEL), new THREE.Color(SEL), new THREE.Color(0xffffff), new THREE.Color(SEL), new THREE.Color(0x666666));
    this.frustum.visible = false;
    scene.add(this.frustum);
    this.selectedId = null;
  }

  /** Mirrors the scene's camera list (data → Three objects). */
  sync(cameras = [], selectedId = null) {
    for (const [id, e] of this.entries) {
      if (!cameras.some((c) => c.id === id)) { this.root.remove(e.gizmo); e.mat.dispose(); this.entries.delete(id); }
    }
    for (const c of cameras) {
      let e = this.entries.get(c.id);
      if (!e) {
        const mat = new THREE.LineBasicMaterial({ color: COLOR, depthTest: true });
        const gizmo = new THREE.Group();
        gizmo.rotation.order = 'YXZ';
        gizmo.add(new THREE.LineSegments(this.geo, mat));
        const pick = new THREE.Mesh(this.pickGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
        pick.userData.cameraId = c.id;
        gizmo.add(pick);
        gizmo.name = `camera:${c.id}`;
        this.root.add(gizmo);
        e = { cam: new THREE.PerspectiveCamera(), gizmo, pick, mat };
        e.cam.rotation.order = 'YXZ';
        this.entries.set(c.id, e);
      }
      e.data = c;
      e.cam.position.fromArray(c.position);
      e.cam.rotation.set(c.rotation[0], c.rotation[1], c.rotation[2], 'YXZ');
      e.cam.fov = fovFromFocal(c.focalLengthMm, { width: c.sensorWidthMm, height: c.sensorHeightMm }).vertical;
      e.cam.aspect = c.sensorWidthMm / c.sensorHeightMm;
      e.cam.near = c.near;
      e.cam.far = c.far;
      e.cam.updateProjectionMatrix();
      e.cam.updateMatrixWorld(true);
      e.gizmo.position.copy(e.cam.position);
      e.gizmo.quaternion.copy(e.cam.quaternion);
      e.mat.color.set(c.id === selectedId ? SEL : COLOR);
      e.mat.opacity = c.enabled ? 1 : 0.4;
      e.mat.transparent = !c.enabled;
    }
    this.selectedId = selectedId;
    this.updateFrustum();
  }

  updateFrustum() {
    const e = this.entries.get(this.selectedId);
    this.frustum.visible = !!e && this.root.visible;
    if (!e) return;
    this.proxy.position.copy(e.cam.position);
    this.proxy.quaternion.copy(e.cam.quaternion);
    Object.assign(this.proxy, { fov: e.cam.fov, aspect: e.cam.aspect, near: Math.max(0.05, e.cam.near), far: Math.min(e.cam.far, FRUSTUM_DEPTH) });
    this.proxy.updateProjectionMatrix();
    this.proxy.updateMatrixWorld(true);
    this.frustum.update();
  }

  setVisible(on) { this.root.visible = on; this.updateFrustum(); }
  camera(id) { return this.entries.get(id)?.cam || null; }
  gizmo(id) { return this.entries.get(id)?.gizmo || null; }
  pickables() { return [...this.entries.values()].map((e) => e.pick); }
  editorObjects() { return [this.root, this.frustum]; }
}
