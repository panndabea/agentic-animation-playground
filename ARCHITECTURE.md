# Architecture

The architecture handbook lives in the docs site: [docs/developers/architecture.md](docs/developers/architecture.md) (with diagrams), plus the [canonical scene model](docs/developers/scene-model.md), the [deterministic timeline](docs/developers/timeline.md), [module contracts](docs/developers/contracts.md) and [decision records](docs/decisions/index.md).

In one paragraph: a static browser app. One canonical scene (JSON) is the single source of truth; takes are overlays on it; it compiles into a deterministic schedule; `evaluateSceneAt(schedule, scene, t)` derives the full state at any time; Three.js renders that state for the stage and up to four cameras. AI providers only propose validated changes the user applies.
