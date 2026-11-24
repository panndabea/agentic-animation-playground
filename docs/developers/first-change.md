---
status: verified
verified: 2026-11-24
---

# Make your first safe change

A guided small change: make the default pause between dialogue lines longer, see everything that depends on it move, test it, and open a pull request. (Revert it afterwards; it is an exercise.)

## 1. Clone

```bash
git clone https://github.com/panndabea/agentic-animation-playground.git
cd agentic-animation-playground
git checkout -b my-first-change
```

## 2. Install dependencies

```bash
npm ci
npx playwright install chromium
```

## 3. Run the application

```bash
npm run serve
```

Open `http://localhost:8080/`, click **Load Scene 90** and note when Lackner's table slam happens (about 0.9 s after Rothier's line 17).

## 4. Locate the feature

Timing defaults live in the schedule compiler. Search for the constant:

```bash
grep -n "LINE_GAP_S" js/core/*.js
```

It is defined at the top of `js/core/schedule.js` and used between two dialogue lines unless a line sets its own `gap`.

## 5. Make the change

Change `export const LINE_GAP_S = 0.4;` to `0.8`. Do not touch anything else. The schedule is compiled from the scene, so everything anchored to dialogue (reaches, the slam, the freeze, event-anchored shots) moves with it.

## 6. Run the tests

```bash
npm test
npx playwright test tests/e2e/scene90.spec.js tests/e2e/reactions.spec.js
```

If a test fails because it asserted an old absolute time, that is the test doing its job. Decide whether the change is wrong or the test needs the new value, and say so in the PR.

## 7. Validate in the browser

Reload and load Scene 90 again. The slam is later now. Scrub across it forwards and backwards: frozen poses must look identical each time (that is the determinism rule, see [timeline](./timeline)).

## 8. Submit a pull request

```bash
git commit -am "Longer pause between dialogue lines"
git push -u origin my-first-change
```

Open a PR against `main`. The description needs: summary, changed modules, docs updated (or why none), tests run, known limitations, regression risks. CI always runs unit/docs verification and selects affected browser specs; add the `full-e2e` label when the complete browser suite is warranted. Read [Contributing](https://github.com/panndabea/agentic-animation-playground/blob/main/CONTRIBUTING.md) before your first real change.
