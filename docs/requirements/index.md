---
status: verified
verified: 2026-11-18
---

# Requirements index

Every PRD the project received, what became of it, and where to look. The PRD texts are archived unchanged under [archive](#archive); they describe intent, not implementation. The **status** column is what the code does today.

Legend: **Implemented** = merged and covered by tests · **Partial** = merged with documented gaps · **In progress** = being written.

| PRD | Feature | Approval | Status | Docs | Code | Tests | PR |
|---|---|---|---|---|---|---|---|
| v1 | Animation gallery, multi-actor cue sheet, AI Director | Approved | Implemented | [Architecture](/developers/architecture) | `js/ui/gallery.js`, `js/core/schedule.js`, `js/core/director.js` | `tests/e2e/gallery.spec.js`, `tests/e2e/reactions.spec.js`, `tests/e2e/director.spec.js` | [#1](https://github.com/panndabea/agentic-animation-playground/pull/1) |
| v1b | Multi-Camera Studio (up to 4 cameras, 2×2 monitors) | Approved | Implemented | [Cameras](/filmmakers/cameras) | `js/core/camera.js`, `js/engine/cameras.js`, `js/ui/studio.js` | `tests/e2e/cameras.spec.js`, `tests/unit/camera.test.js` | [#2](https://github.com/panndabea/agentic-animation-playground/pull/2) |
| v2 | Scene 90 (KREUZZUG): canonical model, crisis room, table slam, notes, mobile viewfinder | Approved | Implemented | [Scene 90 traceability](/scene90-requirements), [timeline](/developers/timeline) | `js/core/scene90.js`, `js/core/set90.js`, `js/engine/crisisroom.js` | `tests/unit/scene90.test.js`, `tests/e2e/scene90.spec.js` | [#3](https://github.com/panndabea/agentic-animation-playground/pull/3), [#4](https://github.com/panndabea/agentic-animation-playground/pull/4), [#5](https://github.com/panndabea/agentic-animation-playground/pull/5) |
| v3 | Voice Director: local Whisper + Web Speech, actor Q&A | Approved | Implemented | [Voice Director](/voice-director) | `js/voice/whisper.js`, `js/voice/native.js`, `js/core/actorqa.js` | `tests/e2e/voice.spec.js`, `tests/unit/voice.test.js` | [#6](https://github.com/panndabea/agentic-animation-playground/pull/6) |
| v4 | UX/UI, Script-to-Stage, projects, breakdown | Approved | Implemented | [Script to Stage](/script-to-stage) | `js/core/project.js`, `js/core/breakdown.js`, `js/core/assemble.js` | `tests/e2e/script-to-stage.spec.js`, `tests/unit/project.test.js` | [#7](https://github.com/panndabea/agentic-animation-playground/pull/7) |
| v5 | iPhone Virtual Viewfinder: WebRTC pairing, gyro + marker tracking | Approved | Partial (no real iPhone test in CI) | [Viewfinder](/viewfinder) | `js/core/link.js`, `js/net/peer.js`, `js/tracking/providers.js` | `tests/e2e/viewfinder-link.spec.js`, `tests/e2e/viewfinder-marker.spec.js` | [#8](https://github.com/panndabea/agentic-animation-playground/pull/8) |
| v6 | Professional Blocking & Actor Direction | Approved | Implemented | [Blocking](/blocking) | `js/core/blocking.js`, `js/ui/blocking.js`, `js/core/nav.js` | `tests/e2e/blocking.spec.js`, `tests/unit/blocking.test.js` | [#9](https://github.com/panndabea/agentic-animation-playground/pull/9) |
| v7 | Smart Props & Physical Business | Approved | Implemented | [Smart Props](/smart-props) | `js/core/props.js`, `js/core/schedule.js` | `tests/e2e/props.spec.js`, `tests/unit/props.test.js` | [#10](https://github.com/panndabea/agentic-animation-playground/pull/10) |
| v8 | Takes & Rehearsal Variations | Approved | Implemented | [Takes](/takes) | `js/core/takes.js`, `js/ui/takes.js` | `tests/e2e/takes.spec.js`, `tests/unit/takes.test.js` | [#11](https://github.com/panndabea/agentic-animation-playground/pull/11) |
| v9 | Scene Health & Production Readiness | Approved | Partial (occlusion unverified) | [Scene Health](/scene-health) | `js/core/checks.js`, `js/core/health.js`, `js/ui/health.js` | `tests/e2e/health.spec.js`, `tests/unit/checks.test.js` | [#12](https://github.com/panndabea/agentic-animation-playground/pull/12) |
| v10 | Shot Planning, Storyboards & Previs Export | Approved | Implemented | [Shot Planning](/shot-planning) | `js/core/shots.js`, `js/core/pdf.js`, `js/core/zip.js`, `js/ui/shots.js` | `tests/e2e/shots.spec.js`, `tests/unit/shots.test.js` | [#13](https://github.com/panndabea/agentic-animation-playground/pull/13) |
| v10.1 | Universal AI Provider Manager | Approved | Partial (OpenAI/OpenRouter simulated only) | [AI Providers](/ai-providers) | `js/core/ai.js`, `js/ui/aiproviders.js` | `tests/e2e/ai-providers.spec.js`, `tests/unit/ai.test.js` | [#14](https://github.com/panndabea/agentic-animation-playground/pull/14) |
| v10.2 | Actor Voices, dialogue playback, word sync | Approved | Partial (OpenAI Speech simulated; estimated word times) | [Actor Voices](/actor-voices) | `js/ui/dialogue.js`, `js/ui/generated-voice.js`, `js/voice/tts.js` | `tests/e2e/voices.spec.js`, `tests/e2e/voices-generated.spec.js` | [#15](https://github.com/panndabea/agentic-animation-playground/pull/15) |
| v10.3 | Motion Studio: webcam capture, retargeting, Motion Library | Approved | Partial (no real webcam test) | [Motion Studio](/motion-studio) | `js/mocap/motion.js`, `js/mocap/retarget.js`, `js/ui/motionstudio.js` | `tests/e2e/motion.spec.js`, `tests/unit/mocap.test.js` | [#16](https://github.com/panndabea/agentic-animation-playground/pull/16) |
| v10.4 | Agentic Previs Knowledge System (this site) | Approved | In progress | [Home](/) | `docs/.vitepress/config.mjs`, `scripts/check-docs.mjs` | `npm run docs:check`, `npm run docs:build` | — |

Requirement IDs and their tests: [traceability](/requirements/traceability).

## Conflicting and superseded requirements

| Topic | Earlier text | Active decision | Where |
|---|---|---|---|
| Phone connection | v2 asked to *investigate* a backend-free link "with manual pairing/signaling if needed". | v5: WebRTC DataChannels with QR/manual offer–answer. No WebSocket server, no signaling server, no relay. | [ADR 0007](/decisions/0007-webrtc-without-relay), [archive v5 §9](/requirements/archive/v05-iphone-viewfinder) |
| Local speech output | During v10.2 the user first chose *no* local TTS (download size), then approved local Piper voices. | Piper is implemented and was tested in the browser. | [Actor Voices](/actor-voices) |
| Action start range | v1 validation capped action starts at 120 s. | Scene 90 runs ≈214 s; the cap is now 600 s (`js/core/validate.js`). | v10.3 PR |
| Topbar placement of new tools | v10.3 asked for Motion Studio "from the Stage UI". | It lives in the Stage toolbar; the topbar was full. | [Motion Studio](/motion-studio) |

No archived PRD is withdrawn. Where a later PRD refines an earlier one (e.g. v6 blocking replaces v2's simpler walk rules), the later one is active.

## Archive

Historical PRDs, unchanged: [v1](/requirements/archive/v01-playground) · [v1b Multi-Camera](/requirements/archive/v01b-multi-camera-studio) · [v2](/requirements/archive/v02-scene-90) · [v3](/requirements/archive/v03-voice-director) · [v4](/requirements/archive/v04-script-to-stage) · [v5](/requirements/archive/v05-iphone-viewfinder) · [v6](/requirements/archive/v06-blocking) · [v7](/requirements/archive/v07-smart-props) · [v8](/requirements/archive/v08-takes) · [v9](/requirements/archive/v09-scene-health) · [v10](/requirements/archive/v10-shot-planning) · [v10.1](/requirements/archive/v10-1-ai-providers) · [v10.2](/requirements/archive/v10-2-actor-voices) · [v10.3](/requirements/archive/v10-3-motion-studio) · [v10.4](/requirements/archive/v10-4-knowledge-system)

The *Detailed Brief* and the architecture research PDF that informed v2 are not published here; they are private source documents.
