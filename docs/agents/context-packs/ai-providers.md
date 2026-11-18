---
status: verified
verified: 2026-11-18
---

# Context pack: AI providers

**Authoritative:** [AI Providers](/ai-providers), [ADR 0008](/decisions/0008-ai-provider-abstraction), [contracts → AI](/developers/contracts#ai-provider-contract).
**Code:** [`js/core/ai.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/ai.js) (`aiService`, `makeService`, `AIError`, `redact`, `validateBaseUrl`), [`js/ui/aiproviders.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/aiproviders.js).
**Rules:** keys memory-only by default; only sent to the profile's base URL; never in exports/logs/iPhone; no automatic provider fallback; invalid JSON never applied.
**Tests:** `tests/unit/ai.test.js`, `tests/e2e/ai-providers.spec.js`. OpenAI/OpenRouter: simulated only.
