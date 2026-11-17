# Three design directions

| | A · Production Binder | B · Rehearsal Stage (recommended) | C · Cue Board |
|---|---|---|---|
| Metaphor | screenplay binder with tabs | theatre stage with drawers | production wall with cards |
| Primary interaction | reading + highlighting source | direct manipulation in 3D | sorting / linking cards |
| Language | editorial, typographic | dark cinematic, viewport-first | dense workspace |
| Density | medium | low (progressive) | high |
| Patterns | pat-visual-provenance, pat-annotated-timeline, pat-narrative-briefing | pat-mixed-initiative-direct-manipulation, pat-visual-provenance, pat-progressive-complexity-ladder | pat-persistent-insight-workspace, pat-visual-provenance, pat-annotated-timeline |
| References | ref-storyfacets, ref-waitgpt | ref-mit-pluto, ref-waitgpt | ref-waitgpt, ref-storyfacets |

**A — Production Binder.** Workspaces are binder tabs (Script · Breakdown · Stage · Director · Cameras). Script and Breakdown share a two-column page: the screenplay on the left with highlights, items grouped on the right, each with an Explicit / Inferred / Unresolved badge. The stage is a full tab. Strong for review and evidence; the 3D scene feels further away. Risk: it reads like a document tool, and the stage is used less.

**B — Rehearsal Stage.** The 3D viewport is always the centre; Script, Breakdown and Director are drawers that slide over it, and the top bar switches the content of the left drawer. Selecting an actor in 3D shows its lines in the script drawer, and its findings and asset status in the inspector. Clicking a script line selects the actor and seeks the timeline. Landing: “Start with a scene.” with three cards. Evidence badges and the source colours (script / AI inference / director / asset library) are the same in every drawer. Risk: drawers can crowd small screens; a side-by-side review needs ≥1280 px.

**C — Cue Board.** Findings, breakdown items, AI proposals and director notes are cards on a board, linked by lines to script passages and timeline beats; the stage is a large card. Non-obvious, built on research: insight persists and is traceable, and nothing is fixed silently. Risk: highest complexity, and the board can become a second scene model if it is not strictly a view.

**Recommendation: B.** It keeps the original priority, “make animations visible and explorable”, and the PRD’s large viewport and contextual inspector. A’s two-column evidence view becomes B’s full-width Breakdown drawer.
