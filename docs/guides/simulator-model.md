---
sidebar_position: 4
---

# Simulator model

BHTune's built-in simulator provides representative physical plants for safely exercising an
MRFT tune without a DCS, PLC, or OPC DA gateway. Process type selects one of three exact
zero-order-hold models:

| Process type                                      | Simulator model                         |
| ------------------------------------------------- | --------------------------------------- |
| Flow, Pressure (Line)                             | First-order-plus-dead-time (FOPDT)      |
| Pressure (Vessel), Level                          | Integrating second-order-plus-dead-time |
| Temperature (Mixing), Temperature (Heat Exchange) | Second-order-plus-dead-time (SOPDT)     |

The models teach the workflow with familiar first- and second-order dynamics. They are not a
process-identification requirement and do not limit MRFT: MRFT measures the relay-induced
oscillation directly and can be used on higher-order, nonlinear, or real-world processes.

## FOPDT

```text
G(s) = K * exp(-theta*s) / (tau*s + 1)
```

For an initial steady operating point, the equivalent differential equation is:

```text
tau * dPV/dt = -(PV - PV0) + K * (MV - MV0)
```

`K` is the steady-state PV change per unit MV change, `tau` is the response time constant,
and `theta` is dead time. With `a = exp(-delta_t / tau)`, the exact zero-order-hold update is:

```text
PV_next = a * PV
        + (1 - a) * (PV0 - K * MV0 + K * MV_delayed)
```

## SOPDT

The SOPDT option uses two first-order lags in series:

```text
G(s) = K * exp(-theta*s) / ((tau1*s + 1) * (tau2*s + 1))
```

In deviation variables, with internal state `x`:

```text
tau1 * dx/dt = -x + K * (MV - MV0)
tau2 * dPV/dt = -(PV - PV0) + x
```

For `a1 = exp(-delta_t / tau1)`, `a2 = exp(-delta_t / tau2)`, and the exact cross-coupling
coefficient `c`, each tick uses:

```text
x_next = a1 * x + (1 - a1) * K * MV_deviation

PV_deviation_next = a2 * PV_deviation
                  + c * x
                  + (1 - a2 - c) * K * MV_deviation
```

The repeated-pole limit is used when `tau1 == tau2` (and a numerically stable form is used when
the two values are close), so equal time constants do not require a special simulator setting.
A zero time constant reduces its lag to an instantaneous response.

## Integrating second-order plus dead time

Level-like and pressure-vessel examples use an integrator followed by a first-order lag:

```text
G(s) = Kv * exp(-theta*s) / (s * (tau*s + 1))
```

Here `Kv` is velocity gain: PV ramp rate per unit MV change. In deviation variables, with lag
state `v`:

```text
tau * dv/dt = -v + Kv * (MV - MV0)
dPV/dt = v
```

With `a = exp(-delta_t / tau)`, the exact update is:

```text
v_next = a * v + (1 - a) * Kv * MV_deviation

PV_next = PV
        + tau * (1 - a) * v
        + (delta_t - tau * (1 - a)) * Kv * MV_deviation
```

A zero lag time constant reduces this to a pure integrator.

## Shared timing and dead time

Every model advances once for each PV read. Dead time is represented by a queue of delayed MV
samples whose length is approximately:

```text
ceil(theta / delta_t)
```

The simulator's logical clock advances by `delta_t` on each PV read. In Demo mode it is fixed
at 200 ms; Full mode uses the global
`[tuning].poll_interval_ms` setting. Host scheduling changes how long a run takes, not the
simulated time series.

The updates are closed-form zero-order-hold solutions, not numerical ODE approximations.
Physical state is tracked without noise. Measurement noise is added only to the reported PV,
so it cannot accumulate inside an integrator or alter the next deterministic state.

## Noise and initial conditions

Measurement noise is sampled uniformly from:

```text
[-noise_amplitude, +noise_amplitude]
```

A zero noise amplitude disables noise. A fixed RNG seed produces the same noise sequence for
the same model configuration and MV-write sequence within the same supported platform and
build; the RNG algorithm is not a cross-version portability guarantee.

The process starts at rest at the configured initial PV and MV. Initial values and configured
PV/MV ranges constrain the run setup; they do not turn the process category into a different
MRFT algorithm.

## Relationship to MRFT and PID

During a tune, MRFT writes the relay output directly to the simulated MV. The simulator does
not run a PID controller in the background and does not fit a model before calculating
results. MRFT uses the observed relay oscillation, while the process category selects the
published tuning-correlation row and controller constraints.

The selected DCS/PLC template still formats calculated constants using that system's
conventions, such as gain versus proportional band and the applicable integral or derivative
units. The separate `VirtualPid` helper is for closed-loop validation and does not affect a
simulator tune.
