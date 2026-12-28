---
sidebar_position: 4
---

# Simulator model

BHTune's in-process simulator provides three exact zero-order-hold (ZOH) physical plants,
chosen automatically by process type so you can exercise MRFT safely without a gateway:

| Process type                         | Model                                 | Transfer function                                          |
| ------------------------------------ | ------------------------------------- | ---------------------------------------------------------- |
| Flow, Pressure (Line)                | **FOPDT**                             | `G(s) = K * exp(-theta*s) / (tau*s + 1)`                   |
| Pressure (Vessel), Level             | **Integrating 2nd-order + dead time** | `G(s) = Kv * exp(-theta*s) / (s * (tau*s + 1))`            |
| Temperature (Mixing / Heat Exchange) | **SOPDT** (cascaded lags)             | `G(s) = K * exp(-theta*s) / ((tau1*s + 1) * (tau2*s + 1))` |

These models are for safe demonstration only — MRFT itself is model-free and works on
higher-order, nonlinear real-world processes.

## Exact discrete updates

### FOPDT

With `a = exp(-delta_t / tau)`:

```text
PV_next = a * PV + (1 - a) * (PV0 - K * MV0 + K * MV_delayed)
```

### SOPDT

Two first-order lags in series with internal deviation state `x`, `a1 = exp(-delta_t / tau1)`,
`a2 = exp(-delta_t / tau2)`, and exact cross-coupling `c` (handling `tau1 == tau2` and near-equal
poles stably; zero lag reduces to instantaneous):

```text
x_next            = a1 * x + (1 - a1) * K * MV_deviation
PV_deviation_next = a2 * PV_deviation + c * x + (1 - a2 - c) * K * MV_deviation
```

### Integrating second-order plus dead time

Velocity gain `Kv` (PV ramp rate per unit MV) with lag state `v` and `a = exp(-delta_t / tau)`
(zero `tau` reduces to a pure integrator):

```text
v_next  = a * v + (1 - a) * Kv * MV_deviation
PV_next = PV + tau * (1 - a) * v + (delta_t - tau * (1 - a)) * Kv * MV_deviation
```

## Timing, dead time, and noise

- **Fixed logical step:** Each PV read advances model and MRFT time by `delta_t` (`200 ms` in
  Demo; `[tuning].poll_interval_ms` in Full mode). Host scheduling affects wall time, never the
  simulated series.
- **Dead time:** Queued MV buffer of length `ceil(theta / delta_t)`.
- **Clean physical state:** Uniform measurement noise in `[-noise_amplitude, +noise_amplitude]`
  is added only to the reported PV, so it never accumulates in physical or integrator state. A
  fixed `--sim-seed` reproduces noise within the same build/platform.
- **Relation to MRFT & PID:** MRFT drives the simulated MV directly (no background PID loop;
  `VirtualPid` is for test validation only). The selected template still formats PID results in
  that DCS/PLC's native units and rounding.
