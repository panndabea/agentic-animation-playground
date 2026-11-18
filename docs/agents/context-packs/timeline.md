---
status: verified
verified: 2026-11-18
---

# Context pack: Timeline & events

**Authoritative:** [Deterministic timeline](/developers/timeline), [ADR 0002](/decisions/0002-deterministic-timeline), [ADR 0003](/decisions/0003-semantic-markers).
**Code:** [`js/core/schedule.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/schedule.js) (`compileSchedule`, phases, rules), [`js/core/evaluate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js) (`evaluateSceneAt`), `data/clip-markers.json`.
**Rules:** schedule is the authority; no callbacks as authority; no computed times in the scene; missing markers are reported.
**Tests:** `tests/unit/schedule.test.js`, `tests/unit/scene90.test.js`, `tests/e2e/reactions.spec.js`, `tests/e2e/scene90.spec.js`.
