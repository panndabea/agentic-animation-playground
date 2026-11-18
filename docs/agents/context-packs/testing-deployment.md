---
status: verified
verified: 2026-11-18
---

# Context pack: Testing & deployment

**Authoritative:** [Testing](/developers/testing), [Quickstart](/developers/quickstart).
**Code:** `playwright.config.js`, `tests/e2e/helpers.js`, `scripts/serve.mjs`, `scripts/check-docs.mjs`, [`.github/workflows/pages.yml`](https://github.com/panndabea/agentic-animation-playground/blob/main/.github/workflows/pages.yml).
**Rules:** CI must be green before merge; flaky timing tests are made robust, not skipped; docs check runs in CI; deploy only from `main`.
**Commands:** `npm test`, `npm run test:e2e`, `npm run docs:check`, `npm run docs:build`.
