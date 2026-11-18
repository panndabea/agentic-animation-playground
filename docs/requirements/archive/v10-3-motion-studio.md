---
status: archived
title: "PRD Addendum v10.3 — Motion Studio: Live Performance Capture, Motion Recorder & Personal Motion Library"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v10.3 — Motion Studio: Live Performance Capture, Motion Recorder & Personal Motion Library

**Project:** Agentic Previs  
**Feature:** Motion Studio — Perform, Record, Refine & Reuse  
**Type:** Incremental Feature Extension  
**Priority:** P1 — Actor Performance Workflow  
**Status:** Extend the existing application  
**Technology:** HTML, CSS, JavaScript, Three.js, browser camera APIs, MediaPipe or equivalent local pose tracking  
**Deployment:** Existing GitHub Pages application  
**Backend:** No additional backend  
**Reference Scenario:** KREUZZUG — Scene 90

---

## 1. Executive Summary

Extend Agentic Previs with a browser-based Motion Studio that allows directors and performers to record their own body movements using a webcam.

Motion Studio must display the performer's camera image alongside a real-time 3D actor whose skeleton follows the detected body pose.

The user can:

1. Select an existing virtual actor.
2. Open Motion Studio.
3. Enable their webcam.
4. Calibrate tracking.
5. Perform a movement while watching the 3D actor respond.
6. Record the movement.
7. Preview and refine the recording.
8. Save it as a reusable motion asset.
9. Assign it to any compatible virtual actor.
10. Integrate it into Blocking, Director Notes, Smart Props, Takes and Timeline.

The feature provides an alternative to text-driven motion generation.

**If the requested animation cannot be generated convincingly, the director should be able to demonstrate the desired movement instead.**

The result must be an editable, reusable animation clip — not merely a video recording.

---

## 2. Product Principles

### 2.1 Motion by Demonstration

A director should be able to communicate movement physically.

Examples:

- Reach hesitantly for a phone.
- React with surprise.
- Turn toward another actor.
- Raise an arm to interrupt someone.
- Slam a hand downward.
- Lean forward while listening.
- Perform a characteristic gesture.

### 2.2 Immediate Visual Feedback

The user must see the tracked body and 3D actor simultaneously.

The preview should make it clear whether the movement is being captured correctly.

### 2.3 Record Once, Reuse Often

Each approved recording can become a reusable motion asset.

### 2.4 Capture Quality Is Explicit

A webcam recording may contain uncertainty, missing joints, jitter and incorrect depth estimates.

Do not silently present low-confidence tracking as production-ready animation.

### 2.5 Existing Scene Architecture Remains Authoritative

Reuse:

- Existing actor rigs.
- Existing animation system.
- Existing Blocking Editor.
- Existing Motion Library.
- Existing semantic markers.
- Existing Smart Prop system.
- Existing Take overlays.
- Existing deterministic timeline.
- Existing Director Notes.
- Existing Camera Studio.

Do not build a separate playback simulation.

### 2.6 Privacy by Default

Process webcam frames locally.

Save skeletal motion data by default, not raw camera video.

Any optional webcam-video recording must require a separate explicit opt-in.

---

## 3. Motion Studio Workspace

Add a **Motion Studio** entry to the application.

It should be accessible from:

- The Actor Inspector.
- The Motion Library.
- The Animation selection interface.
- The Director workspace.

### 3.1 Layout

Use a two-panel layout.

**Left: Live Camera**

- Webcam image.
- Body-tracking overlay.
- Tracking quality indicator.
- Camera status.

**Right: Live 3D Actor**

- Selected character.
- Real-time retargeted pose.
- Neutral reference grid.
- Optional skeletal overlay.

**Bottom: Recorder**

- Calibrate.
- Record.
- Stop.
- Countdown.
- Recording duration.

**Secondary Panel**

- Tracking settings.
- Skeleton mapping.
- Capture options.
- Diagnostics.

The interface should remain visually simple.

### 3.2 First-Time Experience

On opening Motion Studio:

1. Show a short explanation.
2. Ask permission to use the camera.
3. Let the user select a camera device if multiple are available.
4. Start pose detection.
5. Guide the user through calibration.
6. Display the live 3D preview.

Do not start recording automatically.

### 3.3 Minimal Primary Controls

The main workflow should expose only:

- Calibrate.
- Record / Stop.
- Review.
- Save to Library.

Advanced controls belong in secondary panels.

### 3.4 Status Indicators

Display:

- Camera ready.
- Body detected.
- Tracking limited.
- Calibration needed.
- Recording.
- Processing.
- Ready for review.

Avoid fabricated numerical confidence values.

---

## 4. Camera Input

### 4.1 Browser Camera

Use `navigator.mediaDevices.getUserMedia()`.

Request video access explicitly.

A microphone is not required for basic motion capture.

### 4.2 Camera Permissions

Handle:

- Permission granted.
- Permission denied.
- Camera unavailable.
- Camera already in use.
- Device disconnected.
- Browser interruption.

The application must remain usable if Motion Studio cannot access a camera.

### 4.3 HTTPS

Motion Studio must function under the existing HTTPS GitHub Pages deployment.

### 4.4 Device Selection

Support camera selection where the browser exposes multiple devices.

### 4.5 Image Mirroring

The live webcam preview may be mirrored for performer comfort.

The retargeted skeleton must use a documented, consistent coordinate convention.

Mirroring must not accidentally swap the actor's left and right arms.

---

## 5. Body Pose Tracking

### 5.1 Tracking Technology

Evaluate MediaPipe Pose Landmarker as the primary browser-based solution.

Use available local inference technologies such as WebAssembly and GPU acceleration where supported.

### 5.2 Tracked Body Areas

Initial required coverage:

- Head orientation approximation.
- Neck and shoulders.
- Upper arms.
- Elbows.
- Wrists.
- Torso.
- Pelvis.
- Hips.
- Knees.
- Ankles.

Finger articulation is not required for the first implementation.

### 5.3 Tracking Output

Produce timestamped pose samples with:

- Joint/landmark identities.
- Estimated positions.
- Visibility or presence information.
- Tracking timestamp.
- Quality metadata where available.

### 5.4 Quality Detection

Detect situations such as:

- Missing body.
- Partially visible body.
- Occluded arm.
- Low-confidence joints.
- Sudden pose discontinuity.
- Unstable tracking.

Show concise guidance.

Example:

"Move back so your full upper body is visible."

### 5.5 Local Processing

Webcam frames must not be sent to an LLM or remote computer-vision service as part of normal motion capture.

Do not transmit raw video to the existing Nebius, OpenAI or OpenRouter integrations.

---

## 6. Calibration

### 6.1 Initial Pose

Provide a guided neutral calibration pose.

A relaxed A-pose or equivalent calibration stance is acceptable.

### 6.2 Calibration Purpose

Determine:

- Relative body proportions.
- Shoulder and hip orientation.
- Initial limb directions.
- Neutral pose offsets.
- Left/right joint mapping.
- Mapping to the selected actor rig.

### 6.3 Actor Rig Selection

Allow selecting any compatible existing actor.

Use the existing standardized actor skeleton where available.

### 6.4 Recalibration

Provide a visible Recalibrate button.

Allow recalibration without deleting recorded clips.

### 6.5 Tracking Origin

Use a consistent root position and orientation convention.

Do not treat approximate webcam landmark depth as verified world-space translation.

### 6.6 Calibration Errors

If calibration is incomplete or unreliable, warn the user before recording.

---

## 7. Live Skeleton Retargeting

### 7.1 Objective

Map detected human pose data to the selected virtual actor's skeleton.

### 7.2 Retargeting

Implement a mapping between pose landmarks and the target rig's bones.

Examples:

- Shoulder to upper arm.
- Elbow to forearm.
- Hip to upper leg.
- Knee to lower leg.
- Torso orientation to spine.

### 7.3 Bone Rotation

Derive meaningful bone rotations from body landmarks.

Do not directly copy raw landmark coordinates as bone positions.

Use quaternion-based transforms where appropriate.

### 7.4 Coordinate Systems

Explicitly handle:

- Camera coordinates.
- Landmark coordinates.
- Tracking coordinates.
- Canonical skeleton coordinates.
- Actor-local coordinates.

### 7.5 Rig Constraints

Respect practical anatomical limits.

Avoid excessive joint twisting.

### 7.6 Confidence Handling

When a joint becomes temporarily unreliable:

- Preserve the last plausible pose where appropriate.
- Interpolate cautiously.
- Mark the uncertainty.
- Avoid sudden snapping.

### 7.7 Live Preview

The 3D actor should visibly follow the performer with acceptable latency.

The preview must use the actual rig and retargeting system used for recording.

Do not implement a convincing preview that produces unusable animation data.

---

## 8. Recorder

### 8.1 Recording Workflow

Provide a large Record button.

On press:

1. Verify camera and tracking readiness.
2. Start a configurable countdown.
3. Begin capturing timestamped pose data.
4. Show elapsed recording time.
5. Allow Stop.
6. Present the recorded motion for review.

### 8.2 Countdown

Default to a three-second countdown.

Allow enabling or disabling it in settings.

### 8.3 Recording Data

Record:

- Timestamp.
- Canonical root orientation.
- Canonical skeletal joint rotations.
- Supported root translation.
- Tracking quality metadata.
- Calibration version.
- Source tracking provider.

### 8.4 Raw and Processed Data

Preserve both:

- Raw skeletal capture data.
- Processed animation data.

This allows future improvements to smoothing and retargeting without discarding the original recording.

Raw webcam video is not included by default.

### 8.5 Recording Limits

Provide a reasonable default maximum clip duration.

Allow the director to stop earlier.

For the initial implementation, optimize for short acting movements rather than long continuous performances.

### 8.6 Incomplete Recording

If tracking is lost:

- Report the affected interval.
- Mark the recording as needing review.
- Do not silently invent a complete performance.

---

## 9. Motion Review Editor

After recording, open a simple editing view.

### 9.1 Required Controls

Support:

- Play.
- Pause.
- Scrub.
- Trim start.
- Trim end.
- Loop preview.
- Playback speed.
- Compare raw and cleaned movement.
- Save.
- Record again.

### 9.2 Smoothing

Provide adjustable smoothing.

Suggested presets:

- Off.
- Light.
- Medium.
- Strong.

The user should see the effect before saving.

### 9.3 Jitter Reduction

Reduce tracking noise without removing intentional fast gestures.

Do not smooth a sharp table-slam into an unnaturally slow gesture.

### 9.4 Foot Lock

Provide a basic foot-lock or foot-contact correction option where the capture supports it.

The goal is to reduce visible foot sliding during standing and stationary gestures.

Do not claim fully physically accurate foot contact.

### 9.5 Root Motion

Distinguish:

- In-place motion.
- Motion with an authored root trajectory.

Because monocular webcam tracking does not reliably recover unrestricted room-scale displacement, default to in-place capture.

Allow the director to combine the clip with an existing Blocking path.

### 9.6 Manual Correction

Provide a focused joint correction tool for problematic key poses.

Initial scope:

- Arm positioning.
- Hand direction.
- Torso orientation.
- Head orientation.

A full professional animation graph editor is not required.

### 9.7 Non-Destructive Editing

Preserve the original recording.

Cleaning and editing operations must produce a processed version without destroying the raw capture.

---

## 10. Semantic Motion Markers

This is a critical integration requirement.

### 10.1 Marker Types

Support adding:

- Start.
- Contact.
- Secured.
- Release.
- Impact.
- Hold.
- End.
- Custom semantic marker.

### 10.2 Contact Markers

The director should be able to mark the exact frame where a hand reaches an object.

Example:

Rothier reaches toward a telephone.

The director identifies the intended phone-contact moment.

### 10.3 Marker Editing

Allow:

- Creating a marker.
- Moving a marker.
- Renaming a marker.
- Deleting a marker.
- Assigning semantic meaning.

### 10.4 Timeline Integration

Semantic markers must survive:

- Motion trimming.
- Motion retiming.
- Motion Library saving.
- Applying clips to actors.
- Take variations.

### 10.5 Event Identity

Markers must have stable internal IDs.

When a clip is instantiated in the timeline, its marker instances must have unique action-scoped identities.

### 10.6 Smart Props

A prop ownership transition must not happen merely because the visual animation resembles a pickup.

Ownership changes only at the approved corresponding semantic event.

### 10.7 Impact Timing

The existing table-slam reaction logic must continue using its authoritative contact/impact marker.

Do not substitute a generic clip-completion event.

---

## 11. Personal Motion Library

### 11.1 Objective

Create a growing reusable library of performances recorded by users.

### 11.2 Library Integration

Extend the existing Motion Library rather than creating a separate competing library.

Support source categories:

- Built-in.
- Imported.
- Recorded.
- Generated.

### 11.3 Motion Card

Each saved motion should have:

- Name.
- Preview.
- Duration.
- Category.
- Compatible skeleton.
- Quality status.
- Source.
- Semantic markers.
- Optional notes.

### 11.4 Categories

Support:

- Gesture.
- Reaction.
- Interaction.
- Idle.
- Locomotion.
- Body Language.
- Custom.

### 11.5 Acting Descriptors

Support tags such as:

- Hesitant.
- Nervous.
- Confident.
- Angry.
- Calm.
- Surprised.
- Restrained.

These are searchable metadata, not automatic guarantees about emotional performance.

### 11.6 Library Search

Allow searching by:

- Name.
- Category.
- Tags.
- Duration.
- Actor/rig compatibility.
- Source.

### 11.7 Preview

Users must be able to preview a motion on a compatible 3D actor.

### 11.8 Quality Status

Support:

- Raw.
- Cleaned.
- Approved.

An Approved state is a director/user decision.

### 11.9 Versioning

When a saved motion is improved, create a new version or revision.

Do not silently overwrite an existing clip already used in multiple Takes.

### 11.10 Library Growth

The personal library must persist independently of any single scene.

A motion recorded for Rothier should be reusable in another project when the target rig is compatible.

---

## 12. Canonical Motion Format

### 12.1 Requirement

Store reusable motions in a standardized rig-independent or canonical skeleton representation.

### 12.2 Data

Include:

- Motion ID.
- Revision.
- Duration.
- Sample rate.
- Canonical skeleton ID.
- Joint rotation tracks.
- Root motion metadata.
- Semantic markers.
- Quality metadata.
- Processing metadata.
- Source tracking metadata.

### 12.3 Runtime Compatibility

Convert the canonical motion into Three.js-compatible animation tracks.

### 12.4 Retargeting

The target character's rig mapping must determine how canonical joint rotations are applied.

### 12.5 Missing Bones

If a target actor lacks required joints:

- Report the limitation.
- Apply a validated reduced mapping where possible.
- Do not silently mark the result fully compatible.

### 12.6 Version Compatibility

Preserve canonical skeleton and format versions.

If the skeleton specification changes, support a documented migration or flag older clips for review.

---

## 13. Motion Application in Stage

### 13.1 Assign Motion

From the Motion Library, the director can:

1. Select a motion.
2. Select an actor.
3. Choose a timeline position.
4. Preview the application.
5. Confirm.

### 13.2 Blocking Integration

A recorded in-place walk or gesture may be combined with a separate authored movement path.

The Blocking system remains authoritative for actor world-space translation unless the clip explicitly contains a supported root-motion trajectory.

### 13.3 Animation Blending

Support transitions into and out of recorded motions.

### 13.4 Action Layering

Allow compatible motions to coexist where the rig supports it.

Example:

- Walking along a Blocking path.
- Performing an upper-body gesture.

Do not combine incompatible full-body actions without validation.

### 13.5 Timing

Allow:

- Start at time.
- Start at event.
- End at event.
- Change playback speed.
- Hold final pose.
- Interrupt at marker.

### 13.6 Deterministic Replay

A recorded motion must produce the same evaluated skeletal pose at the same clip-local time.

Do not depend on live webcam input after recording.

### 13.7 Seeking

Direct seeking into the middle of a recorded motion must produce the correct skeletal pose without replaying from the beginning.

---

## 14. Director Notes Integration

Natural-language instructions must be able to select recorded motions.

Examples:

"Rothier, use the recorded Hesitant Phone Reach animation."

"Make the motion 20 percent slower."

"Start this gesture when Lackner begins his next line."

"Freeze the motion when Lackner's hand hits the table."

### 14.1 Structured Operations

The LLM must propose operations referencing existing Motion Library IDs.

### 14.2 Search Resolution

If several clips match the instruction, show a selection.

Do not silently select an arbitrary motion.

### 14.3 Confirmation

Require director confirmation before applying a motion.

### 14.4 Text-to-Motion Fallback

When a requested generated motion is unavailable or unsatisfactory, provide:

- Choose from Motion Library.
- Record My Performance.
- Retry generation.

### 14.5 No Live LLM Control

The LLM must not control the recorded pose frame by frame.

Use approved structured actions and deterministic animation data.

---

## 15. Takes Integration

### 15.1 Take-Specific Motion

Different Takes may reference different recorded performances.

Example:

Take A uses the existing phone-reaching animation.

Take B uses a newly recorded hesitant reach.

### 15.2 Non-Destructive Editing

Applying a recorded motion in Take B must not change Take A.

### 15.3 Shared Assets

A Motion Library asset may be shared by multiple Takes.

### 15.4 Motion Versions

A Take must reference a specific motion asset revision.

Updating the library entry must not silently alter approved Takes.

### 15.5 Comparison

Use the existing Take comparison to inspect performance differences.

---

## 16. Motion Capture and Smart Props

### 16.1 Interaction Motion

Recorded motions may depict:

- Reaching.
- Picking up.
- Holding.
- Pointing.
- Putting down.
- Table contact.

### 16.2 Visual Motion vs. Semantic State

A recorded hand reaching a telephone does not automatically imply phone ownership.

The semantic action and its markers remain authoritative.

### 16.3 Grip Alignment

Allow the user to calibrate the hand/prop grip position after applying a recorded motion.

### 16.4 Contact Calibration

When applying a recorded motion to a different actor or object position:

- Validate reachability.
- Check contact alignment.
- Warn if the hand misses the target.
- Allow correction.

### 16.5 No Silent Object Teleportation

Do not move a prop to an actor's hand merely because a pickup marker exists.

Validate the relevant interaction geometry.

---

## 17. Camera Studio Integration

### 17.1 Shared Scene

The recorded animation must play through the existing canonical scene model.

### 17.2 Multicamera Consistency

All four desktop cameras must show the same evaluated actor pose at a given scene time.

### 17.3 iPhone Viewfinder

The iPhone Viewfinder must show recorded motions during scene playback using the same timeline state.

Live webcam motion streaming to the iPhone is not required for the initial version.

### 17.4 Motion Preview

The Motion Studio preview may use its own dedicated preview scene for editing, but approved motion playback must integrate into the main scene rather than become a second authoritative simulation.

---

## 18. Storage

### 18.1 Browser Storage

Store personal Motion Library assets in IndexedDB or another suitable browser storage mechanism.

### 18.2 Asset References

Use stable asset IDs and revisions.

### 18.3 Project Persistence

Save references to recorded motion assets as part of the scene/project state.

### 18.4 Portable Export

Offer a Motion Library export format.

Required:

- JSON motion data and metadata.

Preferred:

- GLB/glTF animation export where supported and validated.

### 18.5 Import

Allow importing compatible motion assets.

Validate:

- File structure.
- Skeleton version.
- Duration.
- Joint tracks.
- Semantic markers.

### 18.6 Missing Asset

When a project references a missing personal motion:

- Report the missing asset.
- Preserve its reference.
- Allow relinking or importing the asset.

### 18.7 Project Package

For portable project packages, allow including referenced personal Motion Library assets.

Do not assume that browser-local storage automatically transfers between devices.

---

## 19. Privacy and Security

### 19.1 Webcam Data

Webcam footage must remain local by default.

### 19.2 No Default Video Storage

Record skeletal data only unless the user explicitly opts into recording webcam video.

### 19.3 Camera Indicator

Clearly show when the webcam is active.

### 19.4 Stop Camera

Provide an explicit Stop Camera action.

Stop media tracks when leaving Motion Studio unless the user has expressly chosen an ongoing capture workflow.

### 19.5 No AI Upload

Do not upload webcam frames to LLM or external API providers.

### 19.6 Consent

If optional source-video recording is later added, request explicit consent and explain storage behavior.

### 19.7 Security

Validate imported motion files and metadata.

Do not execute imported scripts or arbitrary code.

---

## 20. Performance

### 20.1 Target

Provide a responsive live-preview experience on a modern desktop with a webcam.

### 20.2 Frame Rates

Target smooth preview rendering and a stable motion capture sample rate.

Do not assume that webcam FPS, inference FPS and render FPS are identical.

Store timestamps from the actual capture process.

### 20.3 Inference

Use workers or non-blocking inference techniques where supported.

Avoid running heavy inference synchronously on every render frame if it causes UI stalls.

### 20.4 Adaptive Quality

Support reducing:

- Camera resolution.
- Tracking frequency.
- Preview rendering quality.

### 20.5 Recording Integrity

Dropped tracking frames must not silently produce invalid timestamps.

Allow interpolation over short gaps where reasonable, but preserve diagnostic information.

### 20.6 Memory

Avoid keeping unlimited full-resolution camera frames in memory.

Only skeletal data is required by default.

---

## 21. Scene Health Integration

Extend Scene Health with motion recording validation.

Checks should include:

- Missing Motion Library asset.
- Incompatible skeleton.
- Invalid bone mapping.
- Excessive tracking gaps.
- Missing semantic contact marker.
- Invalid clip duration.
- Invalid root-motion configuration.
- Significant foot sliding.
- Hand/prop contact mismatch.
- Outdated motion asset revision.
- Unsupported action layering.

### 21.1 Finding Details

Each finding must identify:

- Motion asset.
- Actor.
- Timeline action.
- Relevant time.
- Evidence.
- Available corrective action.

### 21.2 Quality Label

Do not automatically mark a motion production-ready solely because it was successfully recorded.

---

## 22. Scene 90 — Mandatory Acceptance Tests

### Test A — Live Motion Mirror

Select Rothier.

Open Motion Studio.

Enable the webcam.

Expected:

- The user's body is detected.
- The 3D Rothier rig follows recognizable upper-body movements.
- Tracking quality is visible.

### Test B — Hesitant Phone Reach

The performer demonstrates a hesitant reaching movement.

Expected:

- Motion is captured.
- Arm movement is visible.
- Recording duration is correct.
- Clip can be reviewed.

### Test C — Review and Clean

Apply trimming and light smoothing.

Expected:

- The processed motion visibly differs where appropriate.
- The raw capture remains available.
- Edited clip can be replayed.

### Test D — Save to Library

Save the clip as:

"Hesitant Phone Reach"

Expected:

- The motion appears in the personal library.
- Metadata is correct.
- The clip survives page refresh.

### Test E — Apply to Rothier

Assign the recorded motion to Rothier in Scene 90.

Expected:

- Rothier performs the recorded gesture.
- The motion respects the selected timeline position.
- The clip can be scrubbed deterministically.

### Test F — Smart Prop Contact

Assign the telephone as the interaction target.

Expected:

- The relevant semantic contact marker can be edited.
- Hand-to-phone alignment can be inspected.
- The phone remains on the table before a valid pickup event.

### Test G — Table-Slam Freeze

Configure the recorded phone-reaching motion to freeze when Lackner's hand hits the conference table.

Expected:

- Rothier freezes at the current skeletal pose.
- The freeze occurs at the actual table-impact marker.
- Prop ownership remains correct.
- The result survives direct seeking and backward scrubbing.

### Test H — Retiming

Move Lackner's table impact two seconds later.

Expected:

- Rothier's freeze moves with the impact event.
- The motion plays for the additional time according to the authored schedule.
- No stale absolute reaction timing remains.

### Test I — Different Actor

Apply the motion to another compatible actor.

Expected:

- Retargeting produces a recognizable version of the gesture.
- Incompatible skeletons are reported.
- The original Motion Library asset remains unchanged.

### Test J — Different Take

Create Take B.

Assign the recorded motion to Rothier only in Take B.

Expected:

- Take A remains unchanged.
- Take B uses the new clip.
- Both can be compared through existing Take comparison.

### Test K — Director Note

Issue:

"Rothier, use my recorded hesitant phone reach, and stop when Lackner hits the table."

Expected:

- Existing motion is resolved.
- Structured proposal is shown.
- Director confirms.
- Action becomes persistent.

### Test L — Four Cameras

Play the recorded motion in Camera Studio.

Expected:

- All camera views display consistent poses.
- Contact and freeze timing match.
- No independent camera-specific animation state appears.

### Test M — Export/Import

Export the motion, remove its local asset entry and import it again.

Expected:

- The clip can be restored.
- Metadata and semantic markers are preserved.
- It can be replayed.

### Test N — Tracking Loss

Temporarily move out of webcam view during recording.

Expected:

- The tracking gap is detected.
- The recording is flagged for review.
- The application does not claim perfect motion capture.

---

## 23. Acceptance Criteria

- [ ] Motion Studio workspace exists.
- [ ] Existing actors can be selected for live capture.
- [ ] Webcam permission handling works.
- [ ] Live pose tracking works on real hardware.
- [ ] Tracked movement is mapped to the 3D actor.
- [ ] Calibration works.
- [ ] Left/right limb mapping is correct.
- [ ] User can start and stop recording.
- [ ] Countdown works.
- [ ] Skeletal animation data is recorded.
- [ ] Raw capture is preserved.
- [ ] Recorded motion can be replayed.
- [ ] Trimming works.
- [ ] Smoothing works.
- [ ] Motion can be saved to the library.
- [ ] Motion Library entries have searchable metadata.
- [ ] Motion assets persist across refresh.
- [ ] Recorded motions use a canonical skeleton format.
- [ ] Compatible actors can reuse the same motion.
- [ ] Incompatible rigs are reported.
- [ ] Semantic markers can be added to recorded motions.
- [ ] Smart Prop interactions can use recorded motions.
- [ ] Recorded motions are seekable.
- [ ] Recorded motions replay deterministically.
- [ ] Director Notes can reference recorded motions.
- [ ] Take-specific motion assignments work.
- [ ] Four-camera consistency remains intact.
- [ ] iPhone Viewfinder playback remains intact.
- [ ] Missing or poor-quality motion is identified.
- [ ] Motion data can be exported and imported.
- [ ] Webcam video is not stored by default.
- [ ] No new backend is required.
- [ ] GitHub Pages deployment remains functional.

---

## 24. Implementation Milestones

### Milestone 1 — Capture Infrastructure

Webcam access, pose detection, tracking diagnostics and calibration.

### Milestone 2 — Live Actor Retargeting

Map tracked pose data onto the existing standard character rig.

### Milestone 3 — Motion Recorder

Record timestamped skeletal data and support local replay.

### Milestone 4 — Review Editor

Implement trimming, smoothing, playback speed and basic correction tools.

### Milestone 5 — Canonical Motion Format

Convert recorded data to reusable animation assets with stable skeleton mapping.

### Milestone 6 — Personal Motion Library

Add storage, search, tagging, versions, preview and export/import.

### Milestone 7 — Semantic Markers

Support contact, impact, hold and release markers within recorded motion.

### Milestone 8 — Blocking and Smart Props

Allow recorded motions to be assigned to existing actor actions and object interactions.

### Milestone 9 — Director Notes and Takes

Enable natural-language selection and Take-specific assignments.

### Milestone 10 — Scene Health

Add capture quality, skeletal compatibility and contact validation.

### Milestone 11 — Scene 90 Validation

Perform the mandatory hesitant-phone-reach and table-slam freeze demonstration.

### Milestone 12 — Deployment

Run regression tests, commit and push changes, verify GitHub Pages.

---

## 25. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. Working Motion Studio.
4. Real webcam tracking demonstration.
5. Live mapped 3D actor demonstration.
6. Motion recording and replay.
7. Trim and smoothing demonstration.
8. Personal Motion Library.
9. Motion export/import demonstration.
10. Retargeting demonstration on two compatible actors.
11. Semantic marker editing.
12. Scene 90 phone-reaching performance.
13. Table-slam freeze regression result.
14. Deterministic scrubbing evidence.
15. Take-specific motion demonstration.
16. Privacy and permission handling results.
17. Known tracking limitations.
18. Explicit incomplete-requirements list.

Do not mark the feature complete based on a skeletal overlay alone.

The recorded movement must become an actual reusable Three.js animation and work in the existing scene.

---

## 26. Definition of Done

The director opens Scene 90 and selects Rothier.

They choose "Record My Performance."

Motion Studio opens.

The webcam detects their body, and Rothier follows their movement live.

The director rehearses a hesitant reach toward a phone.

They record the movement, trim the clip and apply light smoothing.

They save it to the Motion Library.

They assign it to Rothier in Take B.

They add the relevant phone interaction marker and connect the motion's interruption to Lackner's table impact.

During rehearsal:

- Rothier begins reaching.
- Lackner hits the table.
- Rothier freezes at the correct pose.
- The phone remains in the correct state.
- Every camera shows the same result.
- Backward scrubbing reconstructs the earlier movement.
- Take A remains unchanged.

The recorded clip is reusable on another compatible actor.

### Final Instruction to Devin

Extend Agentic Previs incrementally.

Preserve the existing screenplay workflow, Director Notes, AI provider settings, actor rigs, animation libraries, Blocking Editor, Smart Props, canonical timeline, Takes, Scene Health, Camera Studio, iPhone Viewfinder and Actor Voices system.

Do not introduce a new backend.

Do not send webcam video to an AI provider.

Do not treat pose landmarks as perfect motion capture.

Do not create a separate authoritative animation timeline.

Prioritize a convincing, reliable workflow from real physical performance to reusable, deterministic skeletal animation.

**If the director cannot get the movement they want through text, they should be able to show the actor what to do.**

**Perform it. Record it. Refine it. Reuse it.**
