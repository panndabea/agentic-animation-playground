---
status: verified
verified: 2026-12-12
---

# Smart Props & Physical Business (v7)

Props stay in the canonical scene (`scene.props`). Ownership and placement come from
prop events on the compiled schedule (`propsAt`). No second prop state exists, and no
physics engine is involved.

## Capabilities

`js/core/props.js` lists the interactions per prop kind. Only implemented ones are listed:

| Kind | Capabilities |
|---|---|
| phone, radio | reach, pickUp, hold, putDown, checkPhone |
| laser | pickUp, hold, point, putDown |
| papers | pickUp, hold, shufflePapers, drop, collect, putDown |
| laptop | approach, typeLaptop |
| cable | holdEndpoint, cableWork |
| screen | lookAtTarget, pointTarget |
| candle, candelabrum | light, extinguish (scheduled lighting; placement in the editor) |
| table / chair (set) | supportSurface, contactTarget, tableSlam / sit, stand, occupancy |

The prop inspector (select a prop in Scene → Props) shows its kind, its capabilities, the
owner and hand at the playhead, the actions that use it and their notes. It only offers
buttons for capabilities the prop has. Each button opens the normal Director proposal.

## Candles and banquet-hall placement

Macbeth's hall includes three three-armed table leuchters, a single candle beside
Banquo's place and two wall candles. Select a candle in **Besetzung & Objekte →
Scene → Props**. **Zu Beginn angezündet** edits its initial state; position,
height and rotation move the fixture. **Am Abspielkopf anzünden/löschen** opens a
validated cue preview; nothing changes until Apply.

Lighting is evaluated from the schedule. Rewinding restores a flame that has not
yet been extinguished, and a Take-local change leaves Take A untouched. Flame
variation depends only on prop ID and scene time, so paused frames and exported
scene replay do not drift. The optional Banquo cue is our own direction, carried
by a separate Director Note that can be disabled. These fixtures do not advertise
actor pick-up or an ignition clip.

The hall itself is an **Architecture** library asset. It has an open side portal,
solid walls, a hearth and derived named marks. Tables and chairs remain movable
canonical objects. Architectural transforms update the same footprints used by
the renderer, navigation and Blocking Board. Library tables are support surfaces,
including after rotation and scaling. The shell's front wall is visually cut
away from the exterior stage view; it still blocks actor paths.

## Phases and events

- **Pick up:** `approach` (walk, added when the prop is out of reach) → `reach` → `contact`
  → `secured` → `lift`. Ownership and the hand attachment change at **secured**.
- **Put down:** `lower` → `contact` → `released` → `withdraw`. The prop is placed at
  **released**, on the table, the side table or the floor. A target in the air or inside
  furniture is rejected.
- **Business:** `checkPhone`, `shufflePapers`, `typeLaptop`, `cableWork`. Each is a loop
  that runs for `durationMs` or `until` a line or event. There are no endless loops.
- **Event names** carry the action instance, e.g. `falk_take_laser@secured`
  (`falk.reach.secured`).
- **Interruptions:** A freeze before `secured` drops the event, so ownership does not change.

## Failures are reported, never hidden

A pick-up is rejected with a message when:
- the prop is held by someone else;
- the hand is already occupied;
- it is more than 1.0 m away (walk closer first);
- the prop cannot be picked up.

A put-down is rejected when the target is not on a surface.

## Grip calibration

Prop inspector → Grip calibration sets offset and rotation in the hand bone's frame
(`prop.grip`). These are saved with the project. "Save preset" stores them per prop kind for
the shared UAL rig in the browser (localStorage).

## Limitations

- Reaching, pointing and business are procedural arm IK. The library has no phone, typing,
  paper or cable clips, and each step is labelled "procedural".
- The approach point for a pick-up is a heuristic: the table edge on the actor's side.
- The cable is a simple line from the wall jacks to the technician's hand, not a simulated cable.
- The beam starts 7.5 cm along the pointer toward the target. That is the pointer's tip
  for the built-in mesh.
