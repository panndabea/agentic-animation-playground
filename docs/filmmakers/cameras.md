---
status: verified
verified: 2026-12-01
---

# Cameras and the iPhone viewfinder

## 11. Place cameras

Switch to **Kamera** in the top bar. A large monitor shows the selected setup, with up to four thumbnails beneath it, all showing the same scene time. Click a thumbnail to change the main view. **Vier Kameras** opens the 2×2 monitor wall; **Einzelbild** returns to the focused view.

- **Aufnahme & Ansicht → + From Stage view** turns your current stage view into a camera. **Kameras verwalten** in the inspector also exposes camera creation and presets.
- Change **Brennweite** directly in the inspector. **Kamera im Detail** reveals setup ID, name, transforms, cues and notes. **Shot anlegen** creates a shot from the selected camera, active Take and shared playhead, keeping the camera workspace active.
- **Aufnahme & Ansicht → Capture all** saves a PNG from each enabled camera; **Contact sheet** puts the monitored setups on one image. File names contain take, camera and time.

On the stage, open **Ansicht** to reveal **+ Camera from view**, **Move** and **Rotate**. Enable **Cameras** to reveal the camera icons before using transform tools. They start hidden and never appear in captured images.

![Camera 90B in the focused workspace with four thumbnails](/screenshots/workflow-scene90-camera.png)

## 12. Use the iPhone viewfinder

Walk around the virtual set with your phone as the camera.

1. On the desktop choose **Kamera → iPhone verbinden**, or **••• → Connect Viewfinder**. For the first setup, follow **First time on this iPhone?**: scan its app QR in the iPhone Camera app, open in Safari and choose **Share → Add to Home Screen**. Launch the new icon.
2. In step 2 of the desktop dialog, choose **Create pairing code**. Scan this connection QR from **Scan desktop QR** inside the installed Viewfinder, or paste its link there.
   The phone shows an answer QR/code; hold it up to the desktop webcam, or copy the text over.
3. Once connected, the phone shows the scene through its own camera. Tap **Move** to reveal the movement pad. Open **⚙** to choose gyro or marker tracking, guides and calibration.
4. **Drop Camera** on the phone saves that view as a new camera on the desktop; the desktop confirms it.

There is no server in between: the two devices talk directly. Both must be on a network that allows that.

The permanent installation link and instructions stay available in the desktop's
**Connect Viewfinder** panel. The permanent app entry does not
save old pairing codes. Safari's toolbars disappear in the installed app; the
system status bar may remain. An internet connection is needed to load the app.

During framing, the connection status, focal length, **Move**, **Drop Camera**
and settings stay visible. The pairing dialog closes after connecting. Tap the
connection status to pair again or disconnect; the other controls are in settings.

::: warning Tested how?
Pairing, camera drop and the mobile layout are tested automatically with desktop browser windows and simulated camera frames. Home Screen installation and actual iPhone camera/sensor permissions still need a device test. See [Known limitations](/known-limitations).
:::

Details: [iPhone Viewfinder](/viewfinder).
