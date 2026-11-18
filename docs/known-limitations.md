---
status: limitation
verified: 2026-11-18
---

# Known limitations and untested areas

What the app does not do, and what has not been verified. A desktop simulation never counts as a hardware test.

## Not tested on real hardware or services

| Area | What was tested instead | Status |
|---|---|---|
| iPhone viewfinder on a real iPhone | Two Chromium pages over WebRTC; fake camera video for marker tracking | Manual test by the user only |
| Motion Studio with a real webcam and real MediaPipe inference | A fixed synthetic pose sequence (`data/mocap/synthetic-sequence.json`) | Not tested |
| OpenAI and OpenRouter (chat) | Simulated responses; shown as "not live-verified" in the app | Not tested live |
| OpenAI Speech (Generated Voice) | Simulated responses | Not tested live |
| Nebius (chat) | Real request in an opt-in test (`NEBIUS_API_KEY`) | Tested |
| Local Piper voices | One Scene 90 line generated in Chromium | Tested |
| Safari / iOS for Actor Voices | — | Not tested |
| Excel / Numbers opening the CSV export | CSV structure in unit tests | Not tested |

## Features with documented gaps

- **Scene Health:** occlusion by furniture or people is not checked (always *unverified*); camera coverage and actor distances are geometric approximations marked "≈".
- **Actor Voices:** word timings for Generated Voice are estimated, not aligned with Whisper. Director instructions do not change voice tempo or pitch automatically. The iPhone plays no audio.
- **Motion Studio:** root motion stays in place; no finger tracking; no manual per-bone correction. Projects reference motions by ID; another browser needs the motion imported first.
- **Shot Planning:** fixed cameras only (no camera moves). Shots cannot yet be created by Director instruction. Storyboard frames live in this browser; take them along with the ZIP package.
- **Takes:** the iPhone receives the active take but does not display its label.
- **Cameras:** at most four cameras render at once.
- **AI:** all AI features are optional. Without a provider the app still plays, seeks and exports.

## Documentation gaps

- Screenshots in feature pages were taken when each feature shipped; they may lag small UI changes.
- No one unfamiliar with the project has followed these docs yet (PRD v10.4 milestone 10).
- Schema references are written by hand from `js/core/validate.js`, not generated.
