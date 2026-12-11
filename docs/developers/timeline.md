---
status: verified
verified: 2026-11-18
---

# Deterministic timeline

The most important technical reference. Code: [`js/core/schedule.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/schedule.js) (compiler) and [`js/core/evaluate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js) (evaluation). Decision record: [ADR 0002](/decisions/0002-deterministic-timeline).

## From authored actions to a schedule

`compileSchedule(scene, clipDuration, clipMarkers)` turns the canonical scene into a time-ordered list of **segments** (what each actor does from when to when) and **events** (named moments with absolute times). Steps, in order:

1. **Dialogue** gets times: the first line at `FIRST_LINE_S` (1.0 s), each next line after the previous one ends plus its `gap` (default `LINE_GAP_S` 0.4 s), or at an anchor (line 18 is anchored to the table-slam impact +80 ms).
2. **Actions** resolve their start from an anchor: `{ lineId, edge, offsetMs }`, `{ actionId, event, offsetMs }` or an absolute `start`.
3. Each action is split into **phases**. Procedural gestures have defaults (`DEFAULT_PHASES`): a table slam is *raise* 0.6 s → *strike* 0.16 s ending in marker `impact` (type contact) → *settle* 1.6 s. A reach is *reach* 0.9 s (`contact`) → *secure* 0.3 s (`secured`) → *lift*. An action may override phase durations.
4. Phase markers become **events** with stable IDs (`<actionId>@<marker>`; occurrence-specific IDs for repeats).
5. **Reaction rules** (`trigger → reaction`, optional `offsetMs`, target actor or group) become derived segments starting at the trigger event. Chains are allowed, cycles are detected (`isRuleInCycle`) and refused.
6. Walks are planned around obstacles (`js/core/nav.js`), in time order so actors never teleport.

The schedule is derived data. **Computed times are never written back into the scene.**

## Evaluating at any time

`evaluateSceneAt(schedule, scene, t)` returns placement, facing, posture, active clips with their local times, look-at targets and prop ownership for every actor, using only the schedule and the initial scene. It does not read the previous frame. That is why:

- **Seeking** needs no playback history: jumping to 41.2 s gives the same state as playing to 41.2 s.
- **Scrubbing backwards** works: no state is "undone", it is recomputed.
- **Every camera** sees the same state: the render loop evaluates once per frame, then renders each camera.

The Three.js mixer is driven by explicit clip times from this state (`action.time = …; mixer.update(0)`), never by accumulating `dt`.

## Why playback callbacks are not the authority

A callback like "when the clip passes 0.28, fire impact" misses the moment when a frame is skipped, fires twice when you scrub across it, and never fires when you seek past it. Semantic events are therefore computed by the compiler. UI effects (subtitle highlight, sounds) may react to them during playback, but they never decide state.

## Frozen poses

A `freeze` reaction holds the actor in the pose they had at the freeze start. Without `durationMs` the freeze is held until released; with one it lasts that long. The frozen pose is evaluated from the actor's own schedule at the freeze time, so it is identical however you got there.

## Retiming

- Retiming the **pre-contact** phase (e.g. a slower raise) moves the impact and everything anchored to it.
- Retiming the **post-contact** phase (settle) does not move the impact.
- Moving an action moves its events; reactions, dialogue and event-anchored shots follow.

## Takes

Before compiling, `effectiveScene` applies the active take's overlay to the base scene. Each take therefore has its own schedule and its own event times; Take A's schedule is untouched by Take B. Comparisons can align takes by event ("sync on impact") or by time.

## The Scene 90 table slam

Legacy equipment-rehearsal regression fixture (synthetic dialogue; historical IDs retained). Source data: [`js/core/scene90.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/scene90.js).

**1. Lackner's authored action**

```js
{ id: 'lackner_table_slam', actorId: 'lackner', type: 'gesture', gesture: 'tableSlam',
  semantic: 'table_slam', hand: 'r', anchor: { lineId: 'l17', edge: 'end', offsetMs: 900 } }
```

It starts 0.9 s after Rothier's line 17 ("Ready for the reach test…") ends.

**2. The impact marker.** Phases raise (0.6 s) → strike (0.16 s) put `impact` 0.76 s after the action starts. The event is published as `lackner.table_slam.impact` (actor + semantic + marker); rules reference it as `{ actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact' }`.

**3. Phone-reaching reactions.** Four officials reach for phones and radios, anchored to the end of line 17 with different offsets and reach durations: `fire_reach_phone` +0 ms (0.6 s), `police_reach_phone` +100 ms (0.7 s), `rothier_reach_radio` +250 ms (1.1 s), `redcross_reach_phone` +300 ms (1.7 s). The slower ones are still reaching when the palm lands.

**4. Interruption rules.** At impact: `freeze_technician` and `freeze_papers` freeze the technician (mid-cabling) and the coordinator (mid-sort); `room_looks_at_lackner` turns the officials' heads to Lackner for 9 s, 250 ms after impact. A group note can freeze "everyone still reaching" (only actors whose state is *reaching* at impact are affected).

**5. Frozen poses.** Each frozen actor holds the exact pose of the impact moment: hands in mid-air for those still reaching.

**6. Prop ownership.** An official whose reach passed `secured` before impact holds the phone; one frozen before `secured` does not, and the phone stays on the table. After line 18 (the measured stop instruction) ends, `police_phone_down` puts the police chief's phone back: ownership returns to the table at `released`.

**7. Retiming.** Delay the slam by 2 s (e.g. in Take B): the impact, all freezes, the look-at and line 18 move by 2 s. The reaches, anchored to line 17, do not move, so more officials have secured their phones before the freeze.

**8. Direct seeking.** Jump straight to impact +1 s from a fresh load: the same frozen poses and ownership as when playing through.

**9. Tests.**

| Test | File |
|---|---|
| "the impact freezes technician, paper sorter and reaching officials; non-reaching actors keep going" | `tests/unit/scene90.test.js` |
| "evaluateSceneAt is path-independent (forward, backward, fresh compile)" | `tests/unit/scene90.test.js` |
| "retiming before contact moves the impact; after contact it does not" | `tests/unit/scene90.test.js` |
| "prop ownership is reconstructed identically when seeking" | `tests/unit/scene90.test.js` |
| "E/F: retiming the slam 2 s later moves dependents; seeking back restores resting props" | `tests/unit/props.test.js` |
| "B: delaying the pre-impact phase in Take B shifts the impact and its reactions; Take A is unchanged" | `tests/unit/takes.test.js` |
| forward vs backward seek on bones and props (≤ 1e-3) | `tests/e2e/scene90.spec.js` |

## Invariants

| ID | Invariant |
|---|---|
| TIMELINE-DET-001 | Seeking reproduces the state of forward playback. |
| TIMELINE-DET-002 | Computed times are never written into the scene. |
| TIMELINE-REACT-001 | Derived reactions follow their source markers. |
| PROP-OWN-002 | A prop has exactly one valid owner (hand or surface) at every evaluated time. |
| — | Different cameras observe the same semantic state in a frame. |
| TAKE-ISO-001 | Changing one take does not alter another. |
| — | No LLM call happens during compile, evaluation, playback or seeking. |

IDs link to tests in [traceability](/requirements/traceability).
