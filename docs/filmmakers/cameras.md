---
status: verified
verified: 2026-12-03
---

# Cameras and the iPhone viewfinder

## 11. Place cameras

Switch to **Kamera** in the top bar. A large monitor shows the selected setup, with up to four thumbnails beneath it, all showing the same scene time. Click a thumbnail to change the main view. **Vier Kameras** opens the 2×2 monitor wall; **Einzelbild** returns to the focused view.

- **Aufnahme & Ansicht → + From Stage view** turns your current stage view into a camera. **Kameras verwalten** in the inspector also exposes camera creation and presets.
- Change **Brennweite** directly in the inspector. **Kamera im Detail** reveals setup ID, name, transforms, cues and notes. **Shot anlegen** creates a shot from the selected camera, active Take and shared playhead, keeping the camera workspace active.
- **Aufnahme & Ansicht → Capture all** saves a PNG from each enabled camera; **Contact sheet** puts the monitored setups on one image. File names contain take, camera and time.

On the stage, open **Ansicht** to reveal **+ Camera from view**, **Move** and **Rotate**. Enable **Cameras** to reveal the camera icons before using transform tools. They start hidden and never appear in captured images.

### Operate a camera with keyboard and mouse

Click directly inside a camera image to select it and start steering immediately.
You can drag to look around on that first press, including in a thumbnail or the
four-camera wall. The selected monitor receives keyboard focus. **Steuerung aktiv
· Esc** indicates that movement keys are ready. **Kamera steuern** remains available
as an alternative; keyboard users can focus a monitor and press Enter or Space.
Clicking a monitor header only selects it. Use its maximize button to enlarge it.

**Tasten & Hilfe** opens movement settings and the complete guide over the images;
the monitor layout keeps its size and position. Close help with ✕, Escape or a
click back into an image. Escape first closes open help; another Escape ends
steering. This works with a compact Mac keyboard, including a German layout;
no trackpad is needed.

| Input | Control |
|---|---|
| W / S | Dolly forward / backward |
| A / D | Travel left / right relative to the camera heading |
| R / F | Raise / lower in world coordinates |
| Arrow keys | Tilt up/down and pan left/right |
| Q / E | Roll left / right |
| + (or =) / − | Increase / decrease focal length without moving |
| Shift held | Four times the normal speed |
| Option ⌥ held | Precision: 15% speed, including mouse look; takes priority over Shift |
| Mouse drag in the selected image (left or right button) | Look around |
| ⌘ Z / ⇧ ⌘ Z | Undo / redo (Ctrl equivalents also work) |
| Esc | End camera operation |

Hold multiple movement keys together. Diagonal movement keeps the same maximum
travel speed. In **Tasten & Hilfe**, **Tempo** selects 0.25, 1 or 3 m/s. **Bodenfahrt** keeps forward and
sideways travel level using the camera heading; **Freier Flug** uses its full
orientation, including tilt and roll. R/F always move vertically. **Horizont
gerade** removes roll while preserving tilt and pan.

Pan and tilt start gently and slow to rest within 90 ms after releasing the
arrow keys. Their normal rate is 18°/s at 35 mm or wider, automatically reduced
for longer lenses so close-ups are easier to frame. Mouse look is also finer
and adapts to focal length. Option ⌥ remains available for extra precision.

A held key chord or mouse drag previews the selected camera, then saves one edit
when released (after the short pan/tilt braking tail). One Undo reverses that whole gesture. Clicking outside the image
finishes a held gesture. Clicking another image finishes the previous camera's
gesture and starts control of the new camera without carrying held keys across.
Workspace changes, window blur and page hiding stop input; text and number
fields retain their ordinary keyboard behavior.
Switching Take/project or an external scene edit discards any still-uncommitted
preview. The existing camera-edit scope applies: shared cameras by default, or
**Camera edits → Take … only** in the Takes drawer for an isolated variation.

This authors a static camera setup. It does not record camera paths or add
keyframes. Scene playback and seeking retain their shared deterministic clock.
Cameras can pass through set geometry; this control has no collision detection.

![Camera control with help open over the monitors without changing their layout](/screenshots/camera-keyboard-control.png)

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
