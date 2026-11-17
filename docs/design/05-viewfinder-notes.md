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
