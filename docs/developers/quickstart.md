---
status: verified
verified: 2026-11-18
---

# Developer quickstart

You can run, test and change the app without help from the original author. Every command below was run against a fresh clone on 2026-11-18.

## Project overview

A static web app: `index.html` loads ES modules from `js/` and Three.js r187 from `vendor/` through an import map. There is **no build step for the app** and **no backend**. GitHub Pages serves the repository files as they are. Node is only needed for the dev server, tests and the docs.

## Repository organization

| Path | Contents |
|---|---|
| `index.html`, `css/app.css` | The single page and its styles |
| `js/main.js` | Creates the `app` object, edit/undo, take switching, render loop |
| `js/core/` | DOM-free logic: scene model, schedule, evaluation, validation, takes, checks, shots, AI service, camera maths, project storage |
| `js/engine/` | Three.js: actor views and mixers, stage, crisis room set, camera rendering |
| `js/ui/` | Drawers and panels, one file per feature |
| `js/mocap/`, `js/voice/`, `js/tracking/`, `js/net/` | Motion capture, speech in/out, iPhone tracking providers, WebRTC |
| `assets/`, `data/` | GLB models (Quaternius mannequins, set pieces), clip markers, synthetic mocap data |
| `vendor/` | Vendored Three.js, js-aruco2, jsQR, qrcode-generator |
| `tests/unit/`, `tests/e2e/` | Node unit tests; Playwright browser tests |
| `scripts/` | Dev server, asset build, docs checks, helpers |
| `docs/` | This site (VitePress) |

## Prerequisites

- Node.js 22 (the version CI uses in `.github/workflows/pages.yml`).
- For browser tests: Playwright's Chromium (`npx playwright install chromium`). On Linux CI also installs `poppler-utils` and `unzip` for the PDF/ZIP export tests.

## Install and run

```bash
git clone https://github.com/panndabea/agentic-animation-playground.git
cd agentic-animation-playground
npm ci
npm run serve        # http://localhost:8080/
```

Open `http://localhost:8080/` and click **Load Scene 90**. `?landing=0` skips the start screen. `PORT` and `BASE_PATH` change the port and sub-path of the dev server.

## Test

```bash
npm test                                   # all unit tests (node --test tests/unit/*.test.js)
node --test tests/unit/schedule.test.js    # one file
npm run test:e2e                           # all Playwright specs; starts its own server on :4173 under /agentic-animation-playground/
npx playwright test tests/e2e/scene90.spec.js
npm run check                              # unit + e2e
```

The e2e suite takes about 25 minutes with software WebGL. Run the specs for the area you touched while working, and the whole suite before you open a PR.

## Docs

```bash
npm run docs:dev      # live preview at http://localhost:5173/agentic-animation-playground/docs/
npm run docs:check    # page metadata, links, references to repository files
npm run docs:build    # static build into docs/.vitepress/dist
```

## Build and deployment

There is nothing to build for the app. On every push to `main`, `.github/workflows/pages.yml` runs unit tests, the docs check and build, and the Playwright suite. It then copies the app files plus the built docs into `_site/` and deploys to GitHub Pages at <https://panndabea.github.io/agentic-animation-playground/> (docs under `/docs/`). Pull requests run the same tests without deploying.

## Configuration

There are no environment variables for the app. AI providers are configured in the browser (top bar **AI**); keys are kept in memory unless the user chooses to remember them. Tests that use a real provider are opt-in:

| Variable | Used by |
|---|---|
| `NEBIUS_API_KEY` | `tests/e2e/director.spec.js` live round trip (skipped without it) |
| `E2E_BASE_URL` | Run Playwright against another server, e.g. the live Pages site |

## Common problems

See [Troubleshooting](./troubleshooting). The most frequent: port 8080 (or 4173 for tests) already in use (stop the other server), Playwright browsers not installed, and stale cached modules after an update (hard reload).
