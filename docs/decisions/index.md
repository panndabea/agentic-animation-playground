---
status: verified
verified: 2026-11-18
---

# Architecture decisions (ADRs)

Why the system is built the way it is. Each record is short: decision, context, alternatives, rationale, consequences, status, related modules. All ten are **accepted** and reflect the current code; none is a proposal awaiting review.

| ADR | Decision |
|---|---|
| [0001](./0001-canonical-scene-model) | One canonical scene model |
| [0002](./0002-deterministic-timeline) | Deterministic timeline evaluation |
| [0003](./0003-semantic-markers) | Semantic markers with stable IDs |
| [0004](./0004-take-overlays) | Takes as overlays on a base scene |
| [0005](./0005-smart-prop-ownership) | Prop ownership changes only at semantic events |
| [0006](./0006-browser-only) | Browser-only deployment, no backend |
| [0007](./0007-webrtc-without-relay) | WebRTC without a WebSocket relay |
| [0008](./0008-ai-provider-abstraction) | One AI service over provider adapters |
| [0009](./0009-browser-vs-generated-voice) | Browser Voice and Generated Voice side by side |
| [0010](./0010-canonical-motion-format) | A canonical motion asset format |

To add one: copy the structure of an existing record, number it next, and link it here.
