---
status: archived
title: "PRD Addendum v10.2 — Actor Voices, Dialogue Playback & Word-Level Synchronization"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v10.2 — Actor Voices, Dialogue Playback & Word-Level Synchronization

**Project:** Agentic Previs  
**Type:** Incremental Feature Extension  
**Priority:** P1 — Core Rehearsal Experience  
**Status:** Extend the existing application  
**Technology:** Vanilla JavaScript, HTML, CSS, Three.js, Web Speech API, Web Audio API  
**Deployment:** Existing GitHub Pages application  
**Backend:** No additional backend required  
**AI Providers:** Reuse the AI Provider Manager from v10.1  
**Reference Scenario:** KREUZZUG — Scene 90

---

## 1. Executive Summary

Extend Agentic Previs with an integrated actor voice and dialogue synchronization system.

Actors must be able to speak their screenplay dialogue aloud.

While dialogue is being delivered, the existing on-screen text overlay should subtly indicate which words have already been spoken and which words are still upcoming.

The application must offer two user-selectable speech modes:

**Browser Voice**

Uses the browser's speech synthesis capabilities for immediate rehearsal.

**Generated Voice**

Uses generated audio clips from a configured Text-to-Speech provider for reproducible dialogue delivery, persistent Takes and precise timeline playback.

Both modes must use the same:

- Screenplay dialogue.
- Character identities.
- Scene timeline.
- Director Notes.
- Dialogue markers.
- Word highlighting system.
- Event dependencies.
- Camera views.

The director can switch modes without changing the scene's underlying authored dialogue.

**The primary goal is to hear actors speak and follow their dialogue progress while maintaining control over blocking, reactions, timing and rehearsal.**

This must feel like a natural extension of the existing application, not a separate audio production tool.

---

## 2. Product Principles

### 2.1 One Dialogue System, Two Speech Engines

Do not create two separate dialogue implementations.

Browser Voice and Generated Voice are alternative audio providers for the same dialogue model.

### 2.2 Minimal, Elegant UX

The main interface should expose a small two-option mode selector.

Do not crowd the Stage or Director workspace with API settings, alignment controls or technical metadata.

### 2.3 Audio and Text Must Agree

The dialogue overlay must represent the actual audio playback position whenever reliable timing information is available.

If precise word timing is unavailable, show an estimated progression rather than claiming exact synchronization.

### 2.4 The Scene Timeline Remains Authoritative

Dialogue playback follows the canonical scene timeline.

When the director pauses, seeks or switches Takes, the dialogue system must reconcile its audio state with the selected scene time.

Browser Voice limitations must be made explicit rather than hidden.

### 2.5 No Unapproved Screenplay Changes

Voice generation must not rewrite dialogue.

Any changes to wording require an explicit screenplay revision.

### 2.6 No New Backend

Maintain compatibility with static GitHub Pages hosting.

Generated Voice must work with browser-compatible provider APIs where direct access is allowed.

If a provider is inaccessible or unsafe for browser-direct use, explain the limitation.

Do not introduce an undisclosed proxy or cloud relay.

---

## 3. Main User Experience

### 3.1 Voice Mode Switch

In the Director and Dialogue interfaces, provide a compact segmented control:

`Browser Voice | Generated Voice`

The selected mode should be visually clear.

Changing modes must not require navigating away from the scene.

### 3.2 Primary User Flow

1. Open Scene 90.
2. Select an actor or play the scene.
3. Choose Browser Voice or Generated Voice.
4. Press Play.
5. The actor speaks their dialogue.
6. The dialogue overlay highlights spoken text.
7. Blocking and reactions occur according to their cues.
8. The director can pause, seek and repeat the scene.

### 3.3 Mode Switching

When switching modes during playback:

1. Stop or fade out the current speech engine safely.
2. Preserve the current scene time.
3. Resolve the corresponding audio state in the target mode.
4. Resume where supported.
5. Update the visible mode.

If the target mode cannot resume precisely, explain the limitation and offer an appropriate restart point.

Never allow two engines to speak the same dialogue simultaneously.

### 3.4 Mode Persistence

Remember the preferred speech mode in project or local application settings.

Do not store secrets with the preference.

### 3.5 No Voice Available

If a selected mode cannot produce audio:

- Preserve dialogue text.
- Keep timeline and scene controls available.
- Show a concise explanation.
- Offer the other mode where appropriate.

Never silently claim an actor is speaking when no audio is playing.

---

## 4. Visual Design

### 4.1 Existing Dialogue Overlay

Retain the established dialogue overlay layout.

Preserve:

- Actor names.
- Existing text positioning.
- Line breaks.
- Readability.
- Scene context.

The new feature should feel like a refinement.

### 4.2 Spoken-Word Highlighting

Use three visual states:

**Spoken**

Muted warm white or subtle amber.

**Current**

Slightly brighter or modestly emphasized.

**Upcoming**

Neutral gray.

Avoid flashing effects, bouncing words and excessive animation.

### 4.3 Color Accessibility

Do not rely on color alone.

Offer optional additional distinction through:

- Font weight.
- Underline for current word.
- Small progress indicator.

Respect reduced-motion preferences.

### 4.4 Overlay Settings

Provide:

- Dialogue overlay on/off.
- Word highlighting on/off.
- Optional progress bar.
- Text size.
- Color preset.
- Show speaker name.

Keep advanced settings in a secondary panel.

### 4.5 Timing Quality Indicator

Only display timing-quality information when relevant.

Examples:

- Word aligned.
- Phrase aligned.
- Estimated.
- Timing unavailable.

This information may appear in the Dialogue Inspector rather than occupying the main overlay.

### 4.6 Mobile and Camera Views

Support the same overlay in:

- Stage.
- Director.
- Camera Studio.
- iPhone Viewfinder, where practical.

Overlays should be independently toggleable per view.

Avoid reducing the useful camera image area.

---

## 5. Browser Voice Mode

### 5.1 Technology

Use the browser Web Speech API:

- `speechSynthesis`
- `SpeechSynthesisUtterance`
- Available system voices

### 5.2 Voice Assignment

Allow assigning a browser voice to each character.

Store:

- Character ID.
- Language.
- Preferred voice identifier.
- Speaking rate.
- Pitch.
- Volume.

### 5.3 Voice Availability

Detect available voices dynamically.

Voice availability depends on the operating system, browser and installed voice packages.

Do not assume the same voice exists on all devices.

If a saved voice is unavailable:

- Show the unavailable assignment.
- Allow choosing another voice.
- Do not silently substitute an unexpected voice without indication.

### 5.4 Character Defaults

Scene 90 characters should receive initial voice assignments where compatible voices are available.

Characters must be distinguishable during dialogue.

These assignments may be edited by the director.

### 5.5 Browser Voice Controls

Support:

- Play.
- Stop.
- Pause/resume where the platform reliably supports it.
- Speaking rate.
- Pitch.
- Volume.
- Voice selection.

### 5.6 Word Boundaries

Use available `boundary` events and character indices to update text highlighting.

Do not assume every browser/voice combination provides accurate word events.

### 5.7 Timing Fallback

If word boundaries are missing or unreliable:

- Use estimated progression derived from the resolved dialogue interval.
- Label it as estimated in the Inspector.
- Keep the spoken-text overlay useful.

Do not use estimated timing as a verified word-level cue.

### 5.8 Seeking Limitations

Browser speech synthesis does not offer general sample-accurate seeking within an utterance.

For unsupported seeks, use a documented fallback such as:

- Cancel current utterance.
- Restart at the nearest supported phrase or line boundary.
- Reconcile the remaining scene playback.

Never promise accurate mid-word scrubbing in Browser Voice mode.

### 5.9 Speech Scheduling

Prevent duplicate utterances.

Ensure that timeline evaluation, repeated seeks and UI rerenders do not accidentally enqueue the same line multiple times.

### 5.10 Browser Voice Availability

Provide a graceful fallback when:

- Speech synthesis is unsupported.
- No suitable voice is installed.
- Speech permission or activation behavior prevents playback.
- The browser interrupts speech.

---

## 6. Generated Voice Mode

### 6.1 Objective

Generate audio clips for character dialogue and reuse them during rehearsal.

Generated Voice is the preferred mode for:

- Reproducible Takes.
- Precise audio scrubbing.
- Word alignment.
- Dialogue-related cues.
- Animatic export.

### 6.2 TTS Provider Configuration

Extend v10.1 AI Provider Manager with a dedicated **Voice Providers** section.

LLM and TTS configuration must remain logically separate.

A configured LLM provider does not automatically imply TTS support.

### 6.3 Provider Profiles

Allow users to configure a TTS profile containing:

- Provider.
- API endpoint.
- API key, if needed.
- Model.
- Voice ID.
- Language.
- Optional generation instructions.
- Supported output format.

Provide a tested OpenAI speech-generation adapter.

Allow additional compatible providers when their endpoints, response formats and browser support have been verified.

Do not assume every OpenAI-compatible chat endpoint also supports speech synthesis.

### 6.4 Generation Workflow

For each dialogue line:

1. Resolve the screenplay text.
2. Resolve the character voice assignment.
3. Resolve the active Take's delivery settings.
4. Create a TTS request.
5. Receive the generated audio.
6. Decode or validate the audio.
7. Determine the actual audio duration.
8. Create or obtain alignment metadata.
9. Save the generated asset in the browser project cache.
10. Make the line available for playback.

### 6.5 Generation Controls

In Generated Voice mode, provide:

- Generate Missing Lines.
- Regenerate Selected Line.
- Regenerate Actor Dialogue.
- Regenerate Take Dialogue.
- Cancel Generation.

These actions belong in the Dialogue Inspector or a generation panel, not the main overlay.

### 6.6 Generation Status

Show concise states:

- Not generated.
- Generating.
- Ready.
- Outdated.
- Failed.

Do not show Ready before the audio is actually accessible.

### 6.7 Preview Before Apply

When changing a character's voice or delivery:

- Preview the proposed voice.
- Review settings.
- Generate a replacement if approved.

Do not overwrite an existing approved recording without confirmation.

### 6.8 Provider Errors

Handle:

- Invalid API key.
- Missing TTS permission.
- CORS restrictions.
- Model not available.
- Rate limit.
- Insufficient balance.
- Unsupported language.
- Invalid audio response.
- Network interruption.

Keep existing generated clips usable when a provider becomes unavailable.

### 6.9 No Forced Generation

A director should be able to continue using Browser Voice without generating or paying for audio.

Generated Voice must remain optional.

---

## 7. Dialogue Timing Architecture

### 7.1 Single Dialogue Entity

Each screenplay dialogue line must have a stable identifier.

Store:

- Dialogue line ID.
- Character ID.
- Original text.
- Source revision.
- Timing references.
- Take-specific delivery configuration.
- Voice asset reference.
- Alignment reference.

### 7.2 Separate Authored Timing and Generated Audio

Distinguish between:

**Authored Dialogue Timing**

The director's intended placement of dialogue in the scene.

**Actual Audio Timing**

The duration and word positions of the chosen voice output.

**Resolved Timeline Timing**

The final timing after validating how dialogue fits the active Take.

Do not silently treat these three values as identical.

### 7.3 Duration Conflicts

If a generated line takes longer than the available dialogue slot:

- Show a timing conflict.
- Offer an approved duration adjustment.
- Offer regeneration with revised delivery settings.
- Offer an alternative timing choice.

Do not automatically speed up audio or move unrelated cues without approval.

### 7.4 Timeline Authority

The resolved dialogue schedule controls when audio should be played.

The active audio playback position controls highlighting when reliable alignment exists.

Use explicit synchronization rules to prevent drift.

### 7.5 Canonical Scene Evaluation

A direct seek to time T must reconstruct:

- Active dialogue line.
- Speaker.
- Intended audio offset.
- Current word or phrase.
- Relevant dialogue marker.
- Actor/action state.

The scene evaluator must not depend on speech callbacks having occurred during previous playback.

---

## 8. Word-Level Synchronization

### 8.1 Objective

Highlight spoken words in a way that corresponds to the actual voice playback.

### 8.2 Timing Sources

Use timing data in this priority order:

1. Verified provider-supplied word timestamps.
2. Word alignment derived from the actual generated audio using a dedicated alignment process.
3. Phrase-level timestamps where word-level timing is unavailable.
4. Estimated text progression as a fallback.

### 8.3 Alignment Is Separate from TTS

Do not assume a provider returns word timings merely because it generates audio.

If word-level alignment is not supported directly, implement an independent validated alignment path or clearly use the estimated fallback.

### 8.4 Alignment Data

Illustrative structure:

```json
{
  "dialogueId": "lackner_line_12",
  "audioAssetId": "audio_abc123",
  "quality": "aligned",
  "words": [
    {
      "text": "Wir",
      "startMs": 0,
      "endMs": 220
    },
    {
      "text": "müssen",
      "startMs": 220,
      "endMs": 690
    }
  ]
}
```

Values are illustrative.

### 8.5 Text Integrity

Alignment tokens must reference the original screenplay text.

Preserve punctuation, whitespace and source text.

Do not replace the screenplay with a transcription of the generated audio.

### 8.6 Tokenization

Handle:

- German punctuation.
- English punctuation.
- Compound words.
- Hyphenation.
- Quoted phrases.
- Repeated words.
- Line breaks.

Use stable token indices or source offsets.

Do not use a simple search for the first occurrence of a word when it appears multiple times.

### 8.7 Word Progress States

At each resolved audio position:

- Words before the position are marked spoken.
- The current word is emphasized.
- Later words remain unspoken.

During pauses, highlighting must remain stable.

### 8.8 Estimated Timing

If timing is only estimated:

- Avoid false precision.
- Prefer conservative word-boundary transitions.
- Keep the display readable.
- Do not allow estimated timestamps to silently become authoritative cue markers.

---

## 9. Playback and Scrubbing

### 9.1 Generated Audio Playback

Use Web Audio or an appropriate browser media playback implementation.

Support:

- Start.
- Pause.
- Resume.
- Seek.
- Stop.
- Volume.
- Replay.

### 9.2 Audio Offsets

For a seek into the middle of a generated clip, begin playback from the corresponding audio offset.

Avoid replaying the line from its beginning when accurate clip-offset playback is available.

### 9.3 Playback Drift

Maintain a consistent relationship between the scene clock and the audio clock.

Detect and correct meaningful drift.

Avoid continuously resetting audio for very small timing deviations.

### 9.4 Backward Scrubbing

When scrubbing backward:

- Stop or suspend current audio.
- Resolve the new dialogue offset.
- Update highlighting immediately.
- Resume audio only when playback is active.

Do not play the dialogue backward.

### 9.5 Rapid Seeking

Handle repeated rapid seeks without:

- Overlapping utterances.
- Stale audio.
- Duplicate words.
- Orphaned scheduled sounds.
- Accumulating media nodes.

### 9.6 Autoplay Restrictions

Respect browser audio activation requirements.

A user gesture may be required before playback begins.

Show an understandable "Enable Audio" control when necessary.

Do not disguise browser restrictions as a provider failure.

---

## 10. Character Voice Profiles

### 10.1 Voice Inspector

Each actor receives a compact Voice section.

Display:

- Voice mode.
- Assigned browser voice.
- Assigned generated voice.
- Language.
- Delivery rate.
- Volume.
- Preview button.

### 10.2 Main UI

Only show the current effective voice and selected mode in the primary actor controls.

Keep advanced configuration collapsed.

### 10.3 Character Consistency

A character should retain a consistent voice throughout a Take unless the director explicitly changes it.

### 10.4 Language Support

Support German and English dialogue.

The system must handle mixed-language scenes without assuming that a single voice supports all languages equally well.

### 10.5 Voice Preview

Provide a short sample using clearly identified sample text or an existing dialogue line.

Do not generate audio repeatedly without the director's knowledge.

### 10.6 Voice Availability Across Devices

Browser voices may differ between desktop and iPhone.

Show the effective selected voice separately on each device when necessary.

Generated clips should provide consistent audio when transferred or loaded from the same asset.

---

## 11. Speaking Direction

Extend Director Notes with speech-related commands.

Examples:

- "Lackner, speak more slowly."
- "Pause before the word 'handeln'."
- "Falk, deliver your next line more nervously."
- "Rothier, wait until Lackner finishes before speaking."

### 11.1 Structured Proposals

The LLM should convert these requests into editable settings or actions.

Do not ask the LLM to control audio playback frame by frame.

### 11.2 Browser Voice Limitations

Support only voice controls actually provided by the browser.

If a request requires an unsupported expressive delivery style, explain the limitation.

### 11.3 Generated Voice Direction

Where supported by the selected TTS provider, pass:

- Delivery instructions.
- Speaking rate.
- Style.
- Language.
- Pauses.

Do not assume all TTS providers support emotional direction or SSML.

### 11.4 Regeneration

Changes to generated delivery that alter the audio must mark the existing clip as outdated and offer regeneration.

Do not silently keep old audio while claiming the new direction is being performed.

### 11.5 Take-Specific Delivery

A different Take may use:

- Different speaking rate.
- Different pauses.
- Different emotional delivery.
- Different audio generation.

The original screenplay text remains shared unless a separate source revision is explicitly created.

---

## 12. Dialogue-Linked Cues

### 12.1 Word and Phrase Markers

Allow semantic cues to reference dialogue tokens or phrases.

Example:

"Falk begins moving when Lackner says 'handeln'."

### 12.2 Stable References

A cue must reference:

- Dialogue line ID.
- Token range or phrase marker.
- Intended timing source.
- Optional offset.

Do not anchor cues using a fragile plain-text lookup during every playback.

### 12.3 Alignment Quality

A cue requiring precise word timing must use verified timing data.

If only estimated timing is available:

- Mark the cue as approximate.
- Warn the director.
- Offer phrase or line boundaries as alternatives.

### 12.4 Retiming

If a line is regenerated and the target word occurs later:

- Recompute the relevant marker time.
- Update dependent actor actions.
- Revalidate the scene.

### 12.5 Missing Text

If a screenplay revision removes the referenced phrase, report the broken reference.

Do not silently substitute another phrase.

### 12.6 Scene 90 Table Impact

Lackner's table-slam cue remains anchored to its physical contact event.

Do not replace that contact marker with an approximate dialogue timing.

Dialogue markers may trigger additional actions but must not invalidate the existing contact-based reaction architecture.

---

## 13. Takes Integration

### 13.1 Take-Specific Voices

Allow different generated audio per Take.

### 13.2 Shared Audio

Identical dialogue lines with identical effective voice settings may reuse generated clips.

### 13.3 Cache Identity

Audio cache keys should reflect:

- Source text revision or hash.
- Provider.
- Model.
- Voice.
- Language.
- Delivery configuration.
- Relevant synthesis parameters.

### 13.4 Take Switching

Switching Takes must:

- Stop stale audio.
- Resolve the new Take's dialogue schedule.
- Select the correct voice asset.
- Update the text overlay.
- Preserve deterministic actor state.

### 13.5 Comparisons

When comparing Takes, support separate audio tracks with an explicit listening policy.

For example:

- Listen to Take A.
- Listen to Take B.
- Mute both.

Do not automatically play two competing dialogue tracks at full volume during side-by-side comparison.

---

## 14. Camera Studio and iPhone Viewfinder

### 14.1 Shared Dialogue State

Camera Studio and iPhone Viewfinder must display the same semantic dialogue position as the desktop scene.

### 14.2 Overlay Rendering

Allow dialogue overlays to be enabled or disabled independently in each view.

### 14.3 Audio Output Ownership

Prevent duplicate audio from multiple devices.

Default connected sessions to a single selected audio-output device.

Provide explicit output choices where supported:

- Desktop.
- iPhone.
- Muted.

If audio is played on the iPhone, the device must have access to the relevant audio asset or use its own supported speech engine.

### 14.4 Browser Voice Differences

Do not claim that Browser Voice sounds identical on desktop and iPhone.

The system should remain synchronized at the semantic line level even when device speech implementations differ.

### 14.5 Screenshot and Export

Dialogue overlays should be excluded from clean camera captures by default.

Allow an annotated preview export with dialogue if requested.

---

## 15. Scene Health Integration

Add dialogue validation checks.

### Required Checks

- Missing voice assignment.
- Unavailable browser voice.
- Missing generated audio.
- Outdated generated audio.
- Missing alignment.
- Invalid word timing.
- Dialogue/audio duration conflict.
- Invalid cue token reference.
- Missing dialogue line.
- Overlapping dialogue with unsupported playback configuration.
- Broken Take audio reference.
- Missing cached audio asset.

### Severity

Do not treat a missing generated clip as an error when the active mode is Browser Voice and the clip is unnecessary.

Use mode-aware validation.

### Readiness

The Production Readiness Report should distinguish:

- Dialogue text available.
- Audio available.
- Audio aligned.
- Timing estimated.
- Dialogue cues verified.

Do not mark speech alignment as verified when only proportional text highlighting is available.

---

## 16. Browser Storage and Audio Cache

### 16.1 Generated Audio Storage

Use browser storage appropriate for binary audio data, such as IndexedDB.

Avoid storing large audio files as base64 strings in localStorage.

### 16.2 Cache Management

Provide:

- Cache usage indicator.
- Clear unused audio.
- Regenerate missing audio.
- Remove selected voice asset.

### 16.3 Persistence

Generated audio should remain available after a page refresh when browser storage permits.

### 16.4 Browser Eviction

Browser storage can be cleared or evicted.

Handle missing cached assets gracefully.

### 16.5 Project Export

Project JSON should contain audio metadata and references.

For portable exports, provide an explicit option to include generated audio files in a package.

Do not export API keys.

### 16.6 Provider Terms

Respect the configured TTS provider's applicable usage and redistribution terms.

Do not assume all generated voice assets have identical licensing or sharing rights.

---

## 17. Credential Security

The Voice Provider Manager must follow v10.1 security requirements.

- No API keys in source code.
- No credentials in Git commits.
- No credentials in scene exports.
- No keys transmitted through the Viewfinder.
- No credentials in error logs.
- Session-memory storage by default.
- Explicit consent for any persistent key storage.

A browser-only implementation cannot fully protect secrets from local scripts or browser-profile access.

If a provider forbids browser-direct secret-key usage, report the limitation.

Do not introduce a hidden proxy.

---

## 18. User Experience Details

### 18.1 Default Mode

Default to Browser Voice for first-time users.

Generated Voice is an explicit choice.

### 18.2 Progressive Disclosure

In the normal Director workspace, show only:

- Browser Voice / Generated Voice.
- Current voice.
- Mute.
- Relevant dialogue progress.

Show advanced controls only when a character or dialogue line is selected.

### 18.3 Generated Voice Empty State

When Generated Voice has no available clips:

Display:

"Generate dialogue audio to enable this mode."

Provide a clear generation action.

Do not show an overwhelming setup wizard unless the user needs to configure a provider.

### 18.4 Generation Confirmation

Before generating many lines, show:

- Number of lines.
- Selected provider/model.
- Selected actors.
- Whether existing clips will be reused.
- Whether regeneration may incur API costs.

Do not silently launch a large batch of paid requests.

### 18.5 Mode Switching During Editing

Switching modes must not reset:

- Active actor.
- Scene time.
- Active Take.
- Selected camera.
- Blocking inspector.
- Director Notes draft.

### 18.6 Accessibility

Support:

- Keyboard operation.
- Clear focus states.
- Adjustable text size.
- High-contrast text preset.
- Reduced motion.
- Captions without audio.

The application must remain usable when audio is muted or unavailable.

---

## 19. Technical Architecture

### 19.1 Unified Speech Provider Interface

Conceptual API:

```typescript
interface DialogueVoiceEngine {
  id: "browser" | "generated";

  prepare(
    dialogueId: string,
    takeId: string
  ): Promise<void>;

  playAt(
    dialogueId: string,
    offsetMs: number
  ): Promise<void>;

  pause(): void;

  stop(): void;

  getPlaybackPosition(): number | null;

  getTimingQuality():
    | "word"
    | "phrase"
    | "estimated"
    | "unavailable";
}
```

Exact implementation may vary.

Browser Voice must be allowed to report unsupported playback offsets rather than falsely implementing precise seeking.

### 19.2 Provider Implementations

Implement:

- `BrowserSpeechEngine`
- `GeneratedAudioEngine`

### 19.3 Shared Coordination

Introduce a lightweight `DialoguePlaybackController`.

Responsibilities:

- Select active engine.
- Resolve active dialogue.
- Coordinate scene time.
- Start and stop speech.
- Prevent duplicate playback.
- Update visible progress.
- Handle seeks.
- Manage mode switching.

### 19.4 Separation of Responsibilities

**Scene Model**

Stores dialogue and authored timing.

**Compiled Timeline**

Resolves dialogue and event timing.

**Voice Engine**

Produces or plays speech.

**Alignment Layer**

Provides word and phrase timing.

**Overlay**

Displays the dialogue and current progress.

Do not let the overlay itself become a timing authority.

### 19.5 Generation Jobs

Generated Voice jobs should have explicit state and cancellation support.

A completed response must not overwrite a newer request for the same line.

Use stable job IDs and current-version checks.

### 19.6 No Playback-Time LLM Calls

Never call a language model merely to determine which word is currently highlighted.

Playback must operate using precomputed metadata and local timing.

---

## 20. Scene 90 — Mandatory Acceptance Tests

### Test A — Browser Voice

Load Scene 90.

Select Browser Voice.

Play Lackner's dialogue.

Expected:

- Audible browser speech.
- Correct speaker attribution.
- Existing dialogue overlay remains visible.
- Spoken progress is highlighted.
- Timing limitations are accurately represented.

### Test B — Generated Voice

Configure a supported TTS provider.

Generate Lackner's dialogue.

Expected:

- Audio is generated successfully.
- Audio can be previewed.
- Audio duration is recorded.
- The clip is cached.
- The line plays during scene rehearsal.

### Test C — Switch Modes

Play a line in Browser Voice.

Switch to Generated Voice.

Expected:

- Browser speech stops.
- Generated audio becomes active.
- No double speech occurs.
- Scene and Take selections remain unchanged.

### Test D — Pause

Pause a dialogue line.

Expected:

- Audio stops or pauses appropriately.
- Highlighting stops.
- Actor and timeline state remain consistent.

### Test E — Seek

Seek into the middle of a generated line.

Expected:

- Playback resumes near the requested audio offset.
- Highlighting reflects the aligned position.
- Previously spoken words are visually distinguished.

### Test F — Backward Scrub

Scrub backward across the same line.

Expected:

- Text highlighting reverses correctly.
- No duplicate playback starts while scrubbing.
- Audio resumes correctly when Play is pressed.

### Test G — Different Takes

Assign different speech delivery in Take A and Take B.

Expected:

- Correct voice assets and durations are selected.
- Take switching does not leak audio from the previous Take.
- Timeline references remain valid.

### Test H — Dialogue Cue

Create a movement cue anchored to a specific word in a dialogue line.

Expected:

- The cue resolves from valid timing data.
- The associated movement begins at the expected time.
- If timing is estimated, the system labels the cue accordingly.

### Test I — Table-Slam

Play Lackner's table-slam sequence with speech enabled.

Expected:

- The physical impact marker remains authoritative.
- Phone-reaching actors freeze correctly.
- Prop ownership remains correct.
- Voice playback does not alter cue timing unexpectedly.

### Test J — Multiple Speakers

Create overlapping dialogue from two actors.

Expected:

- Both lines maintain separate timing.
- Each overlay corresponds to the correct speaker.
- The selected engine's actual overlap limitations are respected.

### Test K — iPhone Viewfinder

Connect the iPhone through the existing WebRTC workflow.

Expected:

- Same dialogue line and scene time.
- Correct visible highlighting.
- No unintended duplicate audio.

### Test L — Cache Persistence

Generate audio, save the project and reload.

Expected:

- Cached audio is reused when available.
- Missing cache entries are detected.
- Regeneration remains possible.

### Test M — Provider Failure

Simulate a failed TTS request.

Expected:

- Existing scene data remains intact.
- Clear error is shown.
- Browser Voice remains selectable.

### Test N — Browser Voice Fallback

Use a browser/voice combination without reliable word-boundary events.

Expected:

- Estimated highlighting is available.
- No false claim of word-accurate synchronization.
- Scene playback remains usable.

---

## 21. Acceptance Criteria

- [ ] Existing dialogue overlays remain functional.
- [ ] Browser Voice mode is available.
- [ ] Generated Voice mode is available.
- [ ] Users can switch modes from a compact control.
- [ ] Switching modes does not alter scene data.
- [ ] Actors can have individual voice assignments.
- [ ] Browser voices are discovered dynamically.
- [ ] Generated Voice uses configurable TTS providers.
- [ ] TTS providers are separate from LLM providers.
- [ ] Dialogue audio can be generated and cached.
- [ ] Spoken words are subtly highlighted.
- [ ] Unspoken words remain distinguishable.
- [ ] Actual alignment is used when available.
- [ ] Estimated timing is labeled accurately.
- [ ] Play, pause and replay work.
- [ ] Generated audio supports seeking.
- [ ] Backward scrubbing updates text correctly.
- [ ] No duplicate audio plays during mode switching.
- [ ] Take-specific audio works.
- [ ] Dialogue word/phrase cues are supported.
- [ ] Dialogue-related cues remain deterministic.
- [ ] Scene 90 table-slam behavior remains correct.
- [ ] Camera Studio remains synchronized.
- [ ] iPhone Viewfinder remains synchronized.
- [ ] Speech can be muted.
- [ ] Overlay highlighting can be disabled.
- [ ] Missing or outdated audio is detected.
- [ ] API credentials remain protected according to v10.1.
- [ ] No additional backend is required.
- [ ] GitHub Pages deployment remains functional.

---

## 22. Implementation Milestones

### Milestone 1 — Unified Dialogue Model

Connect existing screenplay lines and timing to a common voice-playback abstraction.

### Milestone 2 — Browser Voice

Implement voice discovery, actor assignments, playback and best-available word highlighting.

### Milestone 3 — Elegant Mode Selector

Add the two-mode control to the existing Director and Dialogue UX.

### Milestone 4 — Generated Voice Adapter

Extend the AI Provider Manager with dedicated TTS configuration.

Implement a tested generated-audio provider.

### Milestone 5 — Audio Generation and Cache

Generate, decode, validate and cache voice clips.

### Milestone 6 — Alignment

Support verified timing metadata, phrase-level timing and estimated fallback.

### Milestone 7 — Timeline Integration

Implement generated-audio seeking, scrubbing, pause and playback synchronization.

### Milestone 8 — Director Notes

Support voice delivery changes, pausing and dialogue-linked cues.

### Milestone 9 — Takes and Camera Views

Integrate Take-specific voices, Camera Studio overlays and mobile Viewfinder synchronization.

### Milestone 10 — Scene Health

Add voice availability, timing, cache and alignment validation.

### Milestone 11 — Scene 90 Regression Tests

Test actor dialogue alongside Blocking, Smart Props, table-slam reaction rules and four-camera playback.

### Milestone 12 — Deployment

Commit and push changes to the existing repository.

Verify the live GitHub Pages application on desktop and iPhone.

---

## 23. Required Deliverables

Devin must provide:

1. Updated GitHub repository URL.
2. Live GitHub Pages URL.
3. Working Browser Voice mode.
4. Working Generated Voice mode.
5. Functional and visually polished mode switch.
6. Actor-specific voice assignments.
7. Demonstration of spoken-text highlighting.
8. Demonstration of generated-audio caching.
9. Demonstration of pausing and seeking.
10. Evidence of timing quality and alignment behavior.
11. Demonstration of a Take-specific voice variation.
12. Demonstration of a dialogue-linked blocking cue.
13. Scene 90 table-slam regression results.
14. Desktop and iPhone compatibility results.
15. Known provider and browser limitations.
16. Explicit incomplete-requirements list.

A button that changes its label without changing the actual speech engine does not satisfy acceptance.

A generated audio clip with guessed word boundaries must not be presented as verified word alignment.

---

## 24. Definition of Done

The director opens Scene 90.

Lackner begins speaking.

His dialogue appears on screen.

As the line progresses, the spoken words become subtly highlighted.

The director can hear the character speaking.

The director switches from Browser Voice to Generated Voice without leaving the scene or changing the screenplay.

In Generated Voice mode, the director can:

1. Select a character voice.
2. Generate and preview the dialogue.
3. Replay the line.
4. Pause and seek within it.
5. See the correct text progression.
6. Change the delivery for another Take.
7. Anchor an actor action to a specific dialogue phrase.
8. Replay the full scene with synchronized blocking, props and cameras.

The system must preserve the existing deterministic scene evaluation and semantic table-impact cue.

### Final Instruction to Devin

Implement this as a unified extension of the existing Agentic Previs dialogue system.

Preserve all existing screenplay, Blocking, Smart Prop, Timeline, Take, Camera Studio and iPhone Viewfinder functionality.

Do not build separate dialogue timelines for Browser Voice and Generated Voice.

Do not introduce a hidden backend.

Keep the primary UX minimal: one elegant mode switch, a readable dialogue overlay and contextual voice settings.

**The director should be able to hear the scene, see exactly where the dialogue is, and coordinate actor performance with spoken words — without thinking about the underlying speech technology.**
