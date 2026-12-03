# Submission English

## Project title

un4scene – Browser-based 3D previsualization

## Short description

un4scene turns scenes into editable 3D rehearsals in the browser before the shoot. Directors and their teams can position characters, coordinate movements and reactions, explore camera angles, and compare staging alternatives. An optional AI Director proposes changes that are applied only after review and approval.

## The problem

A screenplay describes a scene in words, but it does not fully communicate how movement, reactions, and camera angles work together in space and time. Teams need a shared view to discuss these choices before rehearsal and production. Early visual experimentation can help them identify misunderstandings and explore alternatives.

## Our solution

un4scene is a browser-based 3D previsualization prototype. A screenplay can be imported and prepared through a breakdown as a starting point for staging. Characters, actions, reactions, and cameras can then be edited directly.

Reactions can be linked to specific events within an action. Moving the triggering action also moves its dependent reactions. Playback and seeking use the same scene timeline. Separate takes allow teams to explore alternative staging, while camera setups and shot lists help communicate the plan.

The optional AI Director converts directions into structured proposals. The application validates them against the scene and available animations and presents a preview. The user decides whether to apply a proposal.

## What works

- An interactive 3D stage with multiple characters and an existing animation library.
- Editable positions, actions, and event-driven reactions with playback and timeline scrubbing.
- Adjustable camera focal lengths and synchronized camera views.
- Separate takes for exploring and comparing alternatives.
- Validated direction proposals and previews, including prepared examples that work without an API key.
- Project import and export, shot lists, and storyboard exports.

The accompanying media demonstrates this workflow using a neutral group-reaction example. Its direction examples are prepared examples and do not involve a live AI request.

## What is not ready yet

The prototype uses simplified mannequins and existing animation clips. It does not automatically generate arbitrary acting performances from a screenplay or direction. Missing motions require suitable existing clips, procedural additions, or additional motion data.

Camera setups are static. Camera moves, automatic editing, and built-in video export are not implemented. The optional iPhone connection and webcam motion capture need further testing on real hardware. AI output depends on the selected model. According to project documentation, OpenAI and OpenRouter chat profiles have been tested with simulated responses rather than real API keys.

## Models, tools, and libraries

JavaScript, HTML, and CSS; Three.js r187 for 3D rendering; the free Standard editions of Quaternius Universal Animation Library 1 and 2 for mannequins and animations; Playwright and Node.js for testing. AI providers are optional integrations. Additional speech and motion components are listed in the accompanying technology inventory.

## Team and roles

**Team name: un4scene**

- Henrike Wiemann – AI Expert
- Omio Horo – Software Developer
- Peer – Director

## Links and media

Five screenshots and bilingual captions are provided in the `screenshots` directory. The recording outline and German narration are in `05-demo-ablauf.md`.

**Internal note before copying into the form:** upload the demo video and add its URL if required. Confirm Peer's surname and the AI model actually used. Review repository and prototype access as described in `06-pruefung-und-offene-punkte.md` before including either link.
