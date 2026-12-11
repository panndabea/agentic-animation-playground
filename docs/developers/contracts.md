---
status: verified
verified: 2026-12-12
---

# Module contracts

The interfaces other code relies on. Names are the real exports; signatures are checked against the source.

## Macbeth source → stage → staging

`macbethScene()` (`js/core/macbeth.js`) returns a fresh canonical scene with all
56 source speech blocks, exact `sourceStart`/`sourceEnd`, nine representative
mannequins, furniture and one overview camera. It authors no blocking actions.
`stageMacbeth(base)` returns a copy with explicitly attributed blocking, scheduled
visibility and four cameras; it leaves the source, dialogue and base unchanged.
The hand-written `MACBETH_BREAKDOWN_RAW` retains quoted evidence and unresolved
group counts; it is not AI output. No API key or network request is needed.

`app.openMacbeth()` starts a new project with the immutable original and an empty
stage. `app.buildMacbeth()` builds Take A after the user's button click;
`app.stageMacbeth()` creates and activates Take B after the next explicit click.
Its cameras stay Take-local even when the editor's normal camera scope is shared.
The original text guard prevents applying these prepared operations to an edited
revision. Existing projects are preserved. `#start-macbeth` and `#btn-macbeth`
replace the previous screenplay's public entry points. Legacy regression fixture
IDs remain internal and use independently written equipment-rehearsal dialogue.

`parseScreenplay(text)` also accepts historical play syntax (`SCENE IV.`, `NAME.`
and indented directions). It preserves source offsets and continued speaker
identity across a direction, without converting that direction into dialogue.
`evaluateSceneAt` includes `actors[id].visible` when authored or scheduled;
`visibility` source actions persist from their start without taking over the body.

Evidence: `tests/unit/macbeth.test.js`, `tests/e2e/macbeth.spec.js`.

## Reusable banquet hall and candles

`banquetHallPreset()` (`js/core/banquet-hall.js`) returns fresh ordinary
`setPieces` and `props`; it owns no live state. `HALL_PARTS` is the shared source
for architectural meshes and navigation solids. `builtInLocations` derives hall
marks from the canonical shell transform. `flameIntensity(id, t)` is a bounded,
deterministic visual variation, with no wall-clock or random input.

The `banquet_hall` piece and both candle types are available in the asset library.
The candle inspector edits initial `lit`, placement and height. Lighting cues at
the playhead are passed through normal direction validation and preview before
Apply. The new `propState` source action supports a candle `propId` and boolean
`lit`; evaluated state drives flames and PointLights together. Body freezes do
not suppress these lighting cues. No ignition or pick-up animation is claimed.

Macbeth Take A contains the shell, six fixtures (twelve flames), furniture and
original dialogue. Take B adds a separately labelled Director Note that
extinguishes `banquo_candle` at the first ghost appearance. Disabling that note
restores normal candle state. Existing source revisions are untouched. Older
saved Macbeth scenes without the shell retain coordinate-based staging support.

`Stage.setEnvironment('banquet_hall')` applies moonlit ambient/directional
lighting and a dark background; other environments restore their usual settings.
The candle geometry and lighting live in `js/engine/candles.js`; the hall renderer
is `js/engine/banquet-hall.js`. All meshes are procedural original work.

Evidence: `tests/unit/banquet-hall.test.js`, `tests/e2e/banquet-hall.spec.js`.

## Workspace and disclosure

The start screen also offers **Demo B · Group Reaction öffnen** (`#start-group`).
It loads the existing `demoScene('group')` as a new example project, closes the
landing and opens the stage workspace with keyboard focus on its tab.

`initWorkflow(app)` in `js/ui/workflow.js` returns the desktop UI controller
`{ setStep, library, preview, step }`, or null for phone/companion entry.
`setStep('scene' | 'stage' | 'direct' | 'camera')` selects the preparation
overview, stage setup, directing workspace or camera workspace. It does not
replace, assemble or edit the canonical scene. Preparation pauses playback;
the other transitions retain the shared clock. `library(on, pane)` reveals the
existing Scene/Library/Animations panel. `preview(start, end)` bounds a playback
preview; evaluated poses, reactions and ownership still come from the schedule.

The moment strip derives existing Scene 90 event/action IDs and dialogue starts
from the current compiled schedule, falling back to generic dialogue/action
moments for other scenes. It rebuilds after scene/Take changes. The offset editor
changes an authored anchor through `app.edit`; computed event times are never
written into scene data. Missing source events produce no fabricated moments.

`initWorkspace(app)` additionally exposes `closeDrawers()` and emits `drawer`
with the current drawer name or null. `workspace` events carry the selected
workflow step. Native details elements disclose project tools, actor properties,
camera management and advanced fields; `replaceKeepFocus` retains their open
state across form re-renders. Main workspace tabs support arrow keys, Home and End.

Camera Studio defaults to one selected-camera monitor plus four thumbnails.
The selected camera can therefore have two view rectangles in `studio.views()`;
each actor is still evaluated only once per frame. **Vier Kameras** restores
the four-monitor wall. **Einzelbild** restores the focused layout. The UI can
show five rectangles backed by at most four monitored camera setups.
No new scene schema, export fields or persistent UI model are introduced.

Browser coverage: `tests/e2e/workflow.spec.js`, `tests/e2e/scene90.spec.js`,
`tests/e2e/cameras.spec.js` and `tests/e2e/script-to-stage.spec.js`.

## Desktop camera operation

`navigateCamera(camera, input, dt, options)` and `lookCamera(camera, dx, dy, fine)`
in `js/core/camera-navigation.js` are pure authoring helpers. Navigation returns
`{ position, rotation, focalLengthMm }`; mouse look returns `{ rotation }`.
Signed input axes are `forward`, `right`, `up`, `pitch`, `yaw`, `roll`, `zoom`.
Options are `speed` (m/s, default 1), `flight`, `fine` and `fast` (default false).
The step uses at most 0.1 seconds, normalizes diagonal travel, limits position to
±50 m and lens to 8–300 mm, wraps pan/roll and limits operated tilt just below
±90°. Ground travel uses yaw; flight uses the rig's full YXZ orientation. Height
input is world-up. Precision (0.15×) takes priority over fast mode (4×).
Pan/tilt use 18°/s at 35 mm or wider, scaled by `min(1, 35 / focalLengthMm)`
for longer lenses. Mouse look uses 0.0015 rad/CSS-pixel with the same lens scale.
Travel, roll (45°/s) and zoom rates are unchanged.

`smoothLookInput(velocity, input, dt)` returns `{ velocity, input }` for pitch/yaw.
Its normalized velocities ramp from rest to full input in 160 ms and brake to an exact
zero within 90 ms. It integrates each ramp analytically and returns the average
input for that frame, so frame partitioning does not change the traveled angle.
Only the desktop controller holds these velocities; no camera field is added.

`initCameraControls(app, { camera, select, available, preview, commit, refresh, focus })`
in `js/ui/camera-controls.js` creates the desktop operation UI and returns
`{ update, sync, start, stop, active, committing }`. `camera()` returns the selected
canonical setup; `select(id)` switches the selected setup before starting input.
`preview(draftOrNull)` changes only the rendered rig. `commit(id,
patch)` uses the existing `app.edit` transaction. `stop(saveDraft = true)` clears
input and finishes the current gesture; false discards it. A gesture creates at
most one edit/history entry, without recompilation on each preview frame.
An arrow-key gesture commits after its brief braking tail. Explicit stops,
focus loss, command shortcuts and context changes clear angular velocity
immediately, preserving the existing save/discard behavior.

An image pointer-down selects and activates that enabled camera immediately,
including the first drag in a previously unselected thumbnail or wall monitor.
Pointer capture belongs to the stable monitor grid because selecting a camera
rebuilds its cells. Enter/Space on a focused monitor also selects and starts;
monitor headers remain passive selection controls. Disabled cameras cannot start.
Activation alone does not edit the scene or create an undo entry.

**Tasten & Hilfe** toggles an accessible, nonmodal overlay with movement settings
and the full key guide. Activating controls and opening help retain the monitor
grid's bounds. The operation button keeps a stable width. Help closes on outside
click, its close button or Escape; Escape in open help returns focus to its
disclosure button, and a subsequent Escape stops operation. Clicking an image
closes help and focuses the selected monitor. Open help finishes held input and
suspends movement keys while its controls are in use. Its scrollable height fits
the available Studio area, including after resizing. No help state is persisted.

`studio.updateControls(dt)` runs before shared scene evaluation. Internal camera
commits retain monitor DOM/focus and refresh numeric controls in place. External
scene edits, undo, imports and Take changes invalidate a pending preview; selection
and workspace changes finish it before switching. Blur/page hiding finish and
stop operation. Form fields retain normal input; command shortcuts first finish
the gesture, then reach the existing undo/redo handler. No control state, paths or
computed times are serialized. Existing camera scope and autosave remain in force.

Tests: `tests/unit/camera-navigation.test.js`,
`tests/e2e/camera-controls.spec.js` and existing camera/workflow browser specs.

## Schedule and evaluation

| | |
|---|---|
| Responsibility | Turn a scene into a deterministic schedule; evaluate state at `t` |
| Interface | `compileSchedule(scene, clipDuration, clipMarkers)` → `{ segments, events, lines, … }`; `evaluateSceneAt(schedule, scene, t)` → per-actor state + props |
| Errors | `ScheduleError` for unresolvable anchors and cycles |
| Side effects | none (pure); never mutates the scene |
| Tests | `tests/unit/schedule.test.js`, `tests/unit/scene90.test.js` |

Code: [`js/core/schedule.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/schedule.js), [`js/core/evaluate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js).

Actor-relative walks use `{ type: 'walk', targetActorId, distanceM?, faceTarget? }`.
Compilation samples the target's deterministic placement at the walk start, selects a
free nearby endpoint and stores the computed route only in the schedule. Playback never
replans or calls an AI provider. A target that moves more than 0.25 m before arrival is
reported by Scene Health.

## Blocking Board and collaboration

`spatialOf(scene)` in
[`js/core/spatial.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/spatial.js)
derives `{ bounds, bounded, floors, obstacles, display, chairs, gallery, stairs }`
from the effective scene. `PIECE_PARTS`, `SCREEN_PARTS`, `PLANTER_LEAF` and
`STAGE_GROUND` are shared asset geometry definitions used by the Three.js builders
and floor projections. `floorTransform` applies canonical translation, Y-rotation
and scale; `insideFootprint` tests rectangles, circles and rotated polygons with
actor clearance. These derived data are never serialized scene fields.
`presetFurniture(scene, id)` resolves movable preset furniture as
`{ id, label, position, origin, offset }` or null. `tableOf(scene)` returns its
current table bounds and height. `syncCrisisRoom(set, scene)` in the renderer
applies placements to original mesh groups. Application calls to
`surfaceAt(point, scene)` use these current preset surfaces for prop placement.

`createNavigation(scene)` in `js/core/nav.js` creates one isolated navigation
instance: `{ geometry, chairSeat, planPath, planApproach, sweptCells, nearestFree,
isFree, obstacleAt }`. The compiler reuses it across compilation passes, so
avoidance masks and paths use the same grid. Different projects/Takes never share
a grid. Convenience exports accept a scene (`planPath`/`planApproach` in their
options; `sweptCells` as its third argument; `obstacleAt` as its third argument;
`nearestFree`/`isFree` as their fourth) and default to an empty neutral stage.
Application code uses `createNavigation(scene)` explicitly. Preset landmarks,
chairs and gallery exist only with that set; screen landmarks follow its actual
position/rotation and disappear if it is removed. `boardPointIssue(point, scene)`
uses the same current-scene footprints.

[`js/core/board.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/board.js)
exports `prepareBoardEdit(command, { scene, clipDuration, clipMarkers })`, returning
`{ ok, errors, warnings, health, nextScene?, schedule? }` without mutating its input.
Commands are `{ kind: 'route', route }`, `{ kind: 'location', location }`,
`{ kind: 'actorPosition', actorId, position }`, or
`{ kind: 'objectPosition', collection, id, position }`. Object collections are
`setPieces` (library objects), `props` (screen fixtures), or `preset` (movable
Scene 90 furniture). Positions are finite `[x,y,z]` within the working area;
layout edits preserve the existing level. Actor destinations reject solid
obstacles; an actor with a sitting posture or rest clip can be placed at a real chair seat.
Object translation preserves rotation/scale. `boardObject` resolves
editable furniture; `boardEditResource` maps actor edits to `actor:<id>`, location
edits to `locations`, and furniture edits to `set`.
Routes have `actorId`, `planId` (`board_` prefix), 1–32 `points: [{ target }]`
(named location ID or `[x,y,z]`), `style`, `standUp`, `facingDeg` (number or null),
`waitMs`, and `start` or a dialogue `anchor`. The board restricts coordinates to
the navigation floor/gallery, rejects blocked destinations and preserves external
cue references when replacing a route. Scene Health findings remain reviewable.
`readBoardRoute` reconstructs the authoring form from actions; `boardPlans` lists
board plan IDs. `boardSignature(scene, resource)` fingerprints an actor's authored
inputs (or `locations`) and spatial inputs, including furniture and screen
transforms. Unrelated actors can commit concurrently; changing the set invalidates
old previews. `set` fingerprints include spatial inputs and props carried by a
moved table. Object property order is ignored.

[`js/net/board-session.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/net/board-session.js)
exports `initBoardHost(app)` and `initBoardCompanion(app)`. Each uses
`request(action, resource, extra)` → Promise of `{ requestId, ok, error? }`, with
`reserve | release | edit`, resource `actor:<id> | locations | set`, context
`<projectId>/<takeId>`, and, for edits, a resource `signature`, narrow `command`
and `reviewedHealth` finding strings. Host validation requires the matching
reservation, context, unchanged resource and review of current findings; commits
use `app.commit(..., { scope: 'take' })`. Request IDs make retried delivery
idempotent (bounded in-memory cache). Reservations expire after 30 s, renew every
10 s and are cleared on Take/project changes or disconnect. Four board peers are
supported alongside the existing Viewfinder.
Direct drags reserve automatically and keep their live feedback local until release.
The host revalidates the narrow command and commits once. Setup moves pause and
seek the shared clock to zero; cancelling a drag creates no scene or history edit.
Route and location authoring retain their existing preview/save flow.

Additive link-v1 messages in `js/core/link.js` are `boardRequest`, `boardReply`
and `boardState` (serialized effective scene, Take context, reservations and
recipient owner ID). Existing version/session/schema checks apply. The host also
sends existing `time` messages; companion boards follow the shared clock, including
the host's pause/return to zero after an acknowledged layout edit.
`?board=companion#O1.…` starts a memory-only companion, clears the pairing fragment
after answering and mirrors validated snapshots through `app.mirrorScene` without
resetting its selection or clock. No API key or project storage is transferred.

The Director's scene context includes `namedLocations: [{ id, label }]` alongside
the existing `locations` ID list, including custom marks on scenes without a set.
Tests: `tests/unit/board.test.js`, `tests/unit/link.test.js`,
`tests/unit/spatial.test.js`, `tests/e2e/board.spec.js`,
`tests/e2e/board-scene.spec.js`, `tests/e2e/board-drag.spec.js` and existing
Blocking/Viewfinder regression specs.

## AI provider contract

`buildMessages(scene, clips, clipMarkers, instruction, { events, take, repair })`
in `js/core/director.js` builds a complete system prompt and current scene context
for each Director request. Optional `repair: { raw, errors }` appends only the last
rejected assistant answer and a correction request containing all validation
errors; it does not reuse an earlier scene snapshot or accumulate retry history.
Ordered blocking sequences must not be duplicated as reaction rules. The provider
JSON Schema in `SCHEMAS.direction` constrains blocking step/reaction type names;
local `validateDirection` remains authoritative in every output mode.

The Director shows request status both above and beside its proposal. A pending
repair disables proposal controls and changes its button to **Fixing proposal…**.
Rejection and provider errors leave the scene unchanged; applying a valid repair
still requires the user's confirmation. Temperature 0 reduces generation variation
but is not a determinism guarantee; approved scene evaluation remains deterministic.

| | |
|---|---|
| Responsibility | One entry point for every AI feature; provider selection; key handling |
| Interface | `aiService` (built by `makeService`): a call with task, messages and optional schema → `{ text, usage, provenance }` |
| Providers | `PRESETS`: Nebius, OpenAI, OpenRouter, custom (OpenAI-compatible, HTTPS only via `validateBaseUrl`) |
| Errors | `AIError` with a `kind` (invalid key, rate limit, credit, model, CORS, timeout, invalid JSON); messages pass through `redact` |
| Side effects | network request to the active profile's base URL only |
| State | profiles in `localStorage` without keys; keys in memory unless opted in |
| Tests | `tests/unit/ai.test.js`, `tests/e2e/ai-providers.spec.js` |

Adding a provider: add a preset in [`js/core/ai.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/ai.js), confirm the provider allows browser CORS, add simulated tests, and mark it "not live-verified" until tested against the live site.

## Tracking provider contract

The desktop toolbar's **Switch to Viewfinder** toggles the main viewport's
transient iPhone monitor. `initLiveViewfinder(app, { link, revision, connect })`
in `js/ui/vflive.js` returns `{ setOpen, reset, receive, render, camera, open }`.
It renders the shared evaluated scene with a separate Three.js camera and never
edits canonical camera data. The main render loop gives it precedence over
other camera views; exiting restores the desktop orbit controls and view.
Opening the Board, local Viewfinder, Take comparison or another workspace
closes the monitor. Saved-camera keyboard navigation is disabled while monitoring.

On the phone, `viewfinderpose` events sample the rendered camera after tracking
and movement, at most 20 Hz while visible. `initPhoneLink` sends those samples
only when connected with a validated scene revision, skipping samples when the
data channel has 16 KiB or more buffered. Link-v1 `pose` requires `revision`
(string, at most 200 characters), finite `position[3]` (each within ±10,000 m),
`quaternion[4]` (norm greater than 0.000001 and at most 2), `focalLengthMm`
(8–300), and `sensorWidthMm`/`sensorHeightMm` (1–100). The desktop normalizes
quaternions and rejects poses for another revision. These stricter requirements
extend the previously unused `pose` message; older phone clients do not send
the required samples and show a waiting state in the monitor.
Samples are memory-only; scene/revision changes, new pairing and disconnect
clear them. Connection loss or a two-second sample gap shows a stale indication
and holds the last perspective. Rendering continues on the desktop's clock.
Each transmitted scene has a session-local snapshot generation appended to its
revision token. Poses and camera drops must echo that token, so switching Takes,
undoing or loading another project cannot accept an older snapshot's camera
merely because its numeric revision is the same. Repeated drop IDs remain idempotent.

The phone entry is `?viewfinder=phone`, also the permanent manifest start URL.
`phoneUrl(code?)` in `js/ui/vflink.js` returns this project-relative absolute
entry URL without a fragment when no code is supplied, or with the temporary
offer fragment for pairing. The desktop connection dialog presents the permanent
installation URL/QR separately from its per-session connection QR.
`viewfinderOfferCode(input)` in `js/core/viewfinder-entry.js` returns a syntactically
valid offer code or null; WebRTC validates its SDP when it is used. It accepts a raw `O1.…` offer or an HTTP(S) phone Viewfinder
link; rejects answers, board URLs, malformed input and strings over 64,000
characters; and never navigates, persists data or changes the link protocol.
`initPhoneLink(app)` in `js/ui/vfphone.js` returns `{ link, drop, useOffer,
openPairing }`. Offer/answer state and scanner frames are memory-only. Scanning
requires an explicit tap, releases its media tracks on completion/cancellation
or page hiding, and leaves manual paste available on failure. The camera-drop
button is enabled only with a connected link and a validated desktop revision.
Tests: `tests/unit/viewfinder-entry.test.js`, `tests/e2e/viewfinder-phone.spec.js`
and `tests/e2e/viewfinder-link.spec.js`.

Classes in [`js/tracking/providers.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/tracking/providers.js): `GyroTrackingProvider` (device orientation) and `MarkerTrackingProvider` (ArUco marker pose from the phone camera, in a worker). Each supplies camera poses to the phone viewfinder, which sends them to the desktop as validated link messages (`makeMessage` / `parseMessage` in [`js/core/link.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/link.js), `MESSAGE_TYPES`). Lost tracking is reported, never extrapolated. Tests: `tests/unit/tracking.test.js`, `tests/e2e/viewfinder-marker.spec.js`.

## Voice engine contract

`TTS_PROVIDERS` in [`js/voice/tts.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/voice/tts.js): `piper` (local, `loadPiper`) and `openai`. `synthesize(…)` returns audio for one line; `clipStore` caches it in IndexedDB keyed by line, text and voice so changes mark audio outdated. Playback ([`js/ui/generated-voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/generated-voice.js)) plays the buffer at the line offset derived from `app.time` and restarts when drift exceeds 0.15 s. Word highlighting uses [`js/core/voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/voice.js) (pure function of offset). Tests: `tests/unit/voice.test.js`, `tests/e2e/voices-generated.spec.js`.

## Motion asset contract

`initMotionStudio(app)` in `js/ui/motionstudio.js` exposes `quickstart(actorId?)`
in addition to the manual capture/review API. The inspector passes its selected
actor explicitly; the drawer defaults to the current scene selection. Quickstart
opens the drawer and pauses playback, starts the selected source, allows 8 seconds
to step back, gates calibration on all body regions being visible, and uses the
existing 1.5-second neutral-pose calibrator. A final 3-second countdown requires
continued full-body tracking (last sample no older than 500 ms). Tracking loss
returns to fresh calibration. Recording stops at 30 seconds even without samples.

Quickstart state and timers stay in the UI, never the canonical scene or schedule.
Closing/cancelling, page hiding and project/Take changes cancel the run and stop
its source; captured samples remain available for review. Source startup rejects
late completion after cancellation and releases late camera tracks. Camera changes
invalidate previous calibration. Review, saving and assignment remain separate
explicit steps. Existing motion assets, scene schema and marker semantics are
unchanged. Browser coverage: `tests/e2e/motion.spec.js` (synthetic tracking and a
mocked late camera permission result; real webcam inference remains unverified).

`aap-motion` version 2 (version 1 imports remain supported;
[`js/mocap/motion.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/motion.js)):

```text
{ format: 'aap-motion', version: 2, id, name, createdAt, fps, duration,
  rig: { id, signature, bones },            // UE-style mannequin bones (js/mocap/rig.js)
  raw: { times[], rot: { bone: [[x,y,z,w]…] }, hipsY[], confidence[] },   // never modified
  edit: { trimStart, trimEnd, smoothing: off|light|medium|strong, speed,
          path?: { enabled, yawDeg, scale, offsetX, offsetZ } },
  root?: { version: 1, mount: chest|hip, markerMm, hfovDeg,
           samples: [{ time, position: [x,0,z] | null }] },
  markers: [{ id, type, label, time }], gaps: [{ start, end }], calibration,
  meta: { category, descriptors, notes, source, needsReview } }
```

Root samples are relative floor displacement in metres (+X camera right / subject
left, +Z towards the fixed camera). Null samples are missing measurements.
`processedRoot` in `js/mocap/root-motion.js` aligns trim boundaries with actual
processed pose samples, rebases positions, scales time and reports gaps. It
interpolates only adjacent valid observations at most 500 ms apart; at clip edges
it can hold the nearest observation for at most 500 ms. `mappedRoot` maps that
trace onto the stage through reviewed scale/yaw/offset. No runtime camera input
is used during scene evaluation.

`BodyMarkerSource` in `js/mocap/marker-source.js` observes the existing webcam
video, reusing the Viewfinder's ArUco/POSIT worker without opening another stream.
With marker capture enabled, pose inference and marker detection read one shared
canvas snapshot, so chest compensation uses the corresponding image frame.
It processes up to 1280 pixels in width, at most 30 dispatches per second with
one worker frame in flight.
It uses marker #0 (`ARUCO_MIP_36h12`), measured black-square size and an assumed
horizontal FOV. Positions are marker-in-camera translations (not the inverse
camera pose used by the Viewfinder). Chest mode subtracts the matching frame's
MediaPipe torso offset before computing floor travel; hip mode uses the marker
directly. A marker under 32 px, over 3 px reprojection error, missing body anchors,
or missing detection is not accepted as a measured position. Stopping capture
terminates the worker and releases the shared stream.

Assignment copies reviewed samples into `walk.trajectory`; see the
[scene model](./scene-model#recorded-timed-walking-paths). The compiler and all
placement consumers use `walkPlacement` in `js/core/trajectory.js`. Source clip
markers retain their original semantics. Copy-on-edit for root assets preserves
older Take references. Tests: `tests/unit/mocap-root.test.js`,
`tests/e2e/motion-path.spec.js`, plus existing Motion, Scene 90, reaction and
Viewfinder marker coverage. Real webcam accuracy remains unverified.

`validateMotion(input)` checks format, version and data; `compatibility(m, rigDef)` lists missing bones; `processed(m)` applies the edit; `toAnimationClip(m)` gives quaternion tracks plus pelvis height; `clipMarkersOf(m)` gives normalized markers for actions. Registration: `registerMotion(app, m)` in [`js/mocap/library.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/mocap/library.js). Tests: `tests/unit/mocap.test.js`.

## Validation contract

Two layers:

- **Input validation:** `validateScene` (load/import) and `validateDirection` (AI proposals) in [`js/core/validate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/validate.js) return sanitized data plus errors/warnings. Unknown IDs, out-of-range values and stale revisions (`sceneRevision`) are rejected without applying anything.
- **Scene Health:** checks in [`js/core/checks.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/checks.js) return findings `{ id, severity, status, title, text, entities, evidence, resolutions, time, provenance: 'deterministic' }`. Status is one of *passed, warning, error, unverified, notChecked*; `sceneHealth` in [`js/core/health.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/health.js) derives *Ready / Needs Review / Not Ready*. A check that cannot verify something reports *unverified*, never *passed*. Resolutions are proposals that go through the Director preview.

Tests: `tests/unit/validate.test.js`, `tests/unit/checks.test.js`.
