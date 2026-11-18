---
status: verified
verified: 2026-11-18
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
| table / chair (set) | supportSurface, contactTarget, tableSlam / sit, stand, occupancy |

The prop inspector (select a prop in Scene → Props) shows its kind, its capabilities, the
owner and hand at the playhead, the actions that use it and their notes. It only offers
buttons for capabilities the prop has. Each button opens the normal Director proposal.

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
