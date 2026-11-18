---
status: verified
verified: 2026-11-18
---

# ADR 0002 — Deterministic timeline evaluation

**Status:** Accepted (v2) · **Modules:** `js/core/schedule.js`, `js/core/evaluate.js`, `js/engine/actor.js`

**Decision.** The scene is compiled into a time-ordered schedule. `evaluateSceneAt(schedule, scene, t)` derives the full state at `t` from the schedule and initial conditions only. The render loop evaluates once per frame; every camera renders that state.

**Context.** Callback-driven playback ("when the clip reaches 0.28, fire impact") broke on seeking, backward scrubbing and frame drops.

**Alternatives.** Event callbacks from `AnimationMixer`; recording state while playing and replaying it.

**Rationale.** Path independence makes seeking, takes comparison, storyboard capture and tests trivial and exact.

**Consequences.** Mixers are driven by explicit times (`action.time = …; mixer.update(0)`), not by `update(dt)`. Callbacks may decorate playback but never decide semantic state. Computed times are never written into the scene.
