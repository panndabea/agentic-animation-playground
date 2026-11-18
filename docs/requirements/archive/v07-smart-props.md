---
status: archived
title: "PRD Addendum v7.0 — Smart Props & Physical Business"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v7.0 — Smart Props & Physical Business

**Project:** Agentic Previs  
**Feature:** Smart Props, Object Interactions & Actor Business  
**Type:** Incremental Feature Extension  
**Priority:** P0 — Core Scene 90 Requirements  
**Status:** Extend the existing implementation  
**Technology:** Vanilla JavaScript, Three.js, existing animation and scene systems  
**Deployment:** Existing GitHub Pages repository  
**Backend:** No additional backend  
**AI:** Existing Nebius Token Factory integration

---

## 1. Executive Summary

Extend the existing Agentic Previs application with a reliable, editable and deterministic prop interaction system.

Digital actors must be able to interact meaningfully with objects in their environment.

The director should be able to issue instructions such as:

"Falk, pick up the laser pointer, walk to the screen, point at the map and put the pointer down when Lackner interrupts you."

The application must convert these instructions into structured actions that combine:

- Actor movement.
- Object interaction.
- Hand positioning.
- Animation playback.
- Semantic contact events.
- Object attachment and ownership.
- Timeline dependencies.
- Persistent director notes.

**The goal is believable physical business, not full physics simulation.**

All interactions must remain repeatable and correct during playback, seeking and backward timeline scrubbing.

The mandatory reference scenario remains Scene 90 from KREUZZUG.

---

## 2. Product Principles

### 2.1 Objects Have Meaning

A prop is not just visual geometry.

Each prop has:

- Identity.
- Position.
- Orientation.
- Interaction capabilities.
- Current state.
- Optional ownership.
- Available interaction points.
- Relevant semantic events.

### 2.2 Actors Interact Through Semantic Actions

The director should not have to manipulate individual skeletal bones manually.

Instructions are expressed as:

- Reach for the phone.
- Pick up the laser pointer.
- Hold the pointer.
- Point toward the screen.
- Put down the pointer.
- Shuffle the papers.

The system translates these actions into supported animations and object-state transitions.

### 2.3 Contact Events Are Authoritative

A prop changes state at a defined semantic moment.

Example:

The laser pointer becomes attached to Falk's hand when the pickup action reaches its `secured` marker.

The action's overall completion is not automatically the pickup moment.

### 2.4 No Silent Corrections

If an actor cannot reach an object, the system must report the problem.

Do not silently teleport the actor, move the object or pretend the interaction succeeded.

### 2.5 Existing Architecture Remains Authoritative

Reuse the existing:

- Canonical scene model.
- SemanticAction and SemanticMarker concepts.
- Deterministic timeline.
- Blocking Editor.
- Animation Controller.
- Director Notes.
- Camera Studio.
- Scene Health system.

Do not create a competing prop state model.

---

## 3. Feature Scope

Implement the following capabilities:

1. Smart Prop definitions.
2. Interactive prop placement.
3. Reach and pickup.
4. Hold and carry.
5. Put down and release.
6. Context-specific prop interactions.
7. Deterministic ownership and attachment.
8. Cue-dependent interruption.
9. Natural-language prop direction.
10. Timeline integration and scene validation.

Do not build a general-purpose rigid-body physics engine.

---

## 4. Smart Prop Library

### 4.1 Prop Categories

Extend the existing asset library with interactive props.

Suggested categories:

- Communication devices.
- Office objects.
- Presentation tools.
- Furniture.
- Documents.
- Cables and equipment.
- Food and beverages.
- General handheld props.

### 4.2 Initial Required Props

For Scene 90, implement:

| Prop | Required interactions |
|---|---|
| Phone | Reach, pick up, hold, put down |
| Radio | Reach, pick up, hold, put down |
| Laser pointer | Pick up, hold, point, put down |
| Paper stack | Pick up, shuffle, drop, collect |
| Laptop | Approach, interact, operate |
| Cable | Hold endpoint, place/connect, continue cable work |
| Table | Interaction surface, collision, table-slam contact |
| Chair | Sit, stand, occupancy |
| TV screen | Look-at and pointing target |

These interaction types must be tied to actual capabilities, not merely displayed as labels.

### 4.3 Prop Metadata

Each prop requires structured metadata.

Example:

```json
{
  "id": "laser_pointer_01",
  "name": "Laser Pointer",
  "type": "handheld",
  "capabilities": [
    "reach",
    "pickUp",
    "hold",
    "point",
    "putDown"
  ],
  "state": "resting",
  "ownerActorId": null,
  "attachedTo": null,
  "interactionPoints": {
    "grip": "grip_right",
    "rest": "table_surface"
  }
}
```

This is an illustrative schema. Adapt it to the existing canonical scene model instead of introducing duplicate authorities.

### 4.4 Prop Capability Registry

Maintain a capability registry.

For example:

`phone → reach, pickUp, hold, putDown`

`laserPointer → pickUp, hold, point, putDown`

`table → supportSurface, contactTarget`

Capabilities must correspond to implemented behavior.

Do not expose an interaction as functional merely because its name appears in the registry.

---

## 5. Prop Editing UX

### 5.1 Placement

The director must be able to:

- Select a prop from the library.
- Add it to the scene.
- Move it.
- Rotate it.
- Scale it where appropriate.
- Assign an initial resting surface.
- Assign or change interaction points.
- Delete it.
- Duplicate it.

### 5.2 Inspector

Selecting a prop shows:

- Name.
- Type.
- Position.
- Orientation.
- Capabilities.
- Current owner.
- Attachment target.
- Current semantic state.
- Active interactions.
- Relevant director notes.

### 5.3 Interaction Points

Display optional interaction gizmos for:

- Grip location.
- Resting placement.
- Contact point.
- Pointing direction.
- Interaction zone.

These should be visible only in editing mode.

### 5.4 Contextual Actions

When the director selects a prop, show available actions.

For example:

Select Laser Pointer:

- Assign actor.
- Pick up.
- Put down.
- Point at target.
- Inspect interactions.

Unsupported actions must not be shown as executable options.

---

## 6. Reach and Pickup System

### 6.1 Required Action Phases

Represent a pickup as semantic phases:

`approach → reach → contact → secure → lift`

Not every animation needs every phase, but semantic state changes must be explicitly defined.

### 6.2 Approach

The actor moves toward an appropriate interaction position.

Requirements:

- Respect navigation geometry.
- Avoid major obstacles.
- Align with the object.
- Stop within reachable distance.

### 6.3 Reach

The actor extends an appropriate hand toward the object.

Use:

- Existing reach animation.
- Validated animation blending.
- Limited inverse kinematics where needed.

The interaction should visually target the actual object.

### 6.4 Contact

The actor's hand reaches the object.

Emit a semantic contact event.

Contact alone does not necessarily mean the object is securely held.

### 6.5 Secure / Pickup

At the secured marker:

- Validate the object's availability.
- Transfer semantic ownership.
- Attach the visual object to the actor's hand.
- Preserve its correct transform.
- Continue the animation.

### 6.6 Failed Pickup

A pickup must fail clearly if:

- The prop is unavailable.
- Another actor owns the prop.
- The prop is out of reach.
- The interaction is unsupported.
- The relevant actor animation is missing.

Do not silently succeed.

---

## 7. Hand Attachments and Object Alignment

### 7.1 Attachment Points

Use named skeletal attachment points.

Examples:

- `rightHand`
- `leftHand`

Props should contain configurable local grip offsets.

### 7.2 Visual Attachment

When a prop is secured, attach its visual representation to the correct skeletal attachment.

The prop must follow the hand as the actor moves.

### 7.3 Alignment

Provide a calibration interface for adjusting:

- Grip offset.
- Local rotation.
- Hand assignment.
- Object orientation.

Allow developers to save calibrated presets per compatible prop/rig combination.

### 7.4 Coordinate Spaces

Explicitly distinguish:

- World-space transform.
- Actor-space transform.
- Bone-space attachment transform.
- Prop-local grip transform.

Attachment must not cause sudden visible jumping when transitioning from a world-space object to a held object.

### 7.5 Limitations

General-purpose IK is not required.

Prioritize reliable interactions for the selected shared character rig.

If precise hand alignment is impossible, expose the limitation and provide calibration controls.

---

## 8. Holding, Carrying and Using Props

### 8.1 Hold

While holding a prop:

- The prop remains attached.
- Ownership remains unchanged.
- The prop follows the hand.
- Compatible locomotion remains possible.

### 8.2 Walking with Props

Support walking while carrying small handheld objects.

Do not force an actor into an idle pose merely because they are holding something.

Use appropriate animation blending or a dedicated carry variant.

### 8.3 Pointing

The laser pointer must support a pointing action.

Example:

"Falk points at the screen."

Required:

- Pointing target.
- Arm orientation.
- Pointer orientation.
- Visible target direction.

A simple ray or line may represent the pointer beam.

The beam must originate from the pointer's tip, not an arbitrary world position.

### 8.4 Looking While Using a Prop

Support compatible simultaneous actions:

- Hold pointer.
- Point toward screen.
- Look toward screen.

Where animation-layer support is limited, report unavailable combinations rather than pretending they work.

### 8.5 Hand Occupancy

Track hand availability.

An actor cannot pick up a second prop with an occupied hand unless the action supports switching hands or using the other hand.

Avoid unrealistic simultaneous hand usage.

---

## 9. Put Down / Release

### 9.1 Phases

Represent a putdown as:

`approachSurface → lower → contact → release → withdraw`

### 9.2 Release

At the semantic release marker:

- Remove the hand attachment.
- Update ownership.
- Assign the prop to the destination surface or world.
- Preserve a deterministic placement transform.

### 9.3 Placement

Props must be placed on valid surfaces.

Examples:

- Conference table.
- Side table.
- Floor.
- Designated prop position.

Do not allow objects to float or intersect surfaces unless explicitly intended.

### 9.4 Continuity

A prop must not jump to an unrelated location when released.

Use a deterministic contact position and appropriate transform handling.

---

## 10. Physical Business

This is the main creative feature.

Physical business means small actions that make an actor's behavior believable, even while they are not speaking.

Examples:

- Check a phone.
- Shuffle papers.
- Adjust a chair.
- Handle a laser pointer.
- Type on a laptop.
- Move cables.
- Pick up dropped documents.
- Put down an object while listening.

### 10.1 Business Actions

Create structured BusinessAction sequences that can combine:

- Blocking.
- Prop interaction.
- Gesture.
- Gaze.
- Wait.
- Dialogue-relative timing.

### 10.2 Director Instructions

Example:

"Technician, keep working on the cables while Lackner speaks."

Expected:

- Technician continues an approved cable-work action.
- The action remains tied to the technician's character/business context.
- It can be interrupted by a relevant cue.

### 10.3 Character-Specific Business

Actors may receive default business based on their role and the screenplay.

However, the system must distinguish:

- Scripted business.
- Director-approved additional business.
- AI-suggested business.

Do not automatically execute newly invented behavior without approval.

### 10.4 Looping Business

Support controlled looping actions.

For example:

"Keep checking your phone until Falk begins speaking."

The loop must terminate at the specified semantic event.

Avoid infinite loops without defined termination behavior.

---

## 11. Natural-Language Direction

Extend the existing Nebius Director Notes interpreter with Smart Prop commands.

### 11.1 Supported Instructions

Examples:

"Falk, take the laser pointer."

"Rothier, reach for your phone."

"Technician, continue laying cables."

"Falk, put the pointer down after Lackner interrupts."

"Everyone, stop reaching for phones when Lackner hits the table."

### 11.2 Structured Proposal

The LLM must resolve:

- Actor.
- Target object.
- Supported interaction.
- Relevant surface.
- Timing.
- Event dependency.
- Required capabilities.

Example:

```json
{
  "actorId": "falk",
  "sequence": [
    {
      "type": "pickUp",
      "propId": "laser_pointer_01"
    },
    {
      "type": "moveTo",
      "targetId": "screen_front"
    },
    {
      "type": "pointAt",
      "propId": "laser_pointer_01",
      "targetId": "presentation_screen"
    }
  ]
}
```

The proposal must be validated against actual scene IDs and capabilities.

### 11.3 Confirmation

Show the proposed action sequence before applying.

The director must be able to:

- Confirm.
- Change the object.
- Change the target.
- Change the timing.
- Cancel.

### 11.4 Voice Input

Both existing local STT options remain supported.

Voice transcription must go through the same editable Director Notes input.

Do not create a separate voice-based prop system.

---

## 12. Semantic Events and Cues

Support object-related events including:

- `reach.started`
- `contact`
- `secured`
- `released`
- `placed`
- `dropped`
- `interaction.completed`

Every event must belong to a specific action instance.

### 12.1 Event Identity

Avoid ambiguous generic event names without source identity.

For example:

`falk.pickup_laser_pointer_01.secured`

Use stable internal action and marker identifiers.

### 12.2 Event-Driven Reactions

Examples:

- When Falk secures the pointer, he begins walking to the screen.
- When Rothier reaches for the phone, another actor looks toward him.
- When Lackner hits the table, all relevant phone-reaching actions freeze.

### 12.3 Semantic Timing

Reaction times must be derived from source markers.

Do not store reaction start times as independent authoritative values.

Retiming the source action must move dependent reactions.

### 12.4 Interrupted Actions

If an interaction is interrupted before its secured marker, ownership does not change.

If interrupted after secured, the prop remains attached unless a subsequent action releases it.

The displayed pose and object state must correspond to the interruption time.

---

## 13. Timeline Integration

### 13.1 Visual Representation

Show prop interactions as semantic clips on actor tracks.

Example:

`Reach → Contact → Secure → Hold`

Use visible markers for important semantic moments.

### 13.2 Editing

Allow:

- Selecting an interaction.
- Moving its start time.
- Modifying durations.
- Changing relevant semantic markers.
- Editing event dependencies.
- Inspecting prop ownership transitions.

### 13.3 Retiming

Use phase-aware timing.

Example:

The director says:

"Falk, reach for the pointer more slowly."

The system should lengthen the pre-contact phase rather than arbitrarily shifting the secured state.

### 13.4 Scrubbing

Seeking must reconstruct:

- Prop location.
- Prop ownership.
- Hand attachment.
- Actor pose.
- Interaction phase.
- Active cues.

### 13.5 Determinism

For a fixed scene revision and time, object ownership and attachment state must be deterministic.

Do not rely exclusively on animation playback callbacks.

---

## 14. Scene 90 — Mandatory Tests

### Test A — Laser Pointer Pickup

Falk approaches the laser pointer.

He reaches for it, makes visual contact and picks it up.

Expected:

- Correct interaction timing.
- Correct hand attachment.
- Correct ownership transition.
- No visible teleportation.

### Test B — Pointing at Screen

Falk carries the pointer to the TV screen and points at the displayed map.

Expected:

- The pointer remains in his hand.
- The pointing direction is visually correct.
- The actor remains properly positioned.
- The action is replayable.

### Test C — Phone Reaching

Several officials begin reaching toward phones or radios following the scripted warning about a potential attack.

Expected:

- Multiple independent reaching animations.
- Each actor targets the correct prop.
- Phones remain on the table before pickup contact.

### Test D — Table-Slam Interruption

Lackner strikes the table.

At the calibrated impact marker:

- Reaching actions stop.
- Current skeletal poses are preserved.
- Props remain correctly positioned.
- Actors who had not secured a phone do not suddenly own it.
- Relevant reactions are synchronized.

**This test is mandatory and must not regress.**

### Test E — Retiming

Move the table-slam action two seconds later.

Expected:

- The impact marker moves.
- Dependent reactions move with it.
- Prop states remain valid.

### Test F — Backward Scrubbing

Seek from after the table-slam to before the phone-reaching actions.

Expected:

- Actors return to the correct earlier poses.
- Props return to their earlier resting positions.
- Ownership is correctly reconstructed.

### Test G — Paper Business

An actor shuffles or handles papers.

Expected:

- Visible paper-related action.
- Deterministic object state.
- A dropped stack can be represented and picked up again.

A simple authored multi-object animation or grouped paper prop is acceptable.

Full rigid-body paper simulation is not required.

### Test H — Cable Work

The technician performs visible cable-related business.

Expected:

- The technician interacts with a cable endpoint.
- The action is visibly connected to the room environment.
- The activity can be interrupted by a cue.

Full flexible cable simulation is not required.

### Test I — Natural-Language Direction

The director instructs Falk to put down the pointer after a specified dialogue event.

Expected:

- A structured action proposal is generated.
- The event dependency is resolved.
- The director confirms.
- The putdown happens at the correct moment.
- The rule persists across replay.

### Test J — Four Cameras

All prop interactions must appear consistently across the four desktop camera views.

The iPhone Viewfinder must display the same semantic scene state.

---

## 15. Scene Health and Conflict Detection

Extend the existing Scene Health system.

Detect:

- Two actors attempting to hold the same prop.
- An actor using an occupied hand.
- Pickup without reachable position.
- Putdown without ownership.
- Missing grip attachment.
- Missing interaction animation.
- Object placement inside another object.
- Prop released without valid destination.
- An action referencing a deleted prop.
- Conflicting simultaneous prop interactions.
- Invalid event dependencies.

### UX

Display findings with:

- Affected actor.
- Affected prop.
- Explanation.
- Relevant action.
- Potential resolution.

Do not silently repair the scene.

Allow the director to leave a finding unresolved while continuing to work, except where execution would violate essential state invariants.

---

## 16. Technical Architecture

### 16.1 One Authoritative State

Integrate prop ownership and attachments into the canonical scene model.

Maintain the distinction between:

1. Authored actions.
2. Semantic markers and rules.
3. Compiled event schedule.
4. Evaluated scene state.
5. Visual Three.js rendering.

### 16.2 Evaluation

Implement deterministic object-state reconstruction.

Conceptually:

```javascript
const state = evaluateSceneAt(scene, time);

renderActors(state.actors);
renderProps(state.props);
```

The evaluator determines semantic ownership and attachment.

Three.js renders the resulting transforms.

### 16.3 Attachment Reconstruction

When seeking to a time where a prop is held:

- Determine the owning actor.
- Determine the correct hand attachment.
- Evaluate the actor's pose.
- Compute the prop transform from the hand attachment.

When seeking to a time where the prop rests on a surface:

- Use the correct world-space or surface-relative transform.

### 16.4 Animation and Semantics

The animation must visually represent the authored action.

However, visual skeleton callbacks must not be the sole source of semantic truth.

If visual hand contact and semantic contact disagree, report a calibration or animation-validation issue.

Do not silently change ownership timing based on rendering performance.

---

## 17. Performance

Target the existing Scene 90 cast and props.

Requirements:

- Real-time playback.
- Responsive editing.
- Compatible with four desktop camera views.
- Compatible with the mobile Viewfinder.
- Stable deterministic scrubbing.

Use lightweight props and shared assets where appropriate.

Avoid unnecessary physics simulation.

Avoid separate per-prop LLM agents.

A prop is a structured interactive object, not an autonomous AI agent.

---

## 18. Acceptance Criteria

The extension is complete when:

- [ ] Smart Props have structured capabilities.
- [ ] Props can be placed and inspected.
- [ ] Reach actions visibly target props.
- [ ] Pickup transitions occur at semantic markers.
- [ ] Ownership is updated correctly.
- [ ] Props attach to actor hands.
- [ ] Actors can carry handheld props.
- [ ] Props can be released onto valid surfaces.
- [ ] Hand occupancy is tracked.
- [ ] Prop interactions support director notes.
- [ ] Voice-based directions use the existing workflow.
- [ ] Object-related events can trigger actor reactions.
- [ ] Prop states remain correct during timeline scrubbing.
- [ ] Source retiming moves dependent reactions.
- [ ] Scene Health identifies invalid interactions.
- [ ] Scene 90 laser-pointer demonstration works.
- [ ] Scene 90 phone-reaching and table-slam demonstration works.
- [ ] Paper business is visible and repeatable.
- [ ] Cable work is visible and interruptible.
- [ ] Camera Studio and iPhone Viewfinder remain synchronized.
- [ ] No new backend is required.
- [ ] The application remains functional on GitHub Pages.

---

## 19. Implementation Roadmap

### Milestone 1 — Smart Prop Registry

Implement structured prop capabilities, metadata and inspector integration.

### Milestone 2 — Pickup and Attachment

Implement reach, contact, secure, hold and basic hand attachment.

### Milestone 3 — Putdown

Implement deterministic release and valid surface placement.

### Milestone 4 — Physical Business

Add pointing, phone-reaching, paper-handling and cable-work actions.

### Milestone 5 — Director Notes

Integrate natural-language prop instructions into the existing validated change pipeline.

### Milestone 6 — Timeline and Scrubbing

Implement semantic prop markers and deterministic object-state reconstruction.

### Milestone 7 — Scene Health

Add ownership, hand-occupancy, reachability and capability validation.

### Milestone 8 — Scene 90 Validation

Verify laser-pointer use, phone reaching, paper business, cable work and the table-slam freeze.

### Milestone 9 — Deployment

Run regression tests.

Commit and push the update to the existing repository.

Verify the deployed GitHub Pages application.

---

## 20. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Updated GitHub Pages URL.
3. Working Smart Prop library and inspector.
4. Demonstration of an actor picking up a prop.
5. Demonstration of carrying and releasing a prop.
6. Demonstration of Falk using a laser pointer.
7. Demonstration of officials reaching for phones.
8. Demonstration of the synchronized table-slam interruption.
9. Evidence of deterministic prop states during scrubbing.
10. Scene Health validation examples.
11. Regression test results.
12. Explicit list of incomplete requirements.

Do not count decorative prop models as implemented interactions.

Do not count UI controls as working features without actual 3D behavior.

### Final Instruction to Devin

This is an incremental extension of the existing Agentic Previs application.

Preserve all implemented script, blocking, animation, event, timeline, directing, camera and mobile Viewfinder functionality.

**The director must be able to tell an actor what to do with an object, and the actor must visibly do it at the correct time.**

The primary acceptance scenario is Scene 90:

Falk uses a laser pointer, officials reach for phones, and Lackner's table-slam interrupts those actions without breaking prop ownership, animation state or deterministic replay.

Prioritize believable, reproducible physical business over complex procedural physics or additional AI features.
