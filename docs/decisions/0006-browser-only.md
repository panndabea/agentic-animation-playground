---
status: verified
verified: 2026-11-18
---

# ADR 0006 — Browser-only deployment, no backend

**Status:** Accepted (v1) · **Modules:** whole repo; `.github/workflows/pages.yml`

**Decision.** The app is static files on GitHub Pages: Vanilla JS modules, vendored libraries, no build step for the app, no server, no database.

**Alternatives.** Node backend for AI proxying, storage and pairing.

**Rationale.** Zero hosting cost and zero operations; projects stay on the user's machine.

**Consequences.** Persistence uses `localStorage` (scenes, projects) and IndexedDB (audio, storyboard frames, motions). AI providers must allow browser CORS; keys live in the browser. Heavy models (Whisper, Piper, MediaPipe) load on demand from CDNs and are cached by the browser.
