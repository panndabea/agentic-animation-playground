---
status: archived
title: "PRD Addendum v5.0 — Professional iPhone Virtual Viewfinder"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v5.0 — Professional iPhone Virtual Viewfinder

**Project:** Agentic Previs / Agentic Animation Playground  
**Feature:** Browser-Based iPhone Virtual Director's Viewfinder  
**Priority:** P1 — Major Filmmaking Feature  
**Platforms:** iPhone Safari + Desktop Browser  
**Technology:** Vanilla JavaScript, HTML, CSS, Three.js, browser sensors, camera-based marker tracking, WebRTC  
**Deployment:** Existing GitHub Pages application  
**Backend:** None  
**Native iOS App:** Explicitly out of scope for this version

## 1. Product Vision

Build a professional virtual director's viewfinder that allows a filmmaker to use an iPhone to explore, frame and save camera positions inside an existing real-time 3D scene.

The iPhone should behave like a physical camera viewfinder.

A director can:

1. Connect their iPhone to the desktop Previs workspace.
2. View the same virtual 3D scene on the phone.
3. Select a virtual lens and sensor format.
4. Move and rotate the phone to explore camera angles.
5. Use printed tracking markers for spatial position tracking.
6. Pause or scrub the scene to find an interesting moment.
7. Press "Drop Camera" to save a camera setup.
8. See that camera appear in the desktop Camera Studio.
9. Play the scene from the newly placed camera.

The feature must integrate with the existing scene model, actors, props, timeline and camera system.

It must not create a separate disconnected camera project.

### Core Experience

A director watches the Scene 90 crisis-room rehearsal on the desktop.

They pick up the iPhone, connect to the running scene, move around to find a close-up of Lackner, select an 85 mm lens and tap "Drop Camera".

The setup is saved as "90B — Lackner Close-up" and immediately appears in the desktop Camera Studio.

The director can then replay Lackner's table-slam from that camera.

This workflow is the primary product objective.

---

## 2. Scope and Development Strategy

Implement the feature in three successive levels.

### Level 1 — Browser Virtual Viewfinder

- iPhone browser rendering.
- Gyroscope orientation tracking.
- Manual positional movement.
- Camera lens selection.
- Camera placement.
- Desktop synchronization.

This must work before marker tracking is introduced.

### Level 2 — Marker-Based Spatial Tracking

- Printable tracking marker.
- iPhone camera marker detection.
- Relative 6DoF pose estimation.
- Calibration.
- Tracking quality visualization.
- Camera placement using the estimated physical pose.

This is required for the complete v5 feature.

### Level 3 — Professional Camera UX

- Framing guides.
- Horizon indicator.
- Camera setup management.
- Tracking diagnostics.
- Precise sensor/lens information.
- Camera still capture.
- Improved positioning controls.

### Future — Native ARKit

A possible future native iPhone application may provide improved 6DoF tracking through ARKit.

Do not build the native application now.

Keep the tracking provider interface modular so ARKit can be added later without replacing the camera, scene or synchronization models.

---

## 3. Main User Flow

### Flow A — Connect iPhone

1. Open Scene 90 in the desktop application.
2. Enter Camera Studio.
3. Select "Connect Viewfinder".
4. Show connection instructions and pairing information.
5. Open the Viewfinder page on the iPhone.
6. Complete a backend-free pairing procedure.
7. Establish a WebRTC data channel.
8. Confirm that both devices refer to the same project, scene revision and timeline.
9. Show "Connected" on both devices.
10. Open the live virtual viewfinder.

The application must display meaningful connection states:

- Not connected
- Pairing
- Connecting
- Connected
- Connection lost
- Reconnecting
- Failed

Do not show "Connected" before a usable communication channel has been established.

### Flow B — Find a Shot

1. View the current scene on the iPhone.
2. Choose a tracking mode.
3. Calibrate the starting pose.
4. Move and orient the iPhone.
5. Select a lens.
6. Inspect the framing.
7. Pause or seek to a particular scene moment.
8. Tap "Drop Camera".
9. Name the setup.
10. Save it to the desktop project.

### Flow C — Use the Camera

1. Open Camera Studio on the desktop.
2. Select the newly created camera.
3. Inspect its position and lens.
4. Replay the scene from that camera.
5. Modify the setup if needed.
6. Capture a frame or export the setup metadata.

---

## 4. iPhone Viewfinder UI

The interface must feel like a dedicated filmmaking instrument, not a miniature desktop editor.

### 4.1 Visual Layout

Prefer landscape orientation.

Display a large, unobstructed virtual camera image.

Overlay only essential camera information.

Top controls:

- Connection status
- Scene name
- Camera setup identifier
- Tracking status
- Settings

Main view:

- Real-time 3D camera image
- Optional framing guides
- Optional center marker
- Optional horizon level

Bottom controls:

- Lens selection
- Sensor format
- Scene time
- Tracking mode
- Drop Camera button

Secondary controls should be accessible through a compact drawer or settings panel.

### 4.2 Touch Targets

Design for one-handed or two-handed operation.

Requirements:

- Large primary controls.
- No tiny desktop-style icons.
- Support safe areas around iPhone screen cutouts.
- Avoid accidental camera placement.
- Use clear visual feedback.
- Prevent browser scrolling during camera manipulation.

### 4.3 Landscape Mode

Optimize the experience for landscape.

Portrait may display a limited functional layout, but must not be the primary design target.

If the device cannot enforce orientation, show a gentle suggestion rather than blocking the interface.

### 4.4 Drop Camera Interaction

Use one prominent shutter-style button.

On press:

1. Capture the currently evaluated virtual camera transform.
2. Capture the selected lens and sensor.
3. Capture the current scene time.
4. Prepare a camera setup.
5. Send it to the desktop.
6. Confirm after the desktop acknowledges the save.

Do not claim the camera was saved merely because the button was pressed.

---

## 5. Tracking Mode A — Gyroscope / 3DoF

This is the mandatory basic mode.

### 5.1 Device Orientation

Use the browser DeviceOrientation APIs.

Request the required permissions through an explicit user gesture.

Support current iPhone Safari behavior.

Handle:

- Permission denied.
- Sensor unavailable.
- Sensor temporarily interrupted.
- Orientation changes.
- Sensor drift.

### 5.2 Camera Rotation

Map device orientation to the virtual camera.

Correct for device orientation and the coordinate-system differences between browser sensors and Three.js.

Avoid directly copying device Euler angles into camera Euler angles without conversion.

### 5.3 Virtual Position

Because 3DoF provides orientation but not translation, add manual position controls.

Support:

- Move forward/backward.
- Move left/right.
- Raise/lower camera.
- Reset position.
- Recenter orientation.

Use a virtual joystick or equivalent touch controls.

### 5.4 Movement Speed

Provide configurable movement speed.

Presets:

- Fine
- Normal
- Fast

Fine movement should allow precise framing.

### 5.5 Accuracy

Do not label manual translation as measured physical position.

The UI must distinguish:

"3DoF Orientation + Virtual Position"

from marker-based spatial tracking.

---

## 6. Tracking Mode B — Marker-Based 6DoF

### 6.1 Objective

Estimate the iPhone's relative 3D position and orientation using its camera and one or more physical fiducial markers.

The marker may be printed and attached to a wall, tripod, board or another stable surface.

Use a suitable open-source ArUco or AprilTag detection implementation compatible with browser-based JavaScript or WebAssembly.

Possible technologies to evaluate:

- js-aruco
- AprilTag implementations compiled to WebAssembly
- OpenCV.js-compatible marker detection and pose estimation

Choose based on tested browser compatibility, performance, licensing and accuracy.

### 6.2 Printable Marker

Provide a "Print Tracking Marker" action.

Generate a printable PDF or SVG.

Include:

- Marker image.
- Marker family/dictionary.
- Unique marker ID.
- Exact physical marker dimensions.
- Printing instructions.
- An explicit instruction to print at 100% scale.
- A ruler or measurement reference for validation.

Use a known marker size, such as 150 mm, as a configurable default.

The actual measured printed size must be entered or verified.

A wrong physical size will result in wrong translation scale.

### 6.3 Marker Detection

Use the iPhone rear camera.

Detect the marker and estimate its pose relative to the camera.

The tracking pipeline should:

1. Acquire camera frames.
2. Detect marker corners.
3. Identify marker ID.
4. Use camera intrinsics and marker geometry to estimate pose.
5. Convert the pose into the tracking coordinate system.
6. Apply the saved scene calibration.
7. Update the virtual camera.

### 6.4 Camera Calibration

A measured marker pose requires suitable camera intrinsics.

Implement a practical camera calibration strategy.

Possible approaches:

- A verified device/camera calibration profile.
- A guided calibration process.
- An explicitly labeled approximate intrinsic model for experimentation.

Do not assume the HTML video element's displayed dimensions directly represent optical camera calibration.

Account for:

- Video crop.
- Camera resolution.
- Selected camera.
- Aspect ratio.
- Lens characteristics.
- Any image mirroring or rotation.

If accurate calibration data is unavailable, label positional tracking as approximate.

### 6.5 Tracking Quality

Display tracking state:

- Tracking
- Limited
- Marker lost
- Calibration required

Possible diagnostics:

- Marker detection confidence or quality metric where genuinely supported.
- Reprojection error.
- Marker size in image.
- Number of visible markers.
- Last valid pose age.
- Pose update rate.

Do not fabricate confidence percentages.

### 6.6 Marker Loss

When a marker becomes unavailable:

- Preserve the last valid position.
- Display "Marker lost".
- Do not continue inventing physical translation.
- Allow gyro-based orientation where supported.
- Allow manual repositioning.

When the marker becomes visible again, avoid sudden pose jumps through controlled re-alignment or filtering.

Do not hide a tracking loss behind continuous-looking fabricated motion.

### 6.7 Multi-Marker Support

Support a single marker first.

Then support multiple markers as an enhancement.

Multiple markers should be allowed to reference a common calibrated coordinate system.

Do not average unrelated marker poses unless their physical placement and relationship are known.

For multiple markers, provide a calibration or anchor registration step.

### 6.8 Tracking Smoothness

Provide adjustable smoothing.

Possible settings:

- Responsive
- Balanced
- Smooth

Filtering must not silently introduce excessive camera lag.

The UI should distinguish raw tracking diagnostics from the filtered camera pose when debugging.

### 6.9 Physical Limitations

A single marker cannot guarantee continuous 6DoF tracking when it is no longer visible.

The system must clearly document this limitation.

No native ARKit capability should be claimed for the browser implementation.

---

## 7. Spatial Calibration

Tracking is meaningful only when physical and virtual coordinate systems are connected.

### 7.1 Initial Calibration

The user chooses a known virtual position, such as:

- Entrance
- Head of table
- In front of screen
- Beside window

The user then physically positions the iPhone and confirms alignment.

The application calculates a tracking-to-scene transformation.

### 7.2 Calibration Model

Maintain separate coordinate spaces:

- Physical marker coordinates.
- Physical tracking coordinates.
- Virtual scene coordinates.
- Camera-local coordinates.

Use an explicit calibration transform.

Conceptual relationship:

`cameraWorldPose = sceneCalibration × trackedDevicePose × cameraMountOffset`

Ensure consistent units and coordinate conventions.

### 7.3 Recenter

Provide:

- Recenter orientation.
- Set virtual origin.
- Reset physical calibration.
- Recalibrate marker alignment.

Recenter operations must not silently alter existing saved cameras.

### 7.4 Motion Scale

Default to:

1 real meter = 1 virtual meter.

Allow optional scale changes for exploration.

Examples:

- 0.5x
- 1x
- 2x

Always show the active scale.

Scaling must affect translation, not camera rotation or lens projection.

---

## 8. Lens and Sensor System

Camera focal lengths must have physically meaningful behavior.

### 8.1 Lens Presets

Support:

- 18 mm
- 24 mm
- 35 mm
- 50 mm
- 85 mm

Allow a custom focal length as an enhancement.

### 8.2 Sensor Presets

Provide:

- Full Frame — 36 × 24 mm
- Super 35 — explicitly documented dimensions
- Custom sensor — optional

Super 35 must not be represented as one universal physical size without documenting the chosen preset.

### 8.3 Projection

Calculate the virtual field of view from the actual focal length and active sensor dimensions.

For example:

`verticalFOV = 2 × atan(sensorHeight / (2 × focalLength))`

Handle aspect ratio and framing guides consistently.

Do not simulate a lens change merely by changing an arbitrary zoom number.

### 8.4 Displayed Information

Show:

- Focal length
- Sensor preset
- Frame aspect ratio
- Current setup identifier
- Tracking mode

The image must update immediately after a lens change.

### 8.5 Framing Guides

Support:

- 16:9
- 2.39:1
- 1.85:1
- Rule of thirds
- Center crosshair
- Safe frame

Keep overlays optional and unobtrusive.

---

## 9. Desktop-to-iPhone Connection

### 9.1 No Custom Backend

The application is deployed as static files through GitHub Pages.

Do not introduce:

- Node.js backend
- Custom WebSocket server
- Dedicated signaling server
- Database
- User account service

### 9.2 WebRTC

Use WebRTC DataChannels for communication after pairing.

Transmit compact data:

- Current scene time.
- Selected scene revision.
- Camera position and orientation.
- Lens changes.
- Tracking state.
- Drop Camera commands.
- Saved camera acknowledgments.
- Playback commands where permitted.

Do not stream raw camera frames by default.

### 9.3 Pairing

WebRTC requires signaling before a direct connection can be established.

Implement a backend-free pairing flow.

The preferred prototype implementation is QR/manual offer-answer signaling.

The interface may include:

1. Desktop generates a connection offer.
2. Phone opens the viewfinder URL.
3. Offer information is transferred to the phone.
4. Phone generates an answer.
5. Answer information is transferred to the desktop.
6. WebRTC establishes the data channel.

Use copy/paste, QR codes or a tested combination.

Do not assume a single scanned QR code automatically completes two-way signaling.

If signaling data exceeds reasonable QR capacity, use an alternate manual transfer or tested segmented format.

A one-scan setup may be explored later if an acceptable signaling solution becomes available.

### 9.4 Connection Security

Requirements:

- WebRTC encrypted data channel.
- Unique session identifier.
- Explicit pairing confirmation.
- No API key transmission.
- No Nebius authentication credentials on the phone.
- No unnecessary personal information.
- Reject stale or mismatched sessions.
- Validate all incoming messages.

Provide a Disconnect action on both devices.

### 9.5 Connectivity Limitations

Direct connections may fail depending on network configuration, firewalls and NAT.

Test local-network scenarios first.

If STUN is used, document the external dependency.

Do not silently introduce a TURN relay or hosted signaling service.

If a peer connection cannot be established, preserve independent phone operation and manual camera export/import.

---

## 10. Scene Synchronization

### 10.1 Shared Canonical Scene

Desktop and phone must display the same project and scene revision.

The desktop remains the authoritative editor during a connected session.

### 10.2 Scene Data

The phone needs enough scene data to render:

- Environment.
- Actors.
- Props.
- Animation assets.
- Action schedule.
- Current semantic states.
- Camera-relevant geometry.

Prefer loading immutable static assets from the same deployment.

Exchange scene identifiers, revisions and compact state information rather than continuously retransmitting entire GLB models.

If a scene contains assets unavailable to the phone, show a clear loading error or an explicitly labeled lightweight representation.

### 10.3 Timeline Synchronization

The phone and desktop must share the same semantic scene time.

Support:

- Play.
- Pause.
- Seek.
- Step between key moments.
- Observe the scene from the phone while actors move.

Implement clock offset estimation or equivalent synchronization so both devices evaluate the scene at a consistent time.

Rendering frame rates may differ.

Semantic event times must not.

### 10.4 Rendering Strategy

Use Three.js on the phone to render the scene locally.

Do not assume the phone can render all desktop-level detail.

Support:

- Reduced geometry detail.
- Reduced shadow quality.
- Lower preview resolution.
- Optional reduced actor detail.
- Adaptive performance settings.

Rendering should remain useful while tracking is active.

### 10.5 Scene 90

The iPhone must be able to display the critical table-slam sequence.

When Lackner's hand hits the table, all relevant actor reactions must correspond to the same semantic time as the desktop.

The phone is not allowed to independently trigger or recompute different director rules.

---

## 11. Camera Placement / Drop Camera

### 11.1 Operation

When the director taps "Drop Camera", create a structured camera setup.

Example:

```json id="jfh57y"
{
  "type": "createCameraSetup",
  "sceneId": "scene_90",
  "setup": {
    "name": "Lackner Close-up",
    "position": [1.2, 1.65, 3.4],
    "quaternion": [0, 0, 0, 1],
    "focalLengthMm": 85,
    "sensorWidthMm": 36,
    "sensorHeightMm": 24,
    "aspectRatio": 1.7777778,
    "sceneTimeMs": 42500,
    "trackingMode": "marker"
  }
}
```

Values above are illustrative, not actual scene measurements.

Use the actual evaluated virtual camera transform at the time of capture.

### 11.2 Camera Identity

Assign camera setup identifiers:

- 90A
- 90B
- 90C
- 90D

Do not reuse an existing identifier accidentally.

Use stable internal IDs independent of display names.

### 11.3 Confirmation

The desktop validates and saves the setup.

It returns an acknowledgment.

The phone displays:

"Camera 90B saved."

If saving fails, show an error and allow retry.

### 11.4 Camera Capacity

The existing Camera Studio supports four simultaneous monitor slots.

This must not necessarily limit the number of saved camera setups in the project.

Allow more saved setups if practical, while displaying up to four at once.

Do not silently delete older cameras when the four-monitor limit is reached.

### 11.5 Preview

After saving:

- Add the camera to the scene hierarchy.
- Show a camera gizmo.
- Make it selectable in Camera Studio.
- Preserve lens and transform.
- Allow editing on the desktop.

### 11.6 Setup Time

Store the current scene time separately from camera position.

A camera can be physically stationary while covering a time range of the scene.

Support optional setup in/out times later.

Do not bake the camera into a rendered video clip.

---

## 12. Professional Monitoring Features

### 12.1 Camera Status

Display:

- Camera setup
- Current focal length
- Sensor
- Tracking mode
- Scene time
- Connection status

### 12.2 Horizon Indicator

Provide a visual leveling aid.

Use available orientation information.

Allow toggling it off.

### 12.3 Camera Height

Show approximate camera height within the virtual scene.

When marker calibration is valid, display height in scene units/meters.

If tracking is only 3DoF, display the manually configured camera height.

### 12.4 Actor Focus Target

Allow selecting an actor as a framing target.

The target may display a simple visual indicator.

Do not assume selecting a target automatically changes focus distance or applies optical depth-of-field effects.

### 12.5 Freeze Scene

Allow the director to pause the scene at a specific beat.

The viewfinder remains mobile while the virtual actors are paused.

This is important for finding shots during key action moments.

### 12.6 Still Capture

Support PNG image capture of the current virtual camera view.

Provide a sensible filename including scene and setup information.

The image should reflect the selected aspect ratio and framing.

Do not include HUD controls in the image unless the user explicitly requests an annotated capture.

---

## 13. Connection with Director and Camera Studio

The viewfinder is an extension of the same shared Previs project.

It must work with:

- Script workspace.
- Breakdown.
- Stage.
- Director Notes.
- Timeline.
- Camera Studio.

### Example Workflow

1. Director opens Scene 90.
2. Director rehearses the scene.
3. Lackner strikes the table.
4. All affected actors freeze at the impact cue.
5. Director pauses at the exact moment.
6. Director opens the iPhone Viewfinder.
7. Director moves to a close-up angle.
8. Director chooses an 85 mm lens.
9. Director drops camera 90B.
10. The setup appears on desktop.
11. Director chooses another angle for Falk.
12. Director drops camera 90C.
13. Both cameras can be used to replay the same event.

No separate simulation should be created for camera placement.

---

## 14. Tracking Provider Architecture

Implement a simple modular tracking abstraction.

Suggested interface:

```typescript id="inr23c"
interface TrackingProvider {
  id: string;

  isSupported(): Promise<boolean>;

  requestPermissions(): Promise<void>;

  start(): Promise<void>;

  getPose(): TrackingPose | null;

  recenter(): void;

  stop(): Promise<void>;
}
```

Implement:

- `GyroTrackingProvider`
- `MarkerTrackingProvider`

A future version may add:

- `ARKitTrackingProvider`

Do not implement ARKit now.

### Pose Representation

Use a consistent representation:

```typescript id="whj8ma"
interface TrackingPose {
  position: [number, number, number];
  rotation: [number, number, number, number];
  timestamp: number;
  trackingState: "tracking" | "limited" | "lost";
}
```

A provider may additionally expose accuracy and diagnostic metadata.

The camera system should consume normalized world-space poses without needing to know which provider produced them.

---

## 15. Performance Requirements

### Targets

- Responsive camera movement.
- Usable real-time 3D rendering.
- Fast lens switching.
- Reliable camera placement.
- Low visible pose jitter.
- Acceptable synchronization delay.

Target 30 FPS for the mobile viewfinder on the test iPhone, with 60 FPS as a stretch goal.

Do not sacrifice correctness for nominal frame rate.

### Marker Tracking

Run marker detection in a worker when supported.

Avoid unnecessarily processing full-resolution frames.

Use adaptive detection frequency.

Separate tracking updates from render updates.

### Thermal Behavior

Monitor practical performance on an actual iPhone.

Test:

- Five minutes of continuous tracking.
- Ten minutes of continuous tracking.
- Device warming.
- Frame-rate degradation.
- Browser interruptions.
- Screen lock and resume.

Provide lower-power rendering options if needed.

---

## 16. Required Test Scenarios

### Test 1 — Basic Connection

Desktop and iPhone establish a usable connection.

Both report the same scene revision.

### Test 2 — Gyroscope

Rotating the phone rotates the virtual camera in the expected direction.

### Test 3 — Virtual Translation

Manual movement controls change camera position without corrupting orientation.

### Test 4 — Marker Detection

The iPhone detects the printed marker and reports its pose.

### Test 5 — Physical Translation

Moving the iPhone laterally produces corresponding virtual camera movement.

Moving toward and away from the marker changes estimated depth appropriately.

### Test 6 — Marker Loss

Removing the marker from view causes a visible tracking state change.

The camera does not invent continued position tracking.

### Test 7 — Calibration

Recalibrating at a known stage position correctly maps the physical pose into the virtual scene.

### Test 8 — Lens Changes

Changing from 24 mm to 85 mm produces the correct field-of-view change for the selected sensor.

### Test 9 — Drop Camera

Saving a setup on the iPhone creates a matching camera on the desktop.

### Test 10 — Reconnection

The phone can disconnect and reconnect without duplicating cameras or corrupting the scene.

### Test 11 — Scene Synchronization

Desktop and phone display consistent semantic states at the same timeline position.

### Test 12 — Table-Slam

The director pauses at Lackner's table impact, finds a camera angle and saves the setup.

The resulting camera shows the synchronized actor reactions during replay.

### Test 13 — Persistence

Saved cameras remain available after project save and browser reload.

### Test 14 — Network Failure

A dropped peer connection is handled without losing the already saved scene or cameras.

### Test 15 — Real Hardware

Verify the feature on a physical iPhone in Safari.

Desktop-only sensor mocks do not satisfy hardware acceptance.

---

## 17. Acceptance Criteria

The feature is complete when:

- [ ] The iPhone can open the viewfinder from the GitHub Pages deployment.
- [ ] The UI is optimized for landscape mobile use.
- [ ] The iPhone can connect to the desktop without a custom backend.
- [ ] Connection state and failures are visible.
- [ ] 3DoF orientation tracking works on the test iPhone.
- [ ] Manual position controls work.
- [ ] A printable marker can be generated.
- [ ] The real iPhone camera can detect the marker.
- [ ] Marker-based position and orientation estimates work.
- [ ] Calibration maps the measured pose to the virtual scene.
- [ ] Tracking loss is correctly reported.
- [ ] Lens presets use physically meaningful projection.
- [ ] The phone renders the active virtual scene.
- [ ] The phone and desktop share a consistent scene time.
- [ ] Camera setups can be saved from the iPhone.
- [ ] Saved cameras appear in the desktop Camera Studio.
- [ ] Camera setup metadata is persisted.
- [ ] Scene 90 can be observed through a newly placed camera.
- [ ] The table-slam sequence remains deterministic.
- [ ] No native iOS application is required.
- [ ] No custom backend is required.
- [ ] The feature works in the deployed application, not only in development.

If a feature is unavailable because of browser restrictions, it must be reported explicitly and must not be marked complete.

---

## 18. Explicitly Out of Scope

Do not build:

- Native Swift iOS application.
- Native ARKit integration.
- LiDAR scanning.
- Environment reconstruction.
- Full visual-inertial SLAM.
- Video recording and editing.
- Photorealistic camera effects.
- Automated AI cinematography.
- Complex dolly or crane rig simulation.
- Multi-operator collaboration.
- Cloud scene rendering.
- Production-grade motion tracking hardware integration.

The focus is accurate, usable browser-based viewfinder behavior and reliable camera placement.

---

## 19. Implementation Milestones

### Milestone 1 — Mobile Viewfinder

Build the mobile camera UI and local rendering.

Implement lens selection and manual camera positioning.

### Milestone 2 — 3DoF

Integrate device orientation and permission handling.

Verify on an actual iPhone.

### Milestone 3 — Peer Connection

Implement backend-free WebRTC pairing and data synchronization.

Verify that a camera setup can be transferred and saved.

### Milestone 4 — Marker Tracking

Add printable markers, camera-based detection and pose estimation.

### Milestone 5 — Calibration

Implement physical-to-virtual coordinate alignment and tracking diagnostics.

### Milestone 6 — Camera Studio Integration

Integrate drop-camera operations, stable camera IDs, lens metadata and scene persistence.

### Milestone 7 — Scene 90 Validation

Run the mandatory table-slam viewfinder demonstration.

### Milestone 8 — Polish and Deployment

Improve the mobile UX, test performance, fix connection handling, push to GitHub and verify the live deployment.

---

## 20. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. iPhone Viewfinder screenshots.
4. A working backend-free pairing demonstration.
5. Printable tracking marker.
6. Evidence of actual marker-based movement tracking on iPhone.
7. Example of dropping a camera from the phone.
8. Evidence that the camera appears on desktop.
9. Demonstration using Scene 90.
10. Actual supported lens and sensor settings.
11. Device/browser compatibility results.
12. Known tracking limitations.
13. Performance measurements.
14. Explicit incomplete-requirements list.

### Final Instruction to Devin

Implement this as an extension of the existing Agentic Previs project.

Do not build a disconnected mobile camera demo.

Do not build a native iPhone app.

Do not introduce a hidden backend.

Prioritize an actual connected iPhone, meaningful camera movement, real lens selection and reliable saved camera setups.

The required final demonstration is:

**A director connects an iPhone, finds a shot inside Scene 90, selects a lens, drops a camera and immediately uses that setup in the desktop Camera Studio to observe the table-slam sequence.**

The completed workflow must be demonstrated on real hardware, not only through simulated sensor data.
