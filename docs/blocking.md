---
status: verified
verified: 2026-11-24
---

# Blocking & Actor Direction (v6)

Blocking is a mode of the Stage, not a separate tool. It edits the same canonical
scene (`scene.actions`, `scene.notes`, `scene.constraints`, `scene.locations`) that
the timeline, the AI Director, Voice Director, Camera Studio and the iPhone Viewfinder use.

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
- Waypoints are added as successive Move To steps; there is no draggable path handle.
