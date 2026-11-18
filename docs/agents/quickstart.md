---
status: verified
verified: 2026-11-18
---

# Agent quickstart

Read [`AGENTS.md`](https://github.com/panndabea/agentic-animation-playground/blob/main/AGENTS.md) first. This page answers the seven questions you need before changing code.

## 1. What does this repository contain?

A static browser app (Vanilla JS + Three.js, no build, no backend) for rehearsing screenplay scenes in 3D, plus its tests and this documentation. Overview: [Architecture](/developers/architecture).

## 2. Which subsystem does the task affect?

Find the task in [task routing](./task-routing). If it touches the scene schema, schedule or evaluation, treat it as a **core change**: smaller steps, more tests, and an explicit note in the PR.

## 3. Which documentation should I read first?

The context pack for the subsystem (left sidebar). Each pack is short and points to the authoritative sources.

## 4. Which files are relevant?

Listed per subsystem in the context packs. Confirm with `grep -rn "<name>" js/`; do not guess paths or exports.

## 5. Which tests must I run?

- Always: `npm test` and `npm run docs:check`.
- The Playwright spec(s) for the area (named in the context pack): `npx playwright test tests/e2e/<spec>.spec.js`.
- Core changes: `tests/e2e/scene90.spec.js` and `tests/e2e/reactions.spec.js` as well.
- Before opening a PR: the whole suite (`npm run test:e2e`) if your environment allows it (about 25 minutes).

## 6. Which invariants must not break?

The seven in `AGENTS.md`, with IDs and tests in [traceability](/requirements/traceability). The short version: one scene model, deterministic evaluation, no computed times in the scene, no LLM in evaluation, ownership only at semantic events, take isolation, no invented assets or silent screenplay edits.

## 7. How do I report the result?

A focused PR with: summary, changed modules, docs updated, tests run (with counts), known limitations, regression risks, screenshots for UI changes. Say plainly what was **not** tested (hardware, live providers). Use the [task template](./task-template) to restate the task before you start.
