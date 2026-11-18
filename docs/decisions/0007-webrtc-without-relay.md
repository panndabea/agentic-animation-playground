---
status: verified
verified: 2026-11-18
---

# ADR 0007 — WebRTC without a WebSocket relay

**Status:** Accepted (v5); supersedes the open question in v2 · **Modules:** `js/core/link.js`, `js/net/peer.js`, `js/ui/vflink.js`

**Decision.** Desktop and iPhone pair by exchanging WebRTC offer and answer through QR codes (or copy-paste). After pairing they talk over a DataChannel. There is no WebSocket server, signaling server or relay.

**Context.** v2 asked to investigate a backend-free link; v5 required "no custom WebSocket server, no dedicated signaling server".

**Alternatives.** WebSocket relay; third-party signaling services.

**Rationale.** Keeps ADR 0006 intact and keeps camera data on the local network.

**Consequences.** Pairing is manual and needs both devices on a network where a direct connection is possible. Messages are versioned (`LINK_VERSION`) and validated (`parseMessage`).
