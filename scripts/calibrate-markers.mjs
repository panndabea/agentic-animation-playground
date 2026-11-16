// Measures semantic marker times from the actual clip data instead of guessing.
// impact  = frame where the striking hand/weapon hand is furthest from the chest
//           (for punches/sword strikes/slams), sampled at 120 Hz in the clip's
//           local skeleton space.
// Clips whose key moment is not a reach extreme (e.g. Interact, Pistol_Shoot)
// get no default marker; add one manually in the inspector.
// Writes data/clip-markers.json, which the app uses as default markers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFileSync, writeFileSync } from 'node:fs';

const TARGETS = {
  Punch_Cross: { bone: 'hand_r', id: 'impact', label: 'Impact' },
  Punch_Jab: { bone: 'hand_l', id: 'impact', label: 'Impact' },
  Sword_Attack: { bone: 'hand_r', id: 'impact', label: 'Impact' },
  Melee_Hook: { bone: 'hand_r', id: 'impact', label: 'Impact' },
  OverhandThrow: { bone: 'hand_r', id: 'release', label: 'Release' },
  PickUp_Table: { bone: 'hand_r', id: 'grab', label: 'Grab' },
};

async function load(path) {
  const buf = readFileSync(path);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
}

await MeshoptDecoder.ready;
const out = {};
for (const pack of ['assets/animations/ual1.glb', 'assets/animations/ual2.glb']) {
  const gltf = await load(pack);
  const root = gltf.scene;
  const mixer = new THREE.AnimationMixer(root);
  for (const clip of gltf.animations) {
    const t = TARGETS[clip.name];
    if (!t) continue;
    const hand = root.getObjectByName(t.bone);
    const chest = root.getObjectByName('spine_03');
    const action = mixer.clipAction(clip).play();
    const a = new THREE.Vector3(); const b = new THREE.Vector3();
    let best = -1; let bestT = 0;
    const steps = Math.ceil(clip.duration * 120);
    for (let i = 0; i <= steps; i++) {
      action.time = (i / steps) * clip.duration;
      mixer.update(0);
      root.updateMatrixWorld(true);
      hand.getWorldPosition(a); chest.getWorldPosition(b);
      const d = a.distanceTo(b);
      if (d > best + 1e-4) { best = d; bestT = i / steps; }
    }
    action.stop();
    out[clip.name] = [{ id: t.id, label: t.label, normalizedTime: Math.round(bestT * 1000) / 1000,
      basis: `max ${t.bone}–spine_03 distance (${best.toFixed(3)} m), measured by scripts/calibrate-markers.mjs` }];
    console.log(clip.name.padEnd(20), t.id.padEnd(8), bestT.toFixed(3), (bestT * clip.duration).toFixed(3) + 's');
  }
}
writeFileSync('data/clip-markers.json', JSON.stringify(out, null, 2) + '\n');
