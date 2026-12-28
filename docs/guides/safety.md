---
sidebar_position: 2
---

# Safety

:::danger[Live MRFT mutates the loop]

A live MRFT switches the controller to Manual and commands MV relay steps — omitting
`--write-pid` skips PID constants only, **not** mode/MV writes. Use `bhtune check` or
**Check readiness** for a read-only preflight, and always follow site safety procedures.

:::

Every guardrail below is shared by both the CLI and `bhtune-server`.

## Cancellation

Both Ctrl+C (CLI) and **Cancel run** (Web UI) run the same abort-and-restore path, interrupting
both idle poll waits and in-flight driver calls:

- **First Ctrl+C:** Stops polling immediately and starts [Restoration](#restoration). Every
  driver call is bounded by `[tuning].op_timeout_secs`, so wedged gateways cannot hang abort.
- **Second Ctrl+C (during restore):** Hard-stops immediately, prints the MV tag and last
  written value for manual recovery, and exits with code **`6`**.
- **`[tuning].timeout_secs`:** Whole-run monotonic wall-clock limit (cannot be disabled); fires
  the same restore path for unattended runs.
- **`[tuning].restore_timeout_secs`:** Independent restore budget so a run timeout never
  starves restoration. If an authoritative MV restore write is accepted near the deadline,
  BHTune extends the deadline to preserve the full 4-second MV confirmation window.

## Global tune timing settings

Installation-wide `[tuning]` values (edited on **Configuration** or in `bhtune.toml`) apply to
future runs only and are snapshotted at preparation:

| Setting                |  Default | Constraint & purpose                                |
| ---------------------- | -------: | --------------------------------------------------- |
| `mrft_delay_secs`      |    `0` s | `0–3600`. Pre/post-test recording padding.          |
| `poll_interval_ms`     | `800` ms | `> 0`. Delay between driver polls.                  |
| `timeout_secs`         | `3600` s | `> 0`. Whole-run wall-clock limit (cannot disable). |
| `op_timeout_secs`      |   `30` s | `> 0`. Per-call driver read/write timeout.          |
| `restore_timeout_secs` |   `30` s | `> 0` (`>= 4` for OPC DA). Initial restore budget.  |

Demo mode uses fixed application-owned limits (`200 ms` poll, `30 s` timeout, session/rate
quotas) that configuration cannot widen ([Public simulator demo](public-simulator-demo.md)).

## Timing and host responsiveness

- **Monotonic engine clock:** Live OPC DA runs anchor monotonic elapsed time to the run's UTC
  start; NTP or manual clock jumps cannot distort measured relay periods.
- **No catch-up bursts:** Late host scheduling or slow OPC calls remain visible in sample gaps
  and delay the next poll rather than bursting writes against the controller.
- **Advisory diagnostics:** `bhtune history show`, the API, and logs record sample gaps (gaps
  ≥ 2× poll interval log a missed-poll warning), sampling adequacy (`adequate` ≥ 6
  samples/period, `marginal` < 6, `not_assessed`), and successful operation latencies. Batched
  PV/MV polls count in both PV-read and MV-verification latency categories — do not sum them.
  Advisories never abort runs or block valid PID writes.

### Live Auto-release settling

When a live OPC DA tune starts in the template-defined **Auto** mode:

1. **Pre-mutation SP capture:** If an SP tag is configured, BHTune reads and persists the
   original setpoint while still in Auto (non-Auto starts never capture or rewrite SP).
2. **Normal completion hold:** With `revert_mode = true` and a valid measured period, BHTune
   restores and verifies the original MV, then holds in Manual for **one-third of the measured
   period**, logging PV samples with MRFT frozen. The hold shares `restore_timeout_secs` and
   never extends it.
3. **Final release order:** Writes **Auto**, then captured **SP**, then **mode attribute**.
   Steps are best-effort and non-atomic: if SP or mode-attribute write fails after Auto
   succeeds, the run reports **incomplete** — inspect the controller directly. If the settling
   hold fails, BHTune skips the Auto write (keeping Manual) and marks restore incomplete.

## Input validation

Validated before any live I/O (CLI flags, HTTP requests, and freshly read driver tags):

- Finite relay amplitude (`0.1–50%`) producing an `f32`-distinguishable MV step, cycle count
  `>= 1`, delay `<= 3600 s`.
- Finite, distinct PV bounds; finite, ordered MV bounds; initial MV inside MV bounds.

## Read-only tune preflight

`bhtune check` and Full-mode **Check readiness** (`POST /api/runs/preflight`) validate config,
gateway compatibility, server registration, derived tags, qualities, and initial PV/MV state
using a read-only database connection and `ReadOnlyDriver`.

- Creates no history, starts no tune, and never writes tags (`--yes` not required; omitted in
  Demo).
- `--write-pid <level>` checks only that P/I/D tags and template mode-attribute prerequisites
  are readable — **it cannot prove controller write permission or physical actuation**.
- Exit codes: `0` pass, `1` could not run, `8` failed (or warning under `--strict`).

## Invalid calculated results

- Non-positive/non-finite amplitude, period, or converted PID terms are saved as `Invalid` with
  a diagnostic reason and null numbers, and cannot be written.
- **Rounding guard:** If template `pid_rounding` turns an active nonzero P/I/D term into zero
  or non-finite, the row is marked unwritable before PID I/O; adjust template precision and
  re-run rather than silently disabling a term.

## MV actuation verification

An accepted OPC DA write is **not** proof of physical actuation:

- Every accepted relay write is read back within a fixed **4-second** window (batched with
  normal PV polling, evaluated before advancing MRFT; falls back to a 1-second-capped MV-only
  read at the deadline). Late readbacks arriving after the deadline do not confirm the command.
- Tolerance: max of `f32` precision floor and `0.1%` of MV span (capped at `25%` of the step
  for relays; uncapped for restores).
- An unconfirmed relay aborts the run (**exit `7`**) and restores without issuing a replacement
  relay step. Final snapback hands off to the authoritative restore write so BHTune never waits
  twice. Simulator/replay omit this live-I/O check.

## Gateway compatibility

Before switching to Manual or writing/reverting PID constants, BHTune checks `opcda-bridge`
protocol overlap and snapshots it on the run: **Full** proceeds cleanly; **Partial** /
**Unknown** proceed with warnings; **Incompatible** refuses live mutations (**exit `1`**, no
running row). Read-only discovery/browse/reads still return results. See
[OPC gateway compatibility](opc-gateway-compatibility.md).

## OPC quality

Exact `Good` always passes; everything except exact `Good`/`Uncertain` is `Bad` and **never**
passes for tuning-critical reads. `Uncertain` follows global `allow_uncertain_quality` (default
`true`, logged loudly and snapshotted per run):

| Phase                      | Effect of `Bad` or rejected `Uncertain`                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| Initial pre-mutation reads | Clean refusal before touching the loop.                                   |
| Live PV polling            | Persists the rejected sample, aborts (**exit `5`**), and restores.        |
| MV actuation readback      | Stays pending and retries until the 4 s deadline or next required switch. |
| PID write confirmation     | Treated as unconfirmed; triggers partial rollback.                        |
| Web UI tag selection       | Prompts explicit choice to pick another tag or proceed into the form.     |

## Restoration

Every exit path (completion, error, Ctrl+C, timeout) attempts all applicable restore steps
independently (one failed step does not skip later steps):

```mermaid
flowchart TD
  subgraph Steps["Best-effort restore steps (attempted independently)"]
    direction LR
    MV["1. Restore & verify MV<br/>(4s window)"] --> Mode["2. Restore Mode<br/>(if revert_mode)"]
    Mode --> SP["3. Restore SP<br/>(Auto-start only)"]
    SP --> Attr["4. Restore Mode Attr<br/>(if captured)"]
  end
  Exit["Any run exit"] --> Steps
  Steps --> Audit{"All confirmed?"}
  Audit -->|Yes| OK["Restore: confirmed"]
  Audit -->|No| Inc["Restore: incomplete<br/>(Exit 6 — inspect DCS)"]
```

- Only MV restoration has readback confirmation; mode, SP, and mode-attribute record write
  outcomes only.
- Preparation provenance failures mark the run `failed` (or delete it if that update fails) so
  a permanently `running` row is never left behind.

### Recovering an interrupted live tune

Every live mutation holds an OS exclusive database lock plus a conditional DB/controller claim,
heartbeating every 5 seconds. Full-mode startup checks for orphaned owners **without contacting
any controller** and exports evidence to `<database-file>.recovery/` before updating state. A
stale heartbeat (>30 s) is only a diagnostic — a paused process holding the OS lock blocks
takeover.

Only runs with complete, consistent ownership, connection, readings, template, timing, restore
intent, and mutation evidence become recovery-eligible (legacy/incomplete rows fail closed).
After inspecting the exported evidence:

```sh
bhtune restore-loop <run-id> --yes --output table
```

- Reuses the run's recorded connection (supplied `--bridge-host` / `--server` only cross-check).
- Exit `0`: restore and final audit confirmed. Exit `6`: incomplete restore or failed audit
  persistence — inspect the DCS/PLC manually. Demo bypasses live recovery.

## PID write-back

1. **Pre-read & persist** current P/I/D values before any write (failure writes nothing).
2. **Write & verify one at a time** (P → I → D) within `0.001` absolute or `1%` relative
   tolerance; PI writes `D = 0.0` explicitly; P-only uses the template's integral sentinel.
3. **Partial rollback:** On failure, rolls back only individually confirmed constants.
4. **Audit & revert:** Records every outcome. If rollback fails (or to undo later), run
   `bhtune history revert <run-id> --yes` (or Web UI **Restore previous values**).

New writes use the run's snapshotted `pid_rounding`; originals, readbacks, rollback, revert,
and recovery remain unrounded ([PID precision](../dcs-templates.md#pid-precision)).

## Network exposure

- **`bhtune-server`:** Defaults to `127.0.0.1:8787` with **no v1 authentication**. Off-loopback
  binding (`BHTUNE_BIND`) is an explicit trusted-network decision. Same-host `Origin`/`Host`
  checks (or pinned `BHTUNE_ORIGIN` / `origin` behind a proxy) provide CSRF protection only, not
  authentication.
- **Bundled Windows gateway:** `OpcdaBridgeGateway` runs as `LocalSystem`, is unauthenticated,
  and listens on `0.0.0.0:7600` without adding firewall rules. Never bypass the installer's
  existing-service or port-7600 conflict checks.
- **Vite dev server (`just dev`):** Unauthenticated; keep on a trusted host
  ([Development mode](../getting-started/web-gui-quickstart.md#frontend-development-mode)).

## Packaging and database recovery boundaries

| Boundary                        | Guarantee                                                                                                                                                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows NSIS automatic rollback | Covers the installer-managed ProgramData DB (`db` + `-wal`/`-shm`) and complete gateway ProgramData tree (one verified snapshot). External DBs fail closed until independently backed up + `/CUSTOM_DB_BACKUP_CONFIRMED=1` with `LocalService` ACLs. |
| Linux packages & Docker         | Never auto-enable systemd services or add firewall rules; preserve `/etc/bhtune` and `/var/lib/bhtune` across upgrades and removal. Always stop the service before copying DB + `-wal`/`-shm`.                                                       |
| Windows SmartScreen             | NSIS installer is not Authenticode-signed — verify SHA-256, Sigstore, and GitHub provenance separately.                                                                                                                                              |
| Failed upgrade                  | Keep services stopped, preserve logs + DB backup, and follow [Operator runbook](operator-runbook.md#12-incident-response).                                                                                                                           |

Full platform details live in [Installation](../getting-started/installation.md) and
[Packaging architecture](../architecture/packaging.md).

## Scripting and exit codes

`--output json` emits exactly one JSON value on stdout across every exit path (never mixed with
logs or prompts):

| Code | Meaning                                                                                 |
| ---: | --------------------------------------------------------------------------------------- |
|  `0` | Completed successfully                                                                  |
|  `1` | Setup error (bad inputs, unknown template, incompatible gateway, DB/driver failure)     |
|  `2` | Aborted by Ctrl+C; restore confirmed                                                    |
|  `3` | Tune completed, but requested PID write-back failed                                     |
|  `4` | `[tuning].timeout_secs` elapsed before completion                                       |
|  `5` | `Bad` or rejected `Uncertain` OPC quality aborted the run; restore confirmed            |
|  `6` | Post-run restore (or recovery audit) could not be confirmed — **inspect loop manually** |
|  `7` | Accepted OPC DA MV command failed 4 s confirmation; restore confirmed                   |
|  `8` | Preflight (`bhtune check`) failed, or `--strict` rejected a warning                     |

Exit code **`6` outranks `7`** if an actuation failure is followed by an incomplete restore.

## Next steps

- [OPC gateway compatibility](opc-gateway-compatibility.md) · [Operator runbook](operator-runbook.md) · [Troubleshooting](troubleshooting.md)
