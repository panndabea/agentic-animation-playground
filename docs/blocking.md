---
status: verified
verified: 2026-12-01
---

# Blocking & Actor Direction (v6)

Blocking is a mode of the Stage, not a separate tool. It edits the same canonical
scene (`scene.actions`, `scene.notes`, `scene.constraints`, `scene.locations`) that
the timeline, the AI Director, Voice Director, Camera Studio and the iPhone Viewfinder use.

## Blocking Board: top view and shared devices

Open **Blocking Board** in the top bar for a floor plan with the current actor
positions, body directions, furniture, named locations and scheduled paths. The
board follows the same scene clock as the 3D view. **Back to 3D** returns to the stage.
The floor plan is derived from the **currently open scene and Take**. An empty
stage has no crisis-room furniture or landmarks. Library rooms and furniture use
their actual positions, rotations and scales; moving or deleting them updates
both the map and the compiled routes. Connected devices receive that same scene.

**Drag actors and furniture directly** to change the scene layout. A click selects;
a drag saves on release as one undoable edit, including on connected devices.
Actors get a new starting position. Furniture keeps its rotation, scale and level.
Playback pauses and returns to **0 s** on all devices so the new setup is visible.
Use the numbered waypoints to edit a walk over time. **Escape**, a cancelled touch,
or starting a two-finger pinch cancels the unsaved move. Focus an actor or furniture
with the keyboard and use arrow keys to nudge it by 0.1 m.

Choose **Furniture** to grab chairs beneath actors; actor and route handles let
touches pass through in that mode. Both library objects and the original Scene 90
table, chairs, side table, planters and boulders can move. The screen moves too.
Place chairs and actors separately. Resting props on the Scene 90 table follow
its surface when it moves. The room shell, gallery and staircase remain fixed.
All moves affect the active Take and update navigation and connected boards.

![Scene 90 furniture moved directly in the board; paths recompiled for its new position](/screenshots/blocking-furniture-moved.png)

![Blocking Board with an editable actor route, final facing and scene clock](/screenshots/blocking-board.png)

1. Choose an **Actor** and **New route**, or select a previously saved board route.
   Press **Edit route** to reserve that actor. Other board users see who is editing it.
2. Tap the map to add waypoints. Drag a numbered handle to move it, select it for
   exact X/Z coordinates, use **Insert after this point**, or remove it with ×.
   Arrow keys move a focused handle by 0.1 m; Delete removes it. Use **Pan**, the
   zoom buttons, mouse wheel, or a two-finger pinch to navigate.
3. Choose **Starts** (fixed scene time or after a dialogue line), walking speed,
   optional stand-up, final body direction and wait. Drag the white direction
   handle or enter degrees. Choose the floor/gallery level before adding points.
4. **Preview** compiles the candidate with the existing deterministic scheduler.
   Review its length, walking time and new Blocking findings. The dashed ghost
   circle shows the draft actor at the current scene time; the solid actor remains
   the saved scene. **Apply route** (or **Apply with findings**) commits one undoable
   change. Invalid spatial destinations cannot be applied.

**Locations** is for reusable set marks, separate from a route's waypoints. Tap the
map, give the location a name and **Save location**. Tap a custom blue diamond to
edit it, then drag it to move it. Built-in locations stay fixed. **Add named
destination** saves a reference to the location, so moving the mark recomputes
routes using it. The AI Director receives the location's name and stable ID.

### Share with an iPad, iPhone or another computer

On the desktop, open **Connect devices**, then **Add device**. Open its QR code or
link on the other device. Copy the device's answer code back into the desktop's
**Answer code** field. Each device needs its own link; up to four board devices can
join, independently of the existing camera Viewfinder connection.
The desktop can also **Scan answer with webcam**; frames are processed in memory
and the camera stops when scanning ends or the connection dialog is closed.

The desktop owns the canonical scene, active Take, playback and Undo. Connected
boards have independent actor selection, map zoom and local drafts. Different
actors can be edited concurrently; the same actor (or custom locations) is reserved
by one board editor at a time. The host validates every edit, checks its Take and
resource fingerprint, confirms saving and broadcasts the resulting scene.
Changes to an actor or its cues require another preview; the draft is kept.
Changing Take releases reservations and keeps older drafts separate by Take.
Other Stage/Director tools can still edit a reserved actor; such edits invalidate
the board preview instead of being overwritten by it.
Furniture moves reserve the set layout while dragging. Moving furniture invalidates
existing route previews, whose waypoint drafts are kept for another preview.

Reservations renew while the board is open, expire after 30 seconds without
renewal and are released on disconnect. A lost connection keeps the local draft;
create a new pairing link and paste it into **New board pairing link** in the same
companion tab to reconnect without reloading. Companion tabs never autosave the mirrored
scene or receive API keys. Drafts are held in memory, so reloading a companion tab
loses its drafts. Apply and Undo operate on the host's active Take.

Connections use direct WebRTC with manual offer/answer pairing, as in the
[Viewfinder](/viewfinder). Both devices should be on the same Wi-Fi; guest/client
isolation may prevent connection. There is no signalling service or TURN relay.
If serving locally, the link must use an address reachable from the device;
`localhost` points to that device itself. GitHub Pages uses HTTPS.

### Current board limits

- Navigation uses floor footprints of the currently rendered library objects and
  the active preset. Room walls, tables, chairs, planters and screen fixtures are
  included. Unknown asset placeholders are shown as markers, not invented solid
  furniture. Footprints approximate collision; this is not a 3D physics simulation.
- Walks on arbitrary elevated custom platforms are not supported. The upper
  gallery and stairs exist only when the actual Scene 90 preset is active.
- Saved board routes are editable; existing non-board blocking plans remain
  visible and are edited with the existing Blocking tools.
- Changing route structure cannot remove a step used by another authored cue.
- Route previews retain existing navigation and animation limits (including
  placeholder stairs); intersecting drawn lines alone are not a collision test.
- Custom recorded motion assets are not transferred to companion devices.
- Browser coverage uses real WebRTC between desktop Chromium contexts with iPad
  and iPhone viewport sizes. Real iOS Safari, touch hardware, sleep/reconnect and
  restrictive Wi-Fi still need hardware verification.

Geometry regression tests compare top-view footprints with real Three.js mesh
bounds after translation, rotation and nonuniform scaling. They also cover an
empty stage, route recompilation after moving/deleting furniture, Take isolation
and project/set changes on a connected companion.

The same custom table on the neutral stage, translated, rotated and scaled:

![Custom table in the actual 3D stage](/screenshots/blocking-custom-stage.png)

![The same table and actor in the Blocking Board](/screenshots/blocking-custom-set.png)

## How to use it

1. Load Scene 90 and press **Blocking** in the viewport toolbar.
2. Select an actor (click it in the viewport, the Scene list or the actor tabs).
3. Build a plan with the tools:
   - **Move To**: click the floor. The click snaps to a named location within 0.7 m.
   - **Move near**: click another actor, or pick one from the list. The route ends at
     a free point 1 m away and faces the target actor.
   - **Face** / **Look At**: click another actor, or pick one from the lists.
   - **Stand up**, **Sit down in…**, **Wait 1 s**, **Wait until line ends…**.

   The dashed yellow line is the planned route, with its length and walking time.
4. Choose **Starts**: after a dialogue line (event-based, the default) or at the
   playhead (a fixed time). Choose a **Walk style**.
5. **Propose…** opens the normal Director proposal. It shows the steps, their timing,
   the animation behind each step and any new Scene Health findings. **Apply & replay**
   commits it, and **Undo** reverts it.

Natural language uses the same format. The AI Director (Nebius, text or voice) answers
with a `blocking` plan. The plan is validated and previewed in the same way, and nothing
is applied without confirmation.

For example, **“Mara goes to Tom, stops one metre away and faces him”** becomes an
`approachActor` step referencing Tom's actor ID. The model does not invent a coordinate;
the compiler derives the free endpoint and route deterministically.

## Data model

A blocking plan is only an authoring form. `expandPlan` (`js/core/blocking.js`) turns it
into ordinary actions that are chained by anchors:

| Step | Becomes |
|---|---|
| `standUp` / `sitDown` | clip action `Sitting_Exit` / walk to the chair + `Sitting_Enter` with `seat` |
| `moveTo` | `walk` (A* path on the set's nav grid, incl. stairs; speed from the style) |
| `approachActor` | `walk` to a deterministic free point 0.6–3 m from an actor; the target position is sampled when the walk starts |
| `faceTo` | `turn` (body yaw interpolated in place) |
| `lookAt` | `lookAt` head overlay; `parallel: true` runs it during the previous step |
| `wait` | `hold` for a duration, or the next step anchors on a line or event |
| `takeProp` | `reach` gesture with prop attachment at contact |
| `speak` | patch on the line anchor so it begins when the previous step completes |

Every generated action carries `blockingPlanId` and the `noteId` of the persistent note.
Disabling the note removes the whole plan. Playback, scrubbing and camera views all
evaluate the compiled schedule (`evaluateSceneAt`), and no LLM is involved there.

## Scene Health

`js/core/health.js` reports these problems:
- a destination inside an obstacle;
- a blocked or unreachable route;
- a seat that is already occupied;
- movement that cannot finish before the next step or cue;
- overlapping body actions;
- missing dependent events and circular dependencies;
- missing clips;
- interruptions by higher-priority reactions;
- stairs, which use a placeholder animation.

Resolutions are proposed as directions, for example "Use chair_w3 instead", "Start
after … completes" or "Walk faster". Nothing is corrected silently.

## Styles

Styles change the walking speed only: slowly 0.8, calmly 1.0, normal 1.25,
confidently 1.4, quickly 1.9 m/s. `hesitantly`, `nervously` and `aggressively`
are approximations. They are labelled as such in the proposal, because there are
no stylised walk cycles. Any other style is rejected, and the error lists the
available styles.

## Known limitations

- There is no stair-climbing clip. On the stairs the walk cycle follows the step
  heights, and Scene Health marks this as a placeholder.
- Turning in place is a procedural yaw rotation without a turn clip.
- `hold` keeps the position and posture. The body plays the posture idle; the pose of
  the previous clip is not frozen (use a freeze reaction for that).
- Actor avoidance is the existing keep-clear constraint between two actors
  (route avoidance or a visible "no route avoids" warning). This is not crowd simulation.
- `approachActor` is a rendezvous snapshot, not pursuit: the target position is sampled
  when the walk starts. If the target moves more than 0.25 m before arrival, Scene Health
  reports **Target moves during approach**; the route does not replan during playback.
- Timeline editing of blocking steps uses the existing segment dragging. Editing steps
  of an applied plan means removing the plan (Blocking panel → Remove) and proposing it again.
- In the original 3D Blocking tools, waypoints are successive Move To steps. Use
  the Blocking Board for draggable waypoints on board-authored routes.
