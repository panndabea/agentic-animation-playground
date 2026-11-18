---
status: verified
verified: 2026-11-18
---

# Troubleshooting

Each entry: symptoms → likely causes → diagnose → workaround → modules → tests.

## 3D assets do not load
Grey stage or missing actors. Causes: wrong base path, blocked CDN, stale cache. Diagnose: DevTools Network for 404 on `assets/*.glb`. Workaround: hard reload; serve from the repo root (`npm run serve`). Modules: `js/engine/library.js`. Tests: `tests/e2e/gallery.spec.js`.

## Missing actor rig / failed retargeting
"Incompatible rig: missing bones …" in Motion Studio, or motions not listed. Cause: motion recorded for another skeleton. Diagnose: the import message lists the bones. Workaround: record again on this rig. Modules: `js/mocap/rig.js`, `js/mocap/motion.js`. Tests: `tests/unit/mocap.test.js`.

## Invalid prop attachment
A prop floats or stays on the table after a grab. Cause: the action has no `secured` marker, or the prop lacks the capability. Diagnose: Scene Health lists "pickup without contact/secured". Workaround: add the marker or use a capable prop. Modules: `js/core/props.js`, `js/core/evaluate.js`. Tests: `tests/unit/props.test.js`, `tests/unit/checks.test.js`.

## Stale event dependencies
A reaction or shot says its event is missing. Cause: the source action or marker was removed or renamed. Diagnose: Health and the shot inspector name the missing event and offer valid replacements. Workaround: pick a replacement explicitly. Modules: `js/core/schedule.js`, `js/core/shots.js`. Tests: `tests/unit/checks.test.js`, `tests/unit/shots.test.js`.

## Cameras disagree
Monitors show different moments. Should not happen: one evaluation per frame. Diagnose: `tests/e2e/cameras.spec.js` "one evaluation per frame". Report as a bug. Modules: `js/main.js`, `js/engine/cameras.js`.

## WebRTC pairing fails
QR scanned but no connection. Causes: devices on different networks, client isolation on guest Wi-Fi, VPN. Workaround: same Wi-Fi without isolation; copy the offer/answer text manually. Modules: `js/net/peer.js`, `js/core/link.js`. Tests: `tests/e2e/viewfinder-link.spec.js`.

## iPhone sensor permission
Viewfinder does not turn with the phone. Cause: iOS requires a tap to grant motion access; page not served over HTTPS. Workaround: use the Pages URL (HTTPS) and tap the sensor button (**Gyro**); use the joystick otherwise. Modules: `js/ui/vfphone.js`, `js/tracking/providers.js`.

## Marker tracking is jumpy or lost
Causes: poor light, small or glossy marker, marker leaving the frame. Workaround: print the marker larger on matte paper; recalibrate. Lost tracking is shown, not guessed. Modules: `js/tracking/marker-worker.js`. Tests: `tests/e2e/viewfinder-marker.spec.js`.

## API provider / CORS failures
"CORS", "invalid key", "rate limit", "model not found". Diagnose: the AI drawer shows the classified error. Workaround: check key and model; custom endpoints must allow browser CORS and use HTTPS. Modules: `js/core/ai.js`. Tests: `tests/unit/ai.test.js`.

## TTS not available
Browser Voice silent. Causes: no system voices, page muted, autoplay blocked until a click. Workaround: press ▶ once (user gesture), check 🔊, install system voices. Generated Voice needs a key (OpenAI) or the Piper download. Modules: `js/ui/dialogue.js`, `js/voice/tts.js`.

## Audio out of sync
Generated audio lags the playhead. Cause: very slow frames; the player resyncs when drift exceeds 0.15 s. Workaround: close other heavy tabs; fewer cameras. Modules: `js/ui/generated-voice.js`. Tests: `tests/e2e/voices-generated.spec.js`.

## Webcam permission
Motion Studio says camera unavailable. Causes: permission denied, camera in use, no HTTPS. Workaround: allow camera in the site settings; close other apps using it. Modules: `js/mocap/sources.js`.

## Motion capture tracking loss
"Tracking limited" / "No body detected"; recordings flagged *needs review*. Cause: body out of frame, backlight. Workaround: step back so head to hips (or full body) are visible; even front light. Gaps are marked, not filled. Modules: `js/mocap/retarget.js`, `js/ui/motionstudio.js`. Tests: `tests/e2e/motion.spec.js` (N).

## Browser storage and cache
Old version after an update, or projects missing. Causes: cached modules; another browser profile; cleared site data. Workaround: hard reload; export projects regularly (**Export**). Storage: `localStorage` (`aap.*`), IndexedDB (`aap-motion`, `aap-storyboard`, audio cache). Modules: `js/core/project.js`.

## Export fails
PDF/ZIP download does not start or is empty. Causes: storyboard frames missing, pop-up/download blocked. Diagnose: the export dialog lists missing or outdated items. Modules: `js/core/pdf.js`, `js/core/zip.js`, `js/ui/shots.js`. Tests: `tests/unit/shots.test.js`, `tests/e2e/shots.spec.js`.
