---
status: verified
verified: 2026-12-01
---

# Task routing

Find your task, read the listed pages, open the listed files.

| Working on… | Read | Main files | Tests |
|---|---|---|---|
| **Workspace / interface flow** | [Architecture](/developers/architecture), [workspace contracts](/developers/contracts#workspace-and-disclosure), [Scene 90 walkthrough](/filmmakers/scene-90-tutorial) | `index.html`, `css/workflow.css`, `js/ui/workflow.js`, `js/ui/workspace.js`, `js/ui/inspector.js`, `js/ui/studio.js` | `tests/e2e/workflow.spec.js`, `tests/e2e/scene90.spec.js`, `tests/e2e/cameras.spec.js`, `tests/e2e/script-to-stage.spec.js` |
| **Actor blocking** (walks, look-at, sit/stand) | [Scene model](/developers/scene-model), [Blocking](/blocking), [timeline invariants](/developers/timeline#invariants) | `js/core/blocking.js`, `js/core/nav.js`, `js/core/spatial.js`, `js/core/schedule.js`, `js/ui/blocking.js` | `tests/unit/blocking.test.js`, `tests/unit/spatial.test.js`, `tests/e2e/blocking.spec.js` |
| **Blocking Board / shared devices** | [Blocking](/blocking), [Board contracts](/developers/contracts#blocking-board-and-collaboration), [actors context pack](./context-packs/actors-blocking) | `js/core/board.js`, `js/core/spatial.js`, `js/ui/board.js`, `js/net/board-session.js`, `js/core/link.js`, `js/main.js` | `tests/unit/board.test.js`, `tests/unit/spatial.test.js`, `tests/unit/link.test.js`, `tests/e2e/board.spec.js`, `tests/e2e/board-scene.spec.js`, `tests/e2e/board-drag.spec.js`, `tests/e2e/viewfinder-link.spec.js` |
| **Smart props** (grabs, ownership, business) | [Smart Props](/smart-props), [ADR 0005](/decisions/0005-smart-prop-ownership) | `js/core/props.js`, `js/core/evaluate.js`, `js/engine/setpieces.js` | `tests/unit/props.test.js`, `tests/e2e/props.spec.js` |
| **Reactions and events** | [Timeline](/developers/timeline), [ADR 0003](/decisions/0003-semantic-markers) | `js/core/schedule.js`, `js/core/evaluate.js` | `tests/unit/schedule.test.js`, `tests/unit/scene90.test.js`, `tests/e2e/reactions.spec.js` |
| **Camera Studio** | [Architecture → cameras](/developers/architecture#camera-system), [contracts](/developers/contracts) | `js/core/camera.js`, `js/engine/cameras.js`, `js/ui/studio.js` | `tests/unit/camera.test.js`, `tests/e2e/cameras.spec.js` |
| **iPhone viewfinder** | [Viewfinder](/viewfinder), [ADR 0007](/decisions/0007-webrtc-without-relay) | `js/core/link.js`, `js/net/peer.js`, `js/tracking/providers.js`, `js/ui/viewfinder.js` | `tests/unit/link.test.js`, `tests/unit/tracking.test.js`, `tests/e2e/viewfinder-link.spec.js` |
| **AI providers** | [AI Providers](/ai-providers), [ADR 0008](/decisions/0008-ai-provider-abstraction), security rules in [rules](./rules) | `js/core/ai.js`, `js/ui/aiproviders.js` | `tests/unit/ai.test.js`, `tests/e2e/ai-providers.spec.js` |
| **AI Director / notes** | [Contracts → validation](/developers/contracts#validation-contract) | `js/core/director.js`, `js/core/validate.js`, `js/ui/director.js` | `tests/unit/validate.test.js`, `tests/e2e/director.spec.js` |
| **Voices and dialogue** | [Actor Voices](/actor-voices), [ADR 0009](/decisions/0009-browser-vs-generated-voice) | `js/ui/dialogue.js`, `js/ui/generated-voice.js`, `js/voice/tts.js`, `js/core/voice.js` | `tests/unit/voice.test.js`, `tests/e2e/voices.spec.js`, `tests/e2e/voices-generated.spec.js` |
| **Speech input** | [Voice Director](/voice-director) | `js/voice/whisper.js`, `js/voice/native.js`, `js/ui/voice.js` | `tests/e2e/voice.spec.js` |
| **Motion Studio** | [Motion Studio](/motion-studio), [ADR 0010](/decisions/0010-canonical-motion-format) | `js/mocap/*`, `js/ui/motionstudio.js` | `tests/unit/mocap.test.js`, `tests/unit/mocap-scene.test.js`, `tests/e2e/motion.spec.js` |
| **Takes** | [Takes](/takes), [ADR 0004](/decisions/0004-take-overlays) | `js/core/takes.js`, `js/ui/takes.js` | `tests/unit/takes.test.js`, `tests/e2e/takes.spec.js` |
| **Shots and exports** | [Shot Planning](/shot-planning) | `js/core/shots.js`, `js/core/pdf.js`, `js/core/zip.js`, `js/ui/shots.js` | `tests/unit/shots.test.js`, `tests/e2e/shots.spec.js` |
| **Scene Health** | [Scene Health](/scene-health), [contracts](/developers/contracts#validation-contract) | `js/core/checks.js`, `js/core/health.js`, `js/ui/health.js` | `tests/unit/checks.test.js`, `tests/e2e/health.spec.js` |
| **Script and breakdown** | [Script to Stage](/script-to-stage) | `js/core/screenplay.js`, `js/core/breakdown.js`, `js/core/assemble.js`, `js/core/project.js` | `tests/unit/screenplay.test.js`, `tests/unit/breakdown.test.js`, `tests/e2e/script-to-stage.spec.js` |
| **Documentation** | This section, [docs CI](/developers/testing#documentation-checks) | `docs/`, `scripts/check-docs.mjs` | `npm run docs:check`, `npm run docs:build` |
