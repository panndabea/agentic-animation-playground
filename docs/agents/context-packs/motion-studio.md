---
status: verified
verified: 2026-11-18
---

# Context pack: Motion Studio

**Authoritative:** [Motion Studio](/motion-studio), [ADR 0010](/decisions/0010-canonical-motion-format), [contracts → motion](/developers/contracts#motion-asset-contract).
**Code:** [`js/mocap/motion.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/motion.js) (format), [`js/mocap/rig.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/rig.js) (bone map), [`js/mocap/retarget.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/retarget.js), [`js/mocap/library.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/library.js), [`js/ui/motionstudio.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/motionstudio.js).
**Rules:** raw data never modified; marker IDs stable; incompatible rigs rejected with missing bones; no video stored; motions in use cannot be deleted.
**Tests:** `tests/unit/mocap.test.js`, `tests/unit/mocap-scene.test.js`, `tests/e2e/motion.spec.js` (synthetic source). Real webcam: manual only.
