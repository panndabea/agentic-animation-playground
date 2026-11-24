---
status: verified
verified: 2026-11-24
---

# Directing actors and props

## 8. Place actors and props

Select an actor on the stage or in the **Scene** list on the left. The right-hand panel shows position, facing, posture, emotion and the actor's actions. Props come from the **Library** tab; a prop can lie on a surface or be held by an actor (see *Smart props* below).

## 9. Direct an actor

There are two ways, and both end in the same place: actions on the timeline.

**By clicking: Blocking mode.** Click **Blocking** in the stage toolbar. Select an actor, then:

- **Move To**: click a spot on the floor. The planned route appears; furniture and chairs are walked around.
- **Look At**: click another actor or a point.
- **Wait 1 s**, **Sit down in…**, **Stand up**: in the Blocking panel for the selected actor.

**By writing: AI Director.** Click **AI Director** and write what you want, for example *"Rothier, stand up after the slam and walk to the window"*. The Director shows a preview (path, timing, conflicts). Nothing changes until you press **Apply direction** (or **Apply & replay**). Director Notes ("Rothier always reacts a beat late") stay on the scene; you can edit, disable or delete them. Voice input works too: press the microphone and speak.

### Prompt examples

Use concrete names and observable actions. Anchor timing to a line, action or another actor instead of a clock time. The example buttons in the AI Director change with the loaded scene.

For **Demo C - AI Director** (Lena, Tom and Mara), try one prompt at a time:

- *"When Lena hits the impact moment, Tom should flinch immediately and then stare at her. Mara should calmly turn her head toward Lena and shake her head half a second later."*
- *"Make Tom jump back in fear when Lena strikes, and have Mara give a slow approving nod after Tom recovers."*
- *"Lena should strike twice. Tom freezes for a second at each impact, and Mara looks at Tom."*
- *"Put camera 1 on a 35 mm lens and replace camera 4 with a reaction shot of Tom."*

For **Scene 90**, create a new Take for each larger experiment so the reference staging remains easy to compare:

- *"Create a new take called Window tension. After Lackner finishes saying 'No one sends a message', Rothier stands up, walks to the window and looks outside."*
- *"Create a new take called Uneasy Rothier. Make Rothier's reach for the radio take 2.5 seconds, and have him look at Lackner 750 milliseconds after the table impact."*
- *"Technician, stay out of Lackner's path. When Kleinkirchner leaves the room, return to the wall jacks."*
- *"After Rothier says 'There could be more', Police and Fire reach for their phones while Rothier reaches slowly for his radio. When Lackner's palm hits the table, all three stop where they are."*
- *"Set camera 90A to 24 mm, camera 90B to 85 mm, camera 90C to 50 mm and camera 90D to 35 mm."*

Scene 90 already contains its reference blocking and table-slam reactions. These prompts are useful as alternate Takes or as wording patterns for another imported scene; applying an instruction that is already present may produce no meaningful visual change.

You can also switch to **Ask an actor** without changing the scene:

- *"Falk, what are you doing when Lackner hits the table, and what cue are you reacting to?"*
- *"Rothier, why do you reach for the radio after your warning?"*

The Director can only propose actions, props, locations and animation clips that exist in the current scene. If a request is unavailable or ambiguous, the preview should state the limitation instead of inventing it.

![Blocking mode with a planned route](/screenshots/blocking.png)

### Smart props

An actor only *holds* a prop once the grab is **secured**: the hand reaching it is not enough. You can see this on the timeline: a reach has *contact* and *secured* markers. Phones, radios, papers, the laser pointer and the laptop know what can be done with them; the app refuses an action a prop cannot support. Details: [Smart Props](/smart-props).

## 10. Rehearse the scene

Press **▶** on the timeline. **⏮ line** and **line ⏭** jump between dialogue lines; in Blocking mode **Next event ⏭** steps to the next event. Drag the playhead anywhere, forwards or backwards: the room always shows the same state for the same moment, including frozen poses and who holds which prop.

Reactions follow their cue: if Lackner's table slam happens later, everyone who freezes on it freezes later too.

Next: [Cameras and the iPhone viewfinder](./cameras).
