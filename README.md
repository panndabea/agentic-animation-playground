# Agentic Animation Playground

**Documentation:** <https://panndabea.github.io/agentic-animation-playground/docs/> — guides for filmmakers, developers and AI agents (source in [`docs/`](docs/); agents start at [`AGENTS.md`](AGENTS.md)).

A static, browser-only 3D playground for **looking at real humanoid animations**
and **directing up to twelve actors** that react to each other through semantic
cues — deterministically, so every scrub of the timeline shows the same scene.
An optional AI Director (Nebius, OpenAI, OpenRouter or any OpenAI-compatible endpoint) turns natural
language into the same structured rules you can also build by hand.

**Live:** https://panndabea.github.io/agentic-animation-playground/

![Demo B — Lena's punch impact triggers Tom's flinch and Mara's look](docs/screenshot.png)

- Three.js r187, vanilla ES modules, no build step, no backend.
- Animations are the free CC0 [Quaternius Universal Animation Library](https://quaternius.itch.io/universal-animation-library) 1 + [2](https://quaternius.itch.io/universal-animation-library-2) (Standard editions): **84 real clips** + T-pose, read from the GLBs at runtime.
- Scene-first workspace: **Szene → Bühne → Inszenierung → Kamera**, a large 3D stage, contextual properties and schedule-derived moments. Library, individual timeline tracks and advanced tools open when needed.

## Script-to-Stage (v4)

On first launch choose **Mit Macbeth anfangen**. Read Shakespeare's complete English Act III, Scene IV, build its candlelit fortress banquet hall in Take A, then create the authored staging in Take B. The source stays unchanged. See the [Macbeth walkthrough](docs/filmmakers/macbeth.md). Imports, empty stages and recent projects remain available.

In **Inszenierung**, select a moment such as **Tischschlag** to jump to its actual compiled event. The inspector shows the selected action, its dialogue cue, editable offset and linked reactions. **Moment abspielen** rehearses a short range. In **Kamera**, select a thumbnail to fill the main monitor, adjust **Brennweite**, or choose **Shot anlegen**. **Vier Kameras** restores the four-monitor wall. All views share the same scene and clock.

- **Script** drawer: the screenplay as a page, scene and revision pickers, Edit → *Save new revision* (the original
  `r1` never changes), import. Click a dialogue line to jump the playhead to it.
- **Breakdown** drawer: *Analyze with AI* (your active AI provider; one structured request) or, for the example, a prepared
  hand-written breakdown. Source text on the left, Cast · Location · Set · Props · Dialogue · Actions · Findings on the
  right; badges show where each statement comes from (in script / AI inference / unresolved / director / asset
  library). Findings can be marked reviewed, kept unresolved or annotated; they never block assembly.
  *Assemble from Breakdown* builds the stage (Scene 90 from its predefined template); missing assets become labelled
  placeholders. After a script edit the breakdown is marked outdated; re-analysis shows the differences to pick from.
- **Besetzung & Objekte** opens the left panel: Scene hierarchy, asset Library (click or drag into the viewport), Animations.
- Selected set pieces and props get a floating inspector with move/rotate/scale gizmo, duplicate and delete.
- The Director prompt includes the actor selected on stage (checkbox to switch off).

Details, verification and limitations: [docs/script-to-stage.md](docs/script-to-stage.md).

![Macbeth breakdown with original source evidence](docs/v4-breakdown.png)

## Using it

| Area | What you can do |
|---|---|
| **Animations** (**Besetzung & Objekte**) | Search, filter by category, ★ favourite. Click a clip to play it on the selected actor; `+` adds it as a timed action at the playhead. Clip controls appear with the library. |
| **Viewport** | Orbit (drag), zoom (wheel), pan (right-drag). Click an actor to select it, drag it to move it. Camera reset, skeleton and grid toggles. |
| **Inspector** (right) | Name, model (male/female mannequin), base animation, emotion tag, personality, position/facing; live semantic state; reactions of / triggered by the actor (with provenance badge: demo, manual, AI, pasted JSON); add/enable/disable/delete rules; edit the selected action (clip, start, speed, repeats, markers). |
| **Timeline** (bottom) | A scene-time slider and key moments; **Spuren aufklappen** reveals actor tracks, derived reactions, markers, voice controls and the cue log. Dragging actions or markers retimes dependent reactions. |
| **AI Director** (**Regie mit AI …** or **•••**) | See below. |
| **Kamera** (top) | Selected main monitor and four camera thumbnails; optional four-monitor wall. See [Camera Studio](#camera-studio). |
| **Top bar / •••** | Four workspace tabs and the Take indicator. The project menu holds Script, Breakdown, Takes, Shots, Health, Voices, AI settings, demos, Viewfinder, add actor, undo/redo, export/import and reset. Space = play/pause. Demos open as new projects. |

### Demos

- **A · Animation gallery** — one actor, every clip, no key needed.
- **B · Group reaction** — Lena throws `Punch_Cross`; at its measured `impact` marker Tom plays `Hit_Knockback` and then looks at Lena, while Mara turns her head to Lena and plays `Idle_No_Loop` (a head shake). Move Lena's action or its marker and both reactions move with it.
- **C · AI Director** — the same three actors and marked punch, no rules: describe the reactions in words.
- **Macbeth · The banquet** — original text → 3D rehearsal set → authored staging in a separate Take.

## Legacy mechanics fixture

![Scene 90 — the reaching officials and the technician freeze at Lackner's table slam](docs/scene90-stage.png)

The Eibsee crisis room (double-height lounge, table with ten chairs, gallery,
stairs, screen, entrance) with ten actors: Lackner, Dr. Kleinkirchner, Falk,
the technician and the officials (Bierpriegl, Rothier, police, fire service,
Red Cross, second disaster coordinator). The former copied screenplay has been removed. Internal regression tests now
use independently written equipment-rehearsal dialogue and stable historical IDs.
The public example is Macbeth.

- **Table slam.** No free clip contains one, so it is composed: an existing
  clip plus a bounded arm/hand IK that puts Lackner's palm on the real
  tabletop. `lackner.table_slam.impact` fires exactly at contact.
- **Freeze.** At the impact the reaching officials, the technician
  (mid-cabling) and the paper sorter freeze in their current skeleton pose;
  held phones and radios keep their place and orientation. Nothing blends back
  to idle; Lackner keeps talking.
- **One scene model.** Timeline drags and Director Notes produce the same
  validated changes with provenance. Reactions are derived from semantic
  markers, so moving the slam moves every reaction. `evaluateSceneAt(scene, t)`
  is deterministic: seeking forwards, backwards or playing through gives the
  same poses and prop ownership.
- **Director Notes** persist with their original text, can be edited,
  disabled and deleted, and work without a key via pasted JSON. Proposals
  computed on an outdated scene revision are rejected.
- **Cameras 90A–90D** (master wide, Lackner close-up, Falk medium, phone
  reaction) carry setup ID, lens, sensor, in/out cue and a note; the Camera
  Studio monitors show which setups are live.
- **Viewfinder** (top bar): full-screen hand-held camera with the frame of
  the chosen sensor (Full Frame 36 × 24 mm or Super 35 27.99 × 19.22 mm).
  Modes: drag + pad, *Gyro* (“3DoF Orientation + Virtual Position”: the phone
  aims, the pad moves — translation is never measured) and *Marker 6DoF*
  (approximate, printed ArUco marker). Lenses 18–85 mm or custom, Fine /
  Normal / Fast move speed, guides (16:9, 2.39, 1.85, thirds, centre, safe
  frame), horizon, height, framing target, PNG still. *Save setup* adds a
  setup (VF1, VF2 …) to the Camera Studio.
- **Connect Viewfinder** (top bar): pairs an iPhone over a WebRTC data
  channel without any server — see [docs/viewfinder.md](docs/viewfinder.md).
  The phone mirrors the desktop scene and clock; *Drop Camera* saves the next
  setup (90E, 90F … in Scene 90) on the desktop, confirmed only after the
  desktop's acknowledgment. Up to 16 setups per scene; the monitors show four.
  For more screen space, follow **First time on this iPhone?** inside
  **Connect Viewfinder**: its permanent app QR/link and instructions guide Home
  Screen installation in Safari. Open the Viewfinder icon and scan/paste a fresh desktop pairing link
  inside it. The phone keeps framing controls compact; **Move** reveals the pad
  and **⚙** opens the other camera controls. See the [Home Screen guide](docs/viewfinder.md#add-the-viewfinder-to-the-home-screen).

![Cameras 90A–90D in the Camera Studio at the slam](docs/scene90-studio.png)

Requirement → implementation → test: [docs/scene90-requirements.md](docs/scene90-requirements.md).

## How it works

```
Scene JSON (actors, actions with markers, rules)
        │ compileSchedule()                     js/core/schedule.js
        ▼
Schedule: segments (source + derived reactions) and a sorted event list
        │ actorStateAt(t)   eventsBetween(t0,t1)
        ▼
Per-actor AnimationMixer, evaluated explicitly for time t   js/engine/actor.js
```

- **Events:** `start`, `complete` and named markers (`animation.start`,
  `animation.complete`, `animation.marker`) of an action — or of another
  reaction (`rx:<ruleId>`), so chains like "flinch, *then* stare" work.
- **Reactions:** `playAnimation`, `lookAt` (head/chest overlay that runs on top
  of the body clip), `freeze`; optional delay.
- **Determinism:** the playback clock is only a cursor. Poses are always
  computed from the compiled schedule for time *t*, never from mixer
  callbacks, so seeking straight to 2.3 s gives exactly the state you get by
  playing up to 2.3 s. Rule cycles are detected and reported.
- **Independent actors:** each actor is a `SkeletonUtils.clone` with its own
  skeleton and `AnimationMixer`; clips are shared, pose data is not.
- **Emotion tags** (neutral, happy, angry, nervous, sad, curious, confident)
  are labels mapped to a transparent procedural preset (base-speed factor plus
  head/chest posture). They are not emotion recognition and add no new motions.
- **Markers** in `data/clip-markers.json` were measured from the clip data
  (`node scripts/calibrate-markers.mjs`, time of maximum
  hand-to-chest distance), e.g. `Punch_Cross` impact at 0.283. Any action can
  get extra markers in the Inspector.

## Blocking (v6)

**Blocking Board** in the top bar opens a 2D floor plan with draggable waypoints,
named locations, final body direction and dialogue/fixed-time cues. Preview and
apply routes to the same scene and active Take. Map and navigation follow the
actual scene's rooms, furniture and object transforms, including an empty stage;
drag actors and furniture directly to place them, with one Undo per move. The
**Furniture** tool grabs chairs beneath actors. Moving furniture recomputes routes.
**Connect devices** pairs up to
four iPhone/iPad/other-browser boards over direct WebRTC: each device keeps its
own view and drafts, reserves an actor while editing, and submits validated edits
to the desktop. The desktop leads playback and Undo. Real iOS hardware remains
unverified; see [board instructions and limits](docs/blocking.md).

Press **Blocking** in the Stage toolbar to stage actors directly. Select an actor, then
build a plan with **Move To** (click the floor or a named location), **Face**, **Look At**,
**Stand up**, **Sit down** and **Wait until a line ends**. Preview the route and choose
an event-based start. **Propose…** sends the plan through the same validated Director
proposal as AI and voice directions. Scene Health lists spatial, timing and capability
problems with suggested fixes, and **Run from line** / **Next event** support rehearsal.
Details and limits: [docs/blocking.md](docs/blocking.md).

## Smart Props (v7)

Select a prop in Scene → Props to see what it can do, who holds it at the playhead and its actions.
You can then pick it up, put it down, point at the screen or start a business action such as checking a
phone, shuffling papers, typing or cable work. Every option goes through the Director proposal.
Ownership changes at the `secured` marker. Failed grabs are reported, not faked. Details: [docs/smart-props.md](docs/smart-props.md).

## Takes & Rehearsal Variations (v8)

Open **Takes** in the top bar (or click the take chip next to the project title, e.g. “Scene 90 / Take B — Delayed Tension”).
**+ New take** starts a variation from the active take; the old take stays as it was. Edits (Blocking, Props, Director, Voice)
go to the active take only, unless you switch “Edits go to” to the base scene. **Compare takes…** shows two takes side by side,
synchronised on a semantic event (e.g. the table-slam impact) or on timecode, with authored differences and their derived
consequences listed by category. Details and limits: [docs/takes.md](docs/takes.md).

## Shot Planning (v10)

**Shots** in the top bar turns camera setups into a shot list. Each shot has a camera, a take and a range, either in absolute time or anchored to events such as the table impact. You can capture real storyboard frames from the 3D scene and export a CSV, PDFs and a ZIP production package. Details: [docs/shot-planning.md](docs/shot-planning.md).

## Scene Health (v9)

**Health** in the top bar checks the active take: blocking, animation, props, events, deterministic playback, cameras, takes and persistence. Every check reports Passed, Warning, Error, Unverified or Not checked. The readiness result is Ready, Needs Review or Not Ready, and nothing is fixed silently. Details: [docs/scene-health.md](docs/scene-health.md).

## Camera Studio

The **Bühne**, **Inszenierung** and **Kamera** workspaces share one scene,
timeline, playback clock and set of rules. Camera Studio offers a focused main
monitor with four thumbnails, plus an optional four-monitor wall. Opening the
shot list keeps the camera workspace active.

![Scene 90 camera workspace: selected 90B monitor and four synchronized thumbnails](docs/public/screenshots/workflow-scene90-camera.png)

- **Cameras (max. 16 saved setups, four monitored)** live in `scene.cameras` and are exported, imported,
  autosaved and validated (bad values are clamped or dropped). Demo B starts with Master Wide, Medium (Lena), Reaction (Tom)
  and Close-up (Mara).
- **Create:** *Create Camera from Current View* copies the Stage orbit camera
  (position, orientation, lens). Presets *Master Wide*, *Medium Shot*,
  *Close-up* and *Reaction Shot* place a camera relative to an actor — they are
  approximate starting points, not composed framing.
- **Camera inspector** (Inspector → Cameras): name, position, rotation
  (pitch/yaw/roll), focal length, near/far, enabled; aim at the selected actor,
  match Stage view, remove. On the Stage, camera gizmos can be shown/hidden;
  the selected camera shows its frustum, can be moved/rotated with transform
  handles, and is previewed picture-in-picture.
- **Lenses:** presets 18 / 24 / 35 / 50 / 85 mm (any 8–300 mm in the inspector)
  on a fixed 36 × 24 mm full-frame sensor. The field of view is derived, not
  set: `vFOV = 2·atan(24 / 2f)`, `hFOV = 2·atan(36 / 2f)` (50 mm → 39.6° × 27.0°).
  Monitors keep the sensor's 3:2 aspect (letterboxed) so the projection matches.
- **Monitors:** a 2×2 grid with camera number, name, lens and timecode; select,
  maximize / back to 2×2, change lens, capture a still. *Capture all* saves one
  PNG per enabled camera, *Contact sheet* one PNG with all four. File names
  contain the camera and (optionally) the timeline time, e.g.
  `cam2_medium-lena_t1.50s.png`.

**Rendering architecture.** There is one `WebGLRenderer`, one Three.js scene
graph and one set of actors. Each frame the actors and semantic events are
evaluated **once** for time *t*; afterwards every enabled camera is rendered
into its own scissor/viewport rectangle of the same canvas. Monitors therefore
cannot drift apart, events cannot fire per camera, and seeking/scrubbing
updates every view in the same frame. Stage-only helpers (grid, camera gizmos,
frustum, transform handles, selection rings, skeletons, labels) are hidden
while monitors and captures are drawn.

**Limits.** No camera paths, dolly/crane, shake, depth of field, video
recording/encoding, editing or automatic cutting. Four monitors cost roughly
four scene renders per frame; lower *Quality* in the studio bar on slow GPUs.

## AI Providers (v10.1)

**AI Providers** in the top bar manages provider profiles: Nebius Token Factory (default, as before),
OpenAI, OpenRouter and custom OpenAI-compatible HTTPS endpoints. Every AI feature uses the active
profile through one service; switching never changes the scene. Keys stay in memory unless you tick
*Remember*, go only to the profile's own base URL and are never exported or logged. *Test connection*
sends a real minimal request. OpenAI and OpenRouter are tested only against simulated responses so far.
Details: [docs/ai-providers.md](docs/ai-providers.md).

## Actor Voices (v10.2)

**Browser Voice | Generated Voice** in the timeline bar plays the dialogue through the browser's speech
voices or through cached generated clips (local Piper voices in the browser, or OpenAI Speech). Subtitles
highlight spoken, current and upcoming words. The **Voices** drawer has the cast, the overlay, the provider
and per-line clip status. Playback follows the timeline; seeking and scrubbing never stack audio.
Details and limits: [docs/actor-voices.md](docs/actor-voices.md).

## AI Director (optional)

1. Pick a provider in **AI Director** (or **AI Providers**), paste its API key, *Save key*.
2. *Load models* (`GET /v1/models`), pick one or type a model id
   (Nebius default `Qwen/Qwen3-235B-A22B-Instruct-2507`).
3. Write or record a direction, *Apply direction* (`POST /v1/chat/completions`, or `/v1/responses`).
4. The answer is parsed as JSON and **validated** against the real actors,
   actions, markers, clip names and reaction types. You see a diff-style
   preview with warnings/errors and the raw response. Nothing changes until you
   click **Apply & replay**; *Ask model to fix* sends the validation errors
   back once; *Undo* reverts an applied proposal.

Without a key: *Copy prompt*, run it in any chat model, paste the JSON reply
into **Manual JSON** — same validation and preview.

**Key handling.** Keys are kept in memory (gone after reload) unless you tick
*Remember on this device* (`localStorage`, with a warning). *Forget key*
removes it everywhere. A key is sent only as a Bearer header to its profile's
base URL (`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`), redacted
from error messages, never put in URLs, never exported, and stripped from
imported files. Model output is treated as data only; it is never executed.
The LLM is never called during playback or scrubbing.

## Voice Director

Record a direction instead of typing it: **Speech → editable transcript →
Apply direction → validated proposal → Apply & replay.** Nothing is applied
from speech alone, and audio never leaves the browser.

- **Whisper Local:** Transformers.js in a worker, multilingual Whisper Tiny
  (default) or Base, WebGPU or WASM. The model is downloaded once from
  huggingface.co and cached.
- **Browser Native Local:** Web Speech API with `processLocally = true`, with
  language-pack status and install. Disabled when on-device recognition is
  unavailable; there is no cloud fallback.
- German and English, cancel, playback of the take, an engine comparison, and
  **Ask an actor**, a question to one actor that never changes the scene.
- Per-actor reaction delays: “Rothier should react half a second later” becomes
  a note patch `{ruleId, actorId, set: {delayMs}}`, so the reaction still follows
  the table slam.

Details, verified browsers and limits: [docs/voice-director.md](docs/voice-director.md).

## Motion Studio (v10.3)

Record a movement with your webcam, watch the selected actor follow live, review it (trim, smoothing, speed, markers) and save it to a personal Motion Library. Recorded motions become ordinary clips (`mocap:<id>`) on the timeline. Pose tracking runs locally (MediaPipe); video is never stored. Details: [docs/motion-studio.md](docs/motion-studio.md).

## Saving

- **Projects**: each project (screenplay revisions, breakdown, finding review, asset mappings, scene) is autosaved
  to `localStorage` (debounced, and on page hide). Examples and imports always create a new project; an old
  single-scene autosave is migrated into a project on first start.
- **Export** writes `project-<title>-<date>.json` (format `agentic-animation-playground/project`) containing the
  project and the scene (format `agentic-animation-playground/scene`, version 1: actors, positions, animations,
  actions, markers, rules, notes, cameras, set pieces) — no API key, settings or personal data.
- **Import** accepts project and plain scene files and opens them as a new project. It validates the file; unknown clips, actors or malformed rules are
  dropped with a warning, unknown fields are ignored.
- **Reset** clears the saved scene, favourites and undo history (a stored API
  key is kept; use *Forget key*).

## Development

```bash
npm install
npm run serve        # http://localhost:8080/  (BASE_PATH=/agentic-animation-playground/ to mimic Pages)
npm test             # unit tests: schedule compiler, validators, catalogue
npx playwright install chromium
npm run test:e2e     # browser tests against the real GLBs
NEBIUS_API_KEY=... npm run test:e2e   # additionally runs the live Nebius round trip
```

Re-building the assets (only needed to change them): download the two
Standard ZIPs from itch.io, unpack them under `~/work/ual/dl/std` and
`~/work/ual/dl/std2`, then `npm run build:assets` and
`node scripts/calibrate-markers.mjs`. `npm run vendor` refreshes `vendor/three`
from `node_modules/three`.

### Deployment

`.github/workflows/pages.yml` always runs unit and documentation verification on pull requests, then selects affected e2e specs conservatively; the `full-e2e` label and manual workflow run execute the complete browser suite. Pushes to `main` repeat fast verification and
deploy the static files to GitHub Pages without repeating the full browser suite. In the repository
settings, *Pages → Source* must be **GitHub Actions**. All paths are relative,
so the site works under `/agentic-animation-playground/`. Target browsers:
current Chrome and Edge (WebGL2).

## Known limitations

- **84 instead of ≥100 clips.** The free Standard editions contain 43 clips
  each (one duplicate T-pose). The "120+" advertised by Quaternius refer to the
  paid Pro editions, which are not used. Root-motion (`_RM`) variants are not
  included; clips play in place.
- Only `impact`, `release` and `grab` markers are pre-measured (6 clips);
  everything else gets `start`/`complete` and markers you add by hand.
- No clip exists for some intentions (e.g. a pure head shake or a startle);
  the AI Director must substitute the closest existing clip and says so in
  its notes.
- Look-at is a procedural head/chest rotation, not full-body IK; no foot
  locking, no collision between actors.
- Up to twelve actors; transitions use 0.25 s cross-fades.
- LLM quality varies by model; proposals that fail validation are never
  applied. OpenAI and OpenRouter profiles are verified only against simulated
  API responses, not with real keys.
- **Scene 90:** ten actors, not eleven: Falk is counted as one of the seven
  officials at the table instead of an extra figure. The table slam is
  procedural on top of an existing clip.
- **Viewfinder / iPhone:** pairing, sync and Drop Camera were tested with two
  Chromium pages over a real WebRTC channel, marker tracking with a synthetic
  camera stream and orientation with synthetic events. Nothing has run on a
  real iPhone yet (target: iPhone 7, iOS 15). Marker poses use an assumed
  camera field of view, so they are approximate. Details and the hardware
  test plan: [docs/viewfinder.md](docs/viewfinder.md).
- **Voice:** recognition was verified only with synthetic speech on a Linux
  VM (Whisper Tiny/WASM in Chromium, native en-US in Chrome 157), not with a
  human voice or real microphone; WebGPU, Safari, Firefox and mobile are
  untested. See [docs/voice-director.md](docs/voice-director.md).
- AI camera operations are limited to validated `add` (preset or
  `fromView`), `update` (preset, lens, position, rotation, enabled, name) and
  `remove`. Shot composition from the language model is best effort.

## Licenses

Code: [MIT](LICENSE). Animations and mannequins: CC0 by Quaternius. three.js:
MIT. Transformers.js: Apache-2.0; ONNX Runtime Web: MIT; Whisper models: MIT
(downloaded at runtime, not redistributed). Details in [ASSET_CREDITS.md](ASSET_CREDITS.md).
