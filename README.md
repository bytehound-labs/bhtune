# BHTune

BHTune is an open-source PID auto-tuner for one DCS/PLC loop at a time. Its built-in OPC DA
templates cover Yokogawa CentumVP, Honeywell Experion, Schneider Modicon, and Allen-Bradley
PlantPAx; a template maps a selected process-variable (PV) tag to the loop's related tags.
BHTune runs a Modified Relay Feedback Test (MRFT) to calculate PID settings for operator
review. PID write-back is optional and requires explicit confirmation and controller readback
verification.

**Quick links:** [Documentation](https://bytehound-labs.github.io/bhtune/) | [Public Simulator Demo](https://bhtunedemo.bytehound.ca/) | [CLI Quickstart](docs/getting-started/cli-quickstart.md) | [Web GUI Quickstart](docs/getting-started/web-gui-quickstart.md) | [Safety Guide](docs/guides/safety.md)

## Try it in 5 minutes

The public Demo is the fastest option and needs no local installation. Local paths assume BHTune
has been built or installed:

- **Public Demo:** [Open the simulator](https://bhtunedemo.bytehound.ca/). It runs without a
  gateway or plant connection and cannot reach plant equipment.
- **CLI simulator:** Run `bhtune simulate`; see the [CLI quickstart](docs/getting-started/cli-quickstart.md).
- **Browser simulator:** Start `bhtune-server` and choose **Simulator** on **New Tune**; see the
  [Web GUI quickstart](docs/getting-started/web-gui-quickstart.md).

## Features

- **Template-based mapping:** Templates derive related loop tags from one PV tag. Site-specific
  catalogs are supported; see [DCS/PLC templates](docs/dcs-templates.md).
- **Plant-free simulator:** Try the MRFT workflow without an OPC gateway or real equipment.
- **Open-source and cross-platform:** The CLI and web server run on Linux, macOS, or Windows;
  project dependencies are open-source. Live OPC DA access uses the separate Windows-side
  [opcda-bridge](https://github.com/bytehound-labs/opcda-bridge) gateway.
- **Read-only preflight:** `bhtune check` and Full-mode **Check readiness** inspect inputs and
  configured tags without starting a tune or writing controller values. See the
  [safety guide](docs/guides/safety.md).
- **Inspectable history:** Run history and templates are stored in plain SQLite.

## Screenshots

The [Web UI visual reference](docs/guides/web-ui/overview.md) includes dynamically generated
screenshots of the Full and Demo workflows. This completed Full-mode run shows calculated PID
results and the PV/commanded-MV trend.

[![Completed BHTune Full-mode run detail with calculated PID results and a PV/commanded-MV trend](https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=6656ae6edf96)](https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=6656ae6edf96)

## Installation

See the [installation guide](docs/getting-started/installation.md) for supported build and
deployment paths, release availability, and database recovery guidance. Prerelease and
validation artifacts are not supported installations. Development prerequisites and checks are
in the [contributor guide](CONTRIBUTING.md).

## Web UI accessibility

Forms provide associated labels and validation messages, dialogs manage keyboard focus, and
the OPC tag tree supports keyboard navigation. See the
[Web UI overview](docs/guides/web-ui/overview.md).

## Safety

Live MRFT runs can switch a loop to Manual and command MV relay steps; omitting PID write-back
does not make a live run read-only. Use `bhtune check` for a read-only preflight, but it does not
prove that controller writes will succeed or replace site safety procedures.

PID write-back is optional. The CLI requires explicit `--yes` confirmation with
`--write-pid`; the Web UI requires review and confirmation. Each PID value is read back and
verified. BHTune attempts applicable restoration on every live-run exit and reports incomplete
restores. Only evidence-complete runs are eligible for recovery; legacy or incomplete records
fail closed and require manual operator handling. Read the
[safety guide](docs/guides/safety.md) before a live run.

## Documentation

Browse the [full documentation site](https://bytehound-labs.github.io/bhtune/) or jump to
[DCS/PLC templates](docs/dcs-templates.md), the [CLI reference](docs/reference/cli.md),
[configuration](docs/reference/config.md), the [Web UI guide](docs/guides/web-ui/overview.md),
and [troubleshooting](docs/guides/troubleshooting.md). See
[CONTRIBUTING.md](CONTRIBUTING.md) for development and plant-free Windows OPC DA validation.

## License

BHTune is licensed under [AGPL-3.0-or-later](LICENSE). Contributors should read and sign the [Contributor License Agreement](CLA.md).
