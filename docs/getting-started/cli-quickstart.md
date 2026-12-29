---
sidebar_position: 2
---

# CLI quickstart

Run a complete MRFT tune from the command line against the built-in simulator — no OPC DA
gateway or plant connection needed — then step up to a read-only live check and live tune.

## Run a simulator tune

```sh
bhtune simulate
```

Runs a Flow/PI tune against a synthetic process and persists the run to SQLite immediately on
start ([data paths](installation.md#where-bhtune-stores-its-data)). Simulator runs have no PID
tags, so write-back is always skipped even with `--write-pid`.

Try other loop types (PID is restricted to the two Temperature process types):

```sh
bhtune simulate --process-type temperature-heat-exchange --controller-type pid --relay-amp 15
```

Fixed `--sim-gain`, `--sim-tau`, `--sim-dead-time`, `--sim-noise`, and `--sim-seed` make runs
reproducible because simulator time advances by the exact configured poll step.

## Look at what it calculated

```sh
bhtune history show 1
```

```text
Run #1 — Tag name: Sim.Loop1.PV
  Driver:             Simulator   | Outcome: Completed | Restore: confirmed
  Template:           Yokogawa CentumVP (Builtin)
  Process/controller: Flow / Pi   | Relay: 10% | Skip/Count: 1 / 2
  Samples recorded:   64          | Sampling adequacy: adequate (58.1 samples/period)
  Calculated results:
    LEVEL        STATUS     KP         TI(min)    TD(min)    PROP         INTEGRAL   DERIV      REASON
    Aggressive   Valid      0.5885     0.0971     0.0000     169.9304     5.8256     0.0000     -
    Moderate     Valid      0.3941     0.0971     0.0000     253.7703     5.8256     0.0000     -
    Sluggish     Valid      0.2949     0.0971     0.0000     339.1090     5.8256     0.0000     -
```

- All three response levels (**Aggressive**, **Moderate**, **Sluggish**) are calculated in the
  template's native units ([MRFT concepts](../guides/mrft-concepts.md) ·
  [Templates](../dcs-templates.md)). Unusable rows are stored as `Invalid` with a reason and
  cannot be written back.
- `history show` also prints cadence, `adequate`/`marginal`/`not assessed` sampling adequacy
  (advisory only), and per-operation latency summaries.

List runs, export samples, or prune old history (retention is off by default):

```sh
bhtune history list
bhtune export 1 --format csv > run-1-samples.csv
bhtune history prune --older-than-days 30 --dry-run
```

## Check a live loop without starting a tune

Use `bhtune check` to validate inputs, gateway compatibility, server registration, and live
tag qualities without mutating the controller or writing history:

```sh
bhtune check \
  --driver opcda --server Matrikon.OPC.Simulation.1 --bridge-host gateway.plant.local:7600 \
  --tagname FIC101 --template "Yokogawa CentumVP" \
  --process-type flow --controller-type pi --relay-amp 5 \
  --write-pid moderate
```

- `--write-pid` checks only that P/I/D tags and template mode-attribute prerequisites are
  readable; it never writes and cannot prove write permission. No `--yes` needed.
- Add `--output json` for structured output or `--strict` to fail on warnings.
- Exit codes: `0` pass, `1` could not run, `8` failed (or strict warning).

## Tune a live loop

:::warning[Live-plant mutation]

`bhtune tune` switches the loop to Manual and commands MV relay steps even when `--write-pid`
is omitted. Read the [Safety guide](../guides/safety.md) before connecting to live equipment.

:::

```sh
bhtune tune \
  --driver opcda --server Matrikon.OPC.Simulation.1 --bridge-host gateway.plant.local:7600 \
  --tagname FIC101 --template "Yokogawa CentumVP" \
  --process-type flow --controller-type pi --relay-amp 5
```

To also write calculated PID constants after the test (both flags required, even interactively):

```sh
bhtune tune ... --write-pid moderate --yes
```

Live runs use UTC-anchored monotonic timing so clock jumps cannot distort relay periods.

## Scripting and automation

Pass `--output json` to emit exactly one JSON object on stdout across all outcomes (logs and
prompts use stderr). See [CLI reference](../reference/cli.md) and
[Exit codes](../guides/safety.md#scripting-and-exit-codes).

## Next steps

- [Web GUI quickstart](web-gui-quickstart.md) · [End-to-end tutorial](../guides/end-to-end-tutorial.md)
- [Safety guide](../guides/safety.md) · [DCS/PLC templates](../dcs-templates.md)
