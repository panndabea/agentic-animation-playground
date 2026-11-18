---
status: archived
title: "PRD — Agentic Animation Playground"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD — Agentic Animation Playground

**Version:** 1.0 — Prototype / Exploration  
**Target developer:** Devin  
**Priority:** Working prototype over architectural complexity  
**Deployment:** GitHub Pages  
**Stack:** Vanilla JavaScript, HTML, CSS, Three.js  
**Backend:** None

## 1. Product Vision

Build a browser-based 3D Animation Playground for experimenting with animated digital actors and LLM-controlled behavior.

The goal is to explore how digital actors can:

1. Perform animations from a large existing animation library.
2. Express different emotions through body language.
3. React to other actors' actions.
4. Receive natural-language directions from a user.
5. Execute synchronized reactions based on semantic animation events.
6. Repeat the same scene deterministically.

This is an experimental playground, not a production-ready filmmaking tool.

**The most important goal is to make animations visible and explorable.** AI orchestration is a secondary layer.

The application should be immediately useful even without an API key.

---

## 2. Technical Requirements

### 2.1 Architecture

Use:

- HTML5
- CSS3
- Vanilla JavaScript with ES modules
- Three.js for 3D rendering
- GLTFLoader for GLB/GLTF assets
- AnimationMixer for animation playback
- Static JSON files for animation metadata and scenes
- LocalStorage for user settings and optional API credentials

Do not use:

- React
- Next.js
- A backend server
- A database
- Docker
- Serverless functions
- A custom authentication system
- A complex agent framework

Development tooling is acceptable if necessary, but the deployed application must be entirely static.

Host the application through GitHub Pages.

### 2.2 Browser Compatibility

Target current Chrome and Edge desktop browsers.

The application must work over HTTPS.

Do not assume that opening `index.html` directly with `file://` supports every feature. ES modules, asset loading and API requests must work when hosted as a static website.

### 2.3 Performance

- Target 60 FPS with one character.
- Aim for smooth interaction with at least five characters.
- Load animation assets lazily where possible.
- Avoid downloading the entire animation library on initial page load if it is unnecessarily large.
- Clean up animation mixers, geometries and textures when removing actors.

---

## 3. Animation Library

### 3.1 Initial Source

Start with the free **Quaternius Universal Animation Library**.

Sources:

https://quaternius.com/packs/universalanimationlibrary.html

https://quaternius.itch.io/universal-animation-library

This library provides 120+ humanoid animation clips and uses a CC0 license.

Use the free Standard edition.

A second animation pack can be added if implementation time permits:

https://quaternius.itch.io/universal-animation-library-2

### 3.2 Required Behavior

The user must be able to browse the **actual imported animation clips**, not a manually fabricated list of animation names.

Implement:

- Automatic animation clip discovery from loaded assets.
- Search animation names.
- Group clips into categories.
- Play, pause and restart.
- Loop on/off.
- Playback speed from 0.25x to 2x.
- A progress slider.
- Switch between animations.
- Smooth transitions when possible.
- Display clip name and duration.
- Indicate when an animation or capability is unavailable.

Suggested categories:

- Idle
- Walking and Running
- Gestures
- Emotions / Emotes
- Sitting and Standing
- Interactions
- Actions
- Other

Categories can be created through simple metadata or naming heuristics.

Do not claim an animation expresses an emotion unless this is grounded in the clip name or manually verified metadata.

### 3.3 Character Model

Use a simple humanoid character compatible with the animation library.

Prefer a character from the same asset ecosystem to avoid retargeting complexity.

The character must:

- Be visible in a 3D viewport.
- Have a skeleton.
- Support animation playback.
- Be rotatable and zoomable through orbit controls.
- Stand on a simple ground plane.

Add a visible skeleton helper toggle for debugging.

### 3.4 Animation Compatibility

Prioritize a shared skeleton/rig.

Do not attempt general-purpose automatic retargeting in the first iteration.

If necessary, provide a clearly isolated animation-loading adapter so additional libraries can be integrated later.

Document any incompatible assets.

---

## 4. User Interface

Create a polished, dark-themed application inspired by modern 3D animation editors.

Layout:

**Left sidebar — Animation Browser**

- Search
- Category filters
- Animation list
- Number of available clips
- Favorite animation toggle

**Center — 3D Viewport**

- Character(s)
- Orbit controls
- Grid floor
- Camera reset
- Animation preview
- Selected actor highlighting

**Right sidebar — Actor Inspector**

- Actor name
- Selected animation
- Playback speed
- Looping
- Emotion / behavior tag
- Current actor state
- Assigned reaction rules

**Bottom — Timeline**

- Playback controls
- Playhead
- Time display
- Animation clips by actor
- Semantic event markers
- Derived reaction clips

**AI Director Panel**

A collapsible chat-like interface where the user enters natural-language directions.

The UI must be usable without the AI panel.

---

## 5. Multiple Digital Actors

The user should be able to add up to five humanoid actors.

Each actor has:

```json
{
  "id": "actor_1",
  "name": "Lackner",
  "personality": "Dominant, impatient",
  "emotion": "neutral",
  "currentAnimation": "idle",
  "position": [0, 0, 0],
  "rotation": [0, 0, 0]
}
```

Support:

- Add actor
- Remove actor
- Rename actor
- Select actor
- Move actor using simple position controls
- Assign animations independently
- Play multiple actors simultaneously

Actors can share the same model while retaining independent skeleton poses and animation states.

**Important:** Actors do not initially need independent LLM processes.

A single LLM call can create or modify rules for multiple actors.

---

## 6. Cue and Reaction System

This is the most important experimental feature after animation browsing.

### 6.1 Concept

One actor performs an action.

At a specific semantic moment within that action, an event is emitted.

Other actors react according to their assigned rules.

Example:

Lackner slams his hand on the table.

At the moment of impact:

- Rothier startles.
- Falk turns his head toward Lackner.
- The technician freezes.
- Another actor stops reaching for a phone.

Each actor reacts differently to the same event.

### 6.2 Event Types

Support initially:

- `animation.start`
- `animation.complete`
- `animation.marker`

Markers must be explicitly attached to an animation clip.

For example:

```json
{
  "actionId": "lackner_table_slam",
  "animation": "table_slam",
  "markers": [
    {
      "id": "impact",
      "normalizedTime": 0.65
    }
  ]
}
```

The `normalizedTime` is a manually configured example, not a measured collision. It must be calibrated to the actual animation.

### 6.3 Reaction Rules

Example:

```json
{
  "id": "reaction_1",
  "trigger": {
    "actorId": "lackner",
    "actionId": "lackner_table_slam",
    "event": "impact"
  },
  "targetActorId": "rothier",
  "reaction": {
    "type": "playAnimation",
    "animation": "startle"
  },
  "delayMs": 0
}
```

The same trigger can have multiple reaction rules.

Rules must persist between scene playbacks.

### 6.4 Simple Implementation

Build a small Scene Controller in JavaScript.

It should own:

- Actors
- Actions
- Animation markers
- Reaction rules
- Playback time
- Derived reaction timing
- Actor state

Do not implement a distributed message bus.

Simple JavaScript functions or an EventTarget-based system are enough for forward-playback notifications.

**Important: Do not make playback callbacks the sole source of truth.**

Compile semantic markers and reaction rules into a scene schedule. Seeking or scrubbing must reconstruct the correct semantic scene state from that schedule.

For the MVP, use a simple ordered event list rather than a generic constraint solver.

### 6.5 Critical Test

Create a sample scene with three actors.

Actor A performs an animation containing a semantic marker.

Actor B reacts to the marker.

Actor C reacts differently.

If the duration or start time of Actor A's animation changes, the dependent reactions must follow the marker automatically.

The reactions must also appear correctly when the user seeks directly to a later point in the timeline.

---

## 7. Timeline

Implement a simple timeline with one track per actor.

The user should see:

- Scheduled animation clips
- Start and end times
- Semantic event markers
- Derived reactions
- Current playback time

Use a diamond or equivalent symbol for semantic markers.

Visually distinguish source actions from event-triggered reactions.

The user should be able to:

- Play and pause the scene.
- Restart from the beginning.
- Seek to any position.
- Move a source action along the timeline.
- Select a marker.
- Inspect the event's dependent reactions.

A marker belongs to its source animation and moves when that animation is moved.

Do not store dependent reaction start times as independent values.

Implement basic action shifting before advanced resizing or retiming.

---

## 8. Nebius Token Factory Integration

### 8.1 Goal

Use a language model to convert natural-language directing instructions into structured actions and reaction rules.

The LLM must not control skeleton bones directly.

The LLM should output structured commands referencing existing actor IDs, animation names and supported event types.

### 8.2 API

Use the official Nebius Token Factory OpenAI-compatible API.

Base URL:

`https://api.tokenfactory.nebius.com/v1/`

Relevant endpoints:

- `GET /models`
- `POST /chat/completions`

Use Bearer token authentication.

Allow users to:

- Enter an API key.
- Select a compatible available model.
- Test the connection.
- Save settings locally.
- Remove the stored key.

Do not hardcode a model ID. Retrieve available models and allow explicit selection, with an editable fallback if the model list cannot be fetched.

### 8.3 CORS Feasibility Gate

**This is a mandatory initial development task.**

Before implementing the AI panel, test whether the Nebius API permits cross-origin browser requests from the deployed static application.

Test authenticated browser calls and preflight behavior.

If browser requests are supported, implement direct API calls.

If browser requests are blocked by CORS:

- Do not introduce a backend without approval.
- Keep the application fully functional without AI.
- Show a clear explanatory message.
- Provide a manual JSON import/paste workflow for structured LLM-generated directions.
- Document the limitation and possible future proxy architecture.

Do not use public CORS proxies or unsafe browser workarounds.

### 8.4 Token Storage and Security

Provide a masked API-key input.

The user can choose between:

- Session-only key storage (default).
- Persistent localStorage (explicit opt-in).

Security requirements:

- Never commit a key to GitHub.
- Never include it in source code.
- Never put it in a URL or query parameter.
- Never expose it in logs, error dialogs or exported scenes.
- Never send it to any domain except the configured Nebius API endpoint.
- Do not include third-party analytics or untrusted runtime scripts.
- Provide a prominent "Forget API Key" button.
- Escape or safely render all model-generated text.
- Document the risks of browser-side API credentials.

This is a personal prototype, not a secure multi-user credential architecture.

### 8.5 Natural-Language Instructions

Example:

"Falk looks away while Lackner is talking. When Lackner slams the table, Rothier should startle and Falk should turn toward him."

The LLM should produce validated structured data.

Example:

```json
{
  "rules": [
    {
      "trigger": {
        "actorId": "lackner",
        "actionId": "table_slam",
        "event": "impact"
      },
      "targetActorId": "rothier",
      "reaction": {
        "type": "playAnimation",
        "animation": "startle"
      }
    },
    {
      "trigger": {
        "actorId": "lackner",
        "actionId": "table_slam",
        "event": "impact"
      },
      "targetActorId": "falk",
      "reaction": {
        "type": "lookAt",
        "targetActorId": "lackner"
      }
    }
  ]
}
```

The example illustrates the intended command structure; actual commands must reference loaded actor IDs and supported actions.

### 8.6 Validation

The LLM response must pass validation before it affects the scene.

Check:

- Actor IDs exist.
- Animation clips exist.
- Referenced actions and markers exist.
- Commands are supported.
- Parameters are within valid bounds.
- No conflicting or cyclic dependencies are introduced.

Reject invalid commands with useful explanations.

Never execute arbitrary JavaScript returned by the LLM.

Show a preview of proposed changes before applying them.

### 8.7 Execution Model

The LLM is used only during authoring.

No LLM calls during:

- Animation playback
- Rendering frames
- Timeline scrubbing
- Cue execution

All approved changes should be stored as structured scene data.

The scene must replay without further AI requests.

---

## 9. Emotion Experiments

Create a small experimental layer for emotional acting.

Suggested tags:

- Neutral
- Happy
- Angry
- Nervous
- Sad
- Curious
- Confident

These are semantic labels, not claims of actual emotional intelligence.

The user should be able to assign a tag to an actor or direction.

The application can map these tags to available animations, idle variations, playback speed or body-language presets.

For example:

"Walk nervously to the window."

The LLM may select an existing nervous-looking animation, if available, or propose a combination of supported actions.

Do not pretend unavailable motions exist.

If no matching animation exists, show the limitation and offer alternatives.

---

## 10. Built-in Demo Scenes

Include three ready-to-run demos.

### Demo A — Animation Gallery

One character.

The user can browse and preview all available clips, with playback controls and search.

No API key required.

### Demo B — Group Reaction

Three actors.

One performs an action with a semantic marker.

Two other actors react differently.

The user can move the source action and verify that both reactions follow.

No API key required.

### Demo C — AI Director

Three actors.

The user enters a direction.

The LLM converts it into structured rules.

The user previews, approves and replays the result.

Requires a working Nebius connection.

---

## 11. Saving and Loading

Support exporting and importing scene configurations as JSON files.

Include:

- Actors
- Positions
- Animation assignments
- Action timing
- Semantic markers
- Reaction rules
- Emotion tags
- Scene metadata

Exclude:

- API keys
- Authentication headers
- Unnecessary personal data

Also save the current working scene in localStorage so the user can continue experimenting after a refresh.

Provide a "Reset Playground" option.

---

## 12. GitHub and Deployment

Devin should:

1. Create a new GitHub repository named `agentic-animation-playground`, or use a repository explicitly supplied by the user.
2. Implement the application.
3. Commit the source code.
4. Push all changes to GitHub.
5. Configure GitHub Pages deployment.
6. Verify that the public GitHub Pages URL loads.
7. Verify that all required local assets resolve correctly from the repository subpath.
8. Test core functionality in the deployed browser application.
9. Document the result.

Do not assume deployment succeeded merely because GitHub Actions completed.

Include:

- `README.md`
- `LICENSE` for original code
- `ASSET_CREDITS.md`
- Asset license copies when required
- Clear setup instructions
- Known limitations

Ensure all included models and animation files are legally redistributable.

Avoid Git LFS unless absolutely necessary, because the deployment should remain straightforward.

---

## 13. Acceptance Criteria

The prototype is complete when:

- [ ] GitHub Pages loads successfully.
- [ ] No backend is required.
- [ ] A working rigged 3D character is visible.
- [ ] At least 100 real animation clips are browsable and playable, preferably the full free library.
- [ ] Search and category filtering work.
- [ ] Animation speed and looping work.
- [ ] At least three actors can be displayed simultaneously.
- [ ] Actors can play different animations.
- [ ] Semantic markers can be configured.
- [ ] One marker can trigger multiple different actor reactions.
- [ ] Moving a source action moves its dependent reactions.
- [ ] Timeline seeking produces consistent semantic states.
- [ ] The app works without an API key.
- [ ] Nebius integration works if direct browser API calls are supported.
- [ ] LLM output is validated before application.
- [ ] API keys are never part of source code or exported scenes.
- [ ] Scene export/import works.
- [ ] The repository is pushed and the deployed site is verified.

Do not satisfy acceptance criteria with screenshots, simulated animation lists or hardcoded fake AI responses.

Demonstrate actual running animation clips and real cue-driven actor behavior.

---

## 14. Out of Scope

Do not build:

- Full film production tooling
- Photorealistic rendering
- Facial animation
- Lip synchronization
- Voice synthesis
- Autonomous long-running AI agents
- Full-body procedural motion generation
- General-purpose animation retargeting
- Multi-user collaboration
- A production-grade physics engine
- Complex collision and navigation systems
- A general-purpose constraint solver
- A complete nonlinear animation editor

The purpose is exploration, not completeness.

---

## 15. Implementation Order

**Phase 1 — Make animations visible**

Build the 3D viewport, load the character, import the free animation pack and provide a usable searchable animation browser.

This must be completed and verified first.

**Phase 2 — Multiple actors**

Add independent actors, animation playback and simple actor management.

**Phase 3 — Event-driven reactions**

Implement semantic markers, cue rules, group reactions and a simple deterministic timeline.

**Phase 4 — Nebius integration**

Run the CORS test, then implement the AI Director if direct browser requests are supported. Otherwise implement manual JSON instructions.

**Phase 5 — Polish and deploy**

Improve UX, fix asset-loading problems, test GitHub Pages, write documentation and push the final repository.

### Final instruction to Devin

Prioritize a working, visually compelling Animation Playground over advanced architecture.

Do not implement every feature superficially.

Make the animation gallery excellent first.

Then demonstrate one convincing scene in which three actors react differently to one semantic event.

The final deliverables must include:

1. GitHub repository URL.
2. Live GitHub Pages URL.
3. Number of actual playable animation clips.
4. Short demonstration of the cue/reaction system.
5. Nebius connection status and CORS test result.
6. Known limitations and next steps.

The product should make it easy to answer the question:

**"Can I direct multiple digital actors using natural language and have them react to each other in a synchronized, repeatable 3D scene?"**
