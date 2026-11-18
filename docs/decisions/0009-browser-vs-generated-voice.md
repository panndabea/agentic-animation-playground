---
status: verified
verified: 2026-11-18
---

# ADR 0009 — Browser Voice and Generated Voice side by side

**Status:** Accepted (v10.2) · **Modules:** `js/ui/dialogue.js`, `js/ui/generated-voice.js`, `js/voice/tts.js`

**Decision.** Two modes. **Browser Voice** uses the device's speech synthesis, needs nothing and is approximate. **Generated Voice** renders audio per line (OpenAI Speech or local Piper), caches it in IndexedDB and plays it locked to the timeline.

**Alternatives.** Only browser speech (cannot seek precisely); only generated audio (needs a key or a large download).

**Rationale.** Rehearsal must work instantly; precise timing must be available when needed.

**Consequences.** Seeking restarts speech at the nearest word in Browser Voice and seeks the buffer in Generated Voice. Audio is outdated when text or voice changes. Word timings for generated audio are estimated.
