---
status: verified
verified: 2026-11-18
---

# Actor Voices, Dialogue Playback & Word Sync (v10.2)

One dialogue model, two speech engines. The compiled schedule decides which line is active and at
which offset; engines only make sound. Seeking, scrubbing and evaluation never depend on speech
callbacks, and playback never sends an LLM or TTS request.

| Mode | Engine | Timing |
|---|---|---|
| **Browser Voice** | `speechSynthesis` (voices found on the device) | word boundary events when the browser sends them (`word`), otherwise `estimated` |
| **Generated Voice** | cached clips through Web Audio, generated with **Local voice (Piper)** or **OpenAI Speech** | real clip duration; word timing `estimated` over that duration |

Switch with **Browser Voice | Generated Voice** in the timeline bar (🔊 mutes). The **Voices** drawer has
the overlay settings, the provider, the cast and the per-line clip status.

## Behaviour

- **One voice at a time** on the desktop. Switching modes, pausing, seeking, changing take or muting stops
  the current utterance/clip first. Scene time, take, camera, selection and drafts are not touched.
- **Browser Voice cannot seek inside a line.** Starting mid-line restarts at the nearest earlier word
  and says so. Missing saved voices are reported, never silently replaced by another named voice.
- **Generated Voice** plays a clip at the scene offset and restarts it when it drifts by more than
  0.15 s (seek, frame hitch). A missing clip shows “No generated audio … Generate missing lines”.
  Autoplay blocks are reported.
- **Clips** are cached in IndexedDB (`aap-voice`) by a key over text, provider, model, voice, language,
  instructions, speed and format. Status: Not generated / Generating / Ready / Outdated / Failed.
  A changed text or voice makes the old clip **Outdated**. Approved clips need confirmation before
  regeneration. Batches above 3 lines, and every OpenAI request, ask first. Generation is cancellable.
- **Takes:** voice assignments live in the scene, so a take can recast a voice. That take gets its own
  clip and the base take keeps its own.
- **Dialogue cues:** an action anchor or rule trigger `{ lineId, word, edge }` resolves to that word.
  Without verified alignment it is marked approximate (`quality: estimated`). If a revision removes
  the word, Scene Health reports a broken cue. `lackner.table_slam.impact` stays a physical contact
  marker and is unaffected.
- **Overlay:** spoken words bright, current word bold and underlined, upcoming words dimmed (not
  colour-only). Size, high-contrast preset, progress bar and speaker name are options. Reduced motion
  disables transitions. Overlays never appear in camera monitors, captures or the phone viewfinder.
- **Phone viewfinder:** never plays audio (audio belongs to the desktop). It shows no dialogue overlay.
- **Scene Health → Dialogue & Voices:** missing assignment, unavailable browser voice, missing,
  outdated or failed clips, audio longer than the slot, invalid word timings, estimated timing, broken
  word cues and overlapping lines.

## Providers

- **Local voice (Piper):** runs in a worker. ONNX Runtime Web 1.18 is vendored in `vendor/piper/`.
  The espeak-ng phonemizer (GPL-3.0, `@diffusionstudio/piper-wasm`) is loaded at runtime from
  jsDelivr and is not redistributed. Models come from `rhasspy/piper-voices` on Hugging Face and are
  kept in the Cache API: `en_US-libritts_r-medium` (78 MB, CC BY 4.0) and `de_DE-thorsten-medium`
  (63 MB, CC0). Scene 90 casts LibriTTS-R speakers chosen by measured pitch.
- **OpenAI Speech:** `POST {endpoint}/audio/speech`. The key is memory-only by default (opt-in
  “Remember” with warning), shares the v10.1 key store and guards, and is never exported.
  The provider is separate from the LLM profiles.

## Verification

- `tests/e2e/voices.spec.js`: Browser Voice with a recording fake `speechSynthesis`. Covers one
  utterance per line, pause, backward scrub, mid-line restart, mode switch, boundary-event
  highlighting and mute.
- `tests/e2e/voices-generated.spec.js`: simulated OpenAI generate, play at offset, seek (single
  source), reload cache, 401 failure without scene change, take-specific clips. Also a **real local
  Piper generation** of a Scene 90 line (skipped where the models are not on disk).
- `tests/unit/voice.test.js`: tokenization, timing, progress, word cues, health findings.

## Not verified / not implemented

- **OpenAI Speech is not live-verified.** It was tested with simulated responses only, because no key
  was available.
- **Whisper word alignment of generated clips is not implemented.** Generated word timing is
  `estimated` over the real duration.
- **Speech-related director notes** (e.g. “Lackner slower”) are not mapped to voice settings. Edit
  rate and pitch in the cast table.
- **Real devices:** Safari/iOS voices, the iPhone 7 and the Piper download size on mobile were not
  tested. Wasm SIMD is unavailable before iOS 16.4, so the non-SIMD runtime is shipped as well.
- The phone viewfinder shows no dialogue text.
