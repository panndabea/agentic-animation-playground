---
status: verified
verified: 2026-11-18
---

# Voice Director

Speech is one more way to type into the existing Director box:

**Speech → editable transcript → “Apply direction” (existing Nebius interpreter) → validated proposal → “Apply & replay” → deterministic playback.**

A transcript is never applied by itself. Nebius only receives text after you press
*Apply direction* or *Ask*. Audio never leaves the browser.

## Using it

1. Open **AI Director**. Under *Direction*, choose the engine and language (de-DE / en-US).
2. Press **🎙 Record**, speak, press **■ Stop** (or *Cancel*). The recording stops by
   itself after the maximum length (default 30 s, *Voice settings*).
3. The transcript appears in the Direction box. Edit it, listen to the take, or
   *Transcribe again*.
4. **Apply direction** sends the confirmed text to Nebius; the proposal is validated
   and previewed; **Apply & replay** changes the scene.
5. **Ask an actor** sends the text as a question to one actor; the answer is text
   only and never changes the scene.

## Engines

| | Whisper Local | Browser Native Local |
|---|---|---|
| Runtime | Transformers.js 3.8.1 + ONNX Runtime Web in a module worker | Web Speech API with `processLocally = true` |
| Models | `onnx-community/whisper-tiny` (default), `onnx-community/whisper-base`; multilingual | browser language packs (`SpeechRecognition.available/install`) |
| Device | WebGPU if an adapter exists, else WASM (q8 weights) | browser |
| First use | downloads ≈40 MB (Tiny) / ≈80 MB (Base) from huggingface.co into the Cache API | installs the language pack on request |
| Live interim text | no (transcribes after Stop) | yes |
| Cloud fallback | none | none — disabled if on-device processing is not available |

Engine, language, model, device and maximum length are stored in `localStorage`
(`aap.voice.v1`). Audio, transcripts and model files are not.

## Verified (2026-11-17, Linux VM, synthetic speech)

Speech was generated with Piper TTS (`de_DE-thorsten-medium`, `en_US-lessac-medium`)
and fed to Chrome's fake microphone (`--use-file-for-fake-audio-capture`) via
`scripts/voice-smoke.mjs`. No human voice was used.

| Engine | Browser | Lang | Result |
|---|---|---|---|
| Whisper Local (Tiny, WASM) | Playwright Chromium (headless) | en-US | “Rothier should react half a second later.” — 3.1 s |
| Whisper Local (Tiny, WASM) | Playwright Chromium (headless) | de-DE | “Lackner, hau mit der Hand auf den Tisch. Im Moment ist auf Preis erstern alle, die nach einem Telefon greifen.” (spoken: “Im Moment des Aufpralls erstarren …”) — 3.8 s |
| Browser Native Local | Google Chrome 157 stable, after *Install language pack* | en-US | “Rothier should react half a second later” |

Network during recognition: only the app's own origin, plus huggingface.co / its CDN for
the one-time model download. No audio was uploaded.

Not verified: WebGPU (no GPU adapter on the VM), Whisper Base, native de-DE recognition,
Safari, Firefox, Edge, mobile browsers, a real microphone and a human voice.

## Browser notes

- **Chrome / Edge (desktop, recent):** both engines. On-device Web Speech needs a
  recent version with `processLocally`; language packs are installed by the browser.
- **Chrome for Testing / Playwright Chromium:** Whisper works. Native packs did not
  finish downloading; Playwright's headless Chromium crashes on
  `SpeechRecognition.available()`, so the app only calls it when you choose the native
  engine or open *Voice settings*.
- **Safari / Firefox:** Whisper should work where module workers and WebAssembly are
  available (untested). The native engine is disabled: their recognisers cannot be
  restricted to on-device processing.
- Microphone access needs HTTPS or localhost (GitHub Pages is HTTPS).

## Privacy

- The microphone opens only when you press Record; all tracks are stopped on Stop,
  Cancel or error.
- Audio stays in memory for playback of the last take and is dropped on the next take
  or reload. It is never stored, exported or uploaded.
- Whisper downloads model files; it does not upload anything. *Clear model cache*
  deletes them (`transformers-cache` in the Cache API).
- Error messages and diagnostics contain neither audio, transcripts nor API keys.

## Limits

- Whisper Tiny makes mistakes, especially in German; always read the transcript.
- Recordings are short utterances (≤120 s); there is no streaming Whisper.
- Comparison mode feeds one live microphone take to both engines at once; it shows
  both transcripts and the words that differ, but no accuracy score.
- Confidence values are not shown: Whisper does not return one here and browsers
  are inconsistent.
