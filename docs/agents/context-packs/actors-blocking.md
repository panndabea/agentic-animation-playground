---
status: verified
verified: 2026-12-01
---

# Context pack: Actors & blocking

**Authoritative:** [Blocking](/blocking), [architecture → actor system](/developers/architecture#actor-system).
**Code:** [`js/engine/actor.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/actor.js) (mixer driving, overlays), [`js/core/blocking.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/blocking.js), [`js/core/nav.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/nav.js) (A*), [`js/core/set90.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/set90.js) (locations, chairs).
**Rules:** walks avoid obstacles and run in time order; seats are occupied by one actor; capabilities come from the registry.
**Tests:** `tests/unit/blocking.test.js`, `tests/e2e/blocking.spec.js`, `tests/e2e/actors.spec.js`.

**Blocking Board:** `js/core/board.js` (pure edit validation, reconstructed routes,
resource fingerprints, reservation leases), `js/ui/board.js` (SVG and local drafts),
`js/net/board-session.js` (host authority and companion snapshots), `js/core/link.js`
(additive board messages). Read [contracts → board](/developers/contracts#blocking-board-and-collaboration).
Tests: `tests/unit/board.test.js`, `tests/unit/link.test.js`, `tests/e2e/board.spec.js`.
Direct actor and furniture placement also uses `tests/e2e/board-drag.spec.js`.
Layout drags save once on release through reservations and host validation, pause
the shared clock and return to setup at zero. Preset furniture placements are
canonical `setPieces` records; original meshes, seats, landmarks, smart-prop
surfaces and navigation must follow the same position. Do not duplicate the meshes.
Do not store board routes twice or put previews/reservations in the scene. Remote
edits require the host's active Take, an owned reservation, an unchanged resource
fingerprint and previewed findings. Fingerprints must ignore object key order.

**Spatial source:** `js/core/spatial.js` derives geometry from the actual scene;
its asset dimensions are shared with `js/engine/setpieces.js`, `stage.js` and
screen meshes. Use `createNavigation(scene)` from `js/core/nav.js` in application
code. Do not import Scene 90 obstacles/locations into generic views. Geometry
changes must cover an empty stage, transformed library furniture, a preset switch
and a companion snapshot, comparing against actual Three.js mesh bounds
(`tests/unit/spatial.test.js`, `tests/e2e/board-scene.spec.js`).
