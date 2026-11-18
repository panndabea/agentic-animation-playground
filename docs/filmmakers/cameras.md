---
status: verified
verified: 2026-11-18
---

# Cameras and the iPhone viewfinder

## 11. Place cameras

Switch to **Camera Studio** in the top bar. You see up to four camera monitors in a 2×2 grid, all showing the same moment of the same scene.

- **+ From Stage view** turns your current stage view into a camera.
- Each camera has a setup ID, lens (focal length), sensor (e.g. Super 35) and a note. Change them in the camera panel.
- **Capture all** saves a PNG from every monitor; **Contact sheet** puts them on one image. File names contain take, camera and time.

On the stage, **+ Camera from view**, **Move** and **Rotate** place cameras directly; **Cameras** shows or hides the camera icons (they never appear in captured images).

![Camera Studio with four monitors](/screenshots/studio.png)

## 12. Use the iPhone viewfinder

Walk around the virtual set with your phone as the camera.

1. On the desktop click **Connect Viewfinder**. A QR code appears.
2. Scan it with the iPhone (Safari). The phone shows a second QR code; hold it up to the desktop webcam, or copy the text over.
3. Once connected, the phone shows the scene through its own camera. Move with the on-screen joystick, turn by moving the phone (gyro) or use a printed marker for position tracking.
4. **Drop Camera** on the phone saves that view as a new camera on the desktop; the desktop confirms it.

There is no server in between: the two devices talk directly. Both must be on a network that allows that.

::: warning Tested how?
The pairing and camera drop are tested automatically with two desktop browser windows. Real iPhone testing is manual: please report problems. See [Known limitations](/known-limitations).
:::

Details: [iPhone Viewfinder](/viewfinder).
