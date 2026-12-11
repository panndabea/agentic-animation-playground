---
status: verified
verified: 2026-12-12
---

# Canonical scene model

The one data model every feature shares ([ADR 0001](/decisions/0001-canonical-scene-model)). Schemas here are written from the validators; when in doubt, [`js/core/validate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/validate.js) (`validateScene`) is the truth. Field lists are not generated yet (see [known limitations](/known-limitations#documentation-gaps)).

## Macbeth source-first example

`project.template: 'macbeth'` identifies the public example, preserved on import.
Its immutable `script.revisions[0].text` is the complete English Act III, Scene IV
from Project Gutenberg #1533; the revision note records attribution and source.
Historical `SCENE IV.` headings, `NAME.` cues, indented stage directions and
continued speeches are parsed with exact character offsets and verse line breaks.
The runtime source constant is tested against `data/scripts/macbeth-act-3-scene-4.txt`.
Take A contains the source-derived dialogue and a candlelit fortress banquet hall. The
optional authored staging creates Take B through normal overlay operations,
including its four cameras. See [Macbeth walkthrough](/filmmakers/macbeth).

## Scene

**Purpose:** everything that happens in one scene. **Owner:** `app.scene`, changed only through `app.edit(fn, opts)` in `js/main.js` (one undo step per edit). **Format:** `'agentic-animation-playground/scene'`, `FORMAT_VERSION` 2 ([`js/core/scene.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/scene.js)).

| Field | Type | Required | Notes |
|---|---|---|---|
| `meta` | object | yes | `title`, `demo`, `description` |
| `actors` | Actor[] | yes | max `MAX_ACTORS` = 12 |
| `actions` | SemanticAction[] | yes | |
| `rules` | ReactionRule[] | yes | |
| `cameras` | CameraSetup[] | no | up to 4 rendered |
| `dialogue`, `props`, `notes`, `constraints`, `groups`, `changes`, `setPieces`, `locations`, `voices`, `alignments` | various | no | v2 keys (`V2_KEYS`) |

**Lifecycle:** created by a demo (`demoScene`), `blankScene`, assembly from a breakdown, or import; validated on every load; autosaved to `localStorage`. **Invariant:** the scene never contains computed times.

The desktop's live iPhone Viewfinder camera is transient UI state. Its pose,
lens and sensor are not additional scene fields and never enter Takes, undo
history or exports. Only **Drop Camera** creates a canonical `CameraSetup`.
See [Viewfinder](/viewfinder#see-the-phone-perspective-on-the-desktop).

## Actor

Fields (`ACTOR_KEYS`): `id`, `name`, `personality`, `emotion`, `character` (`'m'`/`'f'` mannequin), `currentAnimation`, `speed`, `loop`, `position` [x,y,z], `rotation` [x,y,z], `role`, `posture`, `chair`, `business`, `visible` (optional boolean, default true). **Owner:** scene. **Invariant:** IDs are stable and unique; references to unknown actors are validation errors.

```json
{ "id": "rothier", "name": "Rothier", "character": "m", "currentAnimation": "Idle_Loop", "speed": 1, "loop": true,
  "position": [1.2, 0, -0.6], "rotation": [0, 3.14, 0], "posture": "sitting", "chair": "chair_w3" }
```

## Candle fixtures and lighting cues

Props of kind `candle` or `candelabrum` accept optional `lit: boolean` (default
true); single candles may specify `mount: 'wall'`. Positions and `rotationY`
remain ordinary canonical prop transforms. These fixtures implement `light` and
`extinguish`; they have no actor pick-up or simulated ignition capability.

A source action `{ id, actorId, type: 'propState', propId, lit: boolean,
start?, anchor?, noteId? }` changes the candle's state at its scheduled start.
`actorId` associates the cue with a timeline track; no hand animation or ownership
change is implied. The latest enabled cue persists until another cue. Import and
direction validation reject unsupported targets and non-boolean states. The 1 ms
segment is an event carrier, independent of body freezes and path constraints.
`evaluateSceneAt` returns `props[id].lit` and a deterministic `flameIntensity`
derived from the stable prop ID and scene time. Neither derived field is written
back into authored data. The renderer uses the same state for flames and lighting.

## Banquet hall architecture

A normal set piece `{ id, kind: 'banquet_hall', position, rotationY, scale }`
instantiates the reusable 14 × 12 × 6 m shell. `HALL_PARTS` in
`js/core/banquet-hall.js` defines wall, floor, beam and hearth solids shared by
rendering and navigation. The open portal is represented by a gap below its
lintel, not by an invisible full-room collider. The front wall is an inward-facing
cutaway for the stage camera and remains an obstacle for blocking.

`builtInLocations(scene)` derives `hall_portal`, `hall_niche`, `hall_service` and
`hall_exit` from the shell's actual transform. The exit is marked offstage. Seats
remain ordinary chair pieces, so the existing chair-side walk planning is used.
Library table support surfaces respect position, rotation and vertical scale.
Furniture, wall-mounted candles and actors are independent editable objects;
moving the architecture does not silently reposition the cast or dressing.

## Prop

A movable object with a kind from the capability registry (`PROP_KINDS` in [`js/core/props.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/props.js)): what it can do (`capabilitiesOf`, `can`), how it is held (`gripOf`), where it starts (a surface or a position). **Owner of attachment state:** the scene model via the schedule (`propsAt`); Three.js only renders ([ADR 0005](/decisions/0005-smart-prop-ownership)).

## SemanticAction

What an actor does: a clip (`clip`), a walk (`type: 'walk'`) to either `to` (a named location, chair or `[x,y,z]`) or `targetActorId` (an actor-relative approach), a gesture (`type: 'gesture'`, `gesture` in `tableSlam | reach | point | putDown | business`), or a blocking action (`turn | lookAt | hold`). An actor-relative walk may set `distanceM` (0.6–3, default 1) and `faceTarget` (default true). It stores the actor relationship in the scene; the free endpoint and route are derived in the schedule from the target's position when the walk starts. Timing comes from `start` (seconds, 0–600) or an `anchor`:

- `{ lineId, edge: 'start' | 'end', offsetMs }`, relative to a dialogue line,
- `{ actionId, event, offsetMs }`, relative to another action's event.

Optional: `speed` (0.25–2), `repeats` (1–20), `propId`, `target`, `seat`, `posture`, `phases`, `markers`, `semantic`, `script` (the screenplay text it stages).

### Scheduled visibility

An action `{ id, actorId, type: 'visibility', visible: boolean, start? , anchor? }`
changes stage presence at its scheduled start. The latest such action at or before
`t` overrides the actor's initial `visible` value and persists until the next
visibility action. The 1 ms segment is an event carrier, not a fade. It does not
replace animation, posture, movement or ownership. Direct seeking and backwards
scrubbing reconstruct the same presence; hidden actors retain their identities.
Malformed external values are rejected by direction validation or dropped with a
warning on import. The normal renderer and Take comparison obey evaluated visibility.

### Recorded timed walking paths

A marker-recorded path is an optional `trajectory` on an existing `walk` action,
not a second scene model. It requires a loaded `mocap:` clip, one repeat, an
explicit endpoint `to`, and 2–2000 ordered samples:

```js
{ id: 'recorded_walk', actorId: 'a1', type: 'walk', clip: 'mocap:mo_example',
  start: 4, speed: 1, repeats: 1, to: [1, 0, 0], facingDeg: 0,
  trajectory: [
    { time: 0, position: [0, 0, 0] },
    { time: 1, position: [0, 0, 0] }, // authored pause
    { time: 2, position: [1, 0, 0] }
  ] }
```

These are reviewed, clip-local measurement times, not absolute schedule times.
The first is zero and the last equals the registered clip duration; all times
increase strictly. Positions are finite stage coordinates (X/Z ±13 m, Y 0–4 m)
on one level; the recording UI currently supports only Y=0. `to` must equal the
last position. `facingDeg` fixes the actor's root heading while the captured bones
provide body turns. An explicitly offset start can reposition the actor when the
action starts; otherwise the UI anchors A at its evaluated current position.

The compiler copies/scales sample times by action speed and emits ordinary
walk/arrival events plus the clip's markers. Evaluation interpolates by **time**,
preserving pauses and holding the measured point at a freeze. It never rewrites
the authored samples. Standard walks still use navigation; recorded trajectories
are checked for obstacle crossings without replacing them with A* routes.
Invalid trajectories are rejected by direction validation and dropped with a
warning on scene import. The assigned path remains a Take-local action snapshot;
editing a library asset never silently changes its approved positions.

## Board routes and named locations

The [Blocking Board](/blocking#blocking-board-top-view-and-shared-devices) introduces
no second scene schema. A board route expands to ordinary chained actions with a
`blockingPlanId` beginning `board_`: optional stand-up clip, waypoint walks, optional
final turn and hold. Its authoring form is reconstructed from those actions.
`walk.to` remains a stable location ID when the user chooses a named destination;
dragging that route handle explicitly replaces it with a coordinate.

Reusable marks use the existing `scene.locations` array:
`{ id, label, position: [x,y,z], facing: number | null }` (yaw radians). Custom board
marks use IDs beginning `loc_`. The set owns built-in locations; the board edits
custom scene locations only. Moving a custom mark changes all routes referencing
it in that Take. Derived paths, walking durations, previews, reservations, owner
IDs and device connections are never stored in the canonical scene.

Direct board placement updates `actors[].position`, library `setPieces[].position`,
or screen `props[].position`. Movable Scene 90 furniture uses an entry in the same
canonical `setPieces` array: `{ id, kind: 'preset_placement', presetId, name?,
position: [x,0,z] }`. Its position is the furniture's world-space origin, not a
second copy of its mesh. `presetId` is a movable obstacle ID from Scene 90
(table, chairs, side table, planters or boulders); duplicate targets, nonzero Y,
rotation/scale overrides and unknown targets are dropped on import with warnings.
`presetFurniture` resolves its default or authored placement. The original set
mesh groups and derived footprints use the same translation. Generic library
meshes skip these records. `tableOf(scene)` and preset landmarks follow moved
furniture; resting props on the table receive the same translation in the edit.
Prop ownership continues to change only through scheduled semantic events.

Spatial footprints are also derived. `spatialOf(scene)` reads `meta.set`,
`setPieces` and screen fixtures from the effective active-Take scene. Library
object dimensions are shared with their Three.js builders; transforms come from
existing `position`, `rotationY` and `scale` fields. Empty stages contain no
preset furniture, chairs, stairs or preset landmarks. Changing furniture
recompiles paths and invalidates affected previews; no computed footprint or
navigation grid is written back into the scene or Take overlay.

Board edits commit through the host's `app.commit` with Take scope, preserving
existing overlay, persistence and Undo behavior. Companions mirror only the
effective active-Take scene in memory. Project/Take identity and resource
fingerprints prevent a stale remote draft from overwriting another edit or Take.

## ActionPhase

`{ id, duration, marker?, label?, type? }`. Defaults per gesture in `DEFAULT_PHASES` ([`js/core/schedule.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/schedule.js)); an action may override durations. A phase ending in a `type: 'contact'` marker is the boundary for retiming (pre-contact moves the contact, post-contact does not).

## SemanticMarker

`{ id, label, normalizedTime }` on clips (`data/clip-markers.json`, recorded motions) or produced by phases. Becomes an event `<actionId>@<id>`. `type` (`start | contact | secured | release | impact | hold | end | custom`) is kept for recorded motions. **Invariant:** IDs stay stable through trim, retime, save, export and takes.

## ReactionRule

`{ id, trigger, reaction, targetActorId? | targetGroup?, offsetMs?, label?, source }`. `trigger` is `{ actorId, actionId, event }` or `{ lineId, edge }`. `reaction.type` is one of `playAnimation | lookAt | freeze | release | walk | gesture`. A `freeze` without `durationMs` is held until released. Cycles are rejected.

## ChangeTransaction

There is no separate class. A change is an `app.edit(fn, { label })` call: the previous snapshot goes onto the active take's history (max 100), the change is routed to the take overlay or the base, and the schedule recompiles. AI changes additionally carry provenance from `aiService` (`provider`, `model`, time, task, status; never the key). Breakdown-driven changes are listed in `scene.changes`.

## Take

Stored in the project: `project.takes = { list: [{ id, label, name, operations, notes, … }], activeId }`. `operations` are overlay ops (`set | unset | add | remove | setKey | setMeta`) on stable IDs, each with the `before` value it expects; an op whose `before` no longer matches the base is reported as stale. Take A has no operations ([`js/core/takes.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/takes.js)).

## Camera Setup

`{ id, name, position, rotation, focalLengthMm (35), sensorWidthMm, sensorHeightMm, near, far, enabled }` plus setup ID and note ([`js/core/camera.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/camera.js), `makeCamera`, `sanitizeCamera`). Cameras are shared by all takes unless overridden per take.

Desktop keyboard/mouse operation previews a pose on the render rig and commits
the existing `position`, YXZ `rotation` and `focalLengthMm` fields once per released
gesture through `app.edit`. Control activation, held keys, speed and ground/flight
mode, including the brief pan/tilt acceleration and braking velocities, are
temporary UI state. No additional scene fields or camera animation tracks
are introduced. See [desktop camera operation](./contracts#desktop-camera-operation).

## Shot

Stored in `project.shots`. `{ id, number, name, shotType, cameraSetupId, takeId, start, end, handles { pre, post }, subjectIds, description, notes, status (Draft | Planned | Reviewed | Approved), sceneRevision, frames[], source }`. `start`/`end` are `{ type: 'time', t }` or event anchors resolved per take (`resolveBoundary` in [`js/core/shots.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/shots.js)).

## Dialogue Line

`{ id, actorId, text, parenthetical?, gap?, anchor? }` (e.g. `l17`). Times are computed: first line at 1.0 s, then previous end + `gap` (default 0.4 s) unless anchored. Text comes verbatim from the screenplay revision.

## Motion Asset

`aap-motion` v1, stored in IndexedDB (`aap-motion` / `motions`) and referenced from actions as clip `mocap:<id>`. See [contracts → motion](./contracts#motion-asset-contract).

## State ownership

The scene model owns semantic state (who holds what, who is frozen, when events happen). Three.js renders transforms derived from it and must not decide ownership, timing or events. See the [data ownership table](./architecture#data-ownership).

## Versioning and migration

- Scene `FORMAT_VERSION` 2. Older autosaves (`aap.scene.v1`) are migrated once into a project on load.
- Projects: `PROJECT_FORMAT` in [`js/core/project.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/project.js); export/import validate and never include keys or settings.
- Motion assets: `version` 1; other versions are rejected on import.
- Link protocol: `LINK_VERSION`; mismatched versions are refused.
