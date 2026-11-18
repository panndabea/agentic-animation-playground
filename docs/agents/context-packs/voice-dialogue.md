---
status: verified
verified: 2026-11-18
---

# Context pack: Voice & dialogue

**Authoritative:** [Actor Voices](/actor-voices), [Voice Director](/voice-director), [ADR 0009](/decisions/0009-browser-vs-generated-voice).
**Code:** [`js/ui/dialogue.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/dialogue.js), [`js/ui/generated-voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/generated-voice.js), [`js/voice/tts.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/voice/tts.js), [`js/core/voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/voice.js), `js/voice/whisper.js`, `js/voice/native.js`.
**Rules:** word progress is a pure function of line offset; seeking never stacks audio sources; audio outdated when text or voice changes.
**Tests:** `tests/unit/voice.test.js`, `tests/e2e/voices.spec.js`, `tests/e2e/voices-generated.spec.js`, `tests/e2e/voice.spec.js`.
