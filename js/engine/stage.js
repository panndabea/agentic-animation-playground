// Renderer, camera, controls, ground and picking for the 3D viewport.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STAGE_GROUND } from '../core/spatial.js';

const CAM_POS = new THREE.Vector3(0, 2.2, 6.2);
const CAM_TARGET = new THREE.Vector3(0, 0.95, 0);

export class Stage {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // updated once per frame, shared by every camera view
    this.quality = 1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0e1116, 14, 30);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 20;
    this.resetCamera();

    this.hemisphere = new THREE.HemisphereLight(0xdfe8ff, 0x20242a, 1.4);
    this.scene.add(this.hemisphere);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    this.sun = sun;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 20 });
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x88aaff, 0.8);
    rim.position.set(-4, 3, -5);
    this.scene.add(rim);

    this.ground = new THREE.Mesh(new THREE.CircleGeometry(STAGE_GROUND.radius, 64), new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    this.grid = new THREE.GridHelper(STAGE_GROUND.gridSize, 40, 0x3a4554, 0x252c36);
    this.grid.position.y = 0.002;
    this.scene.add(this.grid);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  /** 'studio' = neutral grey stage; 'set' = a built set (no ground disc, wider shadows, no fog). */
  setEnvironment(kind) {
    if (this.env === kind) return;
    this.env = kind;
    const set = kind === 'set';
    const hall = kind === 'banquet_hall';
    this.ground.visible = !set && !hall;
    this.grid.visible = !set && !hall && this.gridWanted !== false;
    this.scene.fog = set ? null : new THREE.Fog(hall ? 0x0a1020 : 0x0e1116, hall ? 18 : 14, hall ? 40 : 30);
    this.scene.background = set ? new THREE.Color(0xa9bdd1) : hall ? new THREE.Color(0x070b16) : null;
    this.hemisphere.intensity = hall ? .8 : 1.4;
    this.sun.color.set(hall ? 0x9ebcff : 0xffffff); this.sun.intensity = hall ? 1.4 : 2.2;
    const s = this.sun.shadow.camera;
    Object.assign(s, set || hall ? { left: -13, right: 13, top: 9, bottom: -9, near: 0.5, far: 50 } : { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 20 });
    this.sun.position.set(...(set ? [4, 14, 9] : hall ? [-5, 9, -7] : [3, 6, 4]));
    s.updateProjectionMatrix();
    this.camera.far = set ? 600 : 100; this.camera.updateProjectionMatrix();
    this.controls.maxDistance = set ? 40 : 20;
    this.resetCamera();
  }

  resetCamera() {
    if (this.env === 'banquet_hall') {
      this.camera.position.set(0, 4, 12.5); this.controls.target.set(0, 2, -.5); this.controls.update(); return;
    }
    if (this.env === 'set') {
      this.camera.position.set(6.5, 6.5, 9.5);
      this.controls.target.set(0, 0.8, -2.6);
      this.controls.update();
      return;
    }
    this.camera.position.copy(CAM_POS);
    this.controls.target.copy(CAM_TARGET);
    this.controls.update();
  }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPointer(ev) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  pick(ev, objects, key = 'actorId') {
    this.setPointer(ev);
    const hit = this.raycaster.intersectObjects(objects, true)[0];
    return hit?.object?.userData?.[key] || null;
  }

  groundPoint(ev) {
    this.setPointer(ev);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.plane, p) ? p : null;
  }

  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * this.container.clientWidth, y: (1 - p.y) / 2 * this.container.clientHeight, visible: p.z < 1 };
  }

  /** Pixel-ratio factor for all views (monitor quality setting). */
  setQuality(q) {
    this.quality = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * q);
    this.resize();
  }

  /**
   * Renders one frame of the shared scene: optionally the orbit view, then each
   * {camera, x, y, w, h} view (CSS px, top-left origin) into its own scissor rect.
   * Objects in `hide` (editor gizmos) are hidden for those views only.
   */
  render({ main = true, views = [], hide = [], clear = true } = {}) {
    const r = this.renderer;
    const W = this.container.clientWidth; const H = this.container.clientHeight;
    r.shadowMap.needsUpdate = true;
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    if (main) {
      this.controls.update();
      r.render(this.scene, this.camera);
    } else if (clear) {
      r.setClearColor(0x090b0f);
      r.clear();
      r.setClearColor(0x000000);
    }
    if (!views.length) return;
    const vis = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    r.setScissorTest(true);
    r.setClearColor(0x0e1116);
    for (const v of views) {
      const y = H - v.y - v.h;
      r.setViewport(v.x, y, v.w, v.h);
      r.setScissor(v.x, y, v.w, v.h);
      r.render(this.scene, v.camera);
    }
    r.setClearColor(0x000000);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    hide.forEach((o, i) => { o.visible = vis[i]; });
  }

  /** Renders `camera` alone at w×h px into a new 2D canvas (for PNG export). */
  capture(camera, w, h, hide = []) {
    const r = this.renderer;
    const pr = r.getPixelRatio();
    const vis = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.setScissorTest(false);
    r.setViewport(0, 0, w, h);
    r.shadowMap.needsUpdate = true;
    r.setClearColor(0x0e1116);
    r.render(this.scene, camera);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
    r.setClearColor(0x000000);
    r.setPixelRatio(pr);
    this.resize();
    hide.forEach((o, i) => { o.visible = vis[i]; });
    return out;
  }
}
