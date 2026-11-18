---
status: verified
verified: 2026-11-18
---

# ADR 0005 — Prop ownership changes only at semantic events

**Status:** Accepted (v7) · **Modules:** `js/core/props.js`, `js/core/schedule.js`, `js/core/evaluate.js`

**Decision.** The scene model decides who holds a prop, and only at semantic events: an actor owns a prop from the `secured` marker of a reach until `released` of a put-down. Three.js only renders the transform.

**Alternatives.** Attach on hand–prop proximity; let physics decide.

**Rationale.** Proximity flickers and depends on frame timing; semantic events are deterministic and seekable.

**Consequences.** Every prop has exactly one owner (an actor hand or a surface) at every time. Capabilities come from the registry in `props.js`; an action that needs an undeclared capability is rejected.
