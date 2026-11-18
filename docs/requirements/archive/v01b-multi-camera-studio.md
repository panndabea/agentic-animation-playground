---
status: archived
title: "PRD Addendum — Multi-Camera Studio"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum — Multi-Camera Studio

**Project:** Agentic Animation Playground  
**Feature:** Virtual Cameras & Multi-Camera Monitoring  
**Priority:** High — implement before advanced props  
**Implementation:** Vanilla JavaScript + Three.js  
**Deployment:** Existing GitHub Pages application

## 1. Goal

Extend the existing Animation Playground with a virtual camera system that allows users to position, configure, save and preview up to four cameras inside the 3D scene.

Users should be able to watch all four camera perspectives simultaneously, synchronized with the actors, animations and cue system.

The experience should resemble a simple multicamera film director's monitor.

No backend or video streaming server is required.

## 2. User Experience

Add two main workspace tabs:

- **Stage:** Existing interactive 3D scene with actor controls, animation browser and timeline.
- **Camera Studio:** A dedicated multicamera monitoring interface with up to four synchronized camera views.

The tabs should share the same scene state, actors, timeline, playback clock and reaction rules.

Switching tabs must not reset the scene.

## 3. Camera Creation

Users should be able to:

- Add a camera.
- Remove a camera.
- Rename a camera.
- Select a camera.
- Position a camera in the 3D world.
- Rotate and aim a camera.
- Preview its composition.
- Save camera settings as part of the scene.

Maximum: four active user cameras.

Provide a convenient **"Create Camera from Current View"** button.

When clicked, create a new virtual camera matching the current Stage viewport position and orientation.

This is the preferred camera-placement workflow for the first prototype.

Also provide basic position and rotation controls in a camera inspector.

## 4. Camera Lens Settings

Each camera should have:

- Name
- Position
- Rotation
- Focal length
- Near/far clipping planes
- Enabled state

Support lens presets:

- 18 mm
- 24 mm
- 35 mm
- 50 mm
- 85 mm

Use a consistent virtual sensor size, initially 36 × 24 mm (full-frame).

Calculate the camera's field of view from focal length and sensor dimensions rather than treating millimeters as arbitrary zoom labels.

Show the selected lens in the camera monitor.

## 5. Multi-Camera Studio

Create a responsive camera monitoring interface.

Display up to four views in a 2×2 grid.

Each view shows:

- Camera name
- Camera number
- Current focal length
- Live scene rendering
- Selection state

Users should be able to:

- Select a monitor.
- Maximize one camera view.
- Return to the 2×2 layout.
- Change a camera's lens.
- Switch which camera is selected.
- Capture a still frame.

All views must display the same shared scene time.

Do not create four independent simulations or actor systems.

## 6. Rendering Architecture

Use one shared Three.js scene and one shared semantic timeline.

Each virtual camera is a separate `THREE.PerspectiveCamera`.

For a simple implementation, render the scene sequentially from each camera using one `WebGLRenderer`, with scissor tests and viewports for the monitor grid.

Each viewport must preserve the correct aspect ratio and camera projection.

Update all actor animations and scene state once per frame before rendering camera views.

Avoid four independent WebGL contexts.

Do not create duplicated actors for each monitor.

If performance becomes an issue, offer a monitor quality setting or lower preview resolution.

## 7. Timeline Synchronization

All cameras observe the same animation playback.

Example:

- At 4.0 seconds, Lackner starts moving.
- At 5.2 seconds, his hand contacts the table.
- At that moment, several actors react.
- Every camera shows the same event from its own perspective.

Seeking to another timeline position must update all four views immediately.

Camera previews must also update when the scene is paused or when the user moves the playhead manually.

Camera rendering must not cause animation events to fire multiple times.

## 8. Camera Visualizations on Stage

In the main Stage view, show virtual camera objects.

Use simple camera gizmos or wireframe icons.

The selected camera should display its viewing frustum.

Users should be able to:

- Show/hide camera gizmos.
- Select a camera in the scene.
- See where it is pointing.
- Move and rotate it.
- Preview its framing.

Camera objects should not appear in final camera-monitor images.

## 9. Still Image Capture

Each camera monitor must have a **"Capture Frame"** action.

This should save the current view as a PNG image.

Use browser-side rendering and image export only.

No screenshot service or backend.

Include the camera name and optional current timeline time in the suggested filename.

Support capturing all four perspectives as separate images.

A contact-sheet image combining four views is a bonus feature.

## 10. Camera Data Model

Example:

```json
{
  "id": "camera_01",
  "name": "Master Wide",
  "position": [2, 1.7, 5],
  "rotation": [0, 0, 0],
  "focalLengthMm": 24,
  "sensorWidthMm": 36,
  "sensorHeightMm": 24,
  "near": 0.1,
  "far": 1000,
  "enabled": true
}
```

Camera settings must be included in scene JSON exports/imports.

Never store camera state separately from the shared canonical scene model.

## 11. Optional LLM Camera Direction

Extend the existing AI Director with camera instructions.

Example prompts:

- "Create a wide shot showing all three actors."
- "Put a camera close to Lackner."
- "Make camera two a close-up."
- "Show Falk from the side."
- "Change camera one to 35 mm."

The LLM should translate these requests into structured camera operations.

The system must validate camera IDs, supported operations and numerical parameters.

For the MVP, prioritize explicit operations such as creating a camera from the current view or changing an existing camera's lens.

Natural-language shot composition may require actor bounding boxes and spatial reasoning. Treat this as a progressive enhancement, not a guaranteed first-version capability.

No LLM calls during animation playback or camera rendering.

## 12. Suggested Camera Presets

Provide useful starting presets:

- Master Wide
- Medium Shot
- Close-up
- Reaction Shot

Presets may use approximate actor-relative positions.

Users must be able to adjust their composition manually.

Do not claim that an automatic preset produces perfect framing.

## 13. Non-Goals

Do not implement yet:

- Camera movement along complex paths
- Dolly or crane systems
- Camera shake
- Depth-of-field simulation
- Video recording or encoding
- Video editing
- Automatic cutting
- Phone-based camera tracking
- Multiplayer camera operators
- Cloud rendering

The first milestone is four reliable, adjustable perspectives of one shared 3D scene.

## 14. Acceptance Criteria

- [ ] The app contains Stage and Camera Studio tabs.
- [ ] Up to four virtual cameras can be created.
- [ ] A camera can be created from the current viewport.
- [ ] Camera positions and rotations are adjustable.
- [ ] Lens presets work with correct field-of-view calculations.
- [ ] Four monitor views can display simultaneously.
- [ ] All views stay synchronized with the shared timeline.
- [ ] Actor reactions appear consistently in all views.
- [ ] Timeline scrubbing updates every monitor.
- [ ] Selecting and maximizing a view works.
- [ ] Cameras are visible as gizmos in Stage mode.
- [ ] PNG screenshot capture works.
- [ ] Camera settings survive scene export/import.
- [ ] The feature works without an API key.
- [ ] The deployed GitHub Pages app works without a backend.

## 15. Final Deliverables

Update the existing GitHub repository rather than creating a separate project.

Commit and push the changes.

Verify the deployed GitHub Pages application.

Provide:

1. Updated repository URL.
2. Updated deployment URL.
3. Screenshot of the four-camera monitor.
4. Demonstration of synchronized playback.
5. Short description of technical limitations.

**Implementation priority:** Functional multicamera monitoring and camera placement before AI-assisted composition or advanced cinematography features.
