# BHTune

Open-source PID auto-tuner for industrial DCS/PLC loops — one loop at a time, via CLI or browser UI.

BHTune runs a Modified Relay Feedback Test (MRFT) and computes Aggressive, Moderate, and Sluggish
PID settings in your controller's native units. PID write-back is optional and requires explicit
confirmation plus controller readback verification.

**[Docs](https://bytehound-labs.github.io/bhtune/)** · **[Public Simulator Demo](https://bhtunedemo.bytehound.ca/)** · **[CLI Quickstart](docs/getting-started/cli-quickstart.md)** · **[Web GUI](docs/getting-started/web-gui-quickstart.md)** · **[Safety Guide](docs/guides/safety.md)**

[![Completed BHTune Full-mode run detail with calculated PID results and a PV/commanded-MV trend](https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=ad2862b87428)](https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=ad2862b87428)

## Try it in 60 seconds

- **Public Demo (zero install):** Open [bhtunedemo.bytehound.ca](https://bhtunedemo.bytehound.ca/) — isolated simulator, no gateway or plant access.
- **CLI simulator:** Run `bhtune simulate` ([CLI quickstart](docs/getting-started/cli-quickstart.md)).
- **Browser simulator:** Start `bhtune-server` and pick **Simulator** on **New Tune** ([Web GUI quickstart](docs/getting-started/web-gui-quickstart.md)).

## Highlights

- **Template-driven mapping:** Built-in templates for Yokogawa CentumVP, Honeywell Experion, Schneider Modicon, and Allen-Bradley PlantPAx derive a loop's tags, mode values, PID units, and rounding from one PV tag. Extend via plain TOML ([DCS/PLC templates](docs/dcs-templates.md)).
- **Plant-free simulator:** Exact FOPDT, SOPDT, and integrating process models to test workflows safely without a gateway.
- **Cross-platform & COM-free:** Runs on Linux, macOS, and Windows with 100% open-source dependencies. Live OPC DA talks over gRPC to the Windows-side [`opcda-bridge`](https://github.com/bytehound-labs/opcda-bridge) gateway.
- **Read-only preflight:** `bhtune check` and Web UI **Check readiness** validate inputs, gateway compatibility, and live tag quality before mutating a loop.
- **Plain SQLite history:** Templates, samples, results, and write/actuation audits live in one unencrypted SQLite file.
- **Accessible Web UI:** Keyboard-navigable OPC tag tree, focus-managed dialogs, and Catppuccin light/dark themes ([Web UI visual reference](docs/guides/web-ui/overview.md)).

## Architecture

`bhtune` (CLI) and `bhtune-server` (HTTP/SSE API + embedded React SPA) are peer adapters over `bhtune-runtime`, sharing one MRFT engine and SQLite database.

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

See [Runtime topology](docs/architecture/topology.md) and the [Crate graph](docs/architecture/crate-graph.md).

## Safety

- **Live MRFT mutates the loop:** Switching to Manual and stepping MV happens even without `--write-pid`. Use `bhtune check` for read-only preflight (readability does not prove write permission).
- **Verified write-back:** CLI requires `--write-pid <level> --yes`; Web UI requires an explicit review dialog. Every P/I/D write is read back and verified, with rollback on partial failure.
- **Best-effort restore & fail-closed recovery:** Every exit path attempts restoration and reports incomplete restores (exit `6`). Interrupted live tunes require complete provenance before `bhtune restore-loop <id> --yes`.

Read the [Safety Guide](docs/guides/safety.md) before tuning live equipment.

## Documentation

| Topic                   | Link                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| Full documentation site | [bytehound-labs.github.io/bhtune](https://bytehound-labs.github.io/bhtune/)                             |
| Installation & services | [Installation guide](docs/getting-started/installation.md)                                              |
| DCS/PLC templates       | [Templates & TOML format](docs/dcs-templates.md)                                                        |
| CLI & config schemas    | [CLI reference](docs/reference/cli.md) · [Config reference](docs/reference/config.md)                   |
| Web UI visual reference | [Web UI overview](docs/guides/web-ui/overview.md)                                                       |
| Operations & fixes      | [Operator runbook](docs/guides/operator-runbook.md) · [Troubleshooting](docs/guides/troubleshooting.md) |
| Contributing & security | [Contributing](docs/contributing/development.md) · [Security policy](docs/contributing/security.md)     |

## License

Licensed under [AGPL-3.0-or-later](LICENSE). Contributors must sign the [CLA](CLA.md).
