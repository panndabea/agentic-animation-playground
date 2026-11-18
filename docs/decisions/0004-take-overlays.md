---
status: verified
verified: 2026-11-18
---

# ADR 0004 — Takes as overlays on a base scene

**Status:** Accepted (v8) · **Modules:** `js/core/takes.js`, `js/main.js`

**Decision.** Take A is the scene. Every other take stores only operations (overrides) against stable IDs. The evaluated scene of a take is `applyOverlay(base, take)`.

**Alternatives.** Full scene copies per take.

**Rationale.** Copies drift: a fix to the base would need to be repeated in every take. Overlays inherit base changes automatically and make differences listable.

**Consequences.** When the base changes a value a take also overrides, the override is reported as stale and applied only after the user decides. Undo history is per take.
