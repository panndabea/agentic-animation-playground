---
status: archived
title: "PRD Addendum v2.0 — Agentic Previs: Scene 90"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v2.0 — Agentic Previs: Scene 90

**Project:** Agentic Animation Playground  
**Feature:** Full Scene 90 Rehearsal, Coordinated Actors & Multi-Camera Previs  
**Priority:** P0 — Mandatory  
**Implementation:** Vanilla JavaScript, Three.js, static hosting  
**Reference documents:** Agentic Previs Detailed Brief (Marc Weigert, October 23, 2026); UX- und Systemarchitektur für eine agentische Film-Previsualisierung mit Timeline und natürlicher Regieführung.

## 1. Mission

Extend the Animation Playground into a functional agentic film-previsualization prototype that satisfies the requirements of the supplied Agentic Previs Detailed Brief.

**Scene 90 from KREUZZUG is the mandatory end-to-end acceptance scenario.**

Do not replace it with a generic demo.

The system must support a continuous, replayable 3D rehearsal with digital actors that can receive natural-language directions, perform actions, interact with props, respond to events and be filmed from multiple virtual cameras.

Rendering quality is secondary. Correct blocking, timing, actor interactions, reproducibility and editability are essential.

The finished system must demonstrate a director giving instructions, replaying the scene and observing the resulting changes.

The application must remain functional without a backend.

---

## 2. Mandatory Source Requirements

The two attached PDFs are authoritative for this implementation.

Read both completely before beginning development.

Extract and maintain a requirement checklist mapping each requirement to:

- Implementation status.
- Relevant code.
- Test case.
- Demonstration evidence.
- Known limitations.

Do not silently replace an original requirement with a simpler approximation.

If a requirement cannot be satisfied, report it explicitly as incomplete.

### Important scope distinction

The original brief permits teams to focus on one of four areas: Set, Actors, Direction or Cameras.

For this project, however, the goal is an integrated demonstration across all four areas.

The table-slam sequence, persistent director notes, synchronized actor reactions and working camera previews are mandatory.

The phone-based virtual viewfinder is also part of the original requirements, not an optional replacement for the four-camera monitor.

---

## 3. Mandatory Scene — KREUZZUG, Scene 90

### 3.1 Scene Setup

Implement the crisis-room scene at the fictional Eibsee Hotel as described in the supplied screenplay and set reference.

The set must include:

- Double-height lounge.
- Long conference table.
- Ten chairs.
- Floor-to-ceiling window wall.
- Visible lake and mountain backdrop.
- Open staircase.
- Upper gallery.
- Large movable TV/presentation screen.
- At least one entrance/exit.
- Floor obstacles represented by collision geometry.
- Phones, radios, papers, cables and a laser pointer.

Low-poly rendering is acceptable.

The layout must be spatially meaningful, not merely decorative.

Actors must be able to navigate around obstacles and use named scene locations, including:

- Head of table
- At the glass
- In front of the screen
- Foot of stairs
- Upper gallery
- Entrance

### 3.2 Actor Requirements

Represent the approximately ten people described in the screenplay.

Main speaking characters must include:

- Hans-Peter Lackner
- August Falk
- Bierpriegl
- Hans Rothier

Supporting characters must include:

- Dr. Raphael Kleinkirchner
- Technician
- Other officials present in the crisis meeting

Use the supplied character descriptions and screenplay as context.

Each speaking actor must know:

1. Their character identity and motivation.
2. Their dialogue and the surrounding scene.
3. Their scripted and directed physical business.

Non-speaking extras may use simpler contextual rules and preplanned business.

All figures must be visually legible, with articulated limbs, distinct head direction, locomotion and object interactions.

Do not use simple cylinders as actor substitutes.

### 3.3 Dialogue

Use the supplied screenplay dialogue in its original order.

Dialogue can be represented by timed subtitles rather than audio.

The system must support triggering actions relative to dialogue lines.

Examples:

- Before Falk says a particular line, he walks toward the screen.
- After Rothier raises the possibility of another attack, officials reach toward their phones.
- Lackner's table-slam occurs after the reach-for-phones action has begun.

Do not arbitrarily rewrite the dialogue or replace the screenplay with improvised content.

---

## 4. P0 Critical Feature — The Table-Slam Sequence

**This is the primary acceptance test of the entire project.**

The demonstration must not be considered complete unless this sequence works reliably.

### 4.1 Required Sequence

**Step 1 — The threat is raised**

Rothier delivers the scripted warning about a possible attack.

**Step 2 — Multiple actions begin**

Several officials begin reaching for phones or radios.

These must be visible physical movements, not UI status changes.

At the same time, other actors continue their existing business.

**Step 3 — Lackner strikes the table**

Lackner performs a recognizable physical table-slam action.

His arm moves toward the actual tabletop.

The animation must visibly align the hand with the table.

**Step 4 — The impact event occurs**

At the moment the hand contacts the table, emit the semantic event:

`lackner.table_slam.impact`

This event must occur at the contact moment, NOT merely at the end of the animation.

**Step 5 — The room freezes**

All affected actors immediately stop their current actions.

Examples:

- An official stops reaching for a phone.
- Another freezes with their hand above a radio.
- The technician interrupts cable work.
- A character shuffling papers stops.

The interrupted animation must preserve its current visible pose.

**Step 6 — Lackner continues**

Lackner delivers the scripted order to stop using phones and radios.

Only specifically directed actors may resume or transition to further actions.

### 4.2 Critical Technical Requirements

Do not implement the table-slam cue using a fixed global timestamp.

Do not trigger the group reaction simply because an animation ended.

Use a semantic marker anchored to the source animation.

Example:

```json
{
  "actionId": "lackner_slam_01",
  "actorId": "lackner",
  "animationId": "table_slam",
  "markers": [
    {
      "id": "impact",
      "type": "contact",
      "normalizedTime": 0.65
    }
  ]
}
```

The normalized time above is illustrative only. Calibrate the marker to the real animation.

When the animation is retimed, the semantic marker must follow the correct phase or normalized position.

The marker defines the authored event time. The 3D geometry must visually agree with it.

Do not treat arbitrary collision detection as the authoritative timing source during timeline scrubbing.

### 4.3 Freeze Behavior

Implement an explicit `freeze` action that can interrupt active animations.

Requirements:

- Preserve the actual skeletal pose at the interruption time.
- Stop root motion at the correct position.
- Preserve held props.
- Preserve hand orientation.
- Prevent automatic blending into an idle animation.
- Maintain the frozen state until another rule releases or replaces it.

An actor may subsequently perform a different directed reaction, such as looking toward Lackner, without incorrectly resetting the entire body pose.

Head turns, if supported, should use an upper-body layer or equivalent skeletal control.

### 4.4 Mandatory Table-Slam Test Cases

**Test A — Normal playback**

Play from the beginning of the relevant sequence.

All active phone-reaching actions stop at the impact marker.

**Test B — Source action shifted**

Move Lackner's table-slam action two seconds later.

All reactions must move by the same amount without independently modifying their rules.

**Test C — Slower movement**

Increase the duration of the table-slam's pre-contact phase.

The impact occurs later and all dependent reactions follow automatically.

**Test D — Direct seek**

Jump directly to a time after the impact.

The correct interrupted and frozen actor states must be visible.

**Test E — Backward scrubbing**

Seek backward to a moment before the impact.

The reaching motions and prop states must be reconstructed correctly.

**Test F — Repeated playback**

Replay the same scene without modifying the scene model.

The relevant events, positions and resulting semantic states must be identical.

**Test G — Camera synchronization**

Observe the table-slam and reactions through four cameras.

All cameras must display the same semantic moment and actor states.

**Test H — Persistent direction**

Change a reaction through a natural-language director note.

Replay the scene.

The changed behavior must still apply.

These tests must be automated where feasible and manually demonstrated in the browser.

---

## 5. Persistent Natural-Language Direction

### 5.1 Actor Q&A

A director must be able to select an actor and ask questions such as:

- Why are you standing here?
- Who do you trust?
- What are you doing while Falk speaks?
- What will you do when Lackner strikes the table?

Answers should be grounded in:

- Character description.
- Script.
- Current scene state.
- Active director notes.

The interface should distinguish character-role answers from performer explanations when requested.

### 5.2 Director Notes

Support instructions addressed to:

- A single actor.
- A selected group.
- Everyone in the room.

Example instructions:

"Falk, before your tunnel explanation, stand up and walk toward the screen."

"Technician, stay out of Lackner's path."

"Everyone, stop reaching for your phones when Lackner hits the table."

"Rothier, hesitate before reaching for the radio."

Director notes must survive replay and browser reload.

### 5.3 Supported Cue Types

Implement all three cue categories from the original brief:

**Dialogue cue**

Before or after a specified screenplay line.

**Action cue**

When a scripted action reaches a semantic moment.

**Actor-state cue**

When another actor enters, exits, reaches a location or changes state.

Example:

"When Lackner leaves the room, walk toward the window."

Do not implement actor-state triggers as fixed delays.

### 5.4 LLM Role

Use the existing optional Nebius Token Factory integration.

The LLM translates natural-language directions into structured scene operations and persistent reaction rules.

It must not execute arbitrary code or directly mutate the animation engine.

Proposals must be validated before application.

The actor's actual performance must be generated from approved scene data.

No LLM calls during playback, scrubbing or frame rendering.

If direct browser API access is blocked, the full non-AI demo must continue working. The manual structured-command fallback must remain available.

---

## 6. Canonical Scene Model

Follow the core architecture described in the attached UX/System Architecture PDF.

There must be **one authoritative scene model**.

Both direct timeline edits and natural-language directions must modify that model through structured operations.

Suggested minimum entities:

- `Scene`
- `Actor`
- `SemanticAction`
- `ActionPhase`
- `SemanticMarker`
- `ReactionRule`
- `SmartObject`
- `SceneOperation`
- `ChangeTransaction`
- `CompiledEvent`
- `CompiledTimeline`
- `CameraSetup`

The visual renderer must not own the authoritative semantic state.

### 6.1 Action Structure

Actions have meaningful phases.

Example:

`approach → impact → settle`

For a pickup action:

`reach → contact → secured → carry`

The timing of an event is derived from its phase and marker.

### 6.2 Reaction Dependencies

Use structured rules:

`WHEN source event THEN target action`

Allow offsets where appropriate.

An offset of zero means the reaction begins at the same semantic event time.

Computed reaction times must not be stored as independent authoritative timestamps.

### 6.3 Deterministic Playback

Implement:

`evaluateSceneAt(scene, time)`

The result must be independent of previous playback history.

For a given scene version, take, time and deterministic seed, the semantic state must be identical.

Support:

- Normal playback
- Pause
- Resume
- Direct seek
- Backward scrubbing
- Restart
- Playback from a selected dialogue line
- Step-through by scene beat

For a small prototype, a compiled event list with deterministic replay from the initial state is acceptable.

Snapshots are optional optimizations.

Do not rely on AnimationMixer callbacks to reconstruct semantic state after seeking.

### 6.4 Change Handling

Director notes and timeline changes must use the same structured change pipeline.

Retain the original director note as provenance.

Support listing, editing, disabling and removing notes.

For the MVP, a scene snapshot plus ordered change transactions is sufficient.

A full event-sourcing infrastructure is not required.

---

## 7. Props and Physical Interactions

This feature is required for Scene 90.

Implement simple Smart Props.

Initial props:

- Phones
- Radios
- Laser pointer
- Stack of papers
- Cables
- Laptop
- Presentation screen

### 7.1 Required Interactions

Support at least:

- Reach for a prop.
- Pick up a prop.
- Hold a prop.
- Put down a prop.
- Point with a prop.
- Stop interacting with a prop.

Props must have stable ownership and attachment state.

A prop cannot be held by two actors simultaneously unless an explicit transfer operation is supported.

### 7.2 Contact Events

At pickup contact:

- Update semantic ownership.
- Attach the visual prop to the appropriate hand attachment.
- Continue the animation.

At putdown release:

- Detach the visual prop.
- Update ownership.
- Place it in the appropriate scene location.

The underlying object state must be correct during playback and direct timeline seeking.

### 7.3 Table-Slam Prop Validation

At the freeze cue, phones and radios must remain in the correct positions relative to the interrupted actions.

No prop should teleport or snap to an incorrect pose.

If an actor was reaching for a phone but had not yet touched it, the phone must remain on the table.

---

## 8. Animation and Character System

Continue using the large free animation library from the initial PRD.

However, a large animation count is not sufficient for acceptance.

The Scene 90 demo needs compatible motion capabilities:

- Walk
- Stand
- Sit
- Stand up
- Reach
- Stop/freeze
- Look at another actor
- Point
- Hold object
- Basic gesture
- Table slam
- Stair locomotion

If the chosen library lacks a suitable table-slam animation, create or adapt one.

A genuine, identifiable hand-to-table contact must be visible.

Do not substitute a generic waving animation or claim that the action is implemented when only an event fires.

If a gesture cannot be represented by a single clip, combine animations with skeletal layering or a limited procedural adjustment.

A full procedural animation system is not required.

---

## 9. Spatial Blocking and Navigation

Actors must occupy meaningful spatial positions and move between them.

Implement:

- Named destination points.
- Basic path planning around obstacles.
- Walk-to-position behavior.
- Actor facing direction.
- Look-at targets.
- Sitting and standing transitions.
- Stair and gallery navigation.

Movements must not pass through large obstacles or the conference table.

The technician must be able to avoid Lackner's path if directed.

Movement changes must persist across rehearsal runs.

When a direction conflicts with scene geometry or actor capabilities, display a clear warning rather than silently ignoring it.

---

## 10. Cameras and Multi-Camera Studio

Keep all requirements from the previous Multi-Camera Studio addendum.

Additionally, meet the original camera requirements.

### 10.1 Four-Camera Monitor

Implement up to four simultaneous camera views.

Use one shared scene and one timeline.

Views must display identical actor states at the same time.

Suggested setups:

- 90A — Master Wide
- 90B — Lackner Close-up
- 90C — Falk Medium
- 90D — Phone-Reaction Coverage

### 10.2 Camera Metadata

Each camera setup must support:

- Setup ID
- Name
- Position
- Orientation
- Focal length
- Sensor size
- Scene in-point
- Scene out-point
- Director note

Support 18, 24, 35, 50 and 85 mm lens presets.

Camera setups must remain valid when actors' blocking changes.

### 10.3 Camera Placement

Provide:

- Create from current Stage view.
- Manual camera transform controls.
- Frustum visualization.
- Lens preview.
- Setup naming.
- PNG still capture.
- Playback through any saved camera.

### 10.4 Mobile Viewfinder — Required

Implement a phone-based virtual viewfinder consistent with the original brief.

The user should be able to:

1. Open a mobile viewfinder.
2. See the current 3D scene.
3. Use phone orientation sensors to aim the virtual camera.
4. Adjust virtual position.
5. Select a focal length.
6. Save the resulting camera setup.
7. See the saved setup in the Camera Studio.

Orientation tracking should request browser permissions where required.

Provide a drag-based fallback if motion sensors are unavailable.

**Static hosting constraint:** A phone and desktop running on different devices do not automatically share live state.

Do not claim that localStorage or BroadcastChannel synchronizes separate devices.

Investigate a backend-free connection using WebRTC data channels with manual pairing/signaling if needed.

If reliable live cross-device synchronization cannot be delivered within the static-only constraint, clearly distinguish:

- A working mobile standalone viewfinder.
- Desktop/mobile synchronization, which remains incomplete.

Do not hide this limitation.

### 10.5 Camera Output

The original brief describes a shot list rather than an edited final movie.

Keep cameras independent of scene playback.

Support camera metadata export and PNG stills.

Video recording, animated camera moves and full dailies export can be postponed.

---

## 11. User Interface

The application should offer these main workspaces:

### Animation Library

Browse and preview available animation clips.

### Stage

View and edit the 3D set, actors, props and cameras.

### Director

Select actors, ask questions and provide natural-language notes.

### Timeline

Inspect actions, dialogue, semantic markers and derived reactions.

### Camera Studio

Monitor up to four camera perspectives simultaneously.

The UI should explain dependencies in filmmaking language:

"Rothier reacts to Lackner's table impact."

Avoid exposing implementation terminology such as dependency graphs unless a technical inspector is opened.

### Timeline Visualization

Source actions are regular editable clips.

Semantic markers are visible inside source clips.

Dependent reactions should be visually distinct and inspectable.

When selecting a reaction, show:

- Trigger
- Source actor
- Source action
- Semantic marker
- Offset
- Resulting start time
- Original director note, if applicable

Do not make derived reactions look like independent manually authored clips.

---

## 12. Built-in Scene 90 Demo

Include a prominent button:

**Load Scene 90**

This must load the reference set, character profiles, dialogue, props, actions, camera setup examples and all rules required for the table-slam demonstration.

No API key should be necessary to load or play the baseline scene.

### Mandatory Demonstration Flow

1. Load Scene 90.
2. Play through the scripted action sequence.
3. Observe actors performing their physical business.
4. Reach the moment where phones and radios are being grabbed.
5. Watch Lackner strike the table.
6. Verify that the room freezes at contact.
7. Replay the scene from the beginning.
8. Select Lackner and give a natural-language directing note.
9. Give the technician a second note dependent on Lackner.
10. Replay and observe both changes.
11. Move or retime the table-slam action.
12. Verify that all dependent reactions follow.
13. Seek backward and forward across the impact.
14. Verify correct actor and prop states.
15. Watch the sequence simultaneously through four cameras.
16. Save a camera setup and capture a still.
17. Reload the browser and verify that accepted notes remain available.

This workflow is the project's primary end-to-end demonstration.

---

## 13. Quality Gates

Development must proceed through verified stages.

### Gate 1 — Animation Foundation

A rigged character can play real animation clips.

### Gate 2 — Real Set and Actors

Scene 90's environment, cast and primary props are visible.

### Gate 3 — Table-Slam Contact

Lackner visibly hits the table and the semantic impact marker aligns with contact.

### Gate 4 — Synchronized Reaction

Multiple actors stop their active movements at impact.

### Gate 5 — Deterministic Timeline

Shifting, retiming, seeking and replaying preserve correct dependencies and scene state.

### Gate 6 — Direction

Persistent natural-language notes modify the scene and survive reruns.

### Gate 7 — Cameras

Up to four synchronized views work; camera placement and still capture are functional.

### Gate 8 — Mobile Viewfinder

Phone orientation, lens selection and camera placement work, with any cross-device limitations documented.

### Gate 9 — GitHub Deployment

All completed functionality is verified in the deployed static application.

Do not mark a gate complete based solely on code inspection or a mocked UI.

The actual 3D behavior must be demonstrated.

---

## 14. Automated Test Requirements

Create tests for:

- Contact-marker time calculation.
- Reaction dependency resolution.
- Source-action shifting.
- Phase-aware retiming.
- Freeze-state reconstruction.
- Prop ownership.
- Direct seeking.
- Backward scrubbing.
- Deterministic event ordering.
- Persistent director notes.
- Actor-ID and animation-ID validation.
- Multiple reactions triggered by one event.
- Conflicting reaction rules.
- Scene import/export.
- Camera synchronization against shared scene time.

Key invariant:

`evaluateSceneAt(t)` must produce equivalent semantic state after forward playback, direct seeking, backward scrubbing or restart.

Test the baseline scene without API access.

Where possible, provide a browser-based automated smoke test that actually renders Scene 90 and captures the key table-impact moment.

---

## 15. Required Evidence

Before reporting completion, Devin must provide:

1. GitHub repository URL.
2. Live GitHub Pages URL.
3. Screenshot of Scene 90.
4. Video or equivalent captured evidence showing the table-slam and synchronized reactions.
5. Screenshot of four synchronized camera views.
6. Test results for shifting and retiming the slam.
7. Test results for forward/backward scrubbing.
8. Demonstration of persistent director notes.
9. Nebius API integration status.
10. Mobile viewfinder status.
11. Requirement traceability checklist.
12. Explicit list of incomplete requirements.

The project must not be labeled fully compliant if essential tests fail.

---

## 16. Implementation Priorities

**P0 — Must work**

- Scene 90 baseline.
- Table-slam with calibrated impact marker.
- Coordinated multi-actor freeze.
- Correct prop and actor states.
- Deterministic playback and scrubbing.
- Persistent director notes.
- Four synchronized camera views.
- Working static deployment.

**P1 — Required for full original-brief coverage**

- All speaking actors with individual Q&A.
- Supporting extras and their business.
- Dialogue-linked actions.
- Actor-state triggers.
- Meaningful set navigation.
- Phone-based camera viewfinder.
- Camera setup metadata and playback.

**P2 — Later enhancements**

- More sophisticated emotional acting.
- Complex procedural gestures.
- Automatic advanced camera composition.
- Camera movement tracks.
- Video export.
- Full take-management system.
- General-purpose constraint solver.
- More than one screenplay scene.

P2 features must not delay or replace P0 correctness.

---

## 17. Definition of Done

The completed demo should answer these questions with visible evidence:

**Can multiple digital actors perform a scripted scene continuously?**

**Can the director modify their behavior through natural language?**

**Can an exact physical event cause several actors to react at once?**

**Can the system replay these reactions deterministically?**

**Can the same scene be observed from multiple persistent camera setups?**

The most important demonstration is the table-slam sequence.

If Lackner visibly hits the table, several actors stop reaching for their phones at the exact moment of impact, and the same behavior survives retiming, scrubbing and repeated playback, then the core orchestration problem has been solved.

**Final instruction to Devin:**

Do not optimize for the appearance of completeness.

Build a small number of fully functioning capabilities, validate them against the supplied documents and demonstrate the table-slam sequence end-to-end.

A polished interface with nonfunctional actor interactions does not satisfy the requirements.

Correct causal behavior matters more than visual quality.

Commit, push, deploy and verify the actual implementation on GitHub Pages.
