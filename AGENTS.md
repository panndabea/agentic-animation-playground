# AGENTS.md

Start here if you are a coding agent. Read this page fully, then follow the links for your task.

## What this is

Agentic Previs (repo `agentic-animation-playground`) is a static, browser-only 3D previsualization tool: Vanilla JS + Three.js r187, no build step, no backend, deployed to GitHub Pages. A screenplay scene becomes one **canonical scene** (JSON) that is compiled into a **deterministic schedule** and evaluated at any time `t`. Making animation visible and explorable comes first; AI is an optional layer that proposes changes the user approves.

## Where things are

| Path | Contents |
|---|---|
| `js/core/` | Pure logic, no DOM: scene model, schedule compiler, evaluation, validation, takes, health checks, shots, AI service, camera maths |
| `js/engine/` | Three.js: actors and mixers, stage, crisis-room set, cameras |
| `js/ui/` | Drawers and panels (Director, Blocking, Takes, Health, Shots, Voices, Motion Studio, Viewfinder …) |
| `js/mocap/`, `js/voice/`, `js/tracking/`, `js/net/` | Motion capture, speech, iPhone tracking, WebRTC pairing |
| `js/main.js` | App object, edit/undo, render loop |
| `tests/unit/` | `node --test` suites for `js/core` and `js/mocap` |
| `tests/e2e/` | Playwright specs against the real app and assets |
| `docs/` | This documentation (VitePress). Agent docs: `docs/agents/` |

## Commands (verified)

```bash
npm ci                              # install dev dependencies
npx playwright install chromium     # once, for browser tests
npm run serve                       # app at http://localhost:8080/
npm test                            # unit tests (Node built-in runner)
npm run test:e2e                    # Playwright; starts its own server on :4173
npx playwright test tests/e2e/motion.spec.js   # one spec
npm run docs:check                  # doc metadata, links, file references
npm run docs:build                  # build the docs site
```

## Critical invariants

1. There is exactly one canonical scene model (`js/core/scene.js`, validated by `js/core/validate.js`). Do not add a second one.
2. The compiled schedule is the source of truth. `evaluateSceneAt(schedule, scene, t)` must give the same state whether `t` was reached by playing, seeking or scrubbing backwards. Never make playback callbacks the only authority for a semantic event.
3. Computed times are never written back into the scene.
4. No LLM calls during playback, seeking or evaluation. AI output is validated, previewed and applied only on user confirmation.
5. Prop ownership changes only at semantic events (e.g. `secured`), never from visual proximity.
6. A change in one Take never alters another Take; the base scene is Take A.
7. Do not silently modify screenplay text, and do not invent asset capabilities or clips.

## Security

API keys never go into commits, exports, logs, docs or the iPhone link. Keys are memory-only unless the user opts in. Webcam frames are not stored or uploaded. Use example keys and synthetic data in docs and tests.

## Workflow and Definition of Done

- Work on a branch, open a focused PR. Never push to `main`.
- Update the docs page for every public interface or schema you change (`docs/developers/contracts.md`, `docs/developers/scene-model.md`) and bump its `verified` date.
- Done means: unit tests green, relevant Playwright specs green, `npm run docs:check` green, behavior checked in the browser, limitations stated in the PR.

## Read next

- [Agent quickstart](docs/agents/quickstart.md) and [task routing](docs/agents/task-routing.md)
- [Coding rules](docs/agents/rules.md) and [task template](docs/agents/task-template.md)
- [Architecture](docs/developers/architecture.md), [scene model](docs/developers/scene-model.md), [timeline](docs/developers/timeline.md)
