---
status: verified
verified: 2026-11-18
---

# Context pack: Takes & shot planning

**Authoritative:** [Takes](/takes), [Shot Planning](/shot-planning), [ADR 0004](/decisions/0004-take-overlays).
**Code:** [`js/core/takes.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/takes.js) (`applyOverlay`, `diffScenes`, `mergeOps`), [`js/core/shots.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/shots.js) (`resolveShot`, `resolveBoundary`, `shotIssues`), [`js/core/pdf.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/pdf.js), [`js/core/zip.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/zip.js).
**Rules:** takes and shots live in the project (`project.takes`, `project.shots`); overlays minimal; stale overrides reported; event-anchored ranges follow events; nothing substituted for missing references.
**Tests:** `tests/unit/takes.test.js`, `tests/unit/shots.test.js`, `tests/e2e/takes.spec.js`, `tests/e2e/shots.spec.js`.
