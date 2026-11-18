---
status: archived
title: "PRD Addendum v10.0 — Shot Planning, Storyboards & Previs Export"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v10.0 — Shot Planning, Storyboards & Previs Export

**Project:** Agentic Previs  
**Feature:** Shot Planning, Storyboards, Shot Lists & Production Export  
**Type:** Incremental Feature Extension  
**Priority:** P1 — Production Workflow  
**Status:** Extend existing implementation  
**Technology:** Vanilla JavaScript, HTML, CSS, Three.js  
**Deployment:** Existing GitHub Pages application  
**Backend:** No additional backend  
**AI:** Existing Nebius Token Factory integration, optional for interpreting directing requests

---

## 1. Executive Summary

Extend the existing Agentic Previs application with a professional shot-planning and export workflow.

The director must be able to turn an already staged and rehearsed 3D scene into practical camera setups, shot lists, storyboard frames and production documents.

The system should combine information already available in:

- The screenplay.
- Scene Breakdown.
- Stage and Blocking.
- Smart Props.
- Semantic Timeline.
- Director Notes.
- Takes.
- Camera Studio.
- iPhone Virtual Viewfinder.
- Scene Health.

The new feature must not create a separate scene or camera system.

The objective is to connect virtual staging and camera exploration to real-world filmmaking preparation.

**A director should be able to rehearse a scene, choose the strongest angles, define individual shots and export a usable production plan.**

The mandatory reference scene remains KREUZZUG Scene 90.

---

## 2. Product Principles

### 2.1 Camera Setup Is Not a Shot

A saved camera defines a position, orientation, lens and other camera properties.

A Shot additionally defines:

- What the director intends to show.
- Which Take is used.
- Where the Shot begins and ends.
- Which actors or actions are covered.
- How the Shot relates to the sequence.
- Which storyboard frames represent the Shot.

Multiple Shots may reference the same camera setup.

### 2.2 Real Scene Images

Storyboard frames must be generated from the existing Three.js scene.

Do not substitute AI-generated images or generic illustrations.

### 2.3 Non-Destructive Planning

Creating, reordering or deleting a Shot must not modify the source screenplay, actor blocking or Take performance.

### 2.4 Traceability

Every Shot must remain connected to its actual:

- Scene revision.
- Take.
- Camera.
- Timeline range.
- Optional semantic events.

### 2.5 Real Production Usability

Shot Lists must be understandable outside the application.

Use familiar filmmaking language and practical export formats.

---

## 3. New Workspace — Shot Planning

Add a Shot Planning workspace to the main application navigation.

Suggested tabs:

- Shot List
- Storyboard
- Shot Inspector
- Export

These can be contextual views within one workspace rather than separate full-screen applications.

### 3.1 Main Layout

**Left panel:** Shot List and sequence order.

**Center:** Selected Shot preview or storyboard.

**Right panel:** Shot Inspector.

**Bottom:** Shared timeline and event markers.

The director should be able to move between Shot Planning, Camera Studio and Director without losing state.

### 3.2 Shot List

Display Shots in sequence order.

Each Shot should show:

- Shot identifier.
- Shot name.
- Thumbnail.
- Camera setup.
- Lens.
- Shot type.
- Take.
- Duration.
- Start/end references.
- Optional notes.
- Validation status.

### 3.3 Core Actions

Support:

- Create Shot.
- Duplicate Shot.
- Rename Shot.
- Reorder Shots.
- Edit Shot.
- Delete Shot.
- Preview Shot.
- Capture Storyboard Frame.
- Export Shot List.

Do not require the LLM for any of these manual operations.

---

## 4. Shot Data Model

Create a structured Shot definition referencing existing scene data.

Illustrative schema:

```json
{
  "id": "shot_90b_001",
  "sceneId": "scene_90",
  "sceneRevision": 12,
  "shotNumber": "90B",
  "name": "Lackner Close-up",
  "cameraSetupId": "camera_90b",
  "takeId": "take_c",
  "shotType": "CU",
  "start": {
    "type": "event",
    "eventId": "lackner_preimpact"
  },
  "end": {
    "type": "event",
    "eventId": "lackner_table_impact"
  },
  "subjectIds": ["lackner"],
  "description": "Hold on Lackner before the table impact.",
  "directorNotes": [],
  "storyboardFrames": []
}
```

This is an illustrative structure.

Reuse the actual existing camera, Take and event identifiers.

### 4.1 Stable Identities

Shot IDs must be stable and distinct from display names.

### 4.2 Scene Revision

Store the source scene revision.

When a Shot references an outdated scene revision, display a warning.

Do not silently retarget it to a different event or entity.

### 4.3 Camera Reference

A Shot references a saved camera setup.

A camera setup can be reused across several Shots.

### 4.4 Take Reference

A Shot references one Take.

The director must explicitly select the Take used for the Shot.

### 4.5 Editorial Order

Shot order is independent of chronological scene time.

Reordering Shots must not change the underlying performance timeline.

---

## 5. Shot Types

Provide common filmmaking categories:

- EWS — Extreme Wide Shot.
- WS — Wide Shot.
- MS — Medium Shot.
- MCU — Medium Close-Up.
- CU — Close-Up.
- ECU — Extreme Close-Up.
- OTS — Over-the-Shoulder.
- Insert.
- Reaction.
- POV.
- Master.
- Custom.

Shot type is editorial metadata.

Do not infer the actual shot size solely from lens focal length.

A 35 mm lens can produce different shot sizes depending on camera distance and framing.

### 5.1 Manual Override

The director can choose or change the Shot type.

### 5.2 Camera Metadata

Display actual:

- Focal length.
- Sensor format.
- Aspect ratio.
- Camera position.
- Camera orientation.
- Optional focus target.

Do not invent equipment specifications.

---

## 6. Creating Shots

### 6.1 From Camera Studio

Select a saved camera and choose:

"Create Shot from Camera."

The application opens Shot Planning with:

- Selected camera.
- Current Take.
- Current playhead time.
- Current framing preview.

The director then defines a Shot range and description.

### 6.2 From the iPhone Viewfinder

A camera dropped from the iPhone becomes a saved camera setup.

The director may then choose:

"Add to Shot List."

Do not automatically create a final Shot every time a camera is dropped.

### 6.3 From Timeline

The director selects a timeline range or two semantic events and chooses:

"Create Shot."

The system proposes a Shot using the currently selected camera.

### 6.4 From Director Notes

Example:

"Create a close-up of Lackner from the moment he stops speaking until his hand hits the table, using Camera 90B and Take C."

The LLM should identify:

- Camera.
- Take.
- Subject.
- Start event.
- End event.
- Shot description.

Return a structured proposal.

Require director confirmation.

### 6.5 From Existing Shot

Support duplication.

Example:

Duplicate Shot 90B to create an alternate framing.

Duplicating a Shot must not duplicate its underlying camera setup unless the director explicitly requests a separate camera.

---

## 7. Shot Duration and Event Anchoring

### 7.1 Absolute Time

Allow a Shot to use absolute timeline start and end times.

### 7.2 Semantic Events

Prefer event anchoring when the Shot is connected to a dramatic action.

Examples:

- Before Lackner's table impact.
- When Falk begins walking.
- At the phone reach.
- After Rothier finishes speaking.

### 7.3 Event-Based Retiming

If the source event moves in the same Take, the Shot range must update accordingly.

### 7.4 Missing Events

If an event is deleted or invalid:

- Mark the Shot as needing review.
- Preserve the original reference.
- Do not invent an alternative anchor.

### 7.5 Duration

Calculate Shot duration from its resolved start and end times.

If a Shot has invalid time boundaries, report the problem.

### 7.6 Handles

Optionally allow additional preview handles before and after the selected range.

Handles must not alter the authoritative Shot boundaries.

---

## 8. Storyboard Generator

### 8.1 Objective

Generate actual images from the staged 3D scene.

The director can create storyboard panels representing the composition at meaningful moments.

### 8.2 Capture

For a selected Shot:

1. Resolve its Take.
2. Resolve its camera.
3. Resolve the capture time.
4. Evaluate the deterministic scene state.
5. Render the selected camera.
6. Capture the rendered frame.
7. Store the image with Shot metadata.

### 8.3 Frame Types

Support:

- Start frame.
- Middle frame.
- End frame.
- Selected semantic event.
- Custom playhead position.

### 8.4 Multiple Panels

Allow several storyboard frames per Shot.

Examples:

- Before Lackner's impact.
- At impact.
- Immediately after the actors freeze.

### 8.5 Image Information

Each storyboard panel should show:

- Shot number.
- Scene.
- Take.
- Camera.
- Lens.
- Time or event.
- Optional director note.

The actual image should not be covered by editing controls.

### 8.6 Annotation

Allow simple non-destructive annotations:

- Text note.
- Arrow.
- Circle or highlight.
- Movement direction.

Store annotations separately from the captured image.

Advanced drawing tools are not required for v10.

### 8.7 Capture Resolution

Offer:

- Preview.
- Standard.
- High resolution.

Respect browser and GPU limits.

Do not promise an export resolution that cannot be rendered reliably on the current device.

### 8.8 Snapshot Freshness

If the scene, Take, camera or relevant action changes, the storyboard panel may become outdated.

Display:

"Storyboard image captured from an earlier scene state."

Provide a recapture action.

Do not silently replace previously approved storyboard images.

---

## 9. Storyboard Workspace

Present storyboard panels in a flexible grid.

Each panel must show:

- Captured 3D frame.
- Shot number.
- Shot name.
- Shot type.
- Camera.
- Lens.
- Take.
- Director notes.

### 9.1 Reordering

Allow drag-and-drop storyboard order.

Storyboard order should follow Shot List order unless the director chooses a custom presentation.

### 9.2 Panel Selection

Clicking a panel selects the corresponding Shot.

### 9.3 Navigation

Provide:

"Open Shot in Stage."

This should activate the correct:

- Scene.
- Take.
- Camera.
- Timeline time.

### 9.4 Recapture

Recapture should update the selected panel after confirmation.

The director may preserve the previous image as an alternate frame.

### 9.5 Print Layout

Provide a clean print-friendly layout.

Recommended options:

- 2 panels per page.
- 3 panels per page.
- 6 panels per page.

Each panel should retain essential production metadata.

---

## 10. Shot List Management

### 10.1 Shot Numbering

Use scene-based numbering.

Examples:

- 90A.
- 90B.
- 90C.

Do not require all Shots to have globally unique display labels if different projects use the same scene number.

Stable internal IDs remain authoritative.

### 10.2 Ordering

Allow manual reordering.

### 10.3 Naming

Support descriptive names.

Examples:

- Master Wide.
- Lackner Close-up.
- Rothier Reaction.
- Falk at Screen.
- Laser Pointer Insert.

### 10.4 Notes

Support:

- Director intention.
- Camera notes.
- Actor notes.
- Timing notes.
- Production notes.

### 10.5 Status

Provide optional planning states:

- Draft.
- Planned.
- Reviewed.
- Approved.

Approval must be a user decision.

Do not automatically mark a Shot approved because it passes a technical check.

---

## 11. Camera Movement and Shot Boundaries

The initial version may use static camera setups.

A Shot can also reference an existing animated camera path if the application already supports one.

Do not build a new complex camera rig system as part of v10.

### 11.1 Static Cameras

Use the saved camera transform.

### 11.2 Animated Cameras

If a camera path exists, evaluate the path at the Shot's scene time.

### 11.3 Missing Camera Motion

If the user requests a dolly, crane or tracking movement without a supported camera path:

- Show the unsupported capability.
- Offer a static camera alternative.
- Do not invent camera motion.

---

## 12. Take Integration

### 12.1 Shot Take Selection

Every Shot references a Take.

### 12.2 Switching Takes

Switching a Shot to another Take must trigger validation of:

- Event anchors.
- Camera framing.
- Subject visibility.
- Prop continuity.
- Timeline boundaries.

### 12.3 Comparison

Allow creating a second Shot version with a different Take.

Example:

Shot 90B / Take A.

Shot 90B Alt / Take C.

### 12.4 Event Sync

Reuse the existing Event Sync logic where useful.

This is particularly valuable for comparing two storyboard frames captured at the same semantic moment across different Takes.

### 12.5 Take Preservation

Changing Shot metadata must not edit the underlying Take.

---

## 13. Shot Coverage and Scene Health

Extend the existing Scene Health system with Shot Planning checks.

### 13.1 Required Checks

- Camera exists.
- Take exists.
- Shot time range resolves.
- Event anchors exist.
- Camera projection is valid.
- Subject exists.
- Storyboard frame metadata is valid.
- Referenced scene revision is current or explicitly acknowledged.

### 13.2 Coverage Checks

Where supported, validate whether the selected subject or event is within the frame.

Examples:

- Lackner's hand at table contact.
- Falk holding the laser pointer.
- Rothier's phone-reaching reaction.

### 13.3 Warning, Not Creative Judgment

A Shot should not be automatically considered invalid simply because a character is partially off-screen.

The director may intentionally compose the Shot that way.

### 13.4 Missing Coverage

Optionally report uncovered scripted events when the director has explicitly marked them as required coverage.

Do not assume every screenplay action requires its own Shot.

### 13.5 Production Readiness

Extend the readiness report with:

- Number of planned Shots.
- Missing cameras.
- Invalid Shot references.
- Outdated storyboard frames.
- Unresolved coverage warnings.
- Export readiness.

---

## 14. Export Formats

Implement the following exports.

### 14.1 CSV Shot List — Required

Export a spreadsheet-compatible CSV.

Columns:

- Scene.
- Shot Number.
- Shot Name.
- Shot Type.
- Camera ID.
- Focal Length.
- Sensor.
- Aspect Ratio.
- Take.
- Start Time.
- End Time.
- Duration.
- Subject.
- Director Notes.
- Planning Status.

Escape CSV values correctly.

Protect against spreadsheet formula injection when exporting user-controlled text.

### 14.2 JSON Project Export — Required

Export structured Shot data.

Include stable references and relevant metadata.

Do not embed API keys.

### 14.3 Storyboard Images — Required

Export selected storyboard frames as PNG.

Use filenames containing scene and Shot identifiers.

### 14.4 Storyboard PDF — Required

Generate a browser-based PDF storyboard.

Include:

- Scene title.
- Shot number.
- Rendered frame.
- Lens.
- Take.
- Description.
- Director notes.

Use a compatible client-side PDF library or a reliable browser print workflow.

No server-side PDF service is permitted.

### 14.5 Shot List PDF — Required

Create a printable Shot List.

Prioritize legibility.

### 14.6 ZIP Production Package — Preferred

Export a ZIP containing:

- Shot List CSV.
- Shot metadata JSON.
- Storyboard PNGs.
- Storyboard PDF.
- Readme or manifest.

Use a browser-compatible ZIP implementation.

If ZIP generation is not supported on a device, provide individual exports.

---

## 15. Production Package

Provide one primary export action:

**Export Production Package**

### 15.1 Export Preview

Before generating the package, show:

- Selected scene.
- Included Takes.
- Included Shots.
- Number of storyboard images.
- Export formats.
- Missing or outdated items.

### 15.2 Validation

Report problems before export.

Examples:

- Shot references a deleted camera.
- Storyboard image was captured from an older scene revision.
- Event anchor no longer exists.
- A Shot has no defined range.

Allow the director to export with non-blocking warnings.

### 15.3 Manifest

Include a machine-readable manifest identifying:

- Project.
- Scene.
- Scene revision.
- Included Takes.
- Included Shots.
- Export timestamp.
- File names.

### 15.4 No False Completeness

If an export omits an unavailable item, report it.

Do not silently present an incomplete export as a complete package.

---

## 16. Professional Shot List UX

Provide a table layout with sortable columns.

Recommended columns:

| Shot | Type | Lens | Take | Duration | Subject | Status |
|---|---|---|---|---|---|---|
| 90A | WS | 24 mm | A | Calculated | Entire room | Draft |
| 90B | CU | 85 mm | C | Calculated | Lackner | Planned |
| 90C | Reaction | 50 mm | B | Calculated | Rothier | Planned |

These are illustrative entries.

Actual values must come from the project.

### 16.1 Editing

Support inline editing for simple metadata.

### 16.2 Filtering

Allow filtering by:

- Take.
- Camera.
- Shot type.
- Subject.
- Status.

### 16.3 Sorting

Support sorting by:

- Shot number.
- Editorial order.
- Duration.
- Camera.
- Take.

Do not accidentally modify editorial order when the user merely sorts the table.

---

## 17. Director Notes Integration

The existing Director Notes system must support shot-planning requests.

Examples:

"Create a reaction Shot for Rothier after Lackner's table slam."

"Use Camera 90C for the moment Falk points at the screen."

"Give me an alternate close-up of Lackner from Take B."

"Add a storyboard frame exactly at the table impact."

### 17.1 Structured Interpretation

The LLM must identify:

- Requested operation.
- Relevant Take.
- Camera.
- Subject.
- Event or time range.
- Shot type.

### 17.2 Review

Display the proposed operation before applying.

### 17.3 Missing References

If the requested camera or event cannot be resolved, request a choice or report the missing reference.

Do not invent a camera or event.

### 17.4 Voice

Both existing local Speech-to-Text options remain available.

The same typed and voice input pipeline must be used.

---

## 18. Timeline Integration

### 18.1 Shot Ranges

Display optional Shot range overlays in Timeline.

### 18.2 Selection

Selecting a Shot should highlight its associated timeline interval.

### 18.3 Event Anchors

Show semantic event references at Shot boundaries.

### 18.4 Retiming

When an event moves, update the resolved Shot range.

### 18.5 Non-Destructive Editing

Changing a Shot boundary must not modify the actor action that generated the event.

### 18.6 Scrubbing

A Shot preview must use deterministic evaluation of the correct Take at the requested time.

---

## 19. Camera Studio and iPhone Viewfinder

### 19.1 Existing Cameras

Saved cameras remain reusable.

### 19.2 iPhone Drop Camera

A dropped iPhone camera appears in Camera Studio as before.

From there, it can be added to the Shot List.

### 19.3 Shared Camera State

Do not duplicate camera transforms or projection logic unnecessarily.

### 19.4 Camera Metadata

Preserve real:

- Position.
- Rotation.
- Focal length.
- Sensor.
- Aspect ratio.

### 19.5 Four-Camera Monitor

The four-camera monitor must remain functional.

Shot Planning may reference any saved camera setup, not only the four currently assigned monitor slots.

---

## 20. Scene 90 — Mandatory Acceptance Tests

### Test A — Master Shot

Create a Master Wide Shot using the existing room camera.

Expected:

- Shot references the correct camera.
- Shot covers the intended scene range.
- Storyboard preview displays the actual crisis room.

### Test B — Lackner Close-up

Use the iPhone Viewfinder's saved camera setup.

Create a Shot focused on Lackner before the table impact.

Expected:

- Correct lens metadata.
- Correct Take.
- Correct camera transform.
- Correct Shot range.

### Test C — Event-Based Shot

Create a Shot beginning before Lackner's table impact and ending after the related reactions.

Expected:

- Valid semantic event anchors.
- Correct range calculation.
- Deterministic playback.

### Test D — Retiming

In Take B, move Lackner's table impact later.

Expected:

- Event-anchored Shot boundaries update.
- Absolute-time Shots remain unchanged unless explicitly edited.
- Dependent storyboard images are marked outdated where appropriate.

### Test E — Reaction Shot

Create a Rothier reaction Shot.

Expected:

- The relevant reaching/freeze action is visible when framed appropriately.
- The correct Take is evaluated.
- Prop state remains accurate.

### Test F — Falk Pointer Shot

Create a Shot of Falk pointing toward the screen.

Expected:

- Laser pointer attachment remains correct.
- The image reflects the actual physical business.
- The selected event resolves.

### Test G — Storyboard Capture

Capture three storyboard frames from one Shot.

Expected:

- Real Three.js renders.
- Correct camera and Take.
- Correct actor and prop state.
- Correct metadata.

### Test H — Take Variation

Create equivalent Shots from Take A and Take B.

Expected:

- The different performances are visible.
- Camera metadata remains consistent.
- Shot references do not become mixed.

### Test I — CSV Export

Export the Shot List.

Expected:

- Correct columns.
- Correct values.
- Correct quoting and encoding.
- Opens in common spreadsheet software.

### Test J — PDF Storyboard

Export a multi-page storyboard.

Expected:

- Correct rendered frames.
- Legible metadata.
- No clipped images or text.
- Correct page ordering.

### Test K — Production Package

Export the entire Shot Planning package.

Expected:

- All selected files are included.
- Manifest references are consistent.
- No credentials are exported.
- Missing assets or stale images are reported.

### Test L — Persistence

Save and reload the project.

Expected:

- Shot List remains intact.
- Storyboard images and annotations remain available.
- Camera and Take references still resolve.
- Export continues working.

---

## 21. Performance Requirements

Support Scene 90 with approximately ten actors, multiple props and several camera setups.

Requirements:

- Responsive Shot List editing.
- Reliable offscreen frame capture.
- Consistent camera projection.
- Reasonable browser memory usage.
- No unnecessary duplication of 3D assets.
- Progress feedback during multi-image export.

For large storyboard exports, render and encode frames sequentially or in controlled batches.

Do not generate dozens of full-resolution canvases simultaneously if this causes memory instability.

### 21.1 Rendering Integrity

A storyboard frame must reflect the exact evaluated scene state for its Take, camera and time.

Avoid capturing an intermediate frame before the scene has been evaluated and rendered.

### 21.2 Export Failures

If individual frames fail, report the affected Shot IDs.

Do not silently fill the output with blank images.

---

## 22. Acceptance Criteria

- [ ] Shot Planning workspace exists.
- [ ] A Shot is distinct from a camera setup.
- [ ] Shots reference existing cameras.
- [ ] Shots reference existing Takes.
- [ ] Shots can use semantic event boundaries.
- [ ] Shots can use absolute-time boundaries.
- [ ] Shot ranges update when referenced events move.
- [ ] Missing event references are reported.
- [ ] Shots can be created from Camera Studio.
- [ ] iPhone-created cameras can be used for Shots.
- [ ] Shots can be created from Timeline.
- [ ] Director Notes can propose Shots.
- [ ] Shot List supports editing, duplication and reordering.
- [ ] Storyboard captures use actual Three.js scene renders.
- [ ] Multiple storyboard panels per Shot are supported.
- [ ] Outdated storyboard frames are identified.
- [ ] Storyboard images can be recaptured.
- [ ] Shot List CSV export works.
- [ ] Shot metadata JSON export works.
- [ ] PNG storyboard export works.
- [ ] Storyboard PDF export works.
- [ ] Shot List PDF export works.
- [ ] Shot-specific Scene Health checks work.
- [ ] Production package export works or clearly reports unsupported components.
- [ ] Existing camera monitoring works.
- [ ] Existing Takes remain intact.
- [ ] Scene 90 table-slam behavior remains correct.
- [ ] No new backend is required.
- [ ] GitHub Pages deployment remains functional.

---

## 23. Implementation Milestones

### Milestone 1 — Shot Model

Create structured Shot entities referencing cameras, Takes and timeline events.

### Milestone 2 — Shot List UI

Implement the Shot List, inspector, creation, editing and ordering.

### Milestone 3 — Camera and Timeline Integration

Allow creating Shots from Camera Studio, iPhone camera setups and timeline ranges.

### Milestone 4 — Storyboard Capture

Render deterministic scene frames and save storyboard panels.

### Milestone 5 — Storyboard Workspace

Implement the storyboard grid, metadata, annotations and recapture workflow.

### Milestone 6 — Take and Event Integration

Implement Take-specific Shot evaluation, semantic event anchoring and retiming.

### Milestone 7 — Scene Health

Validate Shot references, camera coverage and storyboard freshness.

### Milestone 8 — Exports

Implement CSV, JSON, PNG, printable PDFs and production package export.

### Milestone 9 — Director Notes

Add natural-language Shot Planning commands.

### Milestone 10 — Scene 90 Validation

Complete all mandatory end-to-end acceptance tests.

### Milestone 11 — Deployment

Run regression tests, commit and push changes, and verify the live GitHub Pages deployment.

---

## 24. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. Working Shot Planning workspace.
4. Shot List containing Scene 90 camera setups.
5. Demonstration of creating a Shot from a saved camera.
6. Demonstration of event-anchored Shot timing.
7. Storyboard frames captured from the real 3D scene.
8. Take-specific storyboard comparison.
9. Working CSV export.
10. Working storyboard PDF export.
11. Working production package export.
12. Scene 90 regression test results.
13. Browser export performance observations.
14. Explicit list of incomplete requirements.

Do not claim export capabilities are complete unless the generated files have been opened and verified.

---

## 25. Definition of Done

The director has staged and rehearsed Scene 90.

They have created several Takes and positioned cameras using Camera Studio and the iPhone Viewfinder.

They can now:

1. Open Shot Planning.
2. Select Camera 90B.
3. Choose Take C.
4. Define a Shot around Lackner's table impact.
5. Save the Shot.
6. Capture storyboard frames.
7. Add another Shot covering Rothier's reaction.
8. Reorder the Shots.
9. Review Shot metadata and Scene Health warnings.
10. Export a Shot List and storyboard.
11. Generate a production package containing all relevant planning information.

The exported files must correspond to the actual virtual scene, not a generic approximation.

### Final Instruction to Devin

Extend the existing Agentic Previs application incrementally.

Preserve the canonical scene model, deterministic timeline, Blocking Editor, Smart Props, Takes, Scene Health, Camera Studio and browser-based iPhone Viewfinder.

Do not create an independent storyboard generator with its own scene interpretation.

Do not introduce a backend.

Do not use AI-generated images as substitutes for 3D scene captures.

Use existing camera setups, actual Take states and semantic timeline events to generate practical production planning materials.

**The goal is to transform a rehearsed virtual scene into a concrete, reviewable and exportable shooting plan.**

**From screenplay to staging, from staging to shots, from shots to production.**
