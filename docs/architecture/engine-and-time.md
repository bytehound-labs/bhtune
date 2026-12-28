---
sidebar_position: 3
---

# MRFT engine and time model

`MrftEngine::step(Tick)` in `bhtune-core` is a pure, deterministic `f32` state machine. Callers
supply each `(timestamp, PV)` tick and execute returned actions (MV commands or completion).
Switch times reuse the supplied tick timestamp — the core never reads a wall clock (timestamp
injection is an API/source invariant; Cargo workspace unification may still enable chrono clock
features elsewhere).

## Timestamp sources

| Mode            | Tick timestamp source                                                | Behavior                                                                                                                          |
| --------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Simulator**   | Fixed configured poll step                                           | Advances physics and MRFT identically per PV read; reproducible regardless of host jitter.                                        |
| **Live OPC DA** | Monotonic elapsed time anchored to UTC start (captured post-PV read) | Immune to NTP/wall-clock jumps; real latency remains visible; delays next poll instead of bursting. Driver timestamps are `None`. |
| **Replay**      | Recorded trace timestamps                                            | Drives historical ticks deterministically without live I/O.                                                                       |

Periods use full elapsed milliseconds (no whole-second truncation or 24-hour wrap). Wall-clock
run/op budgets still bound simulator runs.

## Switching, measurement, and validity

- **Dual extrema:** Hysteresis extrema govern relay switching (retaining initial-PV reset;
  Variant B remains research-only). Separate measurement extrema track PV amplitude, seeding
  each new half-cycle with the switch sample so sparse polling never flattens a real oscillation.
- **Checked math:** Production uses `calculate_all_checked`; invalid rows keep a reason and
  null numbers and cannot be written. Snapshotted [PID precision](../dcs-templates.md#pid-precision)
  evaluates write readiness separately.

## Advisory timing evidence

Runs record sample gaps, measured period, sampling adequacy (`adequate` ≥ 6 samples/period,
`marginal` < 6, `not_assessed`), and successful operation latencies. Batched PV/MV polls appear
in both PV-read and MV-verification latency categories (never sum them). Commanded MV stays in
samples/trends; measured MV stays in actuation audits.

See [MRFT concepts](../guides/mrft-concepts.md), [Simulator model](../guides/simulator-model.md),
and [Timing & responsiveness](../guides/safety.md#timing-and-host-responsiveness).
