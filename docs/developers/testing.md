---
status: verified
verified: 2026-12-01
---

# Testing

## Suites

| Kind | Where | Run | Notes |
|---|---|---|---|
| Unit | `tests/unit/*.test.js` | `npm test` | Node's built-in runner; pure `js/core` and `js/mocap` logic; loads real GLBs for rig tests |
| Browser (e2e) | `tests/e2e/*.spec.js` | `npm run test:e2e` | Playwright + Chromium with software WebGL; real assets; ~25 min |
| Scene 90 regression | `tests/unit/scene90.test.js`, `tests/e2e/scene90.spec.js` | as above | the acceptance scene |
| Speech modes | `tests/e2e/voice.spec.js`, `voices.spec.js`, `voices-generated.spec.js` | as above | mocked recognition / simulated OpenAI; Piper tested once manually |
| Provider compatibility | `tests/e2e/ai-providers.spec.js`, `tests/e2e/director.spec.js` | as above | live Nebius only with `NEBIUS_API_KEY` |
| Export verification | `tests/unit/shots.test.js` | `npm test` | opens generated PDFs with `pdfinfo`/`pdftotext` and ZIPs with `unzip -t` |
| Docs | `scripts/check-docs.mjs`, VitePress build | `npm run docs:check`, `npm run docs:build` | see below |
| iPhone hardware | — | manual | follow the viewfinder guide on a real iPhone |
| Webcam Motion Studio | — | manual | e2e uses `?mocapSource=synthetic` |
| Performance | `tests/e2e/cameras.spec.js` ("one evaluation per frame…") | as above | counts evaluations/renders, no FPS benchmark |

Useful e2e helpers live in `tests/e2e/helpers.js`. Against the live site: `E2E_BASE_URL=https://panndabea.github.io/agentic-animation-playground/ npx playwright test tests/e2e/takes.spec.js`.

## CI browser-test policy

Pull requests always run unit tests, documentation checks and the documentation build. [`scripts/plan-e2e.mjs`](https://github.com/panndabea/agentic-animation-playground/blob/main/scripts/plan-e2e.mjs) then selects browser coverage from the changed files:

- documentation, unit-test and workflow-only changes do not start Chromium;
- known feature modules run their mapped Playwright specs;
- shared core, assets, Playwright configuration and any unmapped runtime file fall back to the complete suite;
- the `full-e2e` pull-request label forces the complete suite.

For an explicitly requested live/manual browser test, a maintainer can add the
`manual-browser-test` PR label. This skips automatic Playwright coverage only;
the required PR job still runs unit tests, documentation checks and the docs build.
Record completed local checks and remaining manual coverage in the PR.
`full-e2e` takes precedence if both labels are present. Branch protection and the
normal `main` deployment remain enabled.

The full suite is also available through **Actions → Test and deploy to GitHub Pages → Run workflow**. A push to `main` repeats unit and documentation verification, builds the site and deploys it, but does not repeat the full browser suite already selected for the pull request. This avoids paying for the same approximately 25-minute software-WebGL run both before and after a merge. Direct pushes to `main` should remain disabled in repository branch protection.

## Test-to-requirement mapping

Critical requirements have IDs; [traceability](/requirements/traceability) maps each to its tests.

## Critical acceptance scenario: the table slam

1. **Load:** `?landing=0` and click **Load Scene 90** (e2e: `#btn-scene90`).
2. **Actors:** at `lackner.table_slam.impact` the technician and coordinator freeze, reaching officials freeze mid-reach, officials look at Lackner.
3. **Props:** an official owns a phone only after its `secured` marker; phones of officials frozen earlier stay on the table.
4. **Markers:** reactions anchor to `{ actionId: 'lackner_table_slam', event: 'impact' }`; reaches to line `l17`.
5. **Retime:** move the slam +2 s (scene or Take B): impact, freezes, look-at and line 18 move; reaches do not.
6. **Scrubbing:** forward play, direct seek and backward scrub give the same bones and props within 1e-3.
7. **Cameras:** all monitors show the same state in a frame.

Full walk-through: [timeline → table slam](./timeline#the-scene-90-table-slam).

## Documentation checks

`npm run docs:check` fails on: missing front matter (`status`, `verified`), unknown status values, broken internal links, links to repository files that do not exist, backticked repository paths that do not exist, and strings that look like credentials. `npm run docs:build` fails on dead links and invalid Markdown/Vue. Both run in CI. A green build does not prove the text is current; the `verified` date records the last manual check.

## Known test gaps

- No real iPhone, no real webcam, no live OpenAI/OpenRouter/OpenAI Speech in automation.
- TIMELINE-DET-002 (no computed times in the scene) has no dedicated test.
- Safari itself is not covered. The viewfinder pairing test forces the vendored
  import-map shim on the simulated phone, and `tests/unit/vendor-compat.test.js`
  guards against the known Safari 15 class-static-block syntax blocker and
  checks the lowered Three.js type flags. Neither is an iOS hardware test.
- `tests/e2e/viewfinder-phone.spec.js` checks manifest/icon paths under the Pages
  subdirectory, small portrait/landscape layouts, in-app pairing and real QR
  decoding from a synthetic camera stream, including camera release. It does
  not install an iOS Home Screen app or verify real device permissions.
- Generated-voice timing assertions are loose on CI (software rendering is slow).
- The cost-optimized `main` deployment relies on pull requests and branch protection; a direct push receives unit/docs verification but no automatic Playwright run.
