# Design brief — Script-to-Stage (PRD Addendum v4.0)

Library: panndabea/design-inspiration-library @ 2347e7b

- **Audience:** film directors / previs artists; know screenplays, cameras, blocking; not 3D or LLM internals.
- **The one thing:** go from a screenplay to a rehearsable 3D scene while seeing what the AI read, inferred or could not resolve.
- **Content objects:** screenplay revisions, breakdown items (explicit / inferred / unresolved, with source ranges), findings, asset mappings and placeholders, actors, props, actions, cues, director notes, cameras.
- **Usage:** repeated tool (projects), plus a one-time first-run onboarding.
- **Constraints:** static GitHub Pages, vanilla JS + three.js, no backend, Nebius optional (an empty stage needs no key), WCAG 2.2 AA, desktop-first with a usable tablet layout, the existing Scene 90 / camera / voice features must keep working.
- **Archetypes:** create/author (primary), decide/operate (review of findings).

Queries run: "screenplay script breakdown evidence", "ai provenance source fact inference", "workspace authoring tool progressive disclosure", "3d scene spatial stage", "timeline rehearsal film", patterns "provenance evidence ai uncertainty", "authoring workspace direct manipulation".

Shortlist: pat-visual-provenance, pat-mixed-initiative-direct-manipulation, pat-persistent-insight-workspace, pat-annotated-timeline, pat-narrative-briefing, pat-progressive-complexity-ladder; ref-waitgpt (inspectable AI steps), ref-storyfacets (evidence as a traceable story), ref-mit-pluto (text ↔ visual edits under author control). Dropped: pat-spatial-data-room (unsuitable for everyday tools), ref-epoch-lives / ref-erask (keyword hits only).
