---
status: archived
title: "PRD Addendum v4.0 — UX/UI, User Journey & Script-to-Stage"
---

::: warning Historical requirement document
This is the PRD as it was handed over, kept for reference. It is **not** proof that anything in it is implemented. For the current status see the [requirements index](/requirements/).
:::

# PRD Addendum v4.0 — UX/UI, User Journey & Script-to-Stage

**Project:** Agentic Previs / Agentic Animation Playground  
**Feature:** Script-first Onboarding, AI Scene Breakdown, Review & Stage Assembly  
**Priority:** P0 — Core Product Experience  
**Technology:** Vanilla JavaScript, HTML, CSS, Three.js  
**Deployment:** Existing GitHub Pages application  
**Backend:** None

## 1. Product Vision

Create an intuitive filmmaking workspace that takes a director from an existing screenplay to an interactive, directable 3D scene.

The experience should feel like preparing and rehearsing a film scene, not configuring a software simulation.

A director should be able to:

1. Start with a screenplay or an empty stage.
2. Ask an LLM to analyze the screenplay.
3. Review identified characters, locations, props, dialogue, actions and uncertainties.
4. Assemble a first 3D version of the scene.
5. Modify the set and actor placement manually.
6. Direct actors using text or voice.
7. Rehearse the scene with synchronized event-driven interactions.
8. Place cameras and observe the scene from multiple perspectives.

### Guiding Principle

**The screenplay is the source. The AI is an assistant. The stage is the workspace. The director makes the decisions.**

The AI may analyze, organize and propose.

It must not silently rewrite source material, invent missing facts or resolve ambiguities without making the decision visible.

---

## 2. Product Structure

The application has five primary workspaces.

### 2.1 Script

The screenplay editor and source-material workspace.

### 2.2 Breakdown

AI-assisted extraction and review of screenplay elements.

### 2.3 Stage

Interactive 3D environment for scene assembly, actors, props and blocking.

### 2.4 Director

Natural-language direction, actor Q&A, timeline, rehearsal and cue management.

### 2.5 Camera Studio

Virtual camera placement, shot setup and multicamera monitoring.

These workspaces must share one underlying project and canonical scene model.

**They are views of the same project, not separate projects.**

The user can move between workspaces without losing state.

---

## 3. Entry Experience — Minimal by Design

### 3.1 First Launch

On first launch, display an intentionally minimal landing page.

Primary heading:

"Start with a scene."

Supporting text:

"Turn your screenplay into a playable 3D rehearsal."

Present three clear entry options:

**Option A — Explore Example Scene**

Load the supplied KREUZZUG Scene 90 screenplay.

**Option B — Import Screenplay**

Import a screenplay document or paste screenplay text.

**Option C — Start with Empty Stage**

Open a completely blank 3D scene without requiring screenplay analysis.

Do not show the full editor, animation library, technical settings or camera tools on the initial screen.

Advanced configuration belongs in secondary settings.

### 3.2 Returning Users

If the browser contains existing projects, show a compact recent-projects section.

Support:

- Continue project
- Create project
- Import project

Do not overwrite existing work when loading an example.

### 3.3 API Key

Script analysis requires a configured LLM.

Use the existing Nebius Token Factory integration.

If no API key is configured, show a simple configuration dialog only when AI analysis is requested.

Starting an empty stage must never require an API key.

The application must remain usable without LLM access.

---

## 4. Script Workspace

### 4.1 Script Input

Support:

- Built-in Scene 90
- Paste text
- Import `.txt`
- Import `.fountain`

PDF import is desirable where a browser-compatible parser can reliably extract screenplay text.

If PDF extraction produces unreliable text, show the extracted content for review rather than claiming it was imported perfectly.

### 4.2 Script Editor

Display a readable screenplay with minimal controls.

Provide:

- Scene title
- Original screenplay text
- Basic text editing
- Save
- Analyze Scene

Preserve the original imported source as a separate immutable snapshot.

User edits should create a new source revision.

Do not automatically modify the screenplay during AI analysis.

### 4.3 Scene Selection

If a screenplay contains multiple scenes, allow the user to select the scene to analyze.

For the initial prototype, reliable support for Scene 90 is mandatory.

The UI should show which scene is currently selected.

### 4.4 Primary Action

Provide a clear button:

**Analyze Scene**

This submits the selected screenplay and available supporting context to the Nebius LLM.

The analysis must produce structured data, not merely a prose summary.

---

## 5. AI Scene Breakdown

### 5.1 Objective

The LLM should identify everything necessary to build and rehearse the scene.

Extract at least:

- Characters
- Speaking roles
- Non-speaking roles and extras
- Character descriptions
- Location
- Set elements
- Furniture
- Props
- Dialogue
- Physical actions
- Actor interactions
- Entrances and exits
- Relevant spatial relationships
- Semantic events and possible cues
- Explicit and implicit headcounts
- Ambiguities and inconsistencies

### 5.2 Structured Output

Define a validated JSON schema for the breakdown.

Suggested structure:

```json
{
  "scene": {
    "id": "scene_90",
    "title": "Crisis Room",
    "location": {
      "name": "Eibsee Hotel Crisis Room",
      "interior": true
    }
  },
  "characters": [],
  "props": [],
  "setElements": [],
  "actions": [],
  "dialogue": [],
  "findings": []
}
```

Each extracted item should contain supporting evidence.

Suggested metadata:

- Source text excerpt
- Source text range
- Explicit or inferred
- Confidence or uncertainty classification
- Review status

Source ranges should refer to stable offsets or IDs in the imported screenplay revision.

Do not fabricate exact references or confidence percentages.

### 5.3 Separate Source Facts from Inference

Every extracted item must be classified as one of:

**Explicit**

Directly supported by the screenplay or provided reference material.

**Inferred**

A reasonable interpretation that is not directly stated.

**Unresolved**

Insufficient or conflicting information.

Do not present inferred information as fact.

### 5.4 Analysis Progress

Show lightweight progress states:

- Reading screenplay
- Identifying scene elements
- Checking consistency
- Preparing breakdown

These may represent real processing stages or a neutral progress state.

Do not invent percentages or claim individual analysis stages have completed unless the implementation actually tracks them.

### 5.5 Analysis Failure

If the LLM is unavailable or returns invalid structured output:

- Preserve the screenplay.
- Show a useful error.
- Allow retry.
- Allow manual breakdown creation.
- Do not produce fake analysis results.

---

## 6. Inconsistency Detection — Critical Feature

**The application must identify possible problems without automatically fixing them.**

Example:

A screenplay indicates ten people in a room, but only nine individual roles can be identified.

The application should report this discrepancy.

It must not silently invent a tenth character.

### 6.1 Finding Categories

**Missing Information**

A required element is referenced but not sufficiently described.

**Count Ambiguity**

The number of characters, props or other elements is unclear.

**Potential Contradiction**

Two statements may be inconsistent.

**Ambiguous Reference**

A character, object or location cannot be resolved confidently.

**Asset Availability**

An element is identified in the screenplay but no matching 3D asset exists.

Keep content inconsistencies separate from asset-library limitations.

### 6.2 Findings Must Be Evidence-Based

Each finding must contain:

- Short title
- Explanation
- Relevant source excerpts
- Affected scene elements
- Classification
- Suggested review action

Example:

```json
{
  "type": "count_ambiguity",
  "severity": "review",
  "title": "Unclear character count",
  "description": "The stated number of people may not match the number of individually identified roles.",
  "sourceReferences": [],
  "status": "open"
}
```

For Scene 90, do not assume there are exactly nine identifiable people.

The screenplay refers to approximately ten people and contains both named and grouped roles. The analysis must distinguish these categories and determine whether a genuine mismatch exists.

### 6.3 Director Controls

For each finding, provide:

- View evidence
- Mark as reviewed
- Keep unresolved
- Add director note
- Edit breakdown manually

Do not automatically repair a finding.

Reviewing a finding does not necessarily mean resolving it.

### 6.4 Original Content Protection

The AI must never change original screenplay text while performing a breakdown.

Any proposed screenplay correction is separate from the analysis and requires explicit user approval.

---

## 7. Breakdown Review Workspace

### 7.1 Layout

Use a two-panel layout where screen size permits.

**Left: Screenplay**

Show original source text with highlighted references.

**Right: Structured Breakdown**

Show grouped scene elements:

- Cast
- Location
- Set
- Props
- Dialogue
- Actions
- Findings

### 7.2 Interaction

Clicking a breakdown item highlights its supporting source passage.

Clicking an identified character in the screenplay highlights the corresponding breakdown entry.

Clicking a finding opens its supporting evidence.

A user must be able to understand why the system extracted a particular item.

### 7.3 Cast Review

Display:

- Character name
- Speaking/non-speaking status
- Description
- Required actions
- Available character model
- Identification status

For grouped characters, distinguish the group from explicitly identified individuals.

Do not automatically expand an unspecified group into arbitrary named characters.

### 7.4 Prop Review

Display:

- Prop name
- Source reference
- Actors interacting with it
- Required actions
- Asset match status

Example:

Laser pointer — Identified in screenplay — Used by Falk — Matching 3D asset available.

### 7.5 Location Review

Display:

- Location description
- Set requirements
- Reference images, if available
- Available matching assets
- Missing elements

### 7.6 Review Is Not a Mandatory Approval Maze

The director must be able to proceed with unresolved findings.

Show a summary:

"3 findings require attention. You may continue and resolve them later."

Do not block assembly simply because the screenplay contains ambiguity.

Only block when the scene cannot be assembled due to a technical failure or invalid essential data.

---

## 8. Transition to Stage Assembly

### 8.1 Primary Action

Provide:

**Assemble Scene**

Before assembly, allow a choice between:

- Assemble from Breakdown
- Start with Blank Stage

Both options must lead into the same Stage workspace.

### 8.2 Assemble from Breakdown

Use the reviewed breakdown to create a first 3D representation.

The assembly system should:

1. Load or construct basic location geometry.
2. Place furniture.
3. Instantiate available actor models.
4. Assign character identities.
5. Place required props.
6. Create named spatial locations.
7. Establish initial actor positions.
8. Create initial scene actions and dialogue entries.
9. Prepare the timeline.

Only create what can actually be represented with available assets and supported behaviors.

### 8.3 Asset Mapping

The breakdown describes semantic elements.

The asset library contains actual 3D resources.

These must be connected through a separate asset-mapping step.

Example:

Screenplay element: "Conference table"

Asset match: `conference_table_01.glb`

If no matching asset exists:

- Show "Asset not found".
- Offer a simple placeholder.
- Allow manual library selection.
- Preserve the original semantic element.

Do not silently omit the item.

### 8.4 Placeholder Policy

Placeholders must be visually distinguishable from confirmed assets.

A placeholder is allowed for exploratory assembly.

A placeholder must not be represented as a completed functional object if required interactions are unsupported.

Example:

A generic box can represent a phone visually, but it does not automatically support pickup or hand attachment.

### 8.5 Scene 90 Assembly

The example scene must load with a predefined, functioning assembly configuration.

Include the required crisis-room environment, main cast, props, actions and cue structure.

The built-in scene should not depend on generating a complete 3D environment from scratch with an LLM.

The LLM breakdown may inform the assembly, but reliable asset mappings and scene templates should guarantee that the reference demonstration works.

---

## 9. Blank Stage Workflow

### 9.1 Empty Scene Entry

Users can choose "Start with Empty Stage" directly from the landing page.

Create a new scene with:

- Default camera
- Neutral ground/grid
- Basic lighting
- Empty actor list
- Empty prop list
- Empty timeline

Do not automatically insert characters, furniture or screenplay-related objects.

### 9.2 Asset Library

Provide a searchable library organized into:

- Actors
- Furniture
- Props
- Architecture
- Environments
- Cameras
- Animations

### 9.3 Manual Placement

Users must be able to add assets to the stage.

Support:

- Click to add
- Drag from library to stage, where practical
- Select
- Move
- Rotate
- Scale
- Duplicate
- Delete

Use visible transform gizmos.

Support snapping as a later enhancement.

### 9.4 Property Inspector

Selecting an object opens a contextual inspector.

Actor inspector:

- Name
- Character profile
- Position
- Rotation
- Available animations
- Current action
- Director notes

Prop inspector:

- Name
- Position
- Rotation
- Interaction capabilities
- Owner/attachment status

Camera inspector:

- Name
- Transform
- Focal length
- Framing
- Setup metadata

### 9.5 Adding a Script Later

A blank-stage project must be able to import a screenplay later.

The user may then analyze the script and review asset mappings against the existing stage.

Do not automatically erase or replace manually positioned assets.

New breakdown information should be proposed as additions or changes, requiring approval.

---

## 10. Stage Workspace UX

### 10.1 Main Layout

The Stage workspace consists of:

**Left sidebar**

Scene hierarchy and asset library.

**Center**

Large interactive 3D viewport.

**Right inspector**

Properties of the selected actor, prop, set element or camera.

**Bottom**

Collapsible timeline and playback controls.

**Director input**

Persistent text/voice input accessible without changing workspaces.

Avoid showing every panel at full size simultaneously.

### 10.2 Contextual UI

The interface should adapt to selection.

When an actor is selected, prioritize:

- Character
- Animation
- Position
- Actions
- Director notes

When a prop is selected, prioritize:

- Transform
- Interaction
- Ownership

When a camera is selected, prioritize:

- Framing
- Lens
- Setup

Do not fill the interface with irrelevant controls.

### 10.3 Scene Hierarchy

Example:

Scene 90

- Location
- Characters
- Props
- Cameras
- Actions

Selecting an item in the hierarchy highlights it in the 3D viewport.

### 10.4 Source Relationships

Maintain links between:

- Screenplay character and 3D actor
- Screenplay prop and 3D prop
- Scripted action and timeline action
- Semantic event and dependent reaction

Selecting one should allow navigation to its related representations.

---

## 11. Director Workflow

The existing Director Notes functionality must be preserved.

### 11.1 Text and Voice

Support:

- Typed instructions
- Whisper Local speech recognition
- Browser Native Local recognition, when available

Both speech engines produce editable text.

All inputs use the same validated Director Notes pipeline.

### 11.2 Context-Aware Directions

When an actor is selected, the Director input should understand that actor as the primary context.

Example:

Select Falk.

Speak:

"Walk to the screen before your next line."

The system should resolve the selected actor and relevant dialogue.

If the intended action is ambiguous, show alternatives rather than silently guessing.

### 11.3 Structured Change Preview

Before applying a direction, show:

- Affected actors
- Actions being added or modified
- Relevant cues
- Timing changes
- Potential conflicts

Require confirmation before changing the authoritative scene model.

### 11.4 Persistent Notes

Accepted directions must:

- Survive replay
- Survive page refresh
- Be inspectable
- Be editable
- Be removable or disabled

A director should be able to ask an actor what it is currently doing and why.

---

## 12. Timeline and Rehearsal

The timeline must connect script, actions and events.

Provide:

- Actor tracks
- Scripted dialogue beats
- Action clips
- Semantic markers
- Derived reactions
- Shared playhead

Selecting a dialogue line in the screenplay should navigate to its corresponding timeline location when a timing relationship exists.

### 12.1 Table-Slam Sequence

Scene 90 must retain the mandatory synchronized table-slam sequence.

At the actual table-impact marker:

- Relevant actors freeze their reaching movements.
- Current poses are preserved.
- Prop ownership remains correct.
- Derived reactions are triggered.
- All cameras show the same scene state.

Retiming the table-slam must move dependent reactions automatically.

### 12.2 Deterministic Playback

All timeline operations must use the shared canonical scene model and compiled event schedule.

Support:

- Play
- Pause
- Restart
- Seek
- Scrub
- Replay
- Step by beat

Do not depend on callbacks that only fire during forward playback to reconstruct semantic state.

---

## 13. Camera Studio Integration

The existing four-camera Camera Studio remains part of the product.

It must be accessible from Stage and Director workflows.

Support:

- Add camera
- Create camera from current view
- Adjust position and orientation
- Select lens
- Save setup
- Observe four synchronized previews
- Capture still images

Camera setups must remain associated with the same scene.

The phone-based viewfinder requirement from the original detailed brief also remains in scope.

Do not create a second independent scene for camera previews.

---

## 14. Navigation and State Management

### 14.1 Nonlinear Navigation

The onboarding journey is guided, but the workspace is not a rigid wizard.

Users must be able to move backward and forward between:

Script, Breakdown, Stage, Director and Cameras.

Do not require repeating completed analysis when returning to Stage.

### 14.2 Source Revisions

If the screenplay changes after a breakdown has been generated:

- Preserve the previous breakdown.
- Mark it as based on an older script revision.
- Offer reanalysis.
- Show potential impact on existing scene elements.

Do not automatically overwrite a manually modified stage.

### 14.3 Save State

Store:

- Project metadata
- Script revisions
- Breakdown
- Review findings
- Asset mappings
- Actors
- Props
- Actions
- Reaction rules
- Cameras
- Director notes

Use browser storage suitable for each data type.

Provide project JSON export/import.

Never export API credentials.

### 14.4 Undo/Redo

Provide undo/redo for meaningful editing operations.

Use the existing structured change-transaction architecture wherever possible.

---

## 15. User Experience Quality Requirements

### 15.1 Visual Language

Use a modern, professional, minimal interface.

Design characteristics:

- Dark neutral workspace
- Strong typography
- Restrained accents
- Clear information hierarchy
- Large 3D viewport
- Minimal initial UI
- Contextual panels
- Predictable navigation

### 15.2 Filmmaking Language

Use terminology familiar to directors.

Prefer:

- Scene
- Actor
- Action
- Cue
- Reaction
- Take
- Camera
- Setup
- Director Note

Avoid exposing terms such as:

- Event Bus
- Dependency Graph
- State Reducer
- JSON Schema
- AnimationMixer

These can appear in an optional developer/debug view.

### 15.3 Transparent AI

Make it visually clear whether information originates from:

- Screenplay
- AI inference
- Manual director decision
- Available asset library

Never make all four sources look equivalent.

### 15.4 Progressive Disclosure

Do not expose advanced timing, skeleton or animation configuration before users need it.

A first-time user should be able to understand the product without reading documentation.

---

## 16. Required End-to-End User Flows

### Flow A — Script-First

1. Open application.
2. Select Scene 90.
3. Read or inspect screenplay.
4. Click Analyze Scene.
5. Review extracted characters, props and location.
6. Inspect ambiguity findings.
7. Leave unresolved findings unchanged.
8. Click Assemble Scene.
9. Observe the initial 3D set.
10. Select an actor.
11. Give a text or voice direction.
12. Approve the proposed change.
13. Play the scene.
14. Observe synchronized reactions.
15. Open Camera Studio.
16. Watch the scene through multiple cameras.
17. Save the project.

### Flow B — Blank Stage

1. Open application.
2. Select Empty Stage.
3. Open asset library.
4. Add a room or environment.
5. Add two actors.
6. Position actors manually.
7. Assign animations.
8. Add a camera.
9. Create a cue-based reaction.
10. Rehearse the scene.
11. Save the project.

No screenplay or LLM is required for this flow.

### Flow C — Investigating an Inconsistency

1. Run screenplay analysis.
2. Open Breakdown.
3. See a cast-count ambiguity.
4. Click the finding.
5. Inspect supporting screenplay passages.
6. Mark the finding as reviewed but unresolved.
7. Continue to Stage.
8. Keep the unresolved finding accessible.

The application must never add a missing character automatically.

### Flow D — Script Revision

1. Assemble a scene.
2. Return to Script.
3. Edit source text.
4. Save a new revision.
5. Observe a notice that the breakdown is outdated.
6. Request reanalysis.
7. Review proposed differences.
8. Choose which changes to apply.

Existing manual stage work must be preserved unless explicitly changed.

---

## 17. Acceptance Criteria

The UX/UI implementation is complete when:

- [ ] The initial interface is minimal.
- [ ] Users can choose Script, Import or Empty Stage.
- [ ] Scene 90 is available as a built-in example.
- [ ] The LLM can analyze the screenplay into structured scene data.
- [ ] The Breakdown identifies characters, locations, props and actions.
- [ ] Potential inconsistencies appear as reviewable findings.
- [ ] Findings link to supporting source passages.
- [ ] The AI does not silently fix screenplay inconsistencies.
- [ ] Users can assemble a scene from the Breakdown.
- [ ] Unavailable assets are identified.
- [ ] Placeholders are clearly labeled.
- [ ] Users can start with a completely empty stage.
- [ ] Assets can be added and positioned manually.
- [ ] Stage, Script and Breakdown remain linked.
- [ ] Users can switch workspaces without losing state.
- [ ] Director Notes support text and both speech engines.
- [ ] Confirmed director instructions modify the canonical scene model.
- [ ] Scene 90's synchronized table-slam demonstration still works.
- [ ] The four-camera studio remains synchronized.
- [ ] Scene and project state can be saved and restored.
- [ ] The application works as a static GitHub Pages site.

---

## 18. Implementation Order

**Phase 1 — Product Shell**

Minimal landing page, workspace navigation and project persistence.

**Phase 2 — Script Experience**

Built-in Scene 90, screenplay import and editor.

**Phase 3 — AI Breakdown**

Structured extraction, evidence references and inconsistency findings.

**Phase 4 — Breakdown Review**

Source-linked review, classifications and asset mapping.

**Phase 5 — Stage Assembly**

Connect the reviewed breakdown to the 3D scene and available assets.

**Phase 6 — Blank Stage**

Manual object library and placement workflow.

**Phase 7 — Cross-Workspace Integration**

Connect screenplay, actors, props, timeline, Director Notes and cameras.

**Phase 8 — End-to-End Validation**

Test the Script-to-Stage flow and ensure Scene 90's mandatory table-slam sequence remains functional.

**Phase 9 — Deployment**

Commit, push, deploy and verify the updated application on GitHub Pages.

---

## 19. Deliverables

Devin must provide:

1. Updated GitHub repository.
2. Live GitHub Pages application.
3. Working minimal start screen.
4. Script-first workflow demonstration.
5. Scene 90 breakdown with actual findings.
6. Review interface with source references.
7. Stage assembly demonstration.
8. Blank-stage workflow demonstration.
9. Working cross-workspace navigation.
10. Proof that the existing table-slam, cue and camera functionality remains operational.
11. Screenshots of the major workspaces.
12. List of incomplete requirements and limitations.

Do not represent static mockups as completed workflows.

Validate the actual application in the browser.

## Final Design Principle

The interface should progressively reveal complexity.

The user starts with a screenplay, not a technical dashboard.

The AI helps interpret the scene, but does not decide silently.

The director can inspect uncertainties, assemble a rough scene, change its blocking, direct actors, rehearse and frame shots.

**One screenplay. One scene model. Multiple ways to explore, direct and film it.**
