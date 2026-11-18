---
status: verified
verified: 2026-11-18
---

# ADR 0001 — One canonical scene model

**Status:** Accepted (v2) · **Modules:** `js/core/scene.js`, `js/core/validate.js`, `js/core/schedule.js`

**Decision.** Script, Breakdown, Stage, Director, Blocking, Props, Takes, Health, Shots, Voices and Motion Studio all read and write one JSON scene. Everything else (schedule, evaluated state, Three.js objects) is derived.

**Context.** Early versions kept actor state in the UI and in the mixer. Natural-language direction, the timeline and the cameras disagreed about what was happening.

**Alternatives.** Per-feature models synchronized by events; Three.js scene graph as the model.

**Rationale.** One model makes every change visible everywhere, makes undo and takes simple (snapshots and diffs of one object) and lets the AI see the same thing the user sees.

**Consequences.** New features extend the scene schema in `validate.js` and must survive JSON round trips. A second model, even "temporary", is a review blocker.
