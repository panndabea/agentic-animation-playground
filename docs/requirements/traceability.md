---
status: verified
verified: 2026-11-18
---

# Requirement traceability

Stable IDs for the requirements that must never regress. Each row names the code that implements it and the tests that prove it. Test names are quoted exactly so you can run one with `node --test --test-name-pattern "<name>" tests/unit/<file>`.

## Timeline and determinism

| ID | Requirement | Code | Tests |
|---|---|---|---|
| TIMELINE-DET-001 | Direct seeking reproduces the same semantic state as forward playback. | `js/core/evaluate.js` (`evaluateSceneAt`) | `tests/unit/schedule.test.js` "seeking reconstructs the same state as forward playback"; `tests/unit/scene90.test.js` "evaluateSceneAt is path-independent (forward, backward, fresh compile)"; `tests/unit/checks.test.js` "G: deterministic evaluation forward / direct / backward" |
| TIMELINE-DET-002 | Computed times are never written back into the scene. | `js/core/schedule.js` (`compileSchedule`) | No dedicated test yet (gap). Enforced by code review; see the header comment in `js/core/schedule.js`. |
| TIMELINE-REACT-001 | Derived reactions follow their source marker when it is moved or retimed. | `js/core/schedule.js` | `tests/unit/schedule.test.js` "moving or retiming the source action moves dependent reactions"; `tests/unit/props.test.js` "E/F: retiming the slam 2 s later moves dependents; seeking back restores resting props" |
| TIMELINE-REACT-002 | One marker can drive several different reactions. | `js/core/schedule.js` | `tests/unit/schedule.test.js` "one marker triggers two different reactions" |
| TIMELINE-REACT-003 | Reaction cycles are detected, not executed. | `js/core/schedule.js` (`isRuleInCycle`) | `tests/unit/schedule.test.js` "chained reactions and cycle detection" |
| TIMELINE-PHASE-001 | Retiming before contact moves the impact; retiming after contact does not. | `js/core/schedule.js` (`phasesOf`) | `tests/unit/scene90.test.js` "retiming before contact moves the impact; after contact it does not" |
| TIMELINE-FREEZE-001 | A freeze holds the pose the actor had when the freeze started. | `js/core/schedule.js`, `js/engine/actor.js` | `tests/unit/schedule.test.js` "freeze holds the pose the actor had when the freeze started"; `tests/unit/scene90.test.js` "the impact freezes technician, paper sorter and reaching officials; non-reaching actors keep going" |

## Props

| ID | Requirement | Code | Tests |
|---|---|---|---|
| PROP-OWN-001 | Ownership changes at the `secured` marker, not at contact or proximity. | `js/core/props.js`, `js/core/evaluate.js` (`propsAt`) | `tests/unit/props.test.js` "A: Falk owns the laser pointer from its secured marker, not at contact" |
| PROP-OWN-002 | A prop has valid ownership at every evaluated time, also after seeking. | `js/core/evaluate.js` | `tests/unit/scene90.test.js` "prop ownership is reconstructed identically when seeking" |
| PROP-CHK-001 | A pickup without contact/secured markers is an error; no time is guessed. | `js/core/checks.js` | `tests/unit/checks.test.js` "D: a pickup without contact / secured markers is an error and no time is guessed" |

## Takes

| ID | Requirement | Code | Tests |
|---|---|---|---|
| TAKE-ISO-001 | Changing one take never changes another; the base is Take A. | `js/core/takes.js` (`applyOverlay`) | `tests/unit/takes.test.js` "A: a new take starts identical to its parent and leaves it untouched"; "B: delaying the pre-impact phase in Take B shifts the impact and its reactions; Take A is unchanged" |
| TAKE-ISO-002 | Evaluating two takes at the same time does not contaminate either. | `js/core/takes.js` | `tests/unit/takes.test.js` "F: timecode sync — evaluating A then B at the same time does not contaminate either state" |
| TAKE-OVL-001 | Overlays stay minimal; editing back to the base removes the override. | `js/core/takes.js` (`mergeOps`) | `tests/unit/takes.test.js` "merge keeps the overlay minimal: editing back to the base value removes the override" |

## AI and security

| ID | Requirement | Code | Tests |
|---|---|---|---|
| AI-SEC-001 | Keys are memory-only by default and never part of a profile or export. | `js/core/ai.js` | `tests/unit/ai.test.js` "keys are memory-only by default; profiles never contain them" |
| AI-SEC-002 | A key is only sent to its own profile's base URL. | `js/core/ai.js` | `tests/unit/ai.test.js` "a key is never sent outside its profile base URL; changing the URL forgets the key" |
| AI-VAL-001 | AI proposals are validated; stale or unknown references are rejected without applying anything. | `js/core/validate.js` (`validateDirection`) | `tests/unit/scene90.test.js` "stale proposals and unknown anchors/groups are rejected without applying anything"; `tests/e2e/director.spec.js` |

## Shots, health, motion

| ID | Requirement | Code | Tests |
|---|---|---|---|
| SHOT-ANCH-001 | Event-anchored shot boundaries follow the event; absolute ones stay. | `js/core/shots.js` (`resolveBoundary`) | `tests/unit/shots.test.js` "D: retiming the impact moves event-anchored boundaries, absolute ones stay; frames become outdated" |
| SHOT-MISS-001 | Missing anchors, cameras and takes are reported, never replaced. | `js/core/shots.js` (`shotIssues`) | `tests/unit/shots.test.js` "missing anchors, cameras and takes are reported without inventing replacements" |
| HEALTH-STALE-001 | A health report goes stale after any edit. | `js/core/health.js` | `tests/unit/checks.test.js` "K: the scene hash changes after an edit, so an earlier report is stale" |
| MOCAP-RAW-001 | Raw capture is preserved; trim and smoothing are non-destructive; marker IDs survive. | `js/mocap/motion.js` | `tests/unit/mocap.test.js` "C/D/M: raw capture preserved, trim/smoothing non-destructive, markers survive trim and JSON round trip, gaps flagged" |
| MOCAP-SCENE-001 | A recorded motion plays like any clip and freezes at the table slam. | `js/mocap/library.js`, `js/core/schedule.js` | `tests/unit/mocap-scene.test.js` "K/G: a Director note resolves to the recorded motion and freezes Rothier at the table-slam impact" |
| VOICE-SEEK-001 | Word progress is a pure function of the line offset, forwards and backwards. | `js/core/voice.js` | `tests/unit/voice.test.js` "progress forwards and backwards is a pure function of the offset" |

## Manual tests (no automation)

| ID | Requirement | How to test |
|---|---|---|
| VF-HW-001 | The iPhone viewfinder pairs and drops cameras on a real iPhone. | Follow [Cameras and the iPhone viewfinder](/filmmakers/cameras#use-the-iphone-viewfinder) with an iPhone on the same network. |
| MOCAP-HW-001 | Motion Studio tracks a real person through a webcam. | Follow [Record your own motion](/filmmakers/takes-voices-motion#record-your-own-motion). |
