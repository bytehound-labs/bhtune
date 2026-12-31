---
sidebar_position: 1
---

# MRFT concepts

BHTune runs a **Modified Relay Feedback Test (MRFT)** to measure a loop's natural oscillation
directly — no open-loop step test or fitted plant model required. While BHTune's simulator
demonstrates first- and second-order plants, MRFT works on higher-order, nonlinear, real-world
loops.

## How relay feedback works

Classic relay feedback (Åström & Hägglund) temporarily replaces PID control with a small
two-state relay on the manipulated variable (MV). Each time the process variable (PV) crosses
the threshold, MV steps in the opposing direction. The resulting oscillation's **period** and
**amplitude** estimate ultimate gain and ultimate period safely without driving the loop to
instability.

**"Modified"** adds three practical refinements:

- **Hysteresis band** around the switch point to avoid chatter from small noise.
- **Skipped initial cycles** so startup transients settle before measurement begins.
- **Noise-protection holdoff** — a minimum delay between relay switches. It does **not** filter
  PV samples; excessive noise can still trigger false crossings and unreliable PID results.

## Why "modified"?

Classic relay feedback measures the ultimate point — the period and amplitude at which the loop
is on the verge of oscillation — but tuning rules built only on that point do not by themselves
guarantee a chosen stability margin for PI or PID control. MRFT addresses this by scaling its
hysteresis thresholds with a β factor derived from the measured PV extrema, which shifts the
relay's effective phase so the sustained oscillation occurs at the phase-crossover condition the
tuning correlations assume. β and the Kp/Ti/Td multipliers are coordinated per process and
controller type; in BHTune that coordinated choice surfaces as the Aggressive, Moderate, and
Sluggish response levels below, rather than a margin value you set directly.

## Live test lifecycle

```mermaid
flowchart TD
  subgraph Prep["1. Preparation & Relay"]
    direction LR
    Read["Validate PV/MV,<br/>ranges, mode, SP"] --> Man["Switch to<br/>Manual"]
    Man --> Relay["Step MV & verify<br/>readback ≤ 4s"]
    Relay --> Count["Skip transients,<br/>count cycles"]
  end
  subgraph Finish["2. Settling, Restore & PID"]
    direction LR
    Snap["Snap MV<br/>to start"] --> Hold["Auto-start hold<br/>1/3 period"]
    Hold --> Restore["Restore Auto,<br/>SP & mode attr"]
    Restore --> Calc["Compute PID<br/>(optional write)"]
  end
  Prep --> Finish
```

1. **Validate before mutation:** Read PV, MV, ranges, mode, direction (and SP if starting in
   the template's Auto mode), then validate ([Input validation](safety.md#input-validation)).
2. **Switch to Manual & step MV:** Command MV steps by the chosen relay amplitude (% of MV
   span) on each PV crossing, polling PV every `[tuning].poll_interval_ms` (default `800 ms`).
3. **Confirm physical MV actuation (OPC DA):** Every accepted MV write is read back within 4 s
   (batched with the normal PV poll) before another relay can replace it
   ([MV verification](safety.md#mv-actuation-verification)).
4. **Skip & count cycles:** Skip initial cycles per process-type defaults, then measure the
   counted steady-state cycles.
5. **Snap back & settle:** The final step snaps MV to its starting value. For normally
   completed live Auto-starts with `revert_mode = true` and a valid period, BHTune verifies
   restored MV, holds in Manual for **one-third of the measured period** (continuing PV
   logging with MRFT frozen), then writes Auto before SP and mode attribute
   ([Settling & restoration](safety.md#live-auto-release-settling)).
6. **Optional PID write-back:** No PID constant is written unless explicitly requested
   ([PID write-back](safety.md#pid-write-back)).

## Boundary extrema and series separation

- **Separate hysteresis and measurement extrema:** Hysteresis extrema control switch timing,
  while result extrema measure PV amplitude. Each switch sample closes the prior measurement
  half-cycle and seeds the next, preventing sparse polling from flattening measured amplitude.
- **Commanded vs. measured MV:** Trends, persisted samples, and CSV/JSON exports store
  **commanded MV**; OPC DA readbacks are recorded separately in the actuation audit.
- **Timing & latency evidence:** Runs retain observed sample gaps, sampling adequacy
  (`adequate` ≥ 6 samples/period, `marginal` < 6, or `not assessed`), and successful latency
  summaries in CLI history, API, and logs. Batched PV/MV polls appear in both PV-read and
  MV-verification latency buckets (do not sum them).

## Response levels and result validity

| Level          | Trade-off                                                    | Best suited for                                                             |
| -------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| **Aggressive** | Fastest disturbance rejection; least tolerant of model error | Fast, well-behaved flow/pressure loops where small overshoot is acceptable  |
| **Moderate**   | Balanced default                                             | Most general-purpose loops                                                  |
| **Sluggish**   | Slowest, most conservative                                   | Level loops feeding downstream units; overshoot-sensitive temperature loops |

All three levels are converted into the snapshotted template's units and rounding
([PID precision](../dcs-templates.md#pid-precision)). Non-positive or non-finite measurements
or converted terms are stored as `Invalid` with a reason and blocked from write-back. PI runs
explicitly display and write `D = 0` to clear stale derivative action. Sampling adequacy is
advisory — inspect the trend when `marginal`.

## Process type vs. controller type

- **Process type** (`flow`, `pressure-line`, `pressure-vessel`, `level`, `temperature-mixing`,
  `temperature-heat-exchange`) selects the tuning-correlation row and default skip/count/noise
  values. It is independent of the DCS/PLC template.
- **Controller type:** **P** and **PI** work for every process type; **PID** is limited to the
  two Temperature types (derivative on fast, noisy loops typically hurts control).

## Next steps

- [Safety guide](safety.md) · [Simulator model](simulator-model.md) · [DCS/PLC templates](../dcs-templates.md)
