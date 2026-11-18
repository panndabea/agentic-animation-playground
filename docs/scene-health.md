---
status: verified
verified: 2026-11-18
---

# Scene Health & Production Readiness (v9)

Open **Health** in the top bar (or the readiness chip next to the project title). Scene Health checks the
active take and never changes the scene: every fix is a Director proposal that you preview and confirm.

## Checks (`js/core/checks.js`)

| Check | Category | Required for Ready | Kind |
|---|---|---|---|
| `script.references` | Script & Breakdown | no | deterministic (not checked without a breakdown) |
| `blocking.paths` | Blocking | yes | destinations in obstacles, blocked paths, seats, movement timing |
| `blocking.separation` | Blocking | no | approximate: actors closer than 0.30 m, sampled every 0.25 s |
| `animation.clips` | Animation | yes | missing clips, capability placeholders |
| `props.interactions` | Smart Props | yes | pickups without contact/secured markers, failed or conflicting interactions |
| `timeline.references` | Timeline | yes | rules pointing at missing actions/markers, invalid phase durations, cycles |
| `playback.determinism` | Playback | yes (full check) | forward, direct and backward evaluation compared to 1 mm |
| `cameras.geometry` | Cameras | no | lens/sensor metadata, camera inside set geometry |
| `cameras.coverage` | Cameras | no (full check) | approximate: critical events (impact, contact, secured, on target) inside at least one frustum |
| `cameras.occlusion` | Cameras | no | always **unverified**: no ray tests |
| `takes.integrity` | Takes | yes | outdated overrides, parents, cycles |
| `persistence.roundtrip` | Persistence | yes | scene survives serialise → validate with the same counts |

Statuses: Passed, Warning, Error, Unverified, Not checked. Unverified and skipped checks are never shown
as passed.

## Readiness

- **Not Ready**: a required check reports an error.
- **Needs Review**: any warning, unverified or not-checked check remains. Scene 90 stays here because
  occlusion is not verified.
- **Ready**: every check passed.

Warnings can be acknowledged as intentional, with a reason. They stay listed, are stored with the
project and appear in the report as acknowledged exceptions. Errors cannot be acknowledged.

## Findings

Each finding has a stable id (check + content hash), the check, take, scene revision, severity,
affected entities, time, evidence, provenance (`deterministic` / `approximate`) and optional fixes.
Clicking a finding selects the actor or action, jumps the playhead and shows the evidence.

Results become **outdated** as soon as the scene or take changes. A quick check reruns automatically
after 400 ms; the full check (determinism and camera coverage) runs on demand.

## Takes and reports

- “Compare with” runs the same checks on another take and lists findings introduced, resolved and
  unchanged in the active take.
- “Export report” writes `readiness_<project>_take-<x>.json` with take, revision, scene hash, check
  coverage, errors, warnings, acknowledged exceptions, unverified checks and whether the report is
  already outdated.

## Limits

- Coverage and separation are geometric approximations (subject points, circles); occlusion is not tested.
- AI explanations are not used; all checks run locally without Nebius.
- Script coverage matches names only.
