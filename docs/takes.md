---
status: verified
verified: 2026-11-18
---

# Takes & Rehearsal Variations (v8)

A take is a creative variation of one scene, not an undo snapshot. All takes share one base scene
(actors, set, props, cameras, assets); each take stores only an overlay of structured operations on
stable ids.

## Model

- `project.scene` is the base scene. `project.takes = { activeId, list }`.
- A take has `id`, `label` (A, B, …), `name`, `description`, `baseTakeId` (the take it was made from),
  `sceneRevision`, `createdAt`, `updatedAt`, `notes`, `operations` and a change `log`.
- Operations (`js/core/takes.js`): `set` / `unset` (one field of one entity), `add`, `remove`, `setKey`,
  `setMeta`. Each operation keeps the base value it was authored against (`before`).
- `applyOverlay(base, ops)` builds a take's evaluated scene. An operation whose `before` no longer
  matches the base is **stale**: it is reported in the Takes drawer and in Scene Health and is not
  applied. You decide: “Re-apply on current base” or “Drop outdated overrides”.
- A new take copies the overlay of the take it is made from; the source take is never changed.
  Deleting a take never touches the base scene, assets or other takes; children are re-parented.
- No geometry, animation or texture is copied per take. Compiled schedules are cached per take and
  invalidated when the take or the base changes.

## Where edits go

- The original take (Take A: no parent, no overrides) is the base scene itself. Its edits change the
  base; other takes inherit them unless they override the same value (then that override is reported
  as outdated).

- Default: the active take only. The Takes drawer has “Edits go to: Base scene (all takes)”.
- Camera edits are shared by default (“Camera edits: Shared by all takes”); switch to “Take X only”
  for take-specific framing. The comparison camera list marks cameras as shared or take-specific.
- Director proposals (typed or spoken) show “Applies to: Take B — … only / New take / Base scene”
  before “Apply & replay”. The prompt includes the active take; the model may set `"scope": "base"`
  or `"newTake": { "name": … }`. Provenance (direction text, source and target take, scope, time,
  touched entities) is stored with the take's history entry.

## Undo and history

- Undo/Redo step through edits of the active take; each take keeps its own undo stack.
- The history list in the Takes drawer can revert a single older change. Reverting is a new,
  compensating edit: values still as the change left them are restored; numeric timing that was
  changed again later is shifted back by the change's own delta; anything else is reported and not
  reverted.

## Comparison

“Compare takes…” shows two takes side by side through the one renderer. For each side the shared actor
and prop views are posed from that take's own evaluated state (`app.poseAt`) and rendered into its
viewport; the next frame re-poses the live take, so no state carries over.

- **Event sync** aligns both takes on one semantic event (e.g. `lackner.table_slam.impact`). The
  playhead is relative (−2 s … Event … +2 s); captions show each side's absolute scene time. If the
  event is missing in a take, that side is not shown and a notice says so; no other event is
  substituted.
- **Timecode sync** shows both takes at the same absolute time.
- Camera: stage view or any setup; “Same camera” uses the active take's setup for both sides.
- Differences are grouped as Blocking, Timing, Reactions, Props, Cameras and Director Notes. Authored
  changes are listed separately from derived consequences (events that moved, appeared or vanished);
  derived consequences are never stored as edits. Clicking an item selects the actor / action or
  jumps the playhead.
- Scene Health findings that are new in the right-hand take are listed below.

## Viewfinder, Camera Studio, export

- The iPhone viewfinder receives the evaluated active take (with `meta.take`); the phone cannot
  create or store takes.
- PNG names include scene, take, camera setup and (optionally) time, e.g.
  `scene90_take-b_cam1_90a_wide_t185.26s.png`.
- Project export/import includes takes; import validates ids, parents (no cycles), the active take
  and operation structure, and warns about stale overrides. No API keys are exported. A single take
  can be exported as `agentic-animation-playground/take` JSON.

## Limits

- The Director's `scope`/`newTake` fields are only exercised with fixed proposals in tests, not with
  a live Nebius call. Voice input reaches takes through the same editable draft as before.
- Comparison renders both sides every frame; on slow GPUs the stage quality setting applies to both.
- Props and set pieces that exist only in a non-active take are not drawn in the comparison (actors are).
- Order changes of existing entities are not part of an overlay (only content changes are).
