# Agentic Previs · Animation Playground

Rehearse a scene in 3D: start with the source text, build a set, direct the actors
and compare camera setups. The public example is **Macbeth, Act III, Scene IV —
the banquet**: Shakespeare’s complete English theater text, a candlelit fortress
hall and an editable staging in a separate Take. The workspace uses German labels.

**[Open the app](https://panndabea.github.io/agentic-animation-playground/)** ·
**[Documentation](https://panndabea.github.io/agentic-animation-playground/docs/)** ·
**[Macbeth walkthrough](docs/filmmakers/macbeth.md)**

![Macbeth Take A: the banquet hall with stone walls, banners, fireplace and candles](docs/public/screenshots/banquet-hall.png)

The app runs entirely in the browser: Three.js r187, vanilla ES modules, no build
step and no backend. Playback and editing work without an AI key. An optional AI
Director proposes changes for you to review and apply.

## Start with Macbeth

The workflow is **Original → 3D scene → staging → cameras**. On the start screen,
choose **Mit Macbeth anfangen** to create a new project.

1. **Read the original.** Open **Drehbuch ansehen**. The complete English Act III,
   Scene IV includes its dialogue and stage directions. **Originaltext r1 ·
   unverändert** shows the unchanged source with its verse line breaks. The
   prepared, hand-written breakdown links its findings to source passages.
2. **Build the stage.** Choose **3D-Szene aus dem Original aufbauen**. This creates
   **Take A · 3D-Grundszene**: nine neutral mannequins, all 56 speech blocks, a
   furnished banquet hall and one overview camera. This is the set and cast,
   before movement direction.
3. **Create a staging.** Choose **Eigene Inszenierung anlegen**. **Take B · Das
   Bankett kippt** adds the murderer’s entrance, Macbeth’s private report,
   Banquo’s appearances, Macbeth’s retreat, guest reactions and departures.
   Paths, timing, looks and cameras are our editable direction. Take A and the
   original text stay intact.
4. **Explore the scene.** In **Inszenierung**, select **Banquo erscheint**,
   **Macbeth weicht zurück** or **Banquo kehrt zurück** to jump to that compiled
   moment. Play, pause or scrub backwards; the same time produces the same state.
   In **Kamera**, switch between the four setups, change a lens or choose
   **Shot anlegen**.

![The unchanged English Macbeth source in the Script drawer, before stage assembly](docs/public/screenshots/script.png)

The example is prepared by hand and needs no AI service. It uses the historical
play text; the room and detailed staging are explicitly identified as our
interpretation. Two Lords and one Attendant represent groups whose size the
original leaves open. See the [walkthrough](docs/filmmakers/macbeth.md) for source
provenance, the cast and the full sequence.

## The Smart Set and its candles

The banquet takes place in a nighttime hall with high stone walls, pointed
windows, dark beams, red banners, a rug and a stylized fireplace. A real opening
in the wall forms the entrance; named locations include the portal, door niche,
service area and exit corridor. Blocking routes use the room and furniture.
The hall is also available from the architecture library for other scenes.

Three three-armed table candelabra, a single candle beside Banquo’s place and two
wall candles provide **twelve flames**, complemented by cool moonlight. Select a
fixture in **Besetzung & Objekte → Scene → Props** to adjust its placement,
height, rotation and initial lit state. Lighting changes at the playhead are
previewed before you apply them.

Take B includes a separate, optional Director Note: the candle beside Banquo’s
place goes out at his first appearance. Disable that note to remove this extra
direction. Seeking backwards restores the earlier light state; flame flicker
also follows scene time and pauses with playback. This lighting cue adds no
words or stage directions to Shakespeare’s original.

## Direct, frame and compare

![Macbeth Take B: selected banquet camera and four synchronized camera thumbnails](docs/public/screenshots/macbeth-cameras.png)

| Tool | What you can do |
|---|---|
| **Bühne / Besetzung & Objekte** | Select actors, browse assets and animations, place furniture and props, and move, rotate or scale selected objects. The CC0 animation library contains 84 clips plus a T-pose. |
| **Inszenierung / timeline** | Jump to dialogue and semantic moments, rehearse a short range and edit action timing. **Spuren aufklappen** reveals individual tracks, reactions and markers. Space plays or pauses. |
| **Blocking** | Plan walking routes, final facing, looks, sitting, standing and waits tied to dialogue. Preview and apply plans on the stage or the 2D Blocking Board. [Guide](docs/blocking.md). |
| **Smart Props** | Inspect capabilities and ownership, then preview supported interactions. Candle light cues, grabs and other prop actions follow the compiled schedule. [Guide](docs/smart-props.md). |
| **Takes** | Create a variation, edit only the active Take and compare versions at a shared event or timecode. Macbeth’s un-staged hall remains in Take A while its authored performance lives in Take B. [Guide](docs/takes.md). |
| **Kamera** | Frame the banquet, Macbeth, Lady Macbeth or Banquo’s place. Use a selected main monitor with four thumbnails, or **Vier Kameras** for the monitor wall. Save up to 16 setups; monitor four at once. |
| **Viewfinder** | Frame a handheld view, save a setup or pair a phone over WebRTC. Gyro controls orientation; marker tracking provides approximate 6DoF. [Setup and hardware limits](docs/viewfinder.md). |
| **Shots** | Turn setups into a shot list, capture storyboard frames and export CSV, PDFs or a ZIP production package. [Guide](docs/shot-planning.md). |
| **Scene Health** | Review blocking, timing, animation, props, cameras and persistence checks. Findings are reported for review; fixes are never applied silently. [Guide](docs/scene-health.md). |
| **Voices / Motion Studio** | Play dialogue using browser or generated voices, or record local webcam motion and save it as an ordinary animation clip. [Voices](docs/actor-voices.md) · [Motion Studio](docs/motion-studio.md). |

The project menu also contains imports, an empty stage, recent projects and small
animation/reaction demos. For your own text, the **Script** and **Breakdown**
drawers support revision editing, evidence review and stage assembly. Generic
assembly uses available assets or labelled placeholders; it does not produce a
finished location or performance automatically. [Script-to-Stage guide](docs/script-to-stage.md).

## Optional AI and voice direction

Choose a provider under **AI Providers**: Nebius Token Factory, OpenAI,
OpenRouter or an OpenAI-compatible HTTPS endpoint. Select a model, then type a
direction in **Regie mit AI …**, or use local speech recognition to create an
editable transcript. For example, ask to adjust Macbeth’s blocking and review
the proposed changes before applying them.

Every proposal is validated against the actual actors, clips, actions and
capabilities. You see the changes and warnings before choosing **Apply & replay**;
Undo reverts an applied proposal. Without a key, copy the prompt to another chat
and paste its JSON response into **Manual JSON** for the same validation flow.
There are no LLM calls during playback, evaluation or scrubbing.

Keys stay in memory unless you explicitly choose **Remember on this device**.
They are sent only to the selected provider’s endpoint and are excluded from
exports and logs. Local speech recognition and webcam pose tracking run in the
browser; webcam video is not stored or uploaded. Generated dialogue can use
local Piper or the separately selected OpenAI Speech service.

[AI Providers](docs/ai-providers.md) · [Voice Director](docs/voice-director.md)

## Save your work

Projects autosave in browser storage, including source revisions, breakdown,
scene and Takes. Examples and imports open as new projects. **Export** downloads
a project JSON with its original text, scene, cameras and staging; **Import**
validates project or plain-scene files before opening them. API keys are excluded.
Use exports to back up work or move it between browsers.

## How playback works

There is one canonical scene JSON. The schedule compiler resolves actions,
dialogue, markers and reactions into a deterministic schedule. The evaluator
computes actor poses, visibility, prop ownership and light state for any time
`t`; the clock only chooses that time. Playing through a moment, seeking to it
or scrubbing backwards therefore gives the same state.

All camera monitors render the same evaluated scene with one clock. Take
variations use isolated edits; changing one Take does not change another.
AI proposals pass through validation and review before becoming scene edits.

[Architecture](docs/developers/architecture.md) ·
[Scene model](docs/developers/scene-model.md) ·
[Timeline](docs/developers/timeline.md)

## Known limitations

- Macbeth uses neutral mannequins and existing motion clips. Costumes, food,
  wine, blood and detailed facial acting are absent. Banquo appears as a solid
  mannequin; the final exits use visibility changes.
- The complete text takes roughly eight minutes at the default speech rate.
  Prepared stage/staging operations do not automatically adapt to edited source
  revisions. The hall is a stylized interpretation, not a historical reconstruction.
- Candles switch through light cues without an ignition animation. Fireplace
  flames are static geometry; candle lights have no individual dynamic shadows.
- The free animation library has 84 clips, which play in place. There is no
  actor-to-actor collision, foot locking or automatic creation of missing motions.
- No camera paths, depth of field, automatic cutting or video encoding. Four
  monitors require more rendering work; lower the studio quality on slower GPUs.
- Phone pairing and tracking have desktop/synthetic verification, not real iPhone
  hardware coverage. Speech recognition also needs real microphone and broader
  device testing. OpenAI and OpenRouter chat profiles have simulated-response
  coverage, not live-key verification. See the linked feature guides for details.

## Development

```bash
npm ci
npm run serve                       # http://localhost:8080/
npm test                            # core unit tests
npx playwright install chromium     # once, for browser tests
npm run test:e2e                     # browser tests against the real app and GLBs
npm run docs:check                   # documentation metadata, links and file references
npm run docs:build                   # build the documentation site
```

The app itself has no build step. To mimic the Pages subpath locally, run
`BASE_PATH=/agentic-animation-playground/ npm run serve`. After updating Three.js,
run `npm run vendor`; see the [developer quickstart](docs/developers/quickstart.md).
To rebuild animation assets, download the two Standard ZIPs from Quaternius,
unpack them under `~/work/ual/dl/std` and `~/work/ual/dl/std2`, then run
`npm run build:assets` and `node scripts/calibrate-markers.mjs`.
Contributors start at [CONTRIBUTING.md](CONTRIBUTING.md), coding agents at
[AGENTS.md](AGENTS.md).

Pull requests run unit and documentation checks and select relevant browser
coverage. Documentation-only changes skip browser tests; `full-e2e` requests
the complete suite. Pushes to `main` repeat the fast checks and deploy the static
app and documentation to GitHub Pages. Target browsers are current Chrome and
Edge with WebGL2.

## Sources and licenses

Code: [MIT](LICENSE). Animations and mannequins: CC0 by
[Quaternius](https://quaternius.itch.io/universal-animation-library), Universal
Animation Library 1 and 2, free Standard editions. The banquet hall and candle
geometry are authored in this repository. Third-party notices and model licenses
are listed in [ASSET_CREDITS.md](ASSET_CREDITS.md).

Macbeth’s English source comes from Project Gutenberg #1533. The included
[Act III, Scene IV](data/scripts/macbeth-act-3-scene-4.txt) retains its original
wording and stage directions; the source edition’s
[distribution notice](data/scripts/LICENSE.gutenberg.txt) is included. This is
Shakespeare’s historical theater text, without a modern translation or a film
screenplay adaptation. Source details are recorded in the
[Macbeth walkthrough](docs/filmmakers/macbeth.md).
