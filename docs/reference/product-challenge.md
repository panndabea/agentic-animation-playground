---
status: verified
verified: 2026-11-24
---

# Product challenge

This page summarizes the product challenge in the supplied *Agentic Previs Detailed Brief* (Marc Weigert, 23 October 2026). It records product intent and demo context; it is not an instruction file for coding agents. The repository's current contracts, invariants and traceability pages remain authoritative for implementation.

## The problem

Prompted video is a poor rehearsal room for a long ensemble scene. A single generation cannot reliably preserve ten characters, their business, timing and eyelines across a roughly three-minute scene. Splitting the scene into short, pre-cut clips makes editorial decisions before the blocking has been discovered, loses the continuous master and makes every staging change expensive.

The missing tool is a persistent scene that exists in space and time. A director should be able to rehearse the full scene, revise actor blocking and then explore camera setups without regenerating the performance.

## The challenge

Build a real-time 3D rehearsal location where a director can block a screenplay scene with agentic digital actors and then set cameras.

The brief prioritizes:

1. **Real-time rehearsal.** The scene plays continuously. A direction changes the next run without a re-render, and the scene is not pre-cut.
2. **Legible actors.** Position, head direction, walking, sitting, kneeling, stairs and prop handling must read clearly. Photorealism is not required.
3. **Actors that can be directed and questioned.** Each actor has character, dialogue and business context. The director uses natural language; proposed actions remain grounded in the scene.
4. **Timing between actors.** Actions react to dialogue, scripted events and other actors' state rather than relying only on fixed clock times.
5. **A rough but useful set.** Geometry and named locations must be accurate enough for blocking, paths, obstacles and eyelines.
6. **Cameras placed from a phone.** Once blocking works, the phone acts as a virtual viewfinder for position, orientation and lens choice.

Photoreal rendering, facial animation, lip sync and final-pixel output are outside the challenge. The result is previs, not a finished film.

## Scene 90 acceptance scenario

Scene 90 is an Eibsee Hotel crisis-room meeting with about ten people, a long table, phones and radios, a presentation screen and a directorially dominant Lackner. It tests five things together:

- every person has readable business, from cable work and papers to pacing and presenting;
- dialogue cues movement, and actor actions can cue other actors;
- actors use named props such as phones, a radio, papers, cables and a laser pointer;
- blocking communicates status through standing, sitting, proximity and eyelines;
- Lackner's palm hitting the table is a shared semantic event: reaching hands, background business and attention change together.

The core proof is not merely that the freeze looks synchronized once. The same event-driven result must survive replay, seeking, backward scrubbing and retiming.

## Actor context and direction cues

The brief describes three inputs for every actor:

| Input | Purpose |
|---|---|
| Character | Identity, status, temperament and objective in the room |
| Dialogue | The actor's lines and the surrounding scene, kept verbatim |
| Business | Scripted physical activity plus persistent director-approved notes |

Directions can be anchored to three cue types:

| Cue | Example pattern |
|---|---|
| Dialogue line | Before a line, stand, move to the screen and take the pointer |
| Scripted action | After the table impact, begin or stop a piece of business |
| Another actor | When another actor leaves, move to the window or resume work |

The third cue is the decisive agentic case: actors share scene state and respond to what actually happened, even if earlier blocking or timing changes.

## How the repository expresses it

- The [canonical scene model](/developers/scene-model) holds actors, dialogue, actions, props, notes and cameras.
- The [deterministic timeline](/developers/timeline) compiles semantic cues and evaluates the same state at any time.
- [Directing actors and props](/filmmakers/directing) shows natural-language prompt examples and the confirm-before-apply workflow.
- The [Scene 90 tutorial](/filmmakers/scene-90-tutorial) demonstrates the reference scenario.
- [Scene 90 traceability](/scene90-requirements) maps the scenario to implementation and tests.
