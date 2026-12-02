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

## How it works

- Pose tracking: MediaPipe Pose Landmarker (33 BlazePose landmarks, world coordinates), running locally in the browser. The runtime (`@mediapipe/tasks-vision@1.2.2`, jsDelivr) and the ~9.4 MB model (Google storage) load on first use. GPU is tried first, then CPU; inference skips frames when it is slow.
- Webcam frames are never stored, uploaded or sent to an AI provider.
- Capture core ported from [panndabea/motion-recorder](https://github.com/panndabea/motion-recorder) (MIT): landmark smoothing (One Euro), neutral-pose calibration, retargeting by aiming each bone at the tracked landmarks, hold-then-release of lost bones and foot grounding. It was remapped from the Rigify names used there to this app's UE-style mannequin bones (`pelvis`, `spine_01…03`, `neck_01`, `Head`, `upperarm_l`, `lowerarm_l`, `hand_l`, `thigh_l`, `calf_l`, `foot_l`, …). Both mannequins (M/F) share the skeleton.
- The recorded motion stores local quaternions for 18 bones at the capture rate, the pelvis height, a per-sample tracking fraction, gaps, calibration and the rig signature (`aap-motion` format, version 1).
- Raw capture is never modified. Trim, smoothing and speed are edit parameters applied on top. Smoothing is velocity-aware so fast hits keep their sharpness.
- Root motion: in place (pelvis height only). The recorded performer's travel is not applied.

## Markers

Types: start, contact, secured, release, impact, hold, end, custom. Marker IDs come from the label (`phone_contact`) and are unique per motion. They survive trimming (rebased), speed changes, saving, export/import and assignment. On the timeline they become action-scoped events (`<action id>@<marker id>`), which rules and Director notes can trigger on. Prop ownership still changes only at the `secured` marker of a pick-up step. `lackner.table_slam.impact` is unchanged.

## Library and scene

- Motions live in IndexedDB (`aap-motion`) of this browser and are registered as clips `mocap:<id>` (category "mocap") at startup. Scene, takes, seeking, freezes, the four cameras and the iPhone viewfinder all play them like library clips.
- Export/Import: one `.motion.json` per motion. Import validates the file.
- A motion that is used by an action cannot be deleted.
- Scene Health check "Recorded motions" reports actions whose motion is missing in this browser and motions with tracking gaps.
- The Director gets recorded motions by name and markers, so "Rothier, use my recorded hesitant phone reach, and stop when Lackner hits the table" can resolve to that clip plus a freeze rule on the impact. The proposal still needs Apply.

## Tests and limits

- Automated tests use a deterministic synthetic performance (`data/mocap/synthetic-sequence.json`, source: Motion Source "Synthetic performance (demo)", or `?mocapSource=synthetic`).
- Quickstart browser tests cover figure selection, missing legs, loss during the
  final countdown, cancellation/retry, and a camera stream arriving after cancellation.
- **Not tested:** a real webcam and real MediaPipe inference. This environment has no camera; please test the webcam path manually.
- Projects reference motions by ID only. On another browser, import the motion files first; otherwise the action is dropped on load with a warning.
- No finger tracking, no foot locking beyond grounding, no authored root trajectory, no manual per-bone correction yet.
- Assigning a motion to a different (incompatible) skeleton is refused with the list of missing bones; all actors in this app currently share one skeleton.
