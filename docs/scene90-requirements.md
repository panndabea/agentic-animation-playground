---
status: verified
verified: 2026-11-18
---

# Scene 90 (KREUZZUG) — requirement traceability

> Historical acceptance record. The original screenplay sample has been removed.
> The public example is now [Macbeth](/filmmakers/macbeth). Regression tests retain
> their historical IDs with independently written equipment-rehearsal dialogue;
> original-text and public-loading requirements below are superseded.


Sources: PRD v2 addendum "Scene 90", *Agentic Previs Detailed Brief* (M. Weigert,
v002) and *UX- und Systemarchitektur für eine agentische Film-Previsualisierung*.
Status: ✅ done and verified · ◐ partial (see note) · ✗ not done.

Tests: `tests/unit/scene90.test.js` (unit, Node) and `tests/e2e/scene90.spec.js`
(Playwright, real Quaternius assets, SwiftShader WebGL).

## Scene, cast, set

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| S1 | Scene 90 is the acceptance scene, not a generic demo; loadable from the UI | ✅ | `Load Scene 90` button and demo `90`; `js/core/scene90.js` |
| S2 | Cast: Lackner, Kleinkirchner, the technician and the seven officials at the table (Falk, Bierpriegl, Rothier, police, fire, Red Cross, second disaster coordinator) — 10 actors | ✅ | `scene90.js`; `MAX_ACTORS` raised to 12; e2e `loadScene90` |
| S3 | Dialogue verbatim from the screenplay, shown as subtitles | ✅ | `scene90.js` lines `l01…l20`; `#subtitles`; e2e checks the "STOP!" line at impact |
| S4 | Eibsee crisis room: double-height lounge, table + 10 chairs, glass front, lake/mountains, stairs at the rock wall, gallery, screen, entrance | ✅ | `js/core/set90.js`, `js/engine/crisisroom.js` |
| S5 | Named locations and obstacle-aware walking (table and each chair block walks; actors get in and out of chairs sideways) | ✅ | `LOCATIONS`, `chairSeat` in `set90.js`; grid A* paths; unit tests |
| S6 | Business: technician cabling, paper sorting, officials with phones/radios, Falk with laser pointer and laptop | ✅ | actions in `scene90.js` |

## Canonical scene model (architecture PDF)

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| M1 | One canonical scene model for timeline and natural language | ✅ | `scene` JSON → `compileSchedule` → `evaluateSceneAt` |
| M2 | Semantic moments on actions, not global timestamps; phases approach → contact → settle | ✅ | `schedule.js` phases/markers; anchors `{lineId}` / `{actionId,event}` |
| M3 | Pre-contact retime moves contact; post-contact retime keeps it | ✅ | unit: "retiming before/after contact" |
| M4 | Derived reactions marked `derived`, drawn hatched without trim handles | ✅ | timeline legend "reaction (derived)" |
| M5 | Stable event ids and per-occurrence ids | ✅ | unit: "stable event ids" (`segmentId@event`) |
| M6 | `evaluateSceneAt(schedule, scene, t)` deterministic and path-independent | ✅ | unit: path independence; e2e: forward vs backward seek, ≤1e-3 on bones and props |
| M7 | No LLM calls during playback/scrubbing/rendering | ✅ | only `Ask Director` calls Nebius |
| M8 | Stale proposals (old scene revision) rejected | ✅ | `baseRevision` in `validate.js`; unit + browser probe; UI offers "Re-validate on current scene" |
| M9 | Conflicts, cycles, invalid markers, ownership conflicts visible | ✅ | `schedule.warnings`, validator errors; unit tests for invalid anchors/groups |
| M10 | Structured changes with provenance | ✅ | `source`/`noteId` on actions, rules, constraints; badges in the inspector |

## Table slam and freeze (mandatory)

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| T1 | Rothier's warning, then officials visibly reach for phones/radios | ✅ | `l17`, `*_reach_*` gestures |
| T2 | Lackner slams the table; palm reaches the real tabletop | ✅ | `tableSlam` gesture + arm IK; e2e: palm y 0.75–0.82 m inside table bounds at impact |
| T3 | Event named exactly `lackner.table_slam.impact`, emitted once at contact | ✅ | unit + e2e |
| T4 | Freeze: official reaching for a phone, hand over a radio, technician cabling, paper sorter | ✅ | rules `freeze_technician`, `freeze_papers`, `room_stops_reaching` (`onlyIf: reaching`) |
| T5 | Interrupted animations keep their actual skeleton pose, no blend back to idle | ✅ | e2e: bone quaternions identical 0.5 s and 2.5 s after impact, and different from the bind pose |
| T6 | Held props keep attachment/orientation during the freeze | ✅ | e2e: phone/radio world transforms unchanged |
| T7 | Lackner continues; only explicitly directed actors change afterwards | ✅ | `police_phone_down`, `fire_phone_down` are the only post-freeze releases |
| T8 | No `table_slam` clip exists in the free library | ◐ | composed from an existing clip, the semantic marker and procedural arm/hand IK (documented limitation) |

## Smart props

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| P1 | Phones, radios, laser pointer, paper stacks, cables, laptop, presentation screen | ✅ | `scene90.js` props; `PropsView` |
| P2 | reach, pick up, hold, put down, point, stop interacting | ✅ | gestures `reach`, `pickUp`, `putDown`, `point`; `release` |
| P3 | Stable, deterministic ownership; seeking rebuilds the same attachments | ✅ | unit: prop ownership; e2e: forward/backward seek compares prop transforms |

## Persistent director notes

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| N1 | Natural language → validated structured change (Nebius) | ✅ | `js/core/director.js` prompt with semantic events and revision |
| N2 | Works without Nebius via manual JSON | ✅ | AI Director → Manual JSON; browser probe |
| N3 | Address one actor, a group or everyone; actor state or script/semantic event | ✅ | `targetActorId`, `targetActorIds`, `targetGroup`, triggers `lineId`/`state`/`actionId+event` |
| N4 | List, edit, enable/disable, delete; original text kept as provenance | ✅ | Inspector → Director notes; browser probe |
| N5 | Survive replay and browser reload | ✅ | autosave + unit export/import; browser probe after reload |
| N6 | The four example notes from the brief | ✅ | `note_falk_screen`, `note_tech_path`, `note_all_freeze`, `note_rothier_hesitate` |

## Cameras

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| C1 | 90A Master Wide, 90B Lackner Close-up, 90C Falk Medium, 90D Phone-Reaction Coverage | ✅ | `scene90.js` `shot(...)` |
| C2 | Setup id, name, position, orientation, focal length, sensor, in/out point, note | ✅ | camera inspector; e2e checks metadata |
| C3 | In/out cues resolved against dialogue; monitors show IN/out | ✅ | `cueTime`, `cameraLive`; e2e at impact: 90A/B/D IN, 90C out |
| C4 | One scene evaluation per frame for all monitors (events fire once) | ✅ | `tests/e2e/cameras.spec.js` |
| C5 | 18/24/35/50/85 mm, from Stage view, transform gizmo, frustum, PiP, PNG capture | ✅ | Camera Studio ([PR #2](https://github.com/panndabea/agentic-animation-playground/pull/2)) |
| C6 | Automatic camera cutting from in/out points | ◐ | cues are shown per monitor; no edit/cut playback track |

## Mobile virtual viewfinder

| # | Requirement | Status | Where / evidence |
|---|---|---|---|
| V1 | Open it; shows the live 3D scene | ✅ | `Viewfinder` button or `?viewfinder`; `js/ui/viewfinder.js` |
| V2 | Orientation sensors with permission request (iOS) | ◐ | `DeviceOrientationEvent.requestPermission()` on tap; verified with synthetic events in Chromium, **not yet on a real phone** |
| V3 | Adjust position | ✅ | hold-to-move pad (forward/back/left/right/up/down) |
| V4 | Choose focal length | ✅ | 18/24/35/50/85 mm chips; 3:2 full-frame guide |
| V5 | Save the setup; it appears in Camera Studio | ✅ | e2e: saved as `VF1`, shown on monitor 4 |
| V6 | Drag fallback without sensors | ✅ | e2e drag changes yaw |
| V7 | iOS 15 without native import maps | ◐ | `es-module-shims` 1.10.0 vendored as polyfill; not tested on iOS 15 |
| V8 | Cross-device live sync (WebRTC data channel, manual pairing) | ✗ | see below |

**V8 limitation.** A static GitHub Pages site has no signalling server. WebRTC
with manual pairing would need two copy/paste SDP blobs per connection
(offer → answer) and still fails on many mobile networks without a TURN
server, which a static site cannot provide. That is not reliable enough to
ship, so it is not implemented. Instead the phone can save the setup locally,
or **Copy JSON** produces a validated `cameras: [{op: "add", …}]` direction that
is pasted into AI Director → Manual JSON on the desktop.

## Global

| # | Requirement | Status | Note |
|---|---|---|---|
| G1 | ≥100 real animation clips | ✗ | 84 with the free CC0 UAL1+UAL2 Standard packs |
| G2 | Nebius optional; key never committed, logged, exported, in URLs or scene JSON | ✅ | `sessionStorage` (opt-in `localStorage`); export strips `apiKey` |
| G3 | No execution of LLM-generated code | ✅ | only whitelisted, validated JSON fields are applied |
