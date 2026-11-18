---
status: archived
title: "PRD Addendum v3.0 — Voice Director & Dual Local Speech Recognition"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v3.0 — Voice Director & Dual Local Speech Recognition

**Project:** Agentic Animation Playground / Agentic Previs  
**Feature:** Voice-Controlled Directing with Two Local Speech-to-Text Engines  
**Priority:** P1 — Required Feature  
**Architecture:** Browser-only, static hosting, vanilla JavaScript  
**Deployment:** Existing GitHub Pages application  
**Backend:** None

## 1. Objective

Extend the existing Agentic Previs application with voice input for film directors.

Directors must be able to issue natural-language instructions either by typing or by speaking.

Implement two selectable local speech recognition engines:

1. Whisper Local — Transformers.js
2. Browser Native Local — Web Speech API, strictly on-device

Users must be able to switch engines, compare transcription results and choose their preferred engine.

The feature must integrate with the existing Director Notes system, Nebius LLM interpreter, Scene Controller, actor rules and deterministic timeline.

**Critical requirement: Speech recognition must never directly execute scene instructions.**

Speech-to-text only produces editable text. All instructions must pass through the existing validated directing workflow.

---

## 2. Core User Experience

The Director panel must offer:

- A normal text input.
- A microphone button.
- A speech engine selector.
- Language selection.
- Recording status.
- Transcription status.
- Editable transcription preview.
- Confirmation before submitting.
- Clear error feedback.

### Primary Workflow

1. Director opens the Director panel.
2. Director chooses a speech engine.
3. Director chooses German or English.
4. Director presses the microphone button.
5. Browser requests microphone permission if necessary.
6. Audio is recorded and transcribed locally.
7. Recognized text appears in the existing Director Notes input.
8. Director reviews and optionally edits the text.
9. Director clicks "Apply Direction".
10. The existing Nebius LLM interprets the instruction into a structured change proposal.
11. The application validates the proposal.
12. Director confirms the changes.
13. Scene Controller updates the canonical scene model.
14. The revised scene can be replayed deterministically.

Voice input and typed text must follow the same change-validation pipeline.

---

## 3. Engine A — Whisper Local

### 3.1 Implementation

Use Hugging Face Transformers.js.

Documentation:

https://huggingface.co/docs/transformers.js/en/index

Use its automatic speech recognition pipeline with a browser-compatible multilingual Whisper model.

Prefer WebGPU when available.

Provide a compatible WebAssembly/CPU fallback where practical.

The chosen model must support German and English.

### 3.2 Model Selection

Initially provide:

- Whisper Tiny Multilingual — fast/lightweight option.
- Whisper Base Multilingual — optional quality-oriented option.

Use verified browser-compatible model builds and correct model identifiers.

Avoid English-only models such as those ending in `.en` when German transcription is selected.

Do not assume that every model variant supports every execution backend.

### 3.3 Model Loading

Implement:

- First-time model download.
- Download progress where available.
- Model initialization state.
- Browser-side caching.
- Reuse across recording sessions.
- Clear error messages if loading fails.

Use appropriate browser caching mechanisms such as Cache API or IndexedDB, as supported by the selected library.

Do not store model binaries in localStorage.

Cache availability must not be assumed indefinitely because browsers can evict cached data.

### 3.4 Local Inference

The audio must be processed locally after the model has loaded.

Do not upload the audio to Nebius or any other speech service.

Prefer executing transcription in a Web Worker to avoid blocking the 3D viewport.

If the execution environment requires model or WASM assets, ensure that these assets are served through static hosting or fetched from explicitly documented model sources.

Once required assets are cached, allow offline transcription where technically supported.

### 3.5 Recording

Use the browser microphone APIs.

Support:

- Start recording.
- Stop recording.
- Cancel recording.
- Playback of recorded audio before transcription, if practical.
- Transcribe captured audio.
- Display elapsed recording time.

Start with short utterances rather than continuous transcription.

A configurable recording duration limit should prevent unnecessary memory usage.

### 3.6 Performance

Do not run expensive speech inference on the main rendering thread.

Show:

- Model loading.
- Recording.
- Processing.
- Completed.
- Failed.

Avoid assuming Whisper offers instant word-by-word results.

The first implementation may transcribe after recording has stopped.

---

## 4. Engine B — Browser Native Local

### 4.1 Implementation

Use the Web Speech API.

Relevant APIs:

- `SpeechRecognition`
- `SpeechRecognition.processLocally`
- `SpeechRecognition.available()`
- `SpeechRecognition.install()`

Use only on-device recognition.

**Never silently fall back to cloud-based recognition.**

### 4.2 Capability Detection

Before enabling the engine:

1. Detect the SpeechRecognition implementation.
2. Verify support for the required local recognition properties.
3. Check the requested language using `available()` with `processLocally: true`.
4. Detect whether the language pack is installed.
5. Offer installation if supported and needed.
6. Enable recording only after verifying local availability.

Browser support and language-pack support must be checked at runtime.

Do not assume Chrome, Edge, Safari or Firefox all support these features equally.

### 4.3 Privacy Requirement

Explicitly configure:

```javascript
recognition.processLocally = true;
```

Do not set it to `false` as a workaround.

If on-device recognition is unavailable, disable this engine and explain why.

The user must be able to switch to Whisper Local or typed input.

### 4.4 Native Language Packs

Support German and English where the browser provides local language packs.

Expose:

- Installed
- Download required
- Downloading
- Unavailable
- Permission blocked

Use the browser's available installation mechanism.

Do not claim successful installation before the browser reports success.

### 4.5 Recognition Behavior

Support final recognition results.

Support interim text if available and reliable.

Interim text must be visually distinguished from confirmed transcription.

Do not interpret interim results as director commands.

When recording finishes, populate the same editable Director Notes input used by Whisper Local.

---

## 5. Unified Speech Engine Interface

Implement an internal abstraction so the Director UI is independent of the selected recognition engine.

Suggested interface:

```typescript
interface SpeechEngine {
  id: string;
  name: string;

  isSupported(): Promise<boolean>;

  prepare(language: string): Promise<void>;

  start(): Promise<void>;

  stop(): Promise<string>;

  cancel(): Promise<void>;

  dispose(): Promise<void>;
}
```

This is a conceptual interface. Engine-specific event handling may require different implementation details.

Both engines must normalize their results into the same transcription output.

Suggested internal representation:

```json id="8pcz6b"
{
  "engine": "whisper-local",
  "language": "de-DE",
  "text": "Lackner, hau auf den Tisch.",
  "isFinal": true
}
```

Optional metadata may include:

- Transcription duration.
- Recording duration.
- Model identifier.
- Execution backend.
- Confidence information, only if genuinely available.

Do not fabricate confidence scores.

---

## 6. Voice Director Interface

### 6.1 Main Controls

Add a microphone button next to the existing Director Notes text input.

Provide:

- Start recording
- Stop recording
- Cancel
- Clear transcript
- Apply direction

The selected engine must be visible.

### 6.2 Engine Selector

Users must be able to switch between:

- Whisper Local
- Browser Native Local

The current selection should persist locally.

Changing engines must not erase an existing transcript.

If recording is active, the application should require stopping or cancelling it before switching.

### 6.3 Language Selection

Support at least:

- German (`de-DE`)
- English (`en-US`)

For Whisper, map language selection to the appropriate model configuration.

For Browser Native, use the correct locale.

Optional automatic language detection may be added for Whisper if supported.

Explicit language selection must always remain possible.

### 6.4 Error Handling

Provide useful explanations for:

- Microphone permission denied.
- Microphone not found.
- Browser engine unsupported.
- Native language pack unavailable.
- WebGPU unavailable.
- Model download failed.
- Model loading failed.
- Recording interrupted.
- Transcription failed.
- Insufficient device memory.

Never display a generic "Unknown Error" when a meaningful diagnostic is available.

---

## 7. Integration with Director Notes

This requirement is critical.

Voice commands must use the existing Director Notes system.

For example, the director says:

"Falk, walk to the screen before you explain the tunnel. When Lackner slams the table, look at him."

### Processing Pipeline

**Stage A — Local speech recognition**

Audio is converted to text.

**Stage B — Transcript review**

The recognized text is shown in an editable input.

**Stage C — LLM interpretation**

The confirmed text is submitted to the existing Nebius Director Notes interpreter.

**Stage D — Structured proposal**

The LLM suggests changes to actions, markers or reaction rules.

**Stage E — Validation**

The proposal is checked against the existing scene model and supported animation capabilities.

**Stage F — User confirmation**

The director confirms the proposed changes.

**Stage G — Scene update**

The canonical scene is updated through the existing structured change mechanism.

At no stage may raw transcription be executed as JavaScript.

Do not introduce a separate voice-command scripting system.

---

## 8. Scene 90 Voice Demo — Mandatory

Add a voice-driven demonstration using the Scene 90 crisis-room scenario.

### Test Scenario A — Table-Slam Direction

The director speaks:

"Lackner, slam your hand on the table. At the moment of impact, everyone reaching for a phone should freeze."

Expected result:

1. Speech is transcribed locally.
2. The director reviews the transcript.
3. The existing LLM interpreter identifies Lackner and the table-slam action.
4. A semantic impact-triggered reaction rule is proposed.
5. The user confirms.
6. Playback triggers synchronized actor reactions at the impact moment.
7. The scene can be replayed without another LLM call.

### Test Scenario B — Character-Specific Direction

The director speaks:

"Falk, when Lackner hits the table, turn your head toward him but stay seated."

Expected result:

- The instruction references the existing impact event.
- Falk receives a character-specific reaction rule.
- The system does not replace the entire scene or disturb unrelated actors.
- The rule survives repeated playback.

### Test Scenario C — Change Direction

The director speaks:

"Rothier should react half a second later."

Expected result:

- The system identifies Rothier's relevant reaction rule.
- A 500 ms offset is proposed.
- The user confirms.
- The reaction is offset relative to the impact marker.
- Moving the table-slam action moves Rothier's delayed reaction with it.

### Test Scenario D — Actor Q&A

The director selects Falk and asks verbally:

"What are you doing when Lackner hits the table?"

Expected result:

- The question is transcribed.
- The existing actor Q&A system receives the text.
- The answer references Falk's current scripted action and director notes.
- No scene mutation occurs unless explicitly requested.

### Test Scenario E — Engine Switching

Repeat a short German and English instruction using both engines.

Confirm that the outputs enter the same Director Notes editor.

Do not require identical transcriptions.

---

## 9. Optional Comparison Mode

Because this project is an experimental playground, implement a lightweight comparison workflow.

The user should be able to:

1. Record one short audio sample.
2. Transcribe it with Whisper Local.
3. Transcribe it with Browser Native Local, if supported.
4. View both transcripts.
5. Select one transcript for the Director Notes input.

Important technical caveat:

Browser-native SpeechRecognition may only accept live microphone input and may not support arbitrary prerecorded audio.

Therefore:

- Do not assume the same recording can be submitted to both engines.
- If equivalent audio input is not supported by Browser Native, provide a sequential live recording comparison instead.
- Clearly indicate when recordings are separate.

Do not build fake comparative results.

Optional metrics:

- Recognition duration.
- Text length.
- Exact transcript differences.
- Engine status.

Do not present transcription quality scores without a reference transcript.

---

## 10. Privacy and Security

Voice recording must be opt-in.

The microphone must never activate automatically on page load.

Provide a visible recording state and cancel control.

Requirements:

- No raw audio sent to Nebius.
- No audio uploaded to external STT APIs.
- No audio uploaded for analytics.
- No permanent recording storage by default.
- Stop microphone capture when recording ends.
- Release microphone tracks when cancelled or disposed.
- Do not automatically include audio in exported scenes.
- Never include API keys in transcription diagnostics.
- Never log sensitive transcript content unnecessarily.

Whisper model downloads may use a documented external model host.

A one-time download does not mean speech audio is being uploaded.

Browser-native recognition must be strictly local; otherwise that engine is unavailable.

The Nebius LLM continues to receive the confirmed text when the user explicitly submits a direction.

---

## 11. Performance and Static Hosting

The application must remain static and compatible with GitHub Pages.

No dedicated transcription backend.

No Python service.

No server-side Whisper process.

No WebSocket transcription service.

Use browser-supported APIs, WebAssembly, WebGPU and Web Workers as appropriate.

Because the application already renders multiple animated 3D actors and up to four camera perspectives, performance matters.

During transcription:

- Prefer off-main-thread processing.
- Avoid unnecessary loading of multiple Whisper models.
- Reuse already initialized models.
- Show busy states.
- Allow the user to stop or cancel operations.
- If needed, temporarily reduce camera-preview rendering quality during heavy local inference.

Do not promise 60 FPS during model initialization on all devices.

### Offline Behavior

After assets are cached, Whisper transcription should work without an internet connection where browser storage and the selected runtime permit.

For Browser Native, offline operation depends on local language-pack support.

The entire application need not be fully offline unless a service worker and all required assets have been configured accordingly.

Do not conflate "local inference" with "guaranteed offline web application."

---

## 12. Settings

Add a "Voice" section to application settings.

Options:

**Speech Engine**

- Whisper Local
- Browser Native Local

**Language**

- German
- English

**Whisper Model**

- Tiny Multilingual
- Base Multilingual, if installed/supported

**Processing Device**

- Automatic
- WebGPU, if supported
- WASM/CPU, if supported

**Storage**

- Model cache status
- Clear downloaded model cache

**Privacy**

- Explain local processing.
- Explain model downloads.
- Explain that confirmed Director Notes may be sent to Nebius.

Use localStorage for lightweight preferences.

Use appropriate browser caching for model files.

Never put raw microphone recordings or large model binaries into localStorage.

---

## 13. Automated and Manual Tests

Implement tests for:

- Engine selection.
- Engine capability detection.
- Missing WebGPU fallback.
- Native local API unavailable.
- Native language-pack status.
- Model initialization failure.
- Microphone permission denial.
- Start/stop recording.
- Cancel recording.
- Transcript replacement and editing.
- Language switching.
- Transcript persistence during engine switching.
- Prevention of unconfirmed command execution.
- Director Notes submission.
- Actor Q&A versus scene mutation.
- Table-slam cue creation.
- Reaction offset modification.
- Persistent scene changes.
- No audio upload by STT components.
- Static deployment.

Automated tests may use mocked transcription results to test interface and integration logic.

However, the final acceptance test must use real microphone input and real recognition engines.

---

## 14. Acceptance Criteria

The feature is complete when:

- [ ] The Director panel accepts typing and voice input.
- [ ] Two speech engines are selectable.
- [ ] Whisper runs locally in the browser.
- [ ] Browser Native uses strictly on-device recognition.
- [ ] Unsupported native recognition is clearly indicated.
- [ ] German and English can be selected.
- [ ] Whisper model download and initialization are visible.
- [ ] Models are cached when supported.
- [ ] Recording can be started, stopped and cancelled.
- [ ] Recognized text appears in the existing editable Director Notes input.
- [ ] Transcription never executes a command automatically.
- [ ] Nebius receives only explicitly submitted text.
- [ ] The scene continues to work without a Nebius API key.
- [ ] Voice directions can create and modify validated reaction rules.
- [ ] Scene 90 table-slam voice demo works end-to-end.
- [ ] All reaction rules remain deterministic during playback.
- [ ] Microphone access is properly released.
- [ ] The feature works on the deployed static GitHub Pages application.

**Browser Native acceptance qualification:** The local engine must be genuinely implemented and work on at least one documented compatible browser/environment. It is acceptable for unsupported browsers to disable it gracefully. Do not claim universal browser support.

---

## 15. Implementation Sequence

### Phase 1 — Shared Voice Interface

Build the microphone UI and shared SpeechEngine abstraction.

Connect successful transcription to the existing Director Notes text field.

### Phase 2 — Browser Native Local

Implement on-device capability detection, language-pack management and local recognition.

Do not allow remote recognition fallback.

### Phase 3 — Whisper Local

Integrate Transformers.js, a verified multilingual Whisper model, local inference, model caching and worker execution.

### Phase 4 — Director Notes Integration

Connect both engines to the existing validated Nebius instruction workflow.

Ensure actor Q&A and scene-changing commands use the appropriate existing behavior.

### Phase 5 — Scene 90 Validation

Test natural-language voice instructions against Lackner's table-slam, the phone-reaching actors and persistent reaction rules.

### Phase 6 — Deployment

Commit and push changes to the existing GitHub repository.

Deploy to GitHub Pages.

Verify both engines in supported browsers and document compatibility.

---

## 16. Final Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Updated live GitHub Pages URL.
3. Demonstration of Whisper Local.
4. Demonstration of Browser Native Local on a supported browser.
5. German and English transcription examples.
6. Scene 90 voice-direction demonstration.
7. Browser compatibility notes.
8. Model download/cache behavior.
9. Privacy and security notes.
10. Known limitations and incomplete requirements.

Do not mark Browser Native as working unless true on-device recognition has been verified.

Do not mark Whisper as working if transcription relies on a remote STT API.

### Final Instruction

Implement Voice Director as an additional input method for the existing agentic filmmaking system.

Do not build a second directing architecture.

**Speech → Editable Transcript → Existing LLM Interpreter → Validated Scene Changes → Deterministic Playback.**

Preserve every existing requirement for Scene 90, synchronized actor reactions, persistent notes, timeline scrubbing and four-camera monitoring.

The director should be able to speak naturally to the virtual actors, approve the resulting instructions and immediately observe the revised performance.
