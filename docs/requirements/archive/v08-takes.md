---
status: archived
title: "PRD Addendum v8.0 — Takes & Rehearsal Variations"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v8.0 — Takes & Rehearsal Variations

**Project:** Agentic Previs  
**Feature:** Takes, Directing Variations & Rehearsal Comparison  
**Type:** Incremental Feature Extension  
**Priority:** P1 — Professional Directing Workflow  
**Status:** Extend existing implementation  
**Technology:** Vanilla JavaScript, Three.js, existing canonical scene model  
**Deployment:** Existing GitHub Pages repository  
**Backend:** No additional backend  
**AI:** Existing Nebius Token Factory integration

---

## 1. Executive Summary

Extend Agentic Previs with a professional system for creating, managing, replaying and comparing different directing variations of the same screenplay scene.

A director must be able to rehearse a scene, change blocking, timing, actor behavior or physical business, and preserve the previous version.

These variations are called **Takes**.

Example:

Take A:

Lackner strikes the table immediately after the other actors begin reaching for their phones.

Take B:

Lackner waits two additional seconds before striking the table. Falk watches him skeptically beforehand.

Take C:

Lackner delivers the same dialogue with restrained physical gestures.

All Takes share the same source screenplay and base scene definition but may contain different approved directing decisions.

**The goal is creative experimentation without destructive editing.**

## 2. Core Product Principles

### 2.1 A Take Is a Creative Variation

A Take represents an alternative interpretation or staging of the scene.

It is not merely an undo-history snapshot.

### 2.2 Preserve the Original

Creating a new Take must not modify previous Takes.

The director can return to any saved Take without losing its approved behavior.

### 2.3 One Authoritative Scene Model

Do not duplicate the entire scene architecture for each Take.

Use the existing canonical scene model with Take-specific structured overrides.

### 2.4 Deterministic Playback

Each Take must replay consistently.

For identical scene revision, Take, time and deterministic seed, the resulting semantic state must be equivalent.

### 2.5 The Director Decides

AI can propose variations.

It must not silently create, replace or merge Takes.

Any proposed change must be confirmed by the director.

---

## 3. User Experience

### 3.1 Takes Panel

Add a Takes panel accessible from the Director and Stage workspaces.

Display:

- Take identifier
- Take name
- Description
- Parent/base version
- Creation time
- Last edited time
- Active status
- Optional director notes

Example:

**Scene 90**

- Take A — Original Blocking
- Take B — Delayed Tension
- Take C — Controlled Anger

### 3.2 Core Actions

Support:

- Create Take
- Duplicate Take
- Rename Take
- Activate Take
- Delete Take
- Compare Takes
- Restore previous Take
- Export Take

The user must be able to create a new Take from the currently selected Take.

### 3.3 Creation Workflow

When the director chooses "New Take":

1. Ask for an optional name.
2. Use the current Take as the starting point.
3. Create a new variation overlay.
4. Switch the workspace to the new Take.
5. Preserve the previous Take unchanged.
6. Allow subsequent edits to affect only the active Take.

Example:

"Create Take B from Take A."

The system should not copy all 3D asset files or create an independent project.

### 3.4 Active Take Indicator

Always show the active Take in the application header.

Example:

`Scene 90 / Take B — Delayed Tension`

Changing Takes must visibly update:

- Actor blocking.
- Timeline.
- Reactions.
- Prop interactions.
- Director Notes.
- Relevant camera overrides.
- Current rehearsal state.

---

## 4. What a Take Can Change

Take-specific changes may include:

### Actors

- Starting positions
- Movement paths
- Walking speed
- Facing direction
- Gaze
- Gestures
- Sitting and standing
- Animation style

### Timing

- Action start
- Action duration
- Semantic marker timing
- Reaction offsets
- Waiting periods

### Props

- Interaction timing
- Pickup and putdown actions
- Object usage
- Approved placement differences

### Director Notes

- New instructions
- Modified instructions
- Disabled rules
- Take-specific behavior

### Cameras

- Optional Take-specific camera settings
- Optional camera framing adjustments
- Shot selection during comparison

### Dialogue

The original screenplay dialogue must remain unchanged by default.

A Take may change delivery timing and blocking relative to dialogue, but must not silently rewrite dialogue.

Actual screenplay revisions belong to the Script workspace.

---

## 5. Take Data Model

Use a Base Scene plus structured Take overlays.

Do not copy large scene assets for each Take.

Suggested representation:

```json
{
  "id": "take_b",
  "name": "Delayed Tension",
  "baseTakeId": "take_a",
  "sceneRevision": 12,
  "operations": [
    {
      "type": "changePhaseDuration",
      "actionId": "lackner_slam",
      "phaseId": "preContact",
      "deltaMs": 2000
    },
    {
      "type": "setReactionOffset",
      "ruleId": "falk_look_at_lackner",
      "offsetMs": -500
    }
  ]
}
```

Values and identifiers are illustrative.

Operations must reference real scene entities.

### 5.1 Take Inheritance

A Take inherits unchanged elements from its base.

Only differences should be stored in its overlay.

### 5.2 Stable References

Use stable IDs for:

- Actors
- Props
- Actions
- Markers
- Reaction rules
- Cameras

Prevent references from silently pointing to incorrect entities after changes.

### 5.3 Versioning

Bind Take overlays to a known scene revision.

If the underlying source scene changes, identify potentially incompatible overrides.

Do not silently apply stale operations.

### 5.4 Take Lineage

Prevent circular parent relationships.

For the initial implementation, a simple base-plus-overlay model is acceptable.

Deep branching, automatic merging and arbitrary version graphs are not required.

---

## 6. Take Isolation

This is a critical requirement.

When Take B is active:

- Editing an actor affects Take B.
- Editing a reaction affects Take B.
- Editing a prop action affects Take B.
- Editing timing affects Take B.

Take A must remain unchanged.

### 6.1 Shared Assets

The same underlying 3D assets may be shared between Takes.

Do not duplicate GLB files or other large assets.

### 6.2 Shared Source

All Takes reference the same screenplay revision unless explicitly migrated.

### 6.3 Deletion

Deleting Take B must not delete actors, props or rules still used by other Takes.

### 6.4 Switching

Switching Takes should replace the evaluated semantic scene state, not merely change the displayed Take name.

---

## 7. Director Notes Integration

The existing Director Notes interface must become Take-aware.

### 7.1 Take-Specific Instructions

Example:

"Take B: Lackner should wait longer before hitting the table."

The LLM should identify:

- Target Take.
- Target actor.
- Target action.
- Intended timing change.

### 7.2 Structured Proposal

Before applying, show:

"Change Lackner's pre-impact phase by +2 seconds in Take B."

Show any dependent consequences.

### 7.3 Confirmation

The director must approve the change.

### 7.4 Scope

A Director Note should indicate its scope:

- Base Scene
- Active Take

Default new directing changes to the active Take when a variation is selected.

Global/base-scene changes must be explicit.

### 7.5 Provenance

Store:

- Original direction.
- Target Take.
- Structured operations.
- Affected entities.
- Timestamp.
- Prior values where appropriate.

### 7.6 Voice Direction

Both existing local Speech-to-Text engines must continue working.

The current Take should be part of the directing context.

Transcribed instructions must still be reviewed before application.

---

## 8. Rehearsal Playback

### 8.1 Active Take

Playing the scene must use the currently active Take.

### 8.2 Playback Controls

Support:

- Play
- Pause
- Restart
- Seek
- Step by event
- Replay current Take

### 8.3 Deterministic State

Evaluate scene state using the base scene and active Take overlay.

Conceptual interface:

```javascript
const state = evaluateSceneAt({
  scene,
  takeId: "take_b",
  time: currentTime
});
```

Adapt this to the actual existing code structure.

### 8.4 Events

Reaction timing must remain derived from semantic event dependencies.

When a source action changes in Take B, its dependent reactions must be recalculated for Take B only.

### 8.5 Scrubbing

Backward and forward seeking must reconstruct the correct state for each Take.

This includes:

- Actor positions
- Skeletal poses
- Prop ownership
- Attachments
- Gaze
- Frozen poses
- Cue consequences

---

## 9. Take Comparison

Implement a dedicated Compare Takes mode.

### 9.1 Selection

The director selects two Takes.

Example:

Take A versus Take B.

### 9.2 Comparison Modes

Support two modes.

**Timecode Sync**

Both Takes are evaluated at the same absolute scene time.

**Event Sync**

Both Takes are aligned around a selected semantic event.

Example:

`lackner.table_slam.impact`

If the event occurs at different times, each Take is displayed at its own corresponding event-relative time.

This is particularly useful for comparing reaction choreography.

### 9.3 Visual Comparison

Provide a side-by-side layout:

Left: Take A.

Right: Take B.

Both should use the same virtual camera setup where possible.

Provide:

- Play/Pause
- Scrub
- Sync mode selector
- Selected camera
- Take labels
- Event reference

### 9.4 Shared Renderer

Use one underlying application and rendering architecture.

Separate evaluated Take states must be isolated.

Do not mutate the live scene to Take A and then accidentally leave it altered when rendering Take B.

Possible implementations include isolated state adapters or carefully managed rendering state evaluation.

Do not require two independent backend simulations.

### 9.5 Performance

Side-by-side comparison may lower render resolution if necessary.

Correct actor and prop state matters more than preview quality.

---

## 10. Semantic Difference View

Implement a readable change summary between Takes.

Example:

**Take B compared to Take A**

- Lackner pre-impact phase: +2.0 seconds.
- Falk gaze begins: 0.5 seconds earlier.
- Rothier reaction: unchanged.
- Table-slam dependency: preserved.
- Phone ownership: unchanged.

Do not show only raw JSON differences.

Use filmmaking terminology.

### 10.1 Categories

Group differences by:

- Blocking
- Timing
- Reactions
- Props
- Cameras
- Director Notes

### 10.2 Source and Derived Values

Distinguish authored changes from calculated consequences.

Example:

Authored change:

"Lackner's pre-impact phase +2.0 s."

Derived consequence:

"Rothier's reaction occurs +2.0 s later."

Do not store or represent both as independent edits.

### 10.3 Inspect Changes

Clicking a difference should navigate to the relevant actor, action or timeline clip.

---

## 11. Event-Based Comparison

This is an important creative feature.

A director may want to compare how actors respond to the same dramatic moment, even when the moment occurs at different absolute times.

### 11.1 Event Selection

Allow selecting a semantic event:

- Dialogue cue
- Table impact
- Prop contact
- Actor arrival
- Action completion

### 11.2 Relative Timeline

Show time relative to the selected event.

Example:

- −2 seconds
- −1 second
- Event
- +1 second
- +2 seconds

### 11.3 Event Identity

Use stable event IDs.

If the event does not exist in one Take, report the missing anchor.

Do not invent an equivalent event.

### 11.4 Example

Take A:

Table impact at 42.5 seconds.

Take B:

Table impact at 44.5 seconds.

When Event Sync is selected, both views show the impact at relative time zero.

The director can compare:

- Hand movement
- Actor reactions
- Frozen poses
- Camera framing
- Prop positions

---

## 12. Camera Studio Integration

The Takes system must work with the existing Camera Studio.

### 12.1 Camera Reuse

Allow the same saved camera setup to observe multiple Takes.

### 12.2 Comparison Framing

For a fair comparison, provide a "Same Camera" option.

Use the identical camera transform and lens for both Takes.

### 12.3 Take-Specific Cameras

Optionally permit Take-specific camera overrides.

Clearly indicate whether a camera is:

- Shared
- Take-specific

### 12.4 Four-Camera Monitoring

The existing four-camera monitor must remain functional for the active Take.

### 12.5 iPhone Viewfinder

The iPhone Viewfinder should show the active Take selected on the desktop.

When switching Takes, synchronize the relevant scene revision and evaluation state.

The phone must not independently create a different Take state.

### 12.6 Capture

Allow PNG captures labeled with:

- Scene
- Take
- Camera setup
- Scene time

---

## 13. Smart Props and Continuity

Each Take may have different prop-related actions.

Example:

Take A:

Falk holds the laser pointer.

Take B:

Falk places it on the table before Lackner speaks.

### Requirements

Prop state must be correctly evaluated for each Take.

Support:

- Ownership
- Attachments
- Interaction phases
- Pickup
- Putdown
- Interrupted actions

Switching between Takes must not carry over prop state from the previously active Take.

A prop held in Take A must not remain attached in Take B unless Take B's semantic state requires it.

---

## 14. Scene Health and Conflicts

Validate each Take independently.

Possible conflicts:

- Invalid timing changes.
- Missing source event.
- Actor action overlap.
- Prop ownership conflict.
- Unreachable movement destination.
- Missing animation capability.
- Circular dependency.
- Invalid Take override.
- Outdated scene revision.

### 14.1 Conflict UI

Display findings associated with the active Take.

### 14.2 Comparison

Allow highlighting conflicts introduced in Take B that do not exist in Take A.

### 14.3 No Silent Fixes

Do not automatically resolve incompatible Take operations.

Provide clear explanations and possible resolutions.

---

## 15. Scene 90 — Mandatory Acceptance Tests

### Test A — Create Variation

Load Scene 90.

Create Take B from Take A.

Expected:

- Both Takes exist.
- Take A remains unchanged.
- Take B initially produces the same scene state as Take A.

### Test B — Delay Table Slam

In Take B, extend Lackner's pre-impact phase by two seconds.

Expected:

- The impact occurs later.
- All event-dependent reactions move with it.
- Take A retains its original impact time.

### Test C — Change Falk's Behavior

In Take B, give Falk a different gaze or gesture instruction.

Expected:

- The new behavior applies only to Take B.
- Take A remains unchanged.
- The behavior is visible in 3D.

### Test D — Table-Slam Freeze

Play both Takes.

At each Take's actual impact marker:

- Affected actors stop reaching for phones.
- Skeletal poses are preserved.
- Props remain in valid states.
- The interruption is synchronized.

### Test E — Event Sync

Compare Take A and Take B using the table-impact event.

Expected:

- Both impacts align at relative time zero.
- The different lead-up and reactions can be inspected.
- Absolute timestamps remain distinct.

### Test F — Timecode Sync

Compare both Takes at the same absolute scene time.

Expected:

- Differences in staging and timing are visible.
- Neither Take contaminates the other's state.

### Test G — Prop Variation

In Take B, change when Falk puts down the laser pointer.

Expected:

- Take-specific ownership and attachment are correct.
- Backward scrubbing reconstructs the correct prop state.

### Test H — Persistence

Save the project and reload the browser.

Expected:

- All Takes remain available.
- Names and metadata are preserved.
- Take overlays are preserved.
- Playback remains deterministic.

### Test I — Deletion

Delete Take B.

Expected:

- Take A remains functional.
- Shared assets and base-scene actions are preserved.
- No dangling active-Take reference remains.

### Test J — Four Cameras

Switch between Takes while Camera Studio is open.

Expected:

- Camera views update consistently.
- No stale actor poses or prop attachments remain.
- The timeline corresponds to the active Take.

### Test K — Voice Direction

Use local Speech-to-Text to modify a Take.

Expected:

- Editable transcript.
- Structured proposal.
- Correct Take scope.
- Director approval.
- Persistent change.

---

## 16. Undo and Take History

Distinguish between:

**Undo**

Reverses an editing operation within the current Take.

**New Take**

Creates an alternative creative version.

### 16.1 Undo

An immediate undo should restore the previous valid state of the current Take.

### 16.2 History

Show a simple list of meaningful changes.

Example:

- Changed Lackner impact timing.
- Changed Falk gaze.
- Changed Rothier reaction offset.

### 16.3 Non-Destructive Variations

Creating or switching Takes must not erase the edit history of another Take.

### 16.4 Historical Change Removal

If a previous change has been followed by later changes, do not blindly restore an old absolute value.

Use a validated compensating edit where necessary.

---

## 17. Storage and Export

### 17.1 Local Persistence

Use the existing project storage.

Store:

- Take IDs
- Names
- Parent relationships
- Scene revision
- Take-specific operations
- Director Notes
- Optional metadata

### 17.2 JSON Export

Include Take data in project export.

### 17.3 Import

Validate Take references on import.

### 17.4 Export Security

Never include Nebius API keys or other credentials.

### 17.5 Shareable Comparison

Optional future enhancement:

Export a Take comparison report or contact sheet.

Video export is not required for v8.

---

## 18. Performance and Reliability

The project should remain usable with Scene 90's approximately ten actors and multiple props.

Avoid duplicating geometry, animation files or textures for each Take.

Compile or cache Take-specific semantic schedules as needed.

Invalidate cached results when the Take changes.

Keep comparison rendering responsive.

If comparison mode requires reduced graphics quality, do so without changing semantic behavior.

---

## 19. User Experience Acceptance Criteria

- [ ] Users can create a Take.
- [ ] Users can duplicate and rename Takes.
- [ ] Users can switch between Takes.
- [ ] Changes remain isolated to the active Take.
- [ ] The original screenplay is not modified by Take edits.
- [ ] Take-specific Director Notes work.
- [ ] Voice instructions target the correct Take.
- [ ] Timeline changes are Take-aware.
- [ ] Prop states are Take-aware.
- [ ] Cues remain deterministic.
- [ ] Source retiming updates dependent reactions.
- [ ] Two Takes can be compared side by side.
- [ ] Timecode Sync works.
- [ ] Event Sync works.
- [ ] Semantic differences are shown.
- [ ] Missing comparison anchors are reported.
- [ ] Take-specific conflicts are visible.
- [ ] Undo works within the active Take.
- [ ] Take persistence survives reload.
- [ ] Camera Studio remains functional.
- [ ] iPhone Viewfinder remains synchronized.
- [ ] Scene 90 table-slam tests pass for multiple Takes.
- [ ] GitHub Pages deployment remains functional.
- [ ] No additional backend is required.

---

## 20. Implementation Milestones

### Milestone 1 — Take Data Model

Implement stable Take IDs, parent references and structured overlays.

### Milestone 2 — Take Management UI

Create, duplicate, rename, activate and delete Takes.

### Milestone 3 — Take-Aware Editing

Integrate blocking, props, Director Notes, cues and timeline changes.

### Milestone 4 — Deterministic Compilation

Compile each Take into a reproducible event schedule and scene-state evaluator.

### Milestone 5 — Comparison View

Build side-by-side Take comparison with shared camera controls.

### Milestone 6 — Event Synchronization

Implement event-relative comparison around semantic markers.

### Milestone 7 — Difference Inspector

Show authored changes and derived consequences.

### Milestone 8 — Scene 90 Validation

Test delayed table impact, changed actor behavior, prop continuity and synchronized cameras.

### Milestone 9 — Deployment

Run regression tests, commit, push and verify GitHub Pages.

---

## 21. Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. Functional Takes panel.
4. Working Take creation and switching.
5. Demonstration of non-destructive variation editing.
6. Side-by-side comparison.
7. Timecode Sync demonstration.
8. Event Sync demonstration.
9. Scene 90 table-slam comparison.
10. Correct prop-state comparison.
11. Director Notes and voice-direction test.
12. Persistence and import/export test results.
13. Regression test results.
14. Explicit incomplete-requirements list.

Do not mark the feature complete based on static comparison screenshots alone.

The scene must be genuinely evaluated using the selected Take.

---

## 22. Definition of Done

The director can say:

"Let's try another version. Lackner waits two seconds longer before hitting the table, and Falk looks at him skeptically."

The application must:

1. Create a new Take.
2. Preserve the original Take.
3. Interpret the direction.
4. Show a structured proposal.
5. Apply approved changes only to the new Take.
6. Recalculate dependent reaction timing.
7. Replay the new performance.
8. Preserve correct actor and prop states.
9. Compare both Takes from the same camera.
10. Align both performances at the table-impact event.
11. Save both versions without losing either.

**Final instruction to Devin:**

Extend the existing Agentic Previs application.

Do not rebuild its scene architecture.

Do not introduce a separate simulation for every Take.

Use the canonical scene model, structured edit operations and deterministic timeline already established in previous versions.

The result should feel like a director experimenting with different performances during rehearsal, not like a developer duplicating animation data.

**One screenplay. Multiple performances. Every creative decision preserved.**
