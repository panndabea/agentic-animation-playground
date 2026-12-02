---
status: verified
verified: 2026-12-02
---

# Motion Studio (v10.3)

Record your own body movement with a webcam, review it and reuse it as an ordinary animation clip.

Open it from **Bühne / Inszenierung → Ansicht → Motion Studio**.

## Quickstart

Select a figure in the inspector and click **Bewegung aufnehmen**, or select
the Actor inside Motion Studio and click **Quickstart starten**.

![Motion Quickstart: step-back countdown and full camera preview, using synthetic test tracking](/screenshots/motion-quickstart.png)

1. Allow camera access if prompted. The preparation countdown starts only once
   the camera and pose tracker are ready.
2. You have **8 seconds** to step back. Keep your head, hands and feet visible.
3. Quickstart waits for the full body, then automatically calibrates while you
   stand upright, face the camera and hold still for about **1.5 seconds**.
   Missing body regions or lost tracking reset this calibration attempt.
4. **Aufnahme in 3 … 2 … 1** gives you a final cue. Losing full-body tracking
   during this countdown returns to calibration; recording does not start blind.
5. Perform your movement. **Aufnahme beenden** stops early; recording ends after
   at most **30 seconds**, even when tracking is lost. The camera stops and the
   recording opens in Review. Saving and assigning remain explicit actions.

The large status stays visible while scrolling. **Abbrechen**, closing the
drawer, hiding the page, or changing project/Take cancels the running Quickstart
and releases the camera. Cancelling during an active recording retains usable
samples for review. A camera request that finishes after cancellation cannot
restart capture. The selected figure is locked for the duration of capture.

Quickstart requires the full body. Use the manual flow below for upper-body-only
capture. Neither startup, live following nor Review adds actions to the scene.

## Manual flow

1. Pick the **Actor** who should follow you live.
2. **Enable camera** (needs HTTPS or localhost). With several cameras a device picker appears. **Stop camera** releases the stream.
3. **Calibrate**: stand upright facing the camera and hold still for about 1.5 s. Without visible legs the calibration is upper-body only and the legs stay in their rest pose.
4. **● Record** (optional 3 s countdown, at most 30 s), **■ Stop**.
5. **Review**: trim start/end, smoothing (Off/Light/Medium/Strong), speed, "Show raw capture", "Preview on actor", markers.
6. **Save to Library**, then **Assign to <actor> at <playhead>** in the Motion Library.

Status chips show: Camera off, Calibration needed, Body detected, Tracking limited (with the body regions that are not visible), No body detected, Recording, Ready for review. No numeric confidence is shown.

## Record a walking path with a marker

Before enabling the webcam, turn on **Laufweg mit ArUco-Marker aufnehmen**.
Under **Marker vorbereiten**, download the HTML print sheet, open it in a browser
and print at **100% / actual size**. Measure the black square edge and enter it
(50–300 mm). Use dictionary `ARUCO_MIP_36h12`, marker **#0**; yellow crosses are
not recognized. Attach the print to a flat rigid card on the chest or near the hip.
Select the matching attachment in Motion Studio. Keep the camera fixed and level.

The marker and body tracker use the **same camera stream**, locally. Quickstart
waits for both a visible body and a recent usable marker measurement before
recording. Chest mode estimates the hip position by subtracting the tracked
chest-to-hip offset; this reduces translation caused by leaning. It is approximate,
particularly with loose clothing, turns, or inaccurate body depth estimates.
Hip mode uses the marker position directly. Hidden, too small or poorly resolved
markers are recorded as gaps, not extrapolated paths.

In Review, **Aufgenommener Laufweg** shows the measured path from above. Adjust
**Richtung**, **Maßstab**, and **Startversatz X/Z**. A is the selected actor's
current position plus the offset; a nonzero offset explicitly relocates the actor
at the action start. Preview on the actor before saving. Trim and speed edits
apply to both pose and path without modifying the raw measurements. To retain
the pose without the path, turn off **Laufweg übernehmen**.

Saving stores the asset locally. Assignment commits one recorded clip plus its
timed path as one ordinary `walk` action in the active Take. Positions, pauses,
markers, freezes and backwards seeking come from the compiled schedule. The
actor's facing stays aligned with the recorded body pose, rather than turning
automatically to face each path segment. Root edits made to an existing library
asset save as a new asset, preserving the original and its Take references.

Path assignment refuses tracking gaps within the selected trim range, positions
outside the stage and obstacle crossings. Trim away gaps or choose pose-only
assignment. It never silently routes around an obstacle. After assignment,
the path can be realigned by editing a library copy and assigning it again;
existing actions retain their approved path. Remove the earlier action/Blocking
plan before replacing it. The Blocking Board can display this scheduled path;
its waypoint editor remains for board-authored routes.

![Marker path review with scale and start-offset controls; canvas marker video and synthetic body inference](/screenshots/motion-marker-path.png)

**Limits:** the camera's horizontal field of view is estimated (default 63°,
adjustable), not a full lens calibration. Distances are approximate despite the
known marker size. Only a flat stage floor is supported, without stair, gallery,
foot-locking, collision avoidance or recovery of hidden leg motion. A chest marker
must remain visible when turning; camera movement is indistinguishable from body
translation in this mode. Real webcam accuracy still needs hardware verification.
Camera tilt is not independently calibrated: floor travel is projected into the
camera's horizontal/depth axes. Keep it level and align the result in Review.

## How it works

- Pose tracking: MediaPipe Pose Landmarker (33 BlazePose landmarks, world coordinates), running locally in the browser. The runtime (`@mediapipe/tasks-vision@1.2.2`, jsDelivr) and the ~9.4 MB model (Google storage) load on first use. GPU is tried first, then CPU; inference skips frames when it is slow.
- Webcam frames are never stored, uploaded or sent to an AI provider.
- Capture core ported from [panndabea/motion-recorder](https://github.com/panndabea/motion-recorder) (MIT): landmark smoothing (One Euro), neutral-pose calibration, retargeting by aiming each bone at the tracked landmarks, hold-then-release of lost bones and foot grounding. It was remapped from the Rigify names used there to this app's UE-style mannequin bones (`pelvis`, `spine_01…03`, `neck_01`, `Head`, `upperarm_l`, `lowerarm_l`, `hand_l`, `thigh_l`, `calf_l`, `foot_l`, …). Both mannequins (M/F) share the skeleton.
- The recorded motion stores local quaternions for 18 bones at the capture rate, the pelvis height, a per-sample tracking fraction, gaps, calibration and the rig signature (`aap-motion` format, version 2; version 1 import remains supported). Marker recordings additionally store timed floor offsets and tracking gaps. Older app versions cannot import v2 motion assets.
- Raw capture is never modified. Trim, smoothing and speed are edit parameters applied on top. Smoothing is velocity-aware so fast hits keep their sharpness.
- Without a marker, capture stays in place (pelvis height correction only). With marker path capture enabled, horizontal travel is recorded separately and applied only after review and assignment.

## Markers

Types: start, contact, secured, release, impact, hold, end, custom. Marker IDs come from the label (`phone_contact`) and are unique per motion. They survive trimming (rebased), speed changes, saving, export/import and assignment. On the timeline they become action-scoped events (`<action id>@<marker id>`), which rules and Director notes can trigger on. Prop ownership still changes only at the `secured` marker of a pick-up step. `lackner.table_slam.impact` is unchanged.

## Library and scene

- Motions live in IndexedDB (`aap-motion`) of this browser and are registered as clips `mocap:<id>` (category "mocap") at startup. Scene, takes, seeking, freezes, the four cameras and the iPhone viewfinder all play them like library clips.
- Export/Import: one `.motion.json` per motion. Import validates the file. An ID already in the library is imported as a new asset, preserving existing clip references.
- A motion that is used by an action cannot be deleted.
- Scene Health check "Recorded motions" reports actions whose motion is missing in this browser and motions with tracking gaps.
- The Director gets recorded motions by name and markers, so "Rothier, use my recorded hesitant phone reach, and stop when Lackner hits the table" can resolve to that clip plus a freeze rule on the impact. The proposal still needs Apply.

## Tests and limits

- Automated tests use a deterministic synthetic performance (`data/mocap/synthetic-sequence.json`, source: Motion Source "Synthetic performance (demo)", or `?mocapSource=synthetic`).
- Quickstart browser tests cover figure selection, missing legs, loss during the
  final countdown, cancellation/retry, and a camera stream arriving after cancellation.
- Marker-path browser tests use canvas video with the real ArUco decoder/worker
  and synthetic body inference. They cover measured travel, path alignment,
  gaps, pose-only assignment, Take isolation, undo, export/import and reload.
- **Not tested:** a real webcam and real MediaPipe inference. This environment has no camera; please test the webcam path manually.
- Projects reference motions by ID only. On another browser, import the motion files first; otherwise the action is dropped on load with a warning.
- No finger tracking, no foot locking beyond grounding, no authored root trajectory, no manual per-bone correction yet.
- Assigning a motion to a different (incompatible) skeleton is refused with the list of missing bones; all actors in this app currently share one skeleton.
