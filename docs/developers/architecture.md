---
status: verified
verified: 2026-12-01
---

# Architecture

How the app is built today. Each area lists its modules; follow the links for detail. Diagrams are Mermaid sources in this file, so they are versioned with the code.

## High-level structure

```mermaid
flowchart LR
  subgraph Browser
    UI["js/ui/* drawers"] -->|"app.edit(fn)"| SCENE[("Canonical scene JSON")]
    SCENE --> TAKES["applyOverlay (takes.js)"]
    TAKES --> COMPILE["compileSchedule (schedule.js)"]
    COMPILE --> EVAL["evaluateSceneAt (evaluate.js)"]
    EVAL --> ENGINE["js/engine actors, props, set"]
    ENGINE --> CAMS["Stage view + up to 4 cameras"]
    AI["aiService (ai.js)"] -->|"validated proposal"| UI
    SCENE --> STORE[("localStorage / IndexedDB")]
  end
  AI <-->|HTTPS, user key| PROVIDERS["Nebius / OpenAI / OpenRouter / custom"]
  CAMS <-->|WebRTC DataChannel| PHONE["iPhone viewfinder"]
```

## Application shell

- **Routing:** none. One page; `?landing=0` skips the start screen, `?viewfinder=phone` turns the page into the phone viewfinder.
- **Workspaces:** Szene → Bühne → Inszenierung → Kamera is the freely navigable desktop flow in `js/ui/workflow.js`. Preparation shows a screenplay excerpt beside the live stage; directing exposes schedule-derived moments; cameras use a selected main monitor and four thumbnails, with an optional four-monitor wall. Stage, Camera Studio and the Blocking Board share one scene and one clock. Library, timeline tracks and advanced properties are disclosed on demand. Drawers (Script, Breakdown, Takes, Shots, Health, Voices, AI, Motion Studio, Director) remain available through contextual actions or the project menu; registry in [`js/ui/workspace.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/workspace.js).
- **Project state:** the `app` object in [`js/main.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/main.js): `scene`, `schedule`, `time`, `history`/`future` (per take), `edit(fn, opts)`, `undo()`, `seek(t)`.
- **UI components:** plain DOM via the `h()` helper in `js/ui/dom.js`. No framework.
- **Persistence:** projects in `localStorage` (`aap.project.<id>`, see [`js/core/project.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/project.js)); generated audio, storyboard frames and motions in IndexedDB.

## Screenplay system

Revisions are immutable (`r1` is the original; edits add revisions): [`js/core/project.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/project.js). Parsing into headings, cues, parentheticals, dialogue and action with character offsets: [`js/core/screenplay.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/screenplay.js). AI breakdown with explicit/inferred/unresolved classification and evidence excerpts: [`js/core/breakdown.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/breakdown.js). Assembly into a scene: [`js/core/assemble.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/assemble.js). Details: [Script to Stage](/script-to-stage).

## Canonical scene model

One JSON scene owns actors, dialogue, actions, rules, props, cameras and notes. The project around it owns screenplay revisions, takes (`project.takes`) and shots (`project.shots`). See [Canonical scene model](./scene-model).

## Actor system

- **Skeletons:** two Quaternius Universal Animation Library mannequins (UE-style bones `pelvis`, `spine_01`…). Loading: [`js/engine/library.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/library.js).
- **Animation blending:** one `THREE.AnimationMixer` per actor, driven by explicit times from the evaluated state (`ActorView.evaluate` in [`js/engine/actor.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/actor.js)), cross-fades over `FADE_S`.
- **Motion clips:** library clips plus recorded `mocap:<id>` clips; semantic markers in `data/clip-markers.json`.
- **Blocking and locomotion:** walks are planned on a grid with A* around furniture ([`js/core/nav.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/nav.js)); semantic blocking actions in [`js/core/blocking.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/blocking.js).
- **Blocking Board:** SVG top view in [`js/ui/board.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/board.js); pure command validation, route reconstruction and resource signatures in [`js/core/board.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/board.js). Routes expand to ordinary chained actions. Direct actor/furniture drags commit one Take-scoped edit on release and return playback to setup. Preset furniture positions live in canonical `setPieces`; `syncCrisisRoom` translates the original mesh groups, while spatial footprints, seats and landmarks read the same placements. The hidden 3D view stops rendering while the board is open.
- **Board collaboration:** [`js/net/board-session.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/net/board-session.js) reuses `ViewfinderLink` for up to four companion devices. The desktop validates and commits Take-scoped edits, broadcasts effective scene snapshots and leads the clock. Reservations, device state and local drafts stay in memory; companions never autosave the scene. See [contracts](./contracts#blocking-board-and-collaboration).
- **Spatial correspondence:** [`js/core/spatial.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/spatial.js) derives footprints from the actual active scene. Shared asset dimensions feed the Three.js builders and floor projections; canonical object transforms place them. `createNavigation(scene)` owns a scene-specific grid reused by the compiler. Board, Blocking preview and Health read the same geometry after furniture edits and project/Take changes. Empty stages do not inherit a preset set.
- **Look-at:** procedural head/upper-body overlay after the mixer.

## Smart props

Capability registry, grips and surfaces in [`js/core/props.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/props.js). Ownership per time is computed by `propsAt` in [`js/core/evaluate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/evaluate.js). See [ADR 0005](/decisions/0005-smart-prop-ownership).

```mermaid
stateDiagram-v2
  [*] --> OnSurface
  OnSurface --> Reaching: reach starts
  Reaching --> OnSurface: before secured (contact is not ownership)
  Reaching --> Held: secured marker
  Held --> PuttingDown: putDown starts
  PuttingDown --> OnSurface: released marker
```

## Timeline

Semantic actions with phases and markers compile into a schedule; state at any time is evaluated from it. See [Deterministic timeline](./timeline).

```mermaid
flowchart TD
  A["Authored action (anchor: line / action event / time)"] --> P["Phases → markers (approach → contact → settle)"]
  P --> E["Events: actionId@marker"]
  E --> R["Reaction rules (trigger → reaction, offset)"]
  R --> S["Segments in the compiled schedule"]
  S --> V["evaluateSceneAt(t): placement, posture, clips, props"]
```

## Takes

`effectiveScene` = base scene + the active take's overlay (`set`, `unset`, `add`, `remove`, `setKey`, `setMeta` operations on stable IDs): [`js/core/takes.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/takes.js). Stale overrides are reported, never auto-applied. See [Takes](/takes).

```mermaid
flowchart LR
  BASE[("Base scene = Take A")] --> OV["applyOverlay(base, take.operations)"]
  TB["Take B operations"] --> OV
  OV --> SCH["compileSchedule"] --> EV["evaluateSceneAt"]
```

## Camera system

Camera data and lens maths in [`js/core/camera.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/camera.js) (`MAX_CAMERAS` = 4 rendered at once). Rendering into monitors in [`js/engine/cameras.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/engine/cameras.js) and [`js/ui/studio.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/studio.js). The frame is evaluated once; then every enabled camera renders that same state.

```mermaid
sequenceDiagram
  participant Loop as render loop (main.js)
  participant Eval as evaluateAll
  participant Cams as cameras 1..4
  participant Phone as iPhone
  Loop->>Eval: once per frame at app.time
  Eval-->>Loop: one scene state
  Loop->>Cams: render same state per camera
  Loop->>Phone: clock + scene time over DataChannel
  Phone-->>Loop: pose / Drop Camera (acknowledged)
```

iPhone viewfinder: pairing and messages in [`js/core/link.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/link.js) and [`js/net/peer.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/net/peer.js); tracking providers in [`js/tracking/providers.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/tracking/providers.js). See [Viewfinder](/viewfinder).

## AI infrastructure

One service, many providers: [`js/core/ai.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/ai.js). Structured outputs are parsed (`parseModelJson`) and validated (`validateDirection` in [`js/core/validate.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/validate.js)) before a preview is shown. Director and notes: [`js/core/director.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/director.js), [`js/ui/director.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/director.js).

```mermaid
sequenceDiagram
  participant U as User
  participant D as Director UI
  participant S as aiService
  participant V as validateDirection
  participant A as app.edit
  U->>D: instruction (text or voice)
  D->>S: prompt + scene context
  S-->>D: text + provenance
  D->>V: parsed JSON
  V-->>D: valid operations or errors
  D-->>U: preview (path, timing, conflicts)
  U->>A: Apply direction
  A-->>U: new scene, schedule recompiled
```

## Voice system

Speech input (Whisper in a worker, Web Speech): `js/voice/whisper.js`, `js/voice/native.js`. Speech output: Browser Voice in [`js/ui/dialogue.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/dialogue.js); Generated Voice in [`js/ui/generated-voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/generated-voice.js) with providers in [`js/voice/tts.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/voice/tts.js), audio cached in IndexedDB. Word timing: [`js/core/voice.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/voice.js).

```mermaid
flowchart LR
  T["app.time"] --> L["active line + offset"]
  L --> W["word progress (pure function of offset)"]
  L -->|Browser Voice| SS["speechSynthesis: restart at nearest word on seek"]
  L -->|Generated Voice| AB["AudioBuffer: play at offset; resync if drift > 0.15 s"]
```

## Motion Studio

```mermaid
flowchart LR
  CAM["Webcam"] --> MP["MediaPipe Pose (local)"] --> F["One Euro filter"]
  F --> C["Calibrator"] --> RT["Retargeter → bone quaternions"]
  RT -->|live| OV["applyMocapOverride (preview only)"]
  RT -->|record| RAW[("aap-motion raw samples")]
  RAW --> ED["processed(): trim, smoothing, speed"] --> CL["THREE.AnimationClip mocap:id"]
  CL --> LIB["app.lib.clipMap → schedule"]
```

Modules: `js/mocap/*`, [`js/ui/motionstudio.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/ui/motionstudio.js). See [Motion Studio](/motion-studio) and [ADR 0010](/decisions/0010-canonical-motion-format).

## Scene Health

A registry of checks in [`js/core/checks.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/checks.js); each returns findings with severity, evidence, entities and optional resolutions. [`js/core/health.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/health.js) aggregates them into Ready / Needs Review / Not Ready. Resolutions go through the normal proposal flow. See [Scene Health](/scene-health).

## Shot planning

Shots reference a camera ID, a take ID and a range (absolute or event-anchored): [`js/core/shots.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/shots.js). Storyboard frames carry a scene signature to detect staleness. Exports: [`js/core/pdf.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/pdf.js), [`js/core/zip.js`](https://github.com/panndabea/agentic-animation-playground/blob/main/js/core/zip.js), CSV in `shots.js`. See [Shot Planning](/shot-planning).

## Data ownership

| Data | Authoritative owner | Derived by / rendered by |
|---|---|---|
| Actors, actions, rules, dialogue, props, cameras, notes | Scene JSON (`app.scene`) | everything else |
| Screenplay revisions, takes, shots | Project (`app.project`) | Breakdown, Takes, Shots drawers |
| Take differences | `app.project.takes.list[].operations` (with `activeId`) | `applyOverlay` |
| Times of events and segments | Compiled schedule (never stored) | `compileSchedule` |
| Who holds which prop at `t` | `propsAt` from the schedule | Three.js only places the mesh |
| Bone transforms | Mixer driven by evaluated clip times | `ActorView` |
| API keys | Memory (or opt-in `localStorage`) in `ai.js` | never in scene or export |
| Board drafts, reservations, devices | Local UI / host session memory | never in the scene, Take overlay or export |
| Generated audio, storyboard frames, motions | IndexedDB | referenced by ID from the scene |
