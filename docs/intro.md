---
slug: /
sidebar_position: 1
---

# BHTune

Open-source PID auto-tuner for industrial DCS/PLC loops. BHTune runs a Modified Relay Feedback
Test ([MRFT](guides/mrft-concepts.md)) on one loop at a time and computes **Aggressive**,
**Moderate**, and **Sluggish** PID constants in the controller's native units. PID write-back
is optional and requires explicit confirmation plus readback verification.

Built-in templates cover **Yokogawa CentumVP**, **Honeywell Experion**, **Schneider Modicon**,
and **Allen-Bradley PlantPAx**. Add other control systems through a plain
[TOML template catalog](dcs-templates.md) — no Rust code changes required.

## Quick start

| Goal                                      | Start here                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| Try immediately in a browser (no install) | [Public Simulator Demo](https://bhtunedemo.bytehound.ca/)                               |
| Install or build BHTune                   | [Installation](getting-started/installation.md)                                         |
| Run a simulated or scripted CLI tune      | [CLI quickstart](getting-started/cli-quickstart.md)                                     |
| Run interactive tunes in the browser      | [Web GUI quickstart](getting-started/web-gui-quickstart.md)                             |
| Tune a live DCS/PLC loop safely           | [Safety guide](guides/safety.md) · [End-to-end tutorial](guides/end-to-end-tutorial.md) |

<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b" alt="BHTune New Tune screen in Full mode with the Simulator driver selected" />
  </a>
  <figcaption>BHTune opens on New Tune. See the <a href="guides/web-ui/overview">Web UI visual reference</a> for complete Full and Demo walkthroughs.</figcaption>
</figure>

## Design principles

- **Cross-platform & COM-free:** Runs on Linux, macOS, or Windows. Live OPC DA goes over gRPC
  to the Windows-side [`opcda-bridge`](https://github.com/bytehound-labs/opcda-bridge) gateway.
- **100% open-source dependencies:** Enforced in CI via `cargo deny` and npm license checks —
  no proprietary SDKs, UI kits, or license dongles.
- **Two faces, one engine:** A headless `bhtune` CLI and a browser SPA served by
  `bhtune-server`, sharing one MRFT engine, safety layer, and SQLite database.
- **Plain, inspectable SQLite:** All templates, samples, results, and write/actuation audits
  live in one unencrypted file readable by standard SQLite tools.
- **Protocol-agnostic driver seam:** OPC DA ships in v1 behind the `Driver` trait; OPC UA and
  Modbus slot in without touching core MRFT math ([Roadmap](roadmap.md)).

## System overview

```mermaid
flowchart LR
  Browser[Browser SPA] -->|HTTP / SSE| Server[bhtune-server]
  CLI[bhtune CLI] --> Runtime[bhtune-runtime]
  Server --> Runtime
  Runtime --> DB[(SQLite)]
  Runtime --> Sim[In-process Simulator]
  Runtime -->|gRPC| GW[opcda-bridge-gateway<br/>Windows]
  GW -->|COM / OPC DA| DCS[DCS / PLC]
```

## Where to go next

- **Understand MRFT:** [MRFT concepts](guides/mrft-concepts.md) and [Simulator model](guides/simulator-model.md).
- **Map your DCS/PLC:** [DCS/PLC templates](dcs-templates.md) (contributions welcome).
- **Operate in production:** [Safety guide](guides/safety.md), [Operator runbook](guides/operator-runbook.md), and [Troubleshooting](guides/troubleshooting.md).
- **Dive into internals:** [Runtime topology](architecture/topology.md) and [Rust API reference](reference/api.md).
