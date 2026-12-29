---
sidebar_position: 1
---

# Runtime topology

`bhtune` (CLI) and `bhtune-server` (HTTP/SSE + React SPA) are peer adapters over
`bhtune-runtime`, sharing one MRFT engine, one safety layer, and one SQLite database.

```mermaid
flowchart LR
  Browser[Browser SPA<br/>Operator workstation] -->|HTTP / SSE| Server[bhtune-server<br/>BHTune host]
  CLI[bhtune CLI<br/>BHTune host] --> Runtime[bhtune-runtime]
  Server --> Runtime
  Runtime --> DB[(Plain SQLite)]
  Runtime --> Sim[In-process Simulator]
  Runtime -->|gRPC| GW[opcda-bridge-gateway<br/>Windows host]
  GW -->|COM / OPC DA| DCS[DCS / PLC Server]
```

## Components

| Component              | Placement                 | Responsibility                                                                               |
| ---------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| Browser SPA            | Operator workstation      | Talks only to `bhtune-server` over HTTP/SSE (never directly to SQLite or OPC).               |
| `bhtune-server`        | BHTune host               | REST/SSE API, embedded SPA, and HTTP-started tunes via `bhtune-runtime`.                     |
| `bhtune` CLI           | BHTune host / workstation | Headless tunes, simulation, preflight, history, and OPC diagnostics without `bhtune-server`. |
| SQLite database        | BHTune host               | Shared templates, runs, samples, results, and write/actuation audits.                        |
| `opcda-bridge-gateway` | Windows host              | Separate COM-owning gateway exposing OPC DA servers over gRPC.                               |

## Drivers

| Driver        | Role                                          | Time & I/O boundary                                                                                        |
| ------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **OPC DA**    | Live DCS/PLC access via `opcda-bridge`        | COM stays in the Windows gateway; BHTune supplies UTC-anchored monotonic time (OPC timestamps are `None`). |
| **Simulator** | Plant-free FOPDT / SOPDT / integrating models | Fixed exact poll-step clock; browse/search return `Unsupported`; no PID write-back.                        |
| **Replay**    | Golden-trace validation (test/library only)   | Uses recorded timestamps; not a production CLI mode.                                                       |

## v1 boundaries

- One loop per MRFT run via CLI or browser (no desktop app; external OS schedulers invoke the
  CLI). OPC UA, Modbus, Step Test, and batch campaigns live on the [Roadmap](../roadmap.md).
- Product OPC I/O is COM-free and cross-platform; Windows service support is platform-gated.
- Full mode defaults to `127.0.0.1` with no auth; Demo mounts a separate simulator-only route
  surface and database ([Demo requirements](../guides/public-simulator-demo.md#self-hosting-requirements)).

See [Crate graph](crate-graph.md) and [Installation](../getting-started/installation.md).
