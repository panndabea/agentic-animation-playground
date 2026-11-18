---
status: verified
verified: 2026-11-18
---

# Context pack: Cameras & viewfinder

**Authoritative:** [Viewfinder](/viewfinder), [architecture → cameras](/developers/architecture#camera-system), [ADR 0007](/decisions/0007-webrtc-without-relay).
**Code:** [`js/core/camera.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/camera.js), [`js/engine/cameras.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/cameras.js), [`js/ui/studio.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/studio.js), [`js/core/link.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/link.js), [`js/net/peer.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/net/peer.js), [`js/tracking/providers.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/tracking/providers.js).
**Rules:** one evaluation per frame, then one render per camera; max four rendered; link messages validated and versioned; no relay server.
**Tests:** `tests/unit/camera.test.js`, `tests/unit/link.test.js`, `tests/e2e/cameras.spec.js`, `tests/e2e/viewfinder-link.spec.js`, `tests/e2e/viewfinder-marker.spec.js`. Real iPhone: manual only.
