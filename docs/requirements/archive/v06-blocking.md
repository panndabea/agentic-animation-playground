---
status: archived
title: "PRD Addendum v6.0 — Professional Blocking & Actor Direction"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v6.0 — Professional Blocking & Actor Direction

**Project:** Agentic Previs  
**Type:** Feature Extension  
**Priority:** P0 — Core Directing Workflow  
**Status:** Existing application and infrastructure must be preserved  
**Technology:** Vanilla JavaScript, Three.js, existing scene architecture  
**Deployment:** Existing GitHub Pages repository  
**Backend:** No additional backend  
**AI:** Existing Nebius Token Factory integration

## 1. Executive Summary

Extend the existing Agentic Previs application with a professional blocking and actor direction workflow.

A film director must be able to direct virtual actors as if rehearsing a scene with real performers.

The director should be able to give instructions such as:

"Falk, stand up, walk slowly toward the screen, stop before your next line and turn toward Lackner."

The application must translate these instructions into structured, editable, spatially valid and temporally synchronized actor actions.

The system must also support direct manipulation in the 3D viewport.

Direct manipulation and natural-language direction must operate on the same underlying scene model.

**The primary objective is reliable, editable and repeatable actor staging — not autonomous improvisation.**

The mandatory reference scenario remains Scene 90 from the supplied KREUZZUG screenplay.

---

## 2. Product Principles

### 2.1 Directing Should Feel Natural

The director describes what the actor should do.

The application handles the implementation details of locomotion, rotations, animation selection and timing.

Avoid exposing technical concepts unless necessary.

### 2.2 One Scene, Multiple Editing Methods

The same blocking action can be created or edited through:

- Natural-language text.
- Local speech-to-text.
- 3D viewport interaction.
- Timeline editing.
- Actor inspector.

All changes must operate on the existing canonical scene model.

### 2.3 Semantic Actions, Not Raw Animation Clips

The director works with meaningful actions:

- Walk to the screen.
- Sit down.
- Look at Lackner.
- Wait for Rothier.
- Reach for the phone.

The animation system determines how to represent these actions using the available animation library.

Do not require the director to choose individual animation clips for every simple instruction.

### 2.4 Reliable Rehearsal

Once a direction is accepted, the same scene must produce the same semantic performance on subsequent playbacks unless explicitly modified.

### 2.5 Director Remains in Control

AI-generated proposals must be visible and reviewable.

The system must not silently change blocking, character behavior or screenplay content.

---

## 3. Feature Scope

Implement five integrated capabilities:

1. Spatial actor blocking.
2. Natural-language action planning.
3. Actor movement and gaze control.
4. Timeline and cue integration.
5. Rehearsal, validation and iteration.

The implementation must reuse:

- Existing actors and rigs.
- Existing animation library.
- Existing Scene Controller.
- Existing semantic events.
- Existing Director Notes.
- Existing deterministic timeline.
- Existing Smart Props.
- Existing Camera Studio.
- Existing iPhone Viewfinder.

Do not duplicate these systems.

---

## 4. Blocking Workspace UX

### 4.1 Entry Point

Add a dedicated "Blocking" workspace or mode inside the existing Stage interface.

It should not feel like a separate application.

The director should be able to enter Blocking while viewing the currently selected scene.

### 4.2 Main Layout

**Center:** Interactive 3D viewport.

**Left:** Scene hierarchy and actor list.

**Right:** Selected actor inspector.

**Bottom:** Blocking timeline.

**Persistent control:** Director Notes input with text and voice.

Prioritize the 3D scene.

Avoid overwhelming the viewport with controls.

### 4.3 Actor Selection

Clicking an actor in the 3D viewport must:

- Select the actor.
- Highlight the actor.
- Show their name.
- Open their inspector.
- Show relevant blocking actions.
- Show active director notes.
- Reveal path and look-at controls.

Selecting an actor through the scene hierarchy must produce the same result.

### 4.4 Blocking Overlays

When relevant, display:

- Current actor position.
- Movement destination.
- Planned movement path.
- Look-at target.
- Facing direction.
- Wait positions.
- Action start/end markers.
- Potential blocking conflicts.

These overlays must be optional.

Camera-monitor output should not contain editing overlays unless explicitly enabled.

---

## 5. Core Blocking Actions

Implement the following semantic actions.

### 5.1 MoveTo

Move an actor to a target location.

Examples:

"Walk to the screen."

"Go to the window."

"Move behind Lackner."

Requirements:

- Resolve the destination.
- Compute an appropriate path.
- Play a suitable locomotion animation.
- Update actor position over time.
- Stop at the destination.
- Respect obstacles.

### 5.2 FaceTo

Rotate the actor's body toward a target.

Examples:

"Turn toward Lackner."

"Face the conference table."

The action should update body orientation without unnecessarily changing position.

### 5.3 LookAt

Change head or gaze direction.

Examples:

"Look at Falk."

"Keep watching the screen."

Requirements:

- Resolve a target actor, prop or point.
- Aim the head where the rig supports it.
- Preserve the existing body action where possible.
- Support an optional duration.

If independent head control is unavailable, use a clearly defined fallback.

Do not claim simultaneous layered motion if the implementation can only rotate the whole character.

### 5.4 Wait / Hold

Keep an actor at a position or in a state until a cue or time condition is met.

Examples:

"Wait until Rothier finishes."

"Stay by the window."

A Hold action may preserve an existing pose rather than automatically returning to idle.

### 5.5 Sit / Stand

Support sitting and standing transitions.

Requirements:

- Identify a suitable seat.
- Move toward the interaction position if required.
- Align the character with the seat.
- Play the transition animation.
- Maintain a consistent seated pose.
- Update occupancy state.

Do not allow multiple actors to occupy the same chair unless explicitly supported.

### 5.6 Interrupt / Freeze

Stop or interrupt an active action.

Examples:

"Stop when Lackner hits the table."

"Freeze while reaching for the phone."

Requirements:

- Preserve current position.
- Preserve current skeletal pose.
- Preserve prop state.
- Stop the interrupted action.
- Maintain deterministic replay behavior.

### 5.7 Resume / Transition

Allow actors to continue or change behavior after an interruption.

Examples:

"After Lackner finishes speaking, sit down."

"When he leaves, continue working."

The system must distinguish between resuming an interrupted action and starting a new action.

---

## 6. Direct 3D Blocking

### 6.1 Position Editing

The user must be able to:

- Select an actor.
- Move an actor.
- Rotate an actor.
- Set a destination.
- Inspect the resulting path.

Provide transform gizmos for position and rotation.

### 6.2 Click-to-Move

When an actor is selected, offer a "Move To" tool.

The director clicks a destination in the scene.

The application creates a structured MoveTo action.

Show the destination and planned path before applying.

### 6.3 Path Editing

Initially provide:

- Start point.
- End point.
- Optional waypoint adjustment.

Advanced spline-path editing can be postponed.

The user should be able to adjust the route manually when the automatically generated route is unsuitable.

### 6.4 Look-at Selection

Provide a "Look At" tool.

The director selects another actor or object.

The system creates a structured target relationship.

This target must remain associated with the selected actor or object even if it moves.

### 6.5 Named Locations

Support semantic stage locations, including:

- Head of table.
- In front of screen.
- At the glass.
- Foot of stairs.
- Upper gallery.
- Entrance.

Named locations must map to concrete positions or regions in the 3D scene.

The director should be able to create and rename additional locations.

---

## 7. Natural-Language Blocking

### 7.1 Supported Instructions

The Director Notes interpreter must understand instructions combining:

- Actor.
- Action.
- Target.
- Timing.
- Style.
- Conditions.

Example:

"Falk, stand up and walk slowly to the screen before your next line."

Expected structured interpretation:

- Actor: Falk.
- First action: StandUp.
- Second action: MoveTo(screen).
- Style: Slow.
- Timing: Finish movement before the next relevant dialogue line.

### 7.2 Action Sequences

Support multi-action instructions.

Example:

"Walk to the screen, stop, turn around and look at Lackner."

Convert into an ordered action sequence.

Do not attempt to play incompatible actions simultaneously.

### 7.3 Timing References

Support:

- Before a dialogue line.
- After a dialogue line.
- During another actor's dialogue.
- At an action marker.
- After another actor completes an action.
- When another actor changes state.

These relationships must remain event-based rather than fixed global times whenever possible.

### 7.4 Acting Style

Support basic style parameters:

- Slowly.
- Quickly.
- Hesitantly.
- Confidently.
- Nervously.
- Aggressively.
- Calmly.

Use existing animation variants and supported speed/body-language controls.

Do not invent animation capabilities.

If the requested style cannot be represented, show available alternatives.

### 7.5 Ambiguity Handling

Example:

"Move over there."

If no target is selected or identifiable, request a location or offer candidate targets.

Do not invent a destination.

### 7.6 Structured Proposals

The LLM must generate structured operation proposals, not executable code.

Example:

```json
{
  "actorId": "falk",
  "operations": [
    {
      "type": "standUp"
    },
    {
      "type": "moveTo",
      "targetId": "screen_front",
      "style": "slow"
    },
    {
      "type": "lookAt",
      "targetId": "lackner"
    }
  ],
  "timing": {
    "relation": "beforeDialogue",
    "dialogueId": "falk_next_line"
  }
}
```

IDs must be resolved against the actual current scene.

The example IDs are illustrative.

### 7.7 Proposal Preview

Before applying a direction, show:

- Affected actor.
- Proposed action sequence.
- Movement destination.
- Timing dependencies.
- Selected animation capabilities.
- Potential conflicts.

Provide:

- Apply.
- Edit.
- Cancel.

---

## 8. Spatial Navigation

### 8.1 Navigation Model

Implement basic navigation around the scene's collision geometry.

A lightweight navigation mesh or waypoint-based navigation system is acceptable.

The chosen solution must be compatible with the existing browser-only architecture.

### 8.2 Path Requirements

Actors should:

- Avoid walls.
- Avoid tables.
- Avoid large obstacles.
- Use available doors and passageways.
- Follow accessible stair routes.

Do not allow actors to walk through large objects.

### 8.3 Actor Movement

Actor movement must have a single authoritative spatial trajectory.

Rendering and root-motion animation must not both independently modify world position.

The visual animation should follow the semantic movement trajectory.

### 8.4 Speed and Timing

Support movement speed parameters.

The path length, movement speed and action duration must be consistent.

If the director requests a movement that cannot be completed before a specified cue, report the conflict.

Do not silently teleport the actor or violate the timing instruction.

### 8.5 Stairs

For Scene 90, actors must be able to move between the main floor and the gallery through the staircase.

Use a predefined navigable stair path if necessary.

The actor's vertical motion must match the stage geometry.

An appropriate stair animation is preferred; a clearly labeled low-fidelity placeholder is acceptable during development but must not be marked as a completed final interaction.

### 8.6 Actor Avoidance

For the first implementation, support basic avoidance or explicit conflict detection between moving actors.

Do not require full crowd simulation.

For the technician's instruction to avoid Lackner's route, the system must either produce a valid avoidance path or report that no valid route was found.

---

## 9. Animation Integration

### 9.1 Semantic Action Mapping

Maintain a registry mapping semantic actions to available animation capabilities.

Example:

```json
{
  "moveTo": ["walk", "slow_walk"],
  "standUp": ["stand_up"],
  "sitDown": ["sit_down"],
  "lookAt": ["head_look"],
  "freeze": ["hold_pose"]
}
```

These are example capability labels, not a claim that the assets already exist.

### 9.2 Animation Blending

Support smooth transitions where appropriate:

- Idle to walk.
- Walk to stop.
- Stand to sit.
- Sit to stand.

Avoid snapping between unrelated poses.

### 9.3 Concurrent Actions

Allow compatible actions to overlap.

Example:

- Walking while looking toward Lackner.

Use layered animation or procedural skeletal control where technically supported.

Incompatible actions must be sequenced, interrupted or flagged.

### 9.4 Retiming

When an action is lengthened or shortened, preserve its meaningful semantic phases.

Do not blindly scale all contact moments if the director intends only to change the approach or settle phase.

### 9.5 Missing Motion

If an appropriate animation is unavailable:

- Report the missing capability.
- Suggest an available substitute.
- Allow manually choosing another animation.

Do not simulate success using an unrelated animation.

---

## 10. Timeline Integration

### 10.1 Actor Tracks

Each actor must have a visible timeline track.

Display semantic actions:

- Walk.
- Sit.
- Stand.
- Look.
- Wait.
- Gesture.
- Interact.
- Freeze.

### 10.2 Action Dependencies

Show when one action depends on another.

Example:

"Falk begins walking after Rothier finishes speaking."

The dependent action's time must be derived from the source event.

### 10.3 Editing

Support:

- Selecting an action.
- Moving an action.
- Changing duration where valid.
- Adjusting relevant semantic markers.
- Inspecting dependencies.
- Editing or removing the underlying rule.

### 10.4 Scrubbing

Scrubbing must correctly reconstruct:

- Actor positions.
- Body orientation.
- Head orientation.
- Active animation pose.
- Frozen states.
- Interaction states.
- Prop ownership.

Do not require playing from the beginning to obtain the correct state.

### 10.5 Deterministic Evaluation

Preserve the existing canonical scene model and compiled event schedule.

For a given scene revision and time, the semantic actor state must be deterministic.

A normal AnimationMixer callback is not sufficient as the sole source of timeline state.

---

## 11. Rehearsal Workflow

### 11.1 Run Modes

Support:

- Run from start.
- Run from selected dialogue line.
- Run from selected beat.
- Pause.
- Resume.
- Step to next event.
- Restart.

### 11.2 During Rehearsal

Allow the director to select an actor and inspect:

- Current action.
- Current destination.
- Current look target.
- Active cue.
- Upcoming action.
- Relevant director notes.

### 11.3 Actor Q&A

Questions may include:

"What are you doing while Falk speaks?"

"Why are you standing by the window?"

"What will happen after Lackner hits the table?"

Answers must use the current scene model and character context.

The actor should not invent an action that is not part of the approved scene and present it as fact.

### 11.4 Persistent Direction

Accepted changes must survive:

- Playback restart.
- Scene reload.
- Browser refresh.
- Project export/import.

Notes must remain editable and traceable to the resulting scene operations.

---

## 12. Conflict Detection and Scene Health

Add a lightweight blocking validation system.

### 12.1 Spatial Conflicts

Detect:

- Destination inside an obstacle.
- Path blocked.
- Unreachable location.
- Two actors assigned to the same occupied seat.
- Impossible spatial relationships.

### 12.2 Timing Conflicts

Detect:

- Movement cannot finish before a required dialogue cue.
- Actor has incompatible overlapping actions.
- Dependent action references a missing event.
- Reaction conflicts with a higher-priority scripted action.
- Circular action dependencies.

### 12.3 Capability Conflicts

Detect:

- Missing animation.
- Unsupported independent head control.
- Missing prop interaction.
- Unavailable stage destination.

### 12.4 Validation UX

Use a small Scene Health indicator.

Show clear findings such as:

"Falk cannot reach the screen before his next line at the current walking speed."

Provide possible resolutions:

- Start earlier.
- Increase speed.
- Choose another destination.
- Keep the conflict unresolved.

**Never silently correct a conflict.**

The director chooses the resolution.

---

## 13. Mandatory Scene 90 Demonstrations

The original Scene 90 requirements remain authoritative.

### Test A — Falk's Screen Movement

Initial state:

Falk is in the conference room.

Director instruction:

"Before you explain the cogwheel train tunnel, stand up, walk toward the screen and take out the laser pointer."

Expected:

1. Falk stands.
2. Falk walks toward the screen.
3. He reaches a valid position.
4. He takes or holds the laser pointer.
5. The relevant dialogue begins at the directed moment.
6. The action remains persistent during replay.

### Test B — Look-at While Moving

Instruction:

"Falk, walk toward the screen while looking briefly at Lackner."

Expected:

- Falk follows the correct path.
- Gaze behavior is visible.
- Movement remains uninterrupted if the rig supports layered control.
- Unsupported motion combinations are reported, not faked.

### Test C — Technician Avoidance

Instruction:

"Technician, stay out of Lackner's path."

Expected:

- The technician's behavior respects Lackner's planned movement where feasible.
- Changing Lackner's path triggers reevaluation.
- Conflicts are reported when avoidance is impossible.
- The instruction survives replay.

### Test D — Table-Slam Freeze

Lackner strikes the table.

At the semantic contact marker:

- Relevant actors stop reaching for phones.
- Current skeletal poses are preserved.
- Props remain in the correct state.
- Lackner's scripted action continues.
- All cameras display the same event.

### Test E — Change Table-Slam Timing

Move Lackner's action two seconds later.

Expected:

- The contact marker moves.
- Dependent reactions follow.
- No reaction remains at its old absolute time.

### Test F — Scrubbing

Seek directly to a moment after the table impact.

Expected:

- Correct actor positions.
- Correct frozen poses.
- Correct props.
- Correct scene state.

Seek backward.

The previous actions must be reconstructed.

### Test G — Natural-Language Revision

Instruction:

"Falk, walk more slowly and pause before turning around."

Expected:

- An updated action proposal is shown.
- Timing implications are visible.
- The director confirms the change.
- The action is stored and replayed correctly.

### Test H — Camera Consistency

Observe the same movement through:

- Master Wide.
- Lackner Close-up.
- Falk Medium.
- Reaction Camera.

All camera views use the same scene state and timeline.

### Test I — Voice Direction

Use either supported local Speech-to-Text engine to speak a blocking instruction.

Expected:

- Local transcription.
- Editable transcript.
- Validated Director Notes proposal.
- Director confirmation.
- Persistent scene update.

---

## 14. Technical Data Model

Reuse the existing scene model.

Extend it with explicit semantic blocking data where needed.

Illustrative:

```typescript
interface BlockingAction {
  id: string;
  actorId: string;

  kind:
    | "moveTo"
    | "faceTo"
    | "lookAt"
    | "wait"
    | "sitDown"
    | "standUp"
    | "freeze"
    | "resume";

  targetId?: string;

  startCondition: ActionCondition;

  style?: {
    speed?: "slow" | "normal" | "fast";
    mood?: string;
  };

  interruptibility:
    | "none"
    | "phase-boundary"
    | "any";

  provenanceId: string;
}
```

Add structured trajectories and orientation targets as appropriate.

The model should represent:

- Action identity.
- Actor identity.
- Semantic target.
- Movement path.
- Timing.
- Animation capability.
- Event dependencies.
- Director provenance.

The renderer must not become the source of truth.

### Runtime

Keep a distinction between:

1. Authored blocking.
2. Validated and compiled actions.
3. Evaluated semantic scene state.
4. Visual animation rendering.

The LLM operates during authoring only.

No LLM is required to execute a previously approved scene.

---

## 15. Performance

The blocking system should remain usable with approximately ten actors in Scene 90.

Prioritize:

- Deterministic semantic states.
- Responsive editing.
- Smooth movement.
- Reasonable browser performance.

Do not continuously recompute navigation paths if no relevant spatial relationship has changed.

Cache validated paths when appropriate.

Use lightweight character models and animation blending.

The system must remain compatible with the existing four-camera monitoring setup.

---

## 16. UX Acceptance Criteria

- [ ] Actors can be selected in the viewport.
- [ ] Actors can be moved and rotated directly.
- [ ] A movement destination can be selected.
- [ ] The planned path is visible.
- [ ] Named scene locations can be referenced.
- [ ] Natural-language instructions create structured blocking proposals.
- [ ] Multi-step actor directions are supported.
- [ ] Dialogue-based cues work.
- [ ] Actor-state-based cues work.
- [ ] Look-at targets can reference other actors.
- [ ] Compatible gaze and movement actions can overlap where supported.
- [ ] Wait and Hold behavior works.
- [ ] Sit/Stand transitions work.
- [ ] Basic obstacle avoidance works.
- [ ] Stair navigation works in Scene 90.
- [ ] Impossible instructions produce visible findings.
- [ ] Timeline editing modifies the same scene model as Director Notes.
- [ ] Scrubbing reconstructs correct actor state.
- [ ] Accepted directions survive replay.
- [ ] The table-slam freeze remains correct.
- [ ] Four-camera synchronization remains correct.
- [ ] Voice-based directing continues working.
- [ ] Project save/export preserves blocking.
- [ ] No new backend is required.

---

## 17. Implementation Roadmap

### Milestone 1 — Actor Selection and Direct Editing

Implement contextual actor selection, transform tools and blocking overlays.

### Milestone 2 — Semantic Actions

Implement MoveTo, FaceTo, LookAt, Wait, Sit, Stand and Freeze using existing animations.

### Milestone 3 — Spatial Paths

Add navigation, named locations and basic obstacle handling.

### Milestone 4 — Director Notes

Extend the existing Nebius interpreter with structured blocking commands and multi-action sequences.

### Milestone 5 — Timeline Integration

Integrate action paths, cues, timing dependencies, retiming and deterministic scrubbing.

### Milestone 6 — Scene Health

Implement spatial, timing and capability checks.

### Milestone 7 — Scene 90 Validation

Run the mandatory blocking demonstrations, including the table-slam and technician avoidance sequence.

### Milestone 8 — Deployment

Test the existing application for regressions.

Commit and push changes to the existing GitHub repository.

Verify the deployed GitHub Pages application.

---

## 18. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live deployment URL.
3. Working Blocking workspace.
4. Demonstration of click-to-move.
5. Demonstration of natural-language blocking.
6. Demonstration of actor gaze control.
7. Demonstration of dialogue-linked movement.
8. Demonstration of Scene 90 table-slam synchronization.
9. Demonstration of technician path avoidance.
10. Evidence of deterministic scrubbing.
11. Scene Health / conflict detection examples.
12. Regression test results.
13. Explicit list of incomplete requirements.

Do not mark features as complete if they are represented only by UI controls or mocked behaviors.

Actual 3D actions must be visible and testable.

---

## 19. Definition of Done

The feature is complete when a director can select Falk and say:

"Stand up, walk toward the screen, wait for Rothier to finish speaking, turn toward Lackner and then begin your explanation."

The system must:

1. Understand the instruction.
2. Resolve the actors, destinations and dialogue references.
3. Generate a structured blocking plan.
4. Validate spatial and temporal feasibility.
5. Show the proposed plan.
6. Allow the director to approve or edit it.
7. Execute the actions using real 3D movement.
8. Preserve the result across repeated takes.
9. Reconstruct correct state during timeline scrubbing.
10. Display the same performance in every camera view.

**Final instruction to Devin:**

This is an extension of the already implemented Agentic Previs application.

Preserve the existing script-first workflow, asset library, scene model, actor animation system, event cues, Director Notes, local voice recognition, camera studio and iPhone viewfinder.

Do not rebuild existing infrastructure.

Do not introduce a separate blocking state model.

Prioritize a believable, reliable and editable scene rehearsal over additional generative features.

The system should make the director feel that they are directing actors, not programming animation clips.
