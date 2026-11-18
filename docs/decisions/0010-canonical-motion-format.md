---
status: verified
verified: 2026-11-18
---

# ADR 0010 — A canonical motion asset format

**Status:** Accepted (v10.3) · **Modules:** `js/mocap/motion.js`, `js/mocap/rig.js`, `js/mocap/library.js`

**Decision.** Recorded motion is stored as `aap-motion` v1: raw per-bone quaternions and pelvis height with timestamps, a non-destructive edit (trim, smoothing, speed), semantic markers, tracking gaps, calibration and a rig signature. At load it becomes a normal `THREE.AnimationClip` named `mocap:<id>`.

**Alternatives.** Store only baked clips; store raw landmarks.

**Rationale.** Raw quaternions on a known rig are compact and retarget-free at playback; keeping raw data makes edits reversible.

**Consequences.** Motions for an incompatible rig are rejected with the missing bones listed. Webcam video is never stored. A motion used by an action cannot be deleted.
