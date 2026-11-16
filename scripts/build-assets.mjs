// Builds the deployable assets from the original Quaternius downloads.
//   UAL_SRC=~/work/ual/dl npm run build:assets
// UAL_SRC must contain the unzipped "Universal Animation Library[Standard]" and
// "Universal Animation Library 2[Standard]" folders (free CC0 downloads from itch.io).
//
// Output:
//   assets/characters/mannequin-m.glb  male mannequin, mesh + skin, no clips
//   assets/characters/mannequin-f.glb  female mannequin (same 65-joint rig)
//   assets/animations/ual1.glb         UAL1 clips + bone hierarchy only, no mesh
//   assets/animations/ual2.glb         UAL2 clips + bone hierarchy only, no mesh
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample, meshopt, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const SRC = process.env.UAL_SRC || join(homedir(), 'work/ual/dl');
const UAL1 = join(SRC, 'std/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb');
const UAL2 = join(SRC, 'std2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb');
const FEMALE = join(SRC, 'std2/Universal Animation Library 2[Standard]/Female Mannequin/Unreal-Godot/Mannequin_F.glb');

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

mkdirSync('assets/characters', { recursive: true });
mkdirSync('assets/animations', { recursive: true });

function dropAnimations(doc) {
  for (const a of doc.getRoot().listAnimations()) disposeAnimation(a);
}
function disposeAnimation(a) {
  for (const c of a.listChannels()) c.dispose();
  for (const s of a.listSamplers()) s.dispose();
  a.dispose();
}
function dropMeshes(doc) {
  const root = doc.getRoot();
  for (const n of root.listNodes()) { n.setMesh(null); n.setSkin(null); }
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMaterials()) m.dispose();
}
function dropClips(doc, names) {
  for (const a of doc.getRoot().listAnimations()) if (names.includes(a.getName())) disposeAnimation(a);
}

async function write(doc, out) {
  await io.write(out, doc);
  console.log(out.padEnd(36), (statSync(out).size / 1024).toFixed(0).padStart(6), 'KiB');
}

async function character(src, out) {
  const doc = await io.read(src);
  dropAnimations(doc);
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await write(doc, out);
}

async function animationPack(src, out, skip = []) {
  const doc = await io.read(src);
  dropMeshes(doc);
  dropClips(doc, skip);
  await doc.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), dedup(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const n = doc.getRoot().listAnimations().length;
  await write(doc, out);
  return n;
}

await character(UAL1, 'assets/characters/mannequin-m.glb');
await character(FEMALE, 'assets/characters/mannequin-f.glb');
const n1 = await animationPack(UAL1, 'assets/animations/ual1.glb');
// A_TPose is duplicated in both packs; keep the UAL1 copy only.
const n2 = await animationPack(UAL2, 'assets/animations/ual2.glb', ['A_TPose']);
console.log(`clips: ual1=${n1} ual2=${n2} total=${n1 + n2}`);
