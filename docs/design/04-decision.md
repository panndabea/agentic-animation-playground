# Decision — B · Rehearsal Stage (approved by the user)

Library @ 2347e7b. Patterns: pat-mixed-initiative-direct-manipulation, pat-visual-provenance, pat-progressive-complexity-ladder. References: ref-mit-pluto, ref-waitgpt.
Rejected: A (stage feels far away; its two-column evidence view lives on as the Breakdown drawer), C (risk of a second scene model).

## Architecture
- `js/core/script90.js` built-in screenplay text; `js/core/screenplay.js` parser → scenes + elements with stable ids and [start,end) offsets per revision.
- `js/core/project.js` project = { id, title, script: { revisions[], current }, breakdown, findings state, assetMappings, scene }. Stored in localStorage (index + one key per project); legacy `aap.scene.v1` is migrated. Examples always create a new project.
- `js/core/breakdown.js` prompt + validation of the LLM JSON; evidence excerpts are re-located in the revision text by string search (LLM offsets never trusted); unresolvable excerpts are flagged. Asset-availability findings are computed locally from `js/core/assets.js`, separate from content findings.
- `js/core/assemble.js` breakdown + mappings → scene. Scene 90 uses the predefined template (`scene90()`) plus source links; groups are never expanded; unmatched elements become labelled placeholders (no interactions).
- UI: landing overlay, workspace bar (Script · Breakdown · Stage · Director · Cameras), Script and Breakdown drawers over the stage, context chip for the selected actor in the Director, redo.
- Source colours: script, AI inference, director, asset library — the same badges everywhere.
