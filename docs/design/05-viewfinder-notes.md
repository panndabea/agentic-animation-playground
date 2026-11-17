# v5 iPhone Viewfinder — working notes
Branch devin/1794925276-iphone-viewfinder (from main e017db8, PR #7 merged + live verified).
PRD: /home/ubuntu/attachments/9f0bca2d-b8dd-4c1c-b524-e54be5d6b912/pasted-1794924129113.txt
Plan sent to user (German). Open questions asked: iPhone model/iOS (earlier iPhone 7 / iOS 15 → app uses es-module-shims for importmap), desktop webcam / Mac.
Done: vendored libs + js/net/vendor.js (loadAruco, loadQrEncoder, loadQrDecoder; classic-script globals AR, POS, qrcode, jsQR), ASSET_CREDITS.
Libs (npm pack in /tmp/pk): js-aruco2 2.0.0 MIT (src/aruco.js, cv.js, posit1.js, svd.js, dictionaries), jsqr 1.4.0 Apache-2.0 (dist/jsQR.js), qrcode-generator 2.0.4 MIT (dist/qrcode.js). Vendor into vendor/, credit in ASSET_CREDITS.md.
Design:
- js/core/link.js: message protocol {v:1, session, type, ...} + validateMessage; types hello/scene/clock(ping/pong)/time(play,pause,seek)/pose/drop/ack/bye.
- js/net/peer.js: RTCPeerConnection, non-trickle (wait ICE complete), compact SDP encode (strip, base64url), optional STUN stun:stun.l.google.com:19302, states not-connected/pairing/connecting/connected/lost/reconnecting/failed; connected only after ping/pong.
- Desktop: Camera Studio "Connect Viewfinder" panel: QR (offer URL ?viewfinder&offer=...), paste/scan answer (jsQR via getUserMedia), status, Disconnect. Receives drop → validate → add camera with next setup id (90E..), ack.
- Phone (?viewfinder&offer=): viewer mode, receives scene JSON + revision, loads via validateScene, clock offset, renders; HUD landscape; answer QR + copy.
- Tracking: js/tracking/gyro.js, js/tracking/marker.js (TrackingProvider interface); calibration = sceneCalibration × devicePose × mountOffset; named locations from scene90 nav; marker SVG print page (150 mm default, ruler).
- Camera model: MAX_CAMERAS → saved setups up to 16, monitors show first 4 enabled; SENSORS full-frame 36×24, Super35 24.89×18.66 (documented).
- Tests: two Playwright pages pair via paste; drop camera; reconnection no duplicate (drop id idempotent); marker via fake y4m video.
Next step (camera model): js/core/camera.js has MAX_CAMERAS=4 (used validate.js:274, studio.js:39/59/211/213/219, viewfinder.js:92-99), fixed SENSOR {36,24}; fovFromFocal(f, sensor) already takes a sensor. Plan: MAX_CAMERAS=16 saved setups, MONITOR_SLOTS=4 (studio monitors = first 4 enabled cams; show "n saved, 4 shown"), SENSORS = { ff: 36×24, s35: 24.89×18.66 (ARRI Super 35 3-perf 4:3? document chosen), custom }, camera fields sensorWidthMm/sensorHeightMm/sensorPreset persisted by sanitizeCamera; nextSetupId(cameras, prefix '90') → next free letter.
Existing viewfinder (js/ui/viewfinder.js, 185 lines): desktop overlay #vf with drag-aim, gyro quaternion (DeviceOrientationControls convention), pad move, lens chips, save setup (VFn), copy JSON; render() via stage.render({views}). Extend rather than replace; phone mode = ?viewfinder&offer=… opens it full-screen.
Done (uncommitted→commit "Camera model"): camera.js MAX_CAMERAS=16, MONITOR_SLOTS=4, SENSORS {ff, s35 27.99×19.22 ALEXA35 4:3}, sensorOf(c), nextSetupId(cams,prefix), sanitizeCamera keeps sensor, sceneTime, trackingMode, dropId; studio monitors = first 4 enabled. Unit tests cameras.test.js 8/9 need update for new caps/sensor. TODO: studio.js:164 + viewfinder.js use sensorOf(c).
Done: js/core/link.js (+tests/unit/link.test.js): makeMessage/parseMessage/estimateOffset/sceneTimeAt/encodePairing(O1./A1.)/decodePairing/newSessionId. Next: js/net/peer.js + desktop Connect panel + phone mode.
