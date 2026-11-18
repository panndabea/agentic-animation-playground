---
status: verified
verified: 2026-11-18
---

# ADR 0003 — Semantic markers with stable IDs

**Status:** Accepted (v2, extended v7 and v10.3) · **Modules:** `js/core/schedule.js`, `data/clip-markers.json`, `js/mocap/motion.js`

**Decision.** Actions are split into phases that can end in named markers (`impact`, `contact`, `secured`, `released` …). Reactions, dialogue, shots and prop ownership anchor to `actionId + event`, never to absolute seconds.

**Context.** Absolute times went stale whenever someone retimed an action.

**Alternatives.** Absolute times recalculated by hand; markers by index.

**Rationale.** A retime moves everything that depends on the moment, and the dependency stays readable ("freeze at Lackner's impact").

**Consequences.** Marker IDs must stay stable through trim, retime, save, export and takes. A missing marker is reported (Health, Shots); no other marker is substituted.
