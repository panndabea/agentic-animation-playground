---
status: reference
verified: 2026-11-18
---

# Glossary

Film words first, then what they mean in Agentic Previs. Technical names are in `code` for people who need them.

## Animatic
A rough moving version of a film made from storyboard images or simple animation, used to judge timing. Agentic Previs plays a live 3D version of this; you can export stills and shot lists, but not a rendered animatic video.

## Blocking
Where actors stand, when they move, where they look. In the app you block with **Move To**, **Look At**, **Wait**, **Sit**/**Stand** in the Blocking mode, or by asking the Director in plain language. Each move becomes an *action* on the timeline. See [Directing actors](/filmmakers/directing).

## Camera Setup
One saved camera position with lens and sensor, e.g. "90B — Lackner MCU, 50 mm, Super 35". Up to four are shown at once in Camera Studio; you can save more. The iPhone viewfinder can drop new setups into the scene. `camera` in `js/core/camera.js`.

## Cue
Something that starts something else: a line of dialogue ending, an actor arriving, a hand hitting the table. In the app a cue is a **semantic marker** or a line edge that other actions are anchored to.

## Take
One variation of the scene, e.g. "Take B — Delayed Tension". Take A is the scene itself; other takes only store their differences. Changing a take never changes another take. See [Takes](/takes).

## Shot
A planned piece of coverage: one camera setup, one take, and a time range, either absolute or tied to an event ("2 s before the table slam"). Shots collect storyboard frames and go into the shot list. See [Shot lists and exports](/filmmakers/shots-and-exports).

## Reaction
What someone does *because* of something else: the room freezes when Lackner's palm hits the table. A reaction follows its trigger: move the slam and the freeze moves with it. In the data this is a *reaction rule*.

## Physical Business
Small activity that makes a scene feel alive: sorting papers, threading cables, fiddling with a phone. In the app, business loops run on props until something interrupts them (e.g. a freeze).

## Smart Prop
A prop that knows what can be done with it: a phone can be picked up and held, a laser pointer can point, a table is a surface. An actor only *owns* a prop once the grab is **secured**, not when the hand merely gets close. See [Smart Props](/smart-props).

## Semantic Marker
A named moment inside an action, such as `impact` in the table slam or `secured` in a reach. Markers have stable IDs, so a reaction tied to "Lackner's impact" still finds it after you retime the slam. Recorded motions can carry markers too.

## Motion Capture
Recording a real performance and applying it to a 3D actor. Motion Studio does this with a webcam in the browser: it tracks your body, retargets it to the mannequin skeleton and saves it as a clip. The video itself is never stored. See [Motion Studio](/motion-studio).

## Previsualization (Previs)
Planning a film scene before shooting: blocking, camera positions, timing and coverage, in a cheap, changeable form. That is what this app is for.

## Director Note
A standing instruction in plain language ("Rothier reacts later"), kept on the scene and turned into concrete changes only after you approve the preview.

## Scene Health
An automatic check of the scene for problems: blocked walks, missing animations, broken cues, cameras that miss a key moment. Results are *passed*, *warning*, *error*, *unverified* or *not checked*, and add up to **Ready**, **Needs Review** or **Not Ready**. See [Scene Health](/scene-health).

## Freeze
Holding an actor exactly in the pose they had at a moment, e.g. at the table slam. Seeking backwards and forwards always shows the same frozen pose.
