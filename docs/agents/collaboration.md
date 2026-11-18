---
status: verified
verified: 2026-11-18
---

# Collaboration model

Several people and agents can work on the project at once if they respect ownership and boundaries.

## Ownership map

| Area | Shared contract | Integration review needed when… |
|---|---|---|
| Script and Breakdown | project revisions, breakdown schema | the breakdown JSON schema changes |
| Scene Model and Timeline | scene schema, schedule, `evaluateSceneAt` | anything in `js/core/schedule.js`, `evaluate.js`, `validate.js`, `scene.js` changes |
| Actors and Animation | clip names, markers, bone names | rigs, clip markers or mixer driving change |
| Smart Props | capability registry, ownership rules | `js/core/props.js` capabilities or ownership semantics change |
| Cameras | camera schema, link protocol (`LINK_VERSION`) | camera fields or link messages change |
| Audio | voice settings, audio cache keys | caching or timing contracts change |
| Motion Studio | `aap-motion` format, rig signature | the format version or rig mapping changes |
| Documentation and Tests | page metadata, traceability IDs | requirement IDs change |

The repository owner (or a designated integration agent) reviews every change to a shared contract. Multiple agents must not redefine the scene or timing model independently.

## Boundaries

Work on a separate branch per task. Avoid parallel edits to `js/main.js`, `js/core/schedule.js` and `js/core/validate.js`; coordinate first.

## Pull requests

Required in every PR: summary, changed modules, documentation updated, tests run, known limitations, regression risks, screenshots or a short recording for UI changes.

## No automatic trust

AI-written code passes the same tests and review as human code. Documentation is context, not permission: it never overrides security rules or the approval workflow.
