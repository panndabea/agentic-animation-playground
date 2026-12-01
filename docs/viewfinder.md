---
status: verified
verified: 2026-12-01
---

# iPhone Virtual Viewfinder (PRD v5.0)

The phone is a second view onto the **same** project: the desktop sends its
canonical scene and revision, the phone renders it locally with Three.js and
follows the desktop clock. The phone never edits the scene and never stores
it; it only proposes camera setups, which the desktop validates and saves.

For editable floor plans on iPhone/iPad and multiple connected editors, use the
separate [Blocking Board](/blocking#blocking-board-top-view-and-shared-devices).
It reuses the WebRTC transport with its own pairing links and per-actor reservations.
The camera Viewfinder workflow below remains independent.

## Connecting (no server)

The app's Three.js dependency is vendored with Safari 15-compatible syntax, and
older Safari uses the included import-map shim. This removes a known startup
blocker on iOS 15: upstream r187 contains class static initialization blocks,
which Safari supports only from 16.4. This is syntax compatibility, not a claim
that the complete viewfinder has been verified on an iPhone 7.

1. Desktop: **Connect Viewfinder** → *Create pairing code*. A QR code holds a
   link `…?viewfinder=phone#O1.<session>.<offer>`; the code sits in the URL
   fragment, so it never reaches the web server.
2. iPhone: scan it with the Camera app (or open the link via AirDrop /
   Universal Clipboard). The page answers with an `A1.…` code (QR + copy).
3. Desktop: hold the phone up to the webcam (*Scan answer with webcam*) or
   paste the answer. With a Mac, *Copy answer* on the iPhone + paste on the
   Mac works through Universal Clipboard.
4. Both sides show **Connected** only after a ping/pong round trip over the
   data channel succeeded. States: Not connected · Pairing · Connecting ·
   Connected · Connection lost · Failed. Either side can *Disconnect*.

The phone generates its answer after the app's 3D assets finish loading. If it
stays on the desktop layout with “Animations loading…”, startup has not finished;
there is no answer code yet. After an answer is generated the offer is removed
from the URL, so reloading that page requires scanning a fresh desktop offer.

Signalling is non-trickle (the code is created once ICE gathering finished),
so one code per direction. SDP is reduced to the data-channel lines.

**Network:** both devices should be on the same Wi-Fi. A public STUN server
(`stun.l.google.com`) is used by default and can be switched off (local
network only). There is no TURN server: networks that block direct UDP
between devices (guest Wi-Fi, client isolation, some corporate networks)
end in *Failed*. Then use *Copy JSON* on the phone and import it as a
Director proposal on the desktop.

**Security:** WebRTC data channels are DTLS-encrypted. Each pairing has a
random session id; every message is checked for protocol version, session
id and schema (`js/core/link.js`), stale or foreign messages are dropped.
No API key, no Nebius credentials and no project storage go to the phone.

## Synchronisation

| Desktop → phone | Phone → desktop |
| --- | --- |
| `scene` (serialized scene + revision) on connect and every scene change | `drop` (setup, `dropId`, revision) |
| `time` (scene time, playing, sender clock) on play/pause/seek and every 2 s | `ack` replies come from the desktop |
| ping/pong every second (clock offset from the fastest round trips, loss detection after 4 s) | |

The phone computes scene time as `t + (now + offset − sentAt)` while playing
and re-seeks when it drifts by more than 50 ms. Reactions and cues are
evaluated by the same deterministic scene code on both devices; the phone
does not run any extra rules.

## Drop Camera

The phone sends position, quaternion, focal length, sensor size, scene time
and tracking mode with a unique `dropId`. The desktop checks the revision
and the 16-setup limit, assigns the next free setup id (90E, 90F … in Scene
90; ids are never reused), adds the camera to the scene (Camera Studio,
hierarchy, gizmo, editable) and answers `ack`. The phone shows
“Camera 90E saved.” only after that ack; without an ack within 5 s it says so.
A repeated `dropId` (e.g. after a reconnect) returns the existing camera
instead of a duplicate. The four monitors show the first four setups, the
selected setup takes the last monitor.

## Tracking

All modes implement `isSupported / requestPermissions / start / getPose /
recenter / stop` (`js/tracking/providers.js`).

- **Gyro — “3DoF Orientation + Virtual Position”.** `DeviceOrientationEvent`
  (iOS permission requested from the tap), converted to a Three.js
  quaternion via the DeviceOrientationControls convention including screen
  rotation, never by copying Euler angles. Position comes only from the pad
  (Fine 0.3 · Normal 1.2 · Fast 3 m/s), *Recenter orientation*, *Reset
  position* and *Go to* named Scene 90 locations.
- **Marker 6DoF (approximate).** ⚙ → *Print marker* opens a sheet with an
  ArUco `ARUCO_MIP_36h12` marker, ID 0, 150 mm black edge (configurable), a
  100 mm ruler and “print at 100 %”. The rear camera (640 px analysis width)
  is processed in a worker by js-aruco2; POSIT gives the pose from the four
  corners. Intrinsics come from an **assumed** horizontal field of view
  (63°, editable) — no per-device calibration — hence “approximate”.
  Mount the marker upright. *Set origin* maps the current physical pose onto
  the current virtual camera:
  `cameraWorld = sceneCalibration × trackedDevicePose` (heading + position;
  the measured horizon is kept; translation scale 0.5× / 1× / 2×). Saved
  cameras are never changed by calibration.
  States: Calibration required · Tracking · Limited (marker < 45 px or
  reprojection error > 3 px) · Marker lost. On loss the last position is
  held; the gyro may keep aiming; the pad still works. Reacquisition is
  low-pass filtered. Diagnostics show only measured values: visible markers,
  marker image size, reprojection error, last valid pose age, update rate.
- **ARKit** is future scope (native app), not implemented.

## Lens and sensor

`verticalFOV = 2·atan(sensorHeight / 2f)`. Presets 18/24/35/50/85 mm and a
custom value; Full Frame 36 × 24 mm, Super 35 27.99 × 19.22 mm (ARRI ALEXA 35
Super 35 4:3 area — Super 35 differs between cameras). HUD: setup, lens,
sensor, aspect, horizontal FOV, height, framing target, tracking state, time.

## Verified

| What | How |
| --- | --- |
| Pairing, Connected only after a round trip, Scene 90 mirrored, seek sync, Drop Camera → 90E with ack, duplicate drop, disconnect | `tests/e2e/viewfinder-link.spec.js`: two Chromium contexts, real WebRTC, STUN off |
| Marker detection, calibration without jump, translation from marker size, marker lost holds position | `tests/e2e/viewfinder-marker.spec.js`: canvas stream with the printed marker as camera |
| Pose maths, calibration, reprojection error, protocol validation, clock offset, pairing codes | `tests/unit/tracking.test.js`, `tests/unit/link.test.js` |

## Not verified — needs the real iPhone

Everything on hardware: iOS 15 Safari on iPhone 7 (permissions, landscape,
safe areas, frame rate with ten actors, rear camera, marker at distance),
5- and 10-minute runs, warming, screen lock and resume, Wi-Fi without
direct routes. Test plan: pair with the MacBook, gyro direction (turn right →
view right), virtual translation, print marker and measure 150 mm, *Set
origin*, step back 1 m (camera ≈ 1 m back), cover the marker (Marker lost,
no drift), lens changes, Drop Camera, reconnection, Scene 90 table slam in
sync, reload persistence on the desktop.
