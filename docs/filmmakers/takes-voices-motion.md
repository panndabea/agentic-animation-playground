---
status: verified
verified: 2026-11-18
---

# Takes, voices and your own motion

## 13. Create takes

Open **Takes** in the top bar and press **+ New take**, for example "Delayed Tension". The top bar now reads "Scene 90 / Take B — Delayed Tension". Everything you change now (blocking, props, Director changes, voices) goes into Take B only. Take A is the scene itself.

**Compare takes…** shows two takes side by side, synchronised on an event (the table slam by default) or on time, with a list of what you changed and what followed from it.

![The Takes drawer](/screenshots/takes.png)

## 14. Work with dialogue and voices

The timeline has **Browser Voice | Generated Voice** and a mute button 🔊.

- **Browser Voice** uses your computer's voices straight away. Each actor gets their own pitch and speed in **Voices** (top bar).
- **Generated Voice** creates real audio per line, with OpenAI Speech (needs a key) or local voices that download once (about 60–80 MB per language). The audio stays in your browser and plays exactly in sync while you scrub.

Subtitles highlight the word being spoken. If you change a line's text or voice, its audio is marked **Outdated**.

## 15. Record your own motion

**Motion Studio** in the stage toolbar turns your webcam into a motion-capture device.

1. Choose the actor, then **Enable camera**. You see yourself with a skeleton overlay and the actor copying you live.
2. **Calibrate**: stand upright facing the camera and hold still for about 1.5 seconds. If your legs are not visible, the app records the upper body only.
3. **● Record** (with a 3-second countdown), perform, **■ Stop**.
4. Review: trim, choose smoothing (Off / Light / Medium / Strong), change speed, compare raw and cleaned up, and add markers such as *contact* or *impact*.
5. **Save to Library**, then **Assign to … at …** puts it on the selected actor at the playhead. It now plays like any other animation, including freezes and takes.

Your video is never saved or uploaded; only the skeleton motion is kept. If you step out of frame, the gap is marked and the take flagged *needs review*.

::: warning Tested how?
Motion Studio is tested with a recorded synthetic movement, not with a real webcam. Please test with your own camera.
:::

![Motion Studio](/screenshots/motion.png)
