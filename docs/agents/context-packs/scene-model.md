---
status: verified
verified: 2026-11-18
---

# Context pack: Scene model

**Authoritative:** [Canonical scene model](/developers/scene-model), [ADR 0001](/decisions/0001-canonical-scene-model).
**Code:** [`js/core/scene.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/scene.js) (format, demos, persistence), [`js/core/validate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/validate.js) (`validateScene`, `validateDirection`), [`js/core/project.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/project.js) (project, revisions).
**Rules:** one model; every field must survive `validateScene` and a JSON round trip; unknown references are errors, not guesses.
**Tests:** `tests/unit/validate.test.js`, `tests/unit/project.test.js`, `tests/e2e/persistence.spec.js`.
