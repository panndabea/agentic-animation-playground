// Loads the two mannequins and the Quaternius animation packs, and exposes the
// clips that are actually present in the GLB files.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { categorize, isLoopClip } from '../core/catalog.js';

const ROOT = new URL('../../', import.meta.url);

export const CHARACTERS = {
  m: { label: 'Mannequin (UAL1)', url: 'assets/characters/mannequin-m.glb' },
  f: { label: 'Mannequin F (UAL2)', url: 'assets/characters/mannequin-f.glb' },
};
export const PACKS = [
  { id: 'UAL1', url: 'assets/animations/ual1.glb' },
  { id: 'UAL2', url: 'assets/animations/ual2.glb' },
];

export async function loadLibrary(onProgress = () => {}) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const files = [...Object.values(CHARACTERS).map((c) => c.url), ...PACKS.map((p) => p.url)];
  const loaded = new Map();
  const bytes = new Map();
  const report = () => onProgress([...bytes.values()].reduce((a, b) => a + b, 0), files.length, loaded.size);
  await Promise.all(files.map((url) => new Promise((resolve, reject) => {
    loader.load(new URL(url, ROOT).href, (g) => { loaded.set(url, g); report(); resolve(); },
      (e) => { bytes.set(url, e.loaded); report(); },
      (err) => reject(new Error(`Could not load ${url}: ${err?.message || err}`)));
  })));

  const characters = {};
  for (const [k, c] of Object.entries(CHARACTERS)) characters[k] = loaded.get(c.url).scene;

  const clips = [];
  const clipMap = new Map();
  for (const p of PACKS) {
    for (const clip of loaded.get(p.url).animations) {
      if (clipMap.has(clip.name)) continue;
      const info = { name: clip.name, duration: clip.duration, pack: p.id, category: categorize(clip.name),
        loop: isLoopClip(clip.name), clip };
      clips.push(info);
      clipMap.set(clip.name, info);
    }
  }
  clips.sort((a, b) => a.name.localeCompare(b.name));
  return { characters, clips, clipMap };
}
