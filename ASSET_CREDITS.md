# Asset credits

| Files | Source | Author | License |
|---|---|---|---|
| `assets/characters/mannequin-m.glb`, `assets/animations/ual1.glb` | [Universal Animation Library — Standard](https://quaternius.itch.io/universal-animation-library) (`UAL1_Standard.glb`, Unreal-Godot export) | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/characters/mannequin-f.glb`, `assets/animations/ual2.glb` | [Universal Animation Library 2 — Standard](https://quaternius.itch.io/universal-animation-library-2) (`UAL2_Standard.glb`, `Female Mannequin/Mannequin_F.glb`) | [Quaternius](https://quaternius.com) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `vendor/three/` | [three.js](https://github.com/mrdoob/three.js) r187 (core, GLTFLoader, OrbitControls, SkeletonUtils, meshopt decoder) | three.js authors | MIT, see `vendor/three/LICENSE` |
| `vendor/es-module-shims/` | [es-module-shims](https://github.com/guybedford/es-module-shims) 1.10.0 (import-map polyfill for older Safari/iOS) | Guy Bedford | MIT, see `vendor/es-module-shims/LICENSE` |

A copy of the Quaternius license text shipped with both packs is in
[`assets/LICENSE-Quaternius-UAL-CC0.txt`](assets/LICENSE-Quaternius-UAL-CC0.txt).
CC0 does not require attribution; we credit Quaternius anyway.
Support the author: https://www.patreon.com/quaternius

## What was changed

`scripts/build-assets.mjs` re-packages the original GLBs without changing any
animation data:

- character files keep the mesh, skin and skeleton and drop all animations;
- animation files keep the skeleton and the animation clips and drop meshes;
- the duplicate `A_TPose` of UAL2 is removed;
- geometry and keyframes are compressed with meshopt (lossless for joint
  hierarchy; keyframe resampling only removes redundant keys).

`data/clip-markers.json` holds semantic marker times (impact, release, grab)
that were **measured** from the clip data by `scripts/calibrate-markers.mjs`
(time of maximum hand-to-chest distance); they are not part of the original
packs.

Only the free *Standard* editions are used. The Pro editions (120+ clips each)
are not included and are not redistributable here.

## Speech recognition (Voice Director)

- `vendor/transformers/transformers.min.js` — [Transformers.js](https://github.com/huggingface/transformers.js)
  3.8.1 by Hugging Face, Apache License 2.0 (`vendor/transformers/LICENSE`).
- `vendor/transformers/ort-wasm-simd-threaded.jsep.{mjs,wasm}` —
  [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (bundled with
  Transformers.js 3.8.1), MIT License (`vendor/transformers/LICENSE-onnxruntime`).
- Whisper models `onnx-community/whisper-tiny` and `onnx-community/whisper-base`
  (ONNX conversions of [OpenAI Whisper](https://github.com/openai/whisper), MIT)
  are **not** included; the browser downloads them from huggingface.co on first use.

## Viewfinder libraries (vendored, unmodified)

- [js-aruco2](https://github.com/damianofalcioni/js-aruco2) 2.0.0 — ArUco marker detection and POSIT pose (`vendor/js-aruco2`), MIT; includes OpenCV-derived code under its BSD-style license (see file headers).
- [jsQR](https://github.com/cozmo/jsQR) 1.4.0 — QR decoding of the pairing answer (`vendor/jsqr`), Apache-2.0.
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 — QR encoding of pairing codes (`vendor/qrcode-generator`), MIT.

## Actor voices (v10.2)

| Files / source | Use | License |
|---|---|---|
| `vendor/piper/` (onnxruntime-web 1.18.0: `ort.wasm.min.js`, `ort-wasm.wasm`, `ort-wasm-simd.wasm`) | Piper inference in the browser | MIT (Microsoft) |
| `@diffusionstudio/piper-wasm@1.0.0` (espeak-ng + piper-phonemize), loaded at runtime from jsDelivr, not redistributed | phonemization | GPL-3.0 (espeak-ng) |
| `rhasspy/piper-voices` `en_US-libritts_r-medium`, downloaded at runtime from Hugging Face | English voices | CC BY 4.0 (LibriTTS-R) |
| `rhasspy/piper-voices` `de_DE-thorsten-medium`, downloaded at runtime from Hugging Face | German voice | CC0 (Thorsten-Voice) |

## Motion Studio (v10.3)

| Files / source | Use | License |
|---|---|---|
| `js/mocap/` (landmarks, filters, calibration, retargeting), `data/mocap/synthetic-sequence.json` | ported from panndabea/motion-recorder | MIT |
| `@mediapipe/tasks-vision@1.2.2`, loaded at runtime from jsDelivr, not redistributed | pose tracking runtime | Apache-2.0 (Google) |
| `pose_landmarker_full.task`, loaded at runtime from storage.googleapis.com | pose model | Apache-2.0 (Google) |
