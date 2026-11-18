---
status: verified
verified: 2026-11-18
---

# Context pack: Actors & blocking

**Authoritative:** [Blocking](/blocking), [architecture → actor system](/developers/architecture#actor-system).
**Code:** [`js/engine/actor.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/actor.js) (mixer driving, overlays), [`js/core/blocking.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/blocking.js), [`js/core/nav.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/nav.js) (A*), [`js/core/set90.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/set90.js) (locations, chairs).
**Rules:** walks avoid obstacles and run in time order; seats are occupied by one actor; capabilities come from the registry.
**Tests:** `tests/unit/blocking.test.js`, `tests/e2e/blocking.spec.js`, `tests/e2e/actors.spec.js`.
