// One actor in the 3D scene: an independent clone of a mannequin with its own
// skeleton, AnimationMixer and pose. Poses are evaluated explicitly from layer
// lists ({clip, time, weight}) so the same input always gives the same pose.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { EMOTIONS } from '../core/catalog.js';

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

function rotateBoneWorld(bone, axisWorld, angle) {
  if (!bone || !angle) return;
  bone.parent.getWorldQuaternion(_pq).invert();
  _axis.copy(axisWorld).applyQuaternion(_pq).normalize();
  bone.quaternion.premultiply(_q.setFromAxisAngle(_axis, angle));
  bone.updateMatrixWorld(true);
}

export class ActorView {
  constructor(library, data, color) {
    this.library = library;
    this.group = new THREE.Group();
    this.group.name = `actor:${data.id}`;
    this.id = data.id;
    this.color = new THREE.Color(color);
    this.kind = null;
    this.setCharacter(data.character || 'm');
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.01;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  setCharacter(kind) {
    if (kind === this.kind) return;
    if (this.model) this.disposeModel();
    this.kind = kind;
    const template = this.library.characters[kind] || this.library.characters.m;
    this.model = cloneSkinned(template);
    this.materials = [];
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.material = o.material.clone();
        if (o.material.name === 'M_Main') o.material.color.copy(this.color);
        else o.material.color.set(0x2a2f38);
        o.material.roughness = 0.6;
        this.materials.push(o.material);
        o.userData.actorId = this.id;
      }
    });
    this.group.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this._base = null;
    this.bones = {
      head: this.model.getObjectByName('Head'), neck: this.model.getObjectByName('neck_01'),
      chest: this.model.getObjectByName('spine_03'),
    };
    if (this.skeleton) { this.group.parent?.remove(this.skeleton); this.skeleton = null; }
  }

  setSkeletonVisible(on, scene) {
    if (on && !this.skeleton) {
      this.skeleton = new THREE.SkeletonHelper(this.model);
      this.skeleton.material.depthTest = false;
      scene.add(this.skeleton);
    } else if (!on && this.skeleton) {
      scene.remove(this.skeleton);
      this.skeleton.dispose();
      this.skeleton = null;
    }
  }

  /** layers: [{clip:string, time:number, weight:number}] */
  evaluate(layers) {
    const want = new Map();
    for (const l of layers) {
      if (!l.clip || !(l.weight > 0.001)) continue;
      const info = this.library.clipMap.get(l.clip);
      if (!info) continue;
      const prev = want.get(l.clip);
      if (!prev || prev.weight < l.weight) want.set(l.clip, { info, time: l.time, weight: l.weight });
    }
    for (const action of this.mixer._actions) {
      if (!want.has(action.getClip().name) && action.isRunning()) action.stop();
    }
    for (const { info, time, weight } of want.values()) {
      const a = this.mixer.clipAction(info.clip);
      if (!a.isRunning()) a.play();
      a.setEffectiveTimeScale(1);
      a.setEffectiveWeight(weight);
      a.time = Math.min(Math.max(time, 0), Math.max(0, info.duration - 1e-4));
    }
    // The mixer skips bones whose sampled value is unchanged (held/frozen poses), so undo the
    // previous frame's overlay first; otherwise overlay rotations would accumulate.
    if (this._base) for (const [bone, q] of this._base) bone.quaternion.copy(q);
    this.mixer.update(0);
    this._base = Object.values(this.bones).filter(Boolean).map((b) => [b, b.quaternion.clone()]);
    this.group.updateMatrixWorld(true);
  }

  /** Procedural posture overlay: emotion preset + optional look-at. */
  overlay({ emotion = 'neutral', clock = 0, lookAtTarget = null, lookAtWeight = 0 }) {
    const e = EMOTIONS[emotion] || EMOTIONS.neutral;
    const right = _v.set(1, 0, 0).applyQuaternion(this.group.quaternion);
    const fwd = _w.set(0, 0, 1).applyQuaternion(this.group.quaternion);
    const { head, neck, chest } = this.bones;
    rotateBoneWorld(chest, right, e.chestPitch);
    if (e.sway) rotateBoneWorld(chest, fwd, Math.sin(clock * 7) * e.sway * 0.35);
    rotateBoneWorld(neck, right, e.headPitch * 0.5);
    rotateBoneWorld(head, right, e.headPitch * 0.5);
    rotateBoneWorld(head, fwd, e.headRoll);

    if (lookAtTarget && lookAtWeight > 0 && head) {
      const from = head.getWorldPosition(new THREE.Vector3());
      const dir = lookAtTarget.clone().sub(from);
      const local = dir.clone().applyQuaternion(this.group.quaternion.clone().invert());
      const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1.5, 1.5) * lookAtWeight;
      const pitch = THREE.MathUtils.clamp(Math.atan2(-local.y, Math.hypot(local.x, local.z)), -0.5, 0.5) * lookAtWeight;
      rotateBoneWorld(chest, UP, yaw * 0.3);
      rotateBoneWorld(neck, UP, yaw * 0.35);
      rotateBoneWorld(head, UP, yaw * 0.35);
      const r2 = _v.set(1, 0, 0).applyQuaternion(this.group.quaternion).applyAxisAngle(UP, yaw);
      rotateBoneWorld(head, r2, pitch);
    }
    if (this.skeleton) this.skeleton.updateMatrixWorld(true);
  }

  headWorld(target = new THREE.Vector3()) {
    return (this.bones.head || this.model).getWorldPosition(target);
  }

  setSelected(on) { this.ring.visible = on; }

  disposeModel() {
    this.mixer?.stopAllAction();
    this.mixer?.uncacheRoot(this.model);
    this.group.remove(this.model);
    for (const m of this.materials || []) m.dispose();
  }

  dispose(scene) {
    this.setSkeletonVisible(false, scene);
    this.disposeModel();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.group.parent?.remove(this.group);
  }
}
