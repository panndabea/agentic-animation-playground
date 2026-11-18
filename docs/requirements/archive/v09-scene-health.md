---
status: archived
title: "PRD Addendum v9.0 — Scene Health & Production Readiness"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v9.0 — Scene Health & Production Readiness

**Project:** Agentic Previs  
**Feature:** Scene Health, Consistency Validation & Production Readiness  
**Type:** Incremental Feature Extension  
**Priority:** P1 — Quality Assurance and Directing Workflow  
**Status:** Extend the existing application  
**Technology:** Vanilla JavaScript, Three.js, existing canonical scene model  
**Deployment:** Existing GitHub Pages repository  
**Backend:** No additional backend  
**AI:** Existing Nebius Token Factory integration, optionally used for explanations and suggestions

---

## 1. Executive Summary

Extend Agentic Previs with a comprehensive Scene Health system that identifies technical, spatial, temporal and semantic inconsistencies within a film scene.

The system should help directors understand whether the current scene is ready for rehearsal and camera evaluation.

Scene Health must validate:

- Characters and blocking
- Actor movement paths
- Animation capabilities
- Timing and event dependencies
- Smart Prop interactions
- Object ownership
- Dialogue references
- Semantic markers
- Camera coverage
- Take variations
- Scene assets
- Timeline determinism
- Project consistency

Every finding must be inspectable, explainable and linked to the relevant scene elements.

**The system must not silently fix issues or override creative decisions.**

It should behave like an intelligent production assistant, not an autonomous director.

The mandatory reference scenario remains Scene 90 from KREUZZUG.

---

## 2. Product Principles

### 2.1 Detect Problems, Do Not Make Creative Decisions

The application should identify potentially problematic behavior and explain why it may fail.

It must not rewrite the director's staging without approval.

### 2.2 Separate Technical Errors from Creative Choices

A character intentionally standing with their back to the camera is not necessarily a mistake.

A character walking through a solid conference table is a technical problem.

Scene Health must distinguish these cases.

### 2.3 Evidence-Based Findings

Every issue should include concrete supporting evidence.

Examples:

- A conflicting action interval.
- An unreachable destination.
- An invalid ownership transition.
- A missing referenced actor.
- A missing semantic marker.
- A camera frustum test.
- An unsupported animation capability.

Do not invent problems based solely on vague LLM speculation.

### 2.4 One Authoritative Scene Model

Scene Health reads the existing canonical scene model.

It does not maintain a separate authoritative simulation.

### 2.5 Take-Aware Validation

Every Take may have different blocking, timing, props and cameras.

Health results must correspond to the currently selected Take and scene revision.

### 2.6 Transparent Coverage

A check that has not run must not appear as passed.

Distinguish clearly between:

- Passed.
- Warning.
- Error.
- Not checked.
- Unable to verify.

---

## 3. Core User Experience

### 3.1 Scene Health Entry Point

Add a Scene Health button to the main workspace navigation.

Example:

`Scene 90 / Take B / Scene Health`

Also provide a compact status indicator in Stage, Director, Timeline and Camera Studio.

### 3.2 Main Screen

The Scene Health workspace should contain:

**Header**

- Scene name.
- Active Take.
- Current scene revision.
- Validation status.
- Last completed check.
- Run Checks button.

**Overview**

- Number of errors.
- Number of warnings.
- Number of passed checks.
- Number of unverified checks.

**Findings**

Grouped issues with filtering and search.

**Detail Panel**

Explanation, evidence, affected elements and available resolutions.

### 3.3 Status Categories

Use the following categories.

**Error**

A verified technical inconsistency that prevents an action, violates a state invariant or causes an invalid scene state.

**Warning**

A potential problem that may affect rehearsal quality, camera coverage, timing or continuity.

**Information**

A non-blocking observation useful to the director.

**Unverified**

The system lacks sufficient data or has not executed the relevant test.

### 3.4 Readiness Summary

Present a simple summary such as:

"Scene contains 2 verified errors, 3 warnings and 4 unverified checks."

Avoid reducing the whole scene to an opaque percentage.

A readiness indicator may be used, but must be based on explicit checks and documented rules.

---

## 4. Validation Categories

Implement seven major validation areas.

### 4.1 Script & Breakdown

Validate:

- References to characters missing from the scene.
- Props identified in the screenplay but absent from the assembled stage.
- Unresolved scene-count ambiguities.
- Dialogue references that no longer exist.
- Actions linked to outdated screenplay revisions.
- Unresolved imported breakdown findings.

Important:

A screenplay ambiguity is not necessarily a technical error.

Preserve its original status and supporting text.

Do not invent missing characters or scene elements.

### 4.2 Blocking & Spatial Movement

Validate:

- Destinations inside obstacles.
- Unreachable locations.
- Paths intersecting blocking geometry.
- Invalid floor or elevation transitions.
- Actor collisions.
- Incompatible seat assignments.
- Movement durations inconsistent with speed and path length.
- Missing navigation data.

### 4.3 Animation & Actor State

Validate:

- Unsupported animation capabilities.
- Missing animation clips.
- Incompatible overlapping actions.
- Invalid sit/stand transitions.
- Missing attachment bones.
- Unavailable independent gaze control.
- Invalid skeletal freeze state.
- Broken animation phase references.

### 4.4 Smart Props

Validate:

- Conflicting prop ownership.
- Pickup without a valid reach/contact phase.
- Release without ownership.
- Invalid attachment targets.
- Unsupported hand occupancy.
- Unreachable prop interaction.
- Prop placement inside another object.
- Missing valid resting surface.
- Broken continuity after interruption.

### 4.5 Timeline & Semantic Events

Validate:

- Missing event references.
- Invalid semantic markers.
- Circular event dependencies.
- Reactions outside allowable timing constraints.
- Actions with invalid durations.
- Conflicting action phases.
- Stale compiled schedules.
- Non-deterministic semantic state reconstruction.

### 4.6 Cameras & Shot Planning

Validate:

- Camera frustum and subject visibility.
- Camera inside blocking geometry.
- Invalid focal length or sensor metadata.
- Camera target outside the field of view.
- Critical action point outside the selected frame.
- Missing camera setup references.
- Unsupported aspect ratio configuration.

Camera warnings should not imply that a subjective creative framing choice is objectively wrong.

### 4.7 Takes & Project State

Validate:

- Missing Take parent.
- Circular Take inheritance.
- Invalid override references.
- Outdated scene revision.
- Inconsistent Take-specific event dependencies.
- Broken prop state after switching Takes.
- Missing shared assets.
- Invalid export/import references.

---

## 5. Blocking Validation

### 5.1 Path Feasibility

For a MoveTo action, verify:

- Start position exists.
- Destination exists.
- Destination is accessible.
- Path is valid.
- Path does not cross forbidden geometry.

Example finding:

"Falk cannot reach the screen using the current path because the conference table blocks the route."

### 5.2 Timing Feasibility

Calculate whether the actor can complete the movement within the assigned interval.

Example:

"Falk requires approximately 4.2 seconds to reach the screen at the selected speed, but only 3 seconds are available."

Use actual path distance and defined movement speed.

Report the assumptions used in the calculation.

### 5.3 Actor Separation

Detect likely blocking collisions using available actor bounds and trajectory evaluation.

For the first implementation, use simplified collision volumes.

A full crowd simulation is not required.

### 5.4 Scene 90 Staircase

Verify that paths connecting the main floor and upper gallery use the staircase or another explicitly supported route.

An actor must not move through the floor or teleport to the gallery without an authored transition.

### 5.5 Intentional Overlap

Allow directors to acknowledge intentional staging exceptions.

An acknowledged warning remains recorded but does not need to be shown repeatedly as a new issue.

Verified state invariants must not be dismissed into apparently valid states.

---

## 6. Smart Prop Validation

### 6.1 Ownership Invariant

A prop must not be simultaneously owned by multiple actors unless explicitly modeled as a supported multi-actor interaction.

### 6.2 Pickup State

Before the secured marker:

- The prop remains in its prior state.
- Ownership does not change.

At the secured marker:

- Ownership changes if valid.
- The appropriate hand attachment becomes active.

### 6.3 Interruption

If a reach action is interrupted before pickup:

- The actor stops reaching.
- The prop remains where it was.
- No attachment is created.

If interrupted after pickup:

- The prop remains held unless an explicit release or drop action occurs.

### 6.4 Surface Placement

Verify that a prop released onto a surface has:

- A valid target surface.
- A valid placement transform.
- An available placement region.

### 6.5 Continuity

Check for unintentional position discontinuities across contact and release markers.

Use configurable tolerances.

An explicitly authored throw or drop should be treated differently from a normal putdown.

---

## 7. Semantic Event Validation

This is a high-priority feature.

### 7.1 Reference Integrity

Verify that each ReactionRule references an existing action and semantic marker.

### 7.2 Dependency Graph

Construct or reuse the existing dependency representation.

Detect cycles.

Example:

Action A waits for Action B.

Action B waits for Action A.

Report:

"Circular action dependency detected."

### 7.3 Marker Integrity

Check that semantic markers fall within valid action phases.

For example:

A contact marker cannot fall outside the source action's duration.

### 7.4 Derived Timing

Ensure dependent reactions derive their timing from their source markers.

If Lackner's table impact moves, all dependent reactions must be recomputed.

### 7.5 Evaluation Consistency

Compare scene states reached through different valid evaluation paths.

For example:

- Play forward to time T.
- Seek directly to time T.
- Scrub backward and then return to time T.

The semantic state should be equivalent for the same Take and scene revision.

Use well-defined numeric tolerances for pose and transform comparisons.

Do not compare floating-point values using strict equality.

### 7.6 Determinism Failure

If different evaluation paths produce incompatible actor or prop states, report a verified error.

Include the affected time, actor or prop, and the differing states.

---

## 8. Camera Health

### 8.1 Camera Geometry

Check for invalid camera transforms and camera positions embedded inside solid geometry.

### 8.2 Subject Visibility

For a selected shot, allow the director to specify a subject or target event.

Verify whether the subject is within the camera frustum at the relevant time.

### 8.3 Occlusion

Where feasible, perform a simplified raycast or visibility test against scene geometry.

Distinguish:

- Outside frame.
- Occluded.
- Partially visible.
- Unable to verify.

### 8.4 Critical Event Coverage

Support checking selected semantic events such as:

- Lackner's hand reaching the table.
- Table contact.
- Falk pointing at the screen.
- Rothier reacting.
- Phone pickup.

Example warning:

"Camera 90B does not include the table-contact point at the impact moment."

### 8.5 Creative Judgment

Do not automatically declare a shot invalid because:

- The actor faces away from the camera.
- The composition is unconventional.
- The camera is extremely wide.
- The subject occupies a small portion of the frame.

These may be intentional creative choices.

Allow the director to establish shot-specific coverage objectives.

### 8.6 Four-Camera Consistency

Verify that all monitor views evaluate the same semantic scene state.

Do not require identical frame rates.

---

## 9. Production Readiness

Implement a dedicated **Rehearsal Readiness Check**.

### 9.1 Purpose

Determine whether the scene is technically prepared for reliable playback and camera rehearsal.

This is not a judgment of artistic quality.

### 9.2 Readiness Areas

**Scene Structure**

Actors, props, locations and required assets have valid references.

**Movement**

Required blocking paths are valid.

**Animation**

Required actions have supported animations or explicitly accepted fallbacks.

**Interactions**

Prop ownership and state transitions are consistent.

**Events**

Semantic markers and dependent cues are valid.

**Playback**

State evaluation is deterministic.

**Cameras**

Selected camera setups have valid transforms and projections.

**Persistence**

The current project can be saved and restored.

### 9.3 Readiness Result

Use three overall states:

**Ready**

All mandatory technical checks passed.

Warnings may remain if acknowledged and non-blocking.

**Needs Review**

The scene has warnings, unresolved checks or incomplete coverage.

**Not Ready**

One or more verified blocking errors prevent reliable rehearsal.

### 9.4 Honest Status

Do not show "Ready" if essential checks were skipped or could not run.

A technically incomplete check must remain visibly unverified.

### 9.5 Director Overrides

Allow directors to acknowledge artistic or non-blocking warnings.

Do not allow an override to convert a verified ownership or deterministic-state error into a passing check.

---

## 10. Interactive Finding Inspection

### 10.1 Click-to-Inspect

Clicking a finding should:

1. Select the affected actor, prop, camera or action.
2. Navigate to the relevant workspace.
3. Move the playhead to the relevant time.
4. Highlight the affected element.
5. Display supporting evidence.

### 10.2 Blocking Example

Finding:

"Falk's path intersects the conference table."

Clicking the finding:

- Opens Stage.
- Selects Falk.
- Shows the planned path.
- Highlights the obstacle.
- Displays the relevant time interval.

### 10.3 Prop Example

Finding:

"Laser pointer has two simultaneous owners."

Clicking the finding:

- Opens the relevant timeline position.
- Highlights the two actors.
- Selects the laser pointer.
- Shows the conflicting ownership transitions.

### 10.4 Cue Example

Finding:

"Phone-freeze reaction references a missing impact marker."

Clicking the finding:

- Opens Timeline.
- Selects the affected ReactionRule.
- Shows the unresolved source reference.

---

## 11. Suggested Fixes

Scene Health should offer actionable resolutions.

### 11.1 Deterministic Suggestions First

Whenever possible, generate suggestions from concrete validation results.

Examples:

- Choose a reachable destination.
- Extend the movement duration.
- Select an existing semantic marker.
- Assign another available hand.
- Recalibrate the prop grip.
- Recalculate the compiled schedule.

### 11.2 Optional AI Assistance

Nebius may be used to explain findings or propose alternative directing solutions.

Example:

"Falk cannot reach the screen before his line. Possible options: start moving earlier, use a faster walk or delay his line."

### 11.3 Proposal Validation

AI suggestions must be converted into structured operations.

Every proposed operation must pass schema and scene validation.

### 11.4 Confirmation

Do not apply changes automatically.

Offer:

- Preview Fix.
- Apply Fix.
- Edit Proposal.
- Dismiss Suggestion.
- Keep Unresolved.

### 11.5 Fix Scope

A fix must indicate whether it affects:

- Current Take.
- Base Scene.
- Shared Asset.
- Camera Setup.

Default creative changes to the active Take.

Do not alter other Takes without explicit approval.

---

## 12. Automatic Validation Triggers

Run lightweight checks after relevant edits.

Examples:

- Actor moved.
- Prop added or removed.
- Movement path changed.
- Director Note approved.
- Reaction marker edited.
- Take switched.
- Camera modified.

### 12.1 Incremental Validation

Only rerun checks affected by the change when possible.

Do not rebuild the entire scene or run every expensive test on every mouse movement.

### 12.2 Full Validation

Provide a manual:

**Run Full Scene Check**

This should run all supported validation modules.

### 12.3 Debouncing

During dragging or continuous editing, delay expensive checks until the edit is committed or the interaction becomes idle.

### 12.4 Background Processing

Use browser workers for computationally expensive checks where appropriate.

The application must remain responsive.

### 12.5 AI Independence

Core technical validation must run without an LLM.

Do not require a Nebius API key for path, prop, cue, transform or timeline checks.

---

## 13. Finding Data Model

Create structured and stable findings.

Example:

```json
{
  "id": "finding_001",
  "checkId": "prop.uniqueOwnership",
  "sceneId": "scene_90",
  "takeId": "take_b",
  "sceneRevision": 12,
  "severity": "error",
  "status": "open",
  "title": "Conflicting prop ownership",
  "description": "Two actions attempt to own the same laser pointer.",
  "affectedEntityIds": [
    "falk",
    "laser_pointer_01"
  ],
  "timeRangeMs": [42000, 43500],
  "evidence": [],
  "suggestedOperations": []
}
```

The example is illustrative.

### Required Properties

Each finding should store:

- Stable finding identity.
- Check identity.
- Scene and Take identity.
- Scene revision.
- Severity.
- Status.
- Affected entities.
- Relevant time or range.
- Evidence.
- Suggested resolutions where available.

### 13.1 Revision Handling

Findings must not remain incorrectly marked current after relevant scene changes.

Mark outdated findings as stale until revalidated.

### 13.2 Deduplication

Avoid repeatedly creating the same finding for the same underlying problem.

Use stable check IDs and affected-entity references.

### 13.3 Provenance

Distinguish findings produced by:

- Deterministic validation.
- Approximate geometric checks.
- User-entered notes.
- AI suggestions.

Never present speculative AI findings as verified errors.

---

## 14. Scene Health and Takes

### 14.1 Take-Specific Results

Each Take has its own validation results.

Switching Takes updates the Scene Health panel.

### 14.2 Compare Health

Allow comparing issues between two Takes.

Example:

**Take A**

- No path conflict.
- Camera 90B covers table impact.

**Take B**

- Falk's extended path creates a collision.
- Camera 90B no longer covers table impact.

### 14.3 New and Resolved Issues

Show:

- Introduced in Take B.
- Resolved in Take B.
- Unchanged.
- Not yet verified.

### 14.4 No State Contamination

Running validation on Take B must not modify Take A.

---

## 15. Scene 90 — Mandatory Acceptance Tests

### Test A — Blocked Movement

Create a movement path for Falk that intersects the conference table.

Expected:

- Scene Health identifies the conflict.
- The finding links to Falk.
- The blocked path is highlighted.
- No silent path correction occurs.

### Test B — Timing Conflict

Make Falk's movement too long to finish before his next dialogue line.

Expected:

- A timing conflict is reported.
- The actual timing constraint is shown.
- Possible resolutions are suggested.
- The original instruction remains unchanged until confirmed.

### Test C — Prop Ownership

Create two overlapping pickup actions for the same laser pointer.

Expected:

- Scene Health reports a verified ownership conflict.
- Both actions are identified.
- The conflict can be inspected in Timeline.

### Test D — Missing Contact Marker

Remove or invalidate a required pickup contact marker.

Expected:

- The invalid interaction is reported.
- The system does not silently guess the pickup time.

### Test E — Table-Slam Dependency

Retiming Lackner's impact must move dependent reactions.

Expected:

- No stale reaction times.
- No broken dependencies.
- All affected actor states remain consistent.

### Test F — Broken Reaction Rule

Create a reaction referencing a nonexistent marker.

Expected:

- Scene Health reports the invalid reference.
- The related rule can be selected.
- A valid replacement marker may be proposed.

### Test G — Deterministic Scrubbing

Compare the scene state at the same time through:

- Forward playback.
- Direct seeking.
- Backward scrubbing.

Expected:

- Semantic states are equivalent within documented tolerances.
- Divergences are reported.

### Test H — Camera Coverage

Assign Camera 90B a goal of covering Lackner's hand at table impact.

Position the camera so the hand is outside its field of view.

Expected:

- A coverage warning is generated.
- The relevant camera and event are selected when inspected.
- The framing is not changed automatically.

### Test I — Take Comparison

Introduce a blocking conflict in Take B only.

Expected:

- Take B shows the conflict.
- Take A remains unchanged.
- Compare Health identifies the newly introduced issue.

### Test J — Readiness

Run a Full Scene Check.

Expected:

- Every registered check reports a valid status.
- Unverified checks remain visible.
- The scene is not marked Ready if a mandatory technical check failed.

### Test K — Save and Reload

Save the project and reload it.

Expected:

- Current scene state is preserved.
- Findings are correctly revalidated or marked stale.
- A prior Ready result is not blindly trusted after relevant changes.

### Test L — Voice-Directed Fix

The director says:

"Let Falk start walking earlier so he reaches the screen before his line."

Expected:

- The voice input is transcribed.
- A structured modification is proposed.
- The director confirms.
- The timing is updated.
- The relevant validation is rerun.

---

## 16. Performance Requirements

Support Scene 90 with approximately ten actors, multiple props, synchronized cues and four cameras.

Requirements:

- Lightweight checks must feel responsive.
- Full checks must show progress.
- Expensive validation must not block normal scene editing.
- Findings must be associated with the correct scene revision.
- Validation must not modify canonical scene state.
- Camera checks should use targeted evaluations rather than unnecessarily rendering every possible frame.

Avoid introducing a general-purpose physics solver or simulation engine.

Use the existing scene structures.

---

## 17. Production Readiness Report

Provide an exportable report in JSON and a readable HTML or print-friendly format.

Include:

- Scene and Take identity.
- Scene revision.
- Validation timestamp.
- Check coverage.
- Errors.
- Warnings.
- Unverified checks.
- Acknowledged exceptions.
- Affected actors and props.
- Relevant event references.
- Camera coverage findings.
- Overall readiness result.

A PDF report may be added later through browser print functionality.

Do not introduce a new server-based reporting service.

### Report Integrity

Include the exact scene revision and Take used for validation.

A report must not imply that later edits were also validated.

---

## 18. Regression Protection

Existing features must remain functional:

- Script-first onboarding.
- AI Breakdown.
- Stage Assembly.
- Actor Blocking.
- Director Notes.
- Local voice recognition.
- Smart Props.
- Semantic Events.
- Deterministic Timeline.
- Takes.
- Four-camera Camera Studio.
- iPhone Viewfinder.
- GitHub Pages deployment.

Scene Health must not interfere with normal playback.

---

## 19. Acceptance Criteria

- [ ] Scene Health workspace exists.
- [ ] Current scene and Take are shown.
- [ ] Validation checks report Passed, Warning, Error or Unverified.
- [ ] Findings contain evidence and affected entities.
- [ ] Blocking conflicts are detected.
- [ ] Movement timing conflicts are detected.
- [ ] Prop ownership conflicts are detected.
- [ ] Invalid attachment and contact states are detected.
- [ ] Broken semantic event references are detected.
- [ ] Circular timing dependencies are detected.
- [ ] Deterministic scrubbing checks work.
- [ ] Camera coverage checks work for selected targets.
- [ ] Take-specific health results are isolated.
- [ ] Health differences between Takes can be inspected.
- [ ] Clicking a finding navigates to relevant scene content.
- [ ] Suggested fixes require confirmation.
- [ ] Core technical checks work without LLM access.
- [ ] Full Scene Check is available.
- [ ] Readiness status reflects actual check coverage.
- [ ] Unverified checks never appear as passed.
- [ ] Validation results become stale after relevant edits.
- [ ] A readiness report can be exported.
- [ ] Scene 90 table-slam tests continue passing.
- [ ] Existing cameras and iPhone Viewfinder continue working.
- [ ] No additional backend is required.
- [ ] The deployed GitHub Pages application remains functional.

---

## 20. Implementation Milestones

### Milestone 1 — Validation Framework

Implement reusable validators, structured findings, revision tracking and check statuses.

### Milestone 2 — Blocking & Animation Checks

Add spatial, movement timing and actor capability validation.

### Milestone 3 — Smart Prop Checks

Add ownership, contact, attachment and placement validation.

### Milestone 4 — Timeline & Cue Checks

Add semantic reference validation, dependency checking and deterministic state comparisons.

### Milestone 5 — Camera Coverage

Add camera geometry and event-based visibility checks.

### Milestone 6 — Scene Health UI

Create summary dashboard, filters, finding inspector and click-to-navigate behavior.

### Milestone 7 — Take-Aware Validation

Support Take-specific findings and issue comparisons.

### Milestone 8 — Readiness Report

Implement full-scene validation, readiness result and report export.

### Milestone 9 — Scene 90 Tests

Run all mandatory scenarios.

### Milestone 10 — Deployment

Run regression tests, commit and push changes, verify GitHub Pages.

---

## 21. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. Functional Scene Health dashboard.
4. Demonstration of a blocked actor path.
5. Demonstration of a prop ownership conflict.
6. Demonstration of a broken semantic event dependency.
7. Demonstration of a camera coverage warning.
8. Demonstration of a deterministic timeline check.
9. Take-specific validation results.
10. Example Production Readiness Report.
11. Scene 90 regression test results.
12. Performance observations.
13. Known limitations.
14. Explicit list of incomplete requirements.

Do not claim that all scene issues can be detected.

The validation system must communicate its supported coverage and limitations accurately.

---

## 22. Definition of Done

The director has assembled Scene 90, created alternative Takes and saved multiple cameras.

They click:

**Run Full Scene Check**

The system checks the authored scene and reports:

- Whether actors can reach their destinations.
- Whether timing constraints are feasible.
- Whether props have valid ownership transitions.
- Whether semantic cues reference valid markers.
- Whether dependent reactions remain synchronized.
- Whether scene state is deterministic.
- Whether selected cameras cover the requested moments.
- Whether the current Take is technically ready for rehearsal.

The director clicks a finding and is taken to the relevant actor, prop, action or camera.

The application suggests possible resolutions.

**Nothing changes until the director approves an edit.**

### Final Instruction to Devin

Extend the existing Agentic Previs system incrementally.

Reuse the canonical scene model and previously implemented validation logic.

Do not create a separate scene simulator.

Do not introduce a backend.

Do not make the LLM the authority for technical correctness.

Build evidence-based validators, transparent findings and reliable navigation from each finding to the affected scene elements.

**The goal is not an AI that decides how a film should be directed. The goal is a production assistant that helps a director understand whether the intended staging will work.**
