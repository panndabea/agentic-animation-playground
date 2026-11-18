---
status: verified
verified: 2026-11-18
---

# Context pack: Smart props

**Authoritative:** [Smart Props](/smart-props), [ADR 0005](/decisions/0005-smart-prop-ownership).
**Code:** [`js/core/props.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/props.js) (`PROP_KINDS`, `capabilitiesOf`, `can`, grips), `propsAt` in [`js/core/evaluate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js).
**Rules:** ownership changes only at `secured`/`released`; one owner at every time; Three.js renders, never decides.
**Tests:** `tests/unit/props.test.js`, `tests/e2e/props.spec.js`.
