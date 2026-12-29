# BHTune

Open-source PID auto-tuner for industrial DCS/PLC loops — one loop at a time, via CLI or browser UI.

BHTune runs a Modified Relay Feedback Test (MRFT) and computes Aggressive, Moderate, and Sluggish
PID settings in your controller's native units. PID write-back is optional and requires explicit
confirmation plus controller readback verification.

**[Docs](https://bytehound-labs.github.io/bhtune/)** · **[Public Simulator Demo](https://bhtunedemo.bytehound.ca/)** · **[CLI Quickstart](https://bytehound-labs.github.io/bhtune/getting-started/cli-quickstart?_highlight=cli)** · **[Web GUI](https://bytehound-labs.github.io/bhtune/getting-started/web-gui-quickstart?_highlight=web&_highlight=gui)** · **[Safety Guide](https://bytehound-labs.github.io/bhtune/guides/safety?_highlight=safety)**

[![Animated demo of a BHTune tune: pre-filled New Tune form, live PV/commanded-MV trend oscillating, then completed page with calculated PID results and full trend](https://bytehound-labs.github.io/bhtune/generated/web-ui/bhtune-tune-demo.gif)](https://bytehound-labs.github.io/bhtune/generated/web-ui/bhtune-tune-demo.gif)

## Try it in 60 seconds

- **Public Demo (zero install):** Open [bhtunedemo.bytehound.ca](https://bhtunedemo.bytehound.ca/) — isolated simulator, no gateway or plant access.
- **CLI simulator:** Run `bhtune simulate` ([CLI quickstart](https://bytehound-labs.github.io/bhtune/getting-started/cli-quickstart?_highlight=cli)).
- **Browser simulator:** Start `bhtune-server` and pick **Simulator** on **New Tune** ([Web GUI quickstart](https://bytehound-labs.github.io/bhtune/getting-started/web-gui-quickstart?_highlight=web&_highlight=gui)).

## Highlights

- **Template-driven mapping:** Built-in templates for Yokogawa CentumVP, Honeywell Experion, Schneider Modicon, and Allen-Bradley PlantPAx derive a loop's tags, mode values, PID units, and rounding from one PV tag. Extend via plain TOML ([DCS/PLC templates](https://bytehound-labs.github.io/bhtune/dcs-templates?_highlight=dcs&_highlight=plc)).
- **Plant-free simulator:** Exact FOPDT, SOPDT, and integrating process models to test workflows safely without a gateway.
- **Cross-platform & COM-free:** Runs on Linux, macOS, and Windows with 100% open-source dependencies. Live OPC DA talks over gRPC to the Windows-side [`opcda-bridge`](https://github.com/bytehound-labs/opcda-bridge) gateway.
- **Read-only preflight:** `bhtune check` and Web UI **Check readiness** validate inputs, gateway compatibility, and live tag quality before mutating a loop.
- **Plain SQLite history:** Templates, samples, results, and write/actuation audits live in one unencrypted SQLite file.
- **Accessible Web UI:** Keyboard-navigable OPC tag tree, focus-managed dialogs, and Catppuccin light/dark themes ([Web UI visual reference](https://bytehound-labs.github.io/bhtune/guides/web-ui/overview?_highlight=web&_highlight=ui)).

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

See [Runtime topology](https://bytehound-labs.github.io/bhtune/architecture/topology?_highlight=runtime&_highlight=topology) and the [Crate graph](https://bytehound-labs.github.io/bhtune/architecture/crate-graph?_highlight=crate&_highlight=graph).

## Safety

- **Live MRFT mutates the loop:** Switching to Manual and stepping MV happens even without `--write-pid`. Use `bhtune check` for read-only preflight (readability does not prove write permission).
- **Verified write-back:** CLI requires `--write-pid <level> --yes`; Web UI requires an explicit review dialog. Every P/I/D write is read back and verified, with rollback on partial failure.
- **Best-effort restore & fail-closed recovery:** Every exit path attempts restoration and reports incomplete restores (exit `6`). Interrupted live tunes require complete provenance before `bhtune restore-loop <id> --yes`.

Read the [Safety Guide](https://bytehound-labs.github.io/bhtune/guides/safety?_highlight=safety) before tuning live equipment.

## Documentation

| Topic                   | Link                                                                                                                                                                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full documentation site | [bytehound-labs.github.io/bhtune](https://bytehound-labs.github.io/bhtune/)                                                                                                                                                               |
| Installation & services | [Installation guide](https://bytehound-labs.github.io/bhtune/getting-started/installation?_highlight=installation)                                                                                                                        |
| DCS/PLC templates       | [Templates & TOML format](https://bytehound-labs.github.io/bhtune/dcs-templates?_highlight=templates&_highlight=toml)                                                                                                                     |
| CLI & config schemas    | [CLI reference](https://bytehound-labs.github.io/bhtune/reference/cli?_highlight=cli) · [Config reference](https://bytehound-labs.github.io/bhtune/reference/config?_highlight=config)                                                    |
| Web UI visual reference | [Web UI overview](https://bytehound-labs.github.io/bhtune/guides/web-ui/overview?_highlight=web&_highlight=ui)                                                                                                                            |
| Operations & fixes      | [Operator runbook](https://bytehound-labs.github.io/bhtune/guides/operator-runbook?_highlight=operator&_highlight=runbook) · [Troubleshooting](https://bytehound-labs.github.io/bhtune/guides/troubleshooting?_highlight=troubleshooting) |
| Contributing & security | [Contributing](https://bytehound-labs.github.io/bhtune/contributing/development?_highlight=contributing) · [Security policy](https://bytehound-labs.github.io/bhtune/contributing/security?_highlight=security)                           |

## License

Licensed under [AGPL-3.0-or-later](LICENSE). Contributors must sign the [CLA](CLA.md).
