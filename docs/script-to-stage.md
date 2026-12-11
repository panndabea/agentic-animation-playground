---
status: verified
verified: 2026-12-11
---

# Script-to-Stage (PRD addendum v4.0) — what exists and how it is verified

Design: direction **B · Rehearsal Stage** ([decision](https://github.com/panndabea/agentic-animation-playground/blob/main/docs/design/04-decision.md)). The 3D stage stays in the middle;
Script and Breakdown are drawers over it; Stage and Camera Studio share one canonical scene.

The public example is now **Macbeth · Das Bankett**. It follows
**Original → 3D scene → staging**: the complete English Act III, Scene IV is
retained in immutable revision r1, the user builds a neutral rehearsal set in
Take A, then creates the authored staging in Take B. No AI setup is needed.
See the [Macbeth walkthrough](/filmmakers/macbeth). The former copied screenplay
has been removed from the shipped source; legacy mechanical tests use synthetic
rehearsal text and retain their stable IDs. The historical table below describes
that regression coverage, not the public start-screen example.

## Flows

| Flow | Status | Evidence |
|---|---|---|
| A · Script-first (Scene 90 → screenplay → breakdown → findings left unresolved → assemble → play → cameras → saved) | works; AI analysis needs your Nebius key, the example also has a prepared (hand-written, labelled) breakdown | `tests/e2e/script-to-stage.spec.js` Flow A/C, existing Scene 90, Director, Voice and Camera tests |
| B · Empty stage (room, two actors, animation, camera, cue reaction, rehearse, reload) | works | Flow B test |
| C · Inconsistency (cast-count ambiguity, evidence, kept unresolved, still listed after assembly) | works | Flow A/C test |
| D · Revision (edit → new revision r2, r1 untouched → outdated notice → re-analysis → pick changes → stage edits kept) | works with the mocked model in tests; with a real model the diff quality depends on the model | Flow D test |
| Failure (HTTP error, malformed JSON → error, retry, manual breakdown; screenplay unchanged) | works | failure test |

## Model

- **Project** (`js/core/project.js`): title, immutable screenplay revisions (`r1` is the original), selected scene,
  breakdown, finding review state, asset mappings, links breakdown → stage, scene. Stored per project in
  `localStorage` (`aap.projects.v1` index); the old single-scene autosave is migrated into a project once.
  Example and import always create a **new** project. Export = project JSON (no API key, no settings).
- **Parser** (`js/core/screenplay.js`): scene headings, character cues, parentheticals, dialogue, action, transitions,
  with `[start, end)` offsets into the revision text. Heuristic; PDF is not imported (paste the text).
- **Breakdown** (`js/core/breakdown.js`): one structured JSON request to Nebius. Every item has a classification
  (explicit / inferred / unresolved) and evidence excerpts. Offsets from the model are ignored: excerpts are searched
  in the revision text; an excerpt that is not found is kept but flagged “Excerpt not found”. No confidence numbers.
  Groups (“SEVEN officials”) stay groups. Asset findings are computed locally from the asset library.
- **Assembly** (`js/core/assemble.js`): Scene 90 uses the predefined crisis-room template (ten actors, table slam,
  freeze rules, cameras 90A–D) plus links to the breakdown; it does not ask a model to build the room.
  Other scripts: location → room, mapped furniture/props, one actor per individual character up to 12, dialogue from
  the parsed screenplay. Assembly is additive: existing actors keep their positions. Unmapped elements become
  orange **PLACEHOLDER** boxes with the element name and no interactions. Assembly is one undo step.

## Limitations

- AI breakdown quality depends on the model; only mocked responses are tested automatically.
- The prepared Scene 90 breakdown is written by hand and labelled as such; it is not AI output.
- Generic assembly places furniture and actors on simple default spots; it does not stage blocking from action text.
  Actions from the breakdown are listed but not turned into timeline clips (dialogue lines are).
- Furniture and architecture are simple procedural shapes; there are no character models beyond the two mannequins.
- Library props (phone, radio, …) can be placed and held by reach actions, but there is no auto-generated grab action.
- Multi-scene screenplays: one scene at a time is analysed and assembled.
- No snapping; prop gizmo moves only, set pieces move/rotate/scale.
- Script ↔ timeline linking uses exact dialogue matches; action lines link to breakdown items only.
- Finding edits use simple prompts (name, description) rather than a full form.
