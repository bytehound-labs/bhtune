---
sidebar_position: 1
---

# Glossary

Key terms across BHTune's tuning workflow, OPC DA integration, and run history.

| Term | Definition |
| --- | --- |
| **DA2 / DA3** | OPC Data Access 2 / 3 browse source labels reported by the gateway (not a process type or BHTune driver). |
| **FOPDT** | First-Order Plus Dead Time process model (gain, time constant, dead time). See [Simulator model](../guides/simulator-model.md). |
| **Gateway** | Separate `opcda-bridge` Windows service exposing OPC DA servers to BHTune over gRPC. See [OPC gateway compatibility](../guides/opc-gateway-compatibility.md). |
| **Hysteresis** | Switching band around the MRFT PV threshold that reduces spurious relay flips from small noise. |
| **ItemID** | Exact tag identifier returned by an OPC DA server. Never infer hierarchy by splitting punctuation. |
| **MRFT** | Modified Relay Feedback Test — steps MV by the relay amplitude on PV crossings, then computes PID settings from the measured oscillation. See [MRFT concepts](../guides/mrft-concepts.md). |
| **MV** | Manipulated Variable (controller output, e.g., valve position). Live MV writes are read back to confirm actuation. |
| **Namespace index** | Optional persistent gateway index enabling whole-namespace search; lazy browse and direct ItemIDs do not require it. |
| **Process type** | Loop category (`flow`, `pressure-line`, `pressure-vessel`, `level`, `temperature-mixing`, `temperature-heat-exchange`) selecting tuning correlations and defaults; distinct from DCS templates. |
| **ProgID** | Registered COM programmatic identifier of an OPC DA server (listed by `bhtune opc servers`). |
| **PV** | Process Variable — measured value regulated by the controller and polled by BHTune during MRFT. |
| **Quality** | OPC value status: exact `Good` passes, exact `Uncertain` follows `allow_uncertain_quality`, everything else is `Bad`. |
| **Relay amplitude** | MRFT MV step size as a percentage of the configured MV range. |
| **Restore** | Best-effort return of live loop MV/mode/SP/mode-attribute after a tune. Distinct from `history revert` (undoes PID writes) and `restore-loop` (recovers an eligible orphaned run). |
| **SP** | Setpoint — captured before mutation only for live OPC DA runs starting in the template's Auto mode with an SP tag. |
| **Template** | DCS/PLC definition mapping a base PV tag to loop tags, mode values, PID units, and rounding. See [DCS/PLC templates](../dcs-templates.md). |
| **Write-back** | Optional confirmed write of calculated P/I/D constants with pre-read, readback verification, and partial-failure rollback. Skipped on the simulator. |

