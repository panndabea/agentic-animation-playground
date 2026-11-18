---
status: verified
verified: 2026-11-18
---

# ADR 0008 — One AI service over provider adapters

**Status:** Accepted (v10.1) · **Modules:** `js/core/ai.js`, `js/ui/aiproviders.js`

**Decision.** Every AI feature calls one service (`aiService`), which picks the active provider profile (Nebius, OpenAI, OpenRouter, custom OpenAI-compatible HTTPS) and returns `{ text, usage, provenance }`. Prompts and validation stay in the features.

**Alternatives.** Each feature talks to Nebius directly (the v1–v10 state).

**Rationale.** Switching providers must not change scene behavior; keys need one place with one set of rules.

**Consequences.** No automatic fallback between providers. Keys are memory-only unless the user opts in, are only sent to their profile's base URL, and never appear in exports, logs or the iPhone link.
