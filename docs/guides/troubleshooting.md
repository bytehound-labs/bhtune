---
sidebar_position: 9
---

# Troubleshooting

Quick reference for BHTune error messages and exit codes. For Windows/COM gateway issues, see
the [opcda-bridge troubleshooting guide](https://github.com/bytehound-labs/opcda-bridge/blob/main/docs/troubleshooting.md).
See [Glossary](../reference/glossary.md) for terminology.

| Issue                               | Jump to                                                                                                                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gateway connect / protocol mismatch | [Gateway unreachable or incompatible](#gateway-unreachable-or-incompatible)                                                                                                                                                        |
| Exit `5` / `6` / `7` / `8`          | [Quality (5)](#opc-quality-failure-exit-code-5) · [Restore (6)](#restore-could-not-be-confirmed-exit-code-6) · [MV actuation (7)](#mv-actuation-was-not-confirmed-exit-code-7) · [Preflight (8)](#bhtune-check-failed-exit-code-8) |
| SQLite lock or migration mismatch   | [DB in use](#database-is-in-use-during-restore) · [Incompatible migration](#existing-database-has-an-incompatible-migration-history)                                                                                               |
| OPC search index status             | [Waiting for first index](#automatic-refresh-is-waiting-for-its-first-index) · [Indexing failed](#indexing-failed-or-was-interrupted)                                                                                              |
| HTTP `403` / `429` / `503`          | [Origin/Host 403](#full-mode-browser-request-rejected-by-originhost-checks) · [Demo 429/503](#demo-request-or-run-limit-reached)                                                                                                   |

## Gateway unreachable or incompatible

- **Symptom:** `failed to connect to driver`, `gateway does not support <operation>`, or
  `<gateway-label> is incompatible with bhtune <client-version><details>; upgrade the opcda-bridge gateway or bhtune so their core protocol versions overlap`.
- **Cause:** Bridge unreachable or core protocol ranges do not overlap.
- **Fix:** Check `--bridge-host` / `BHTUNE_BRIDGE_HOST`, verify the gateway service is running,
  and run `bhtune opc gateway-info --bridge-host "<gateway-host>:7600"`. Upgrade gateway or
  BHTune when incompatible; never bypass the refusal ([Gateway compatibility](opc-gateway-compatibility.md)).

## OPC quality failure (exit code 5)

- **Symptom:** `Tune aborted: tag '<tag>' reported OPC quality <quality> during polling; loop restored.`
- **Cause:** A tuning-critical read returned `Bad` (always rejected) or `Uncertain` while
  `allow_uncertain_quality = false`.
- **Fix:** Verify the tag mapping and live quality with `bhtune check` and inspect the
  controller/OPC server ([OPC quality](safety.md#opc-quality)).

## Restore could not be confirmed (exit code 6)

- **Symptom:** `Tune ended, but the loop's restore could not be confirmed (<reason>). Check the loop by hand...`
- **Cause:** One or more restore steps, MV readback, or recovery audit did not complete before
  the deadline or second Ctrl+C.
- **Fix:** **Do not start another tune.** Inspect actual mode, MV, SP, and mode attribute at
  the DCS/PLC. Use `bhtune restore-loop "<run-id>" --yes` only for runs marked eligible by
  Full-mode startup; otherwise follow site manual recovery ([Restoration](safety.md#restoration)).

## MV actuation was not confirmed (exit code 7)

- **Symptom:** `Tune aborted: MV tag '<tag>' did not confirm target <target> (readback <readback>, tolerance <tolerance>) after <elapsed-seconds>s; the confirmation deadline was 4s. Loop restored.`
- **Cause:** Readback was missing, out of tolerance, or arrived past the 4 s deadline.
- **Fix:** Inspect the actuation audit (`bhtune history show <id>`) and actual controller MV;
  verify MV tag mapping and controller response before retrying. If restore also failed, exit
  `6` takes precedence.

## `bhtune check` failed (exit code 8)

- **Symptom:** `Preflight: fail` (exit `8`; exit `1` means preflight could not run).
- **Cause:** One or more checks failed, or `--strict` rejected a warning.
- **Fix:** Resolve the reported input, template, gateway, or tag-quality errors. Remember
  `--write-pid` checks tag readability only, never write permission
  ([Preflight](safety.md#read-only-tune-preflight) · [CLI quickstart](../getting-started/cli-quickstart.md#check-a-live-loop-without-starting-a-tune)).

## Database is in use during restore

- **Symptom:** `database at <path> appears to be in use by another connection or process -- close it before restoring`
- **Cause:** Another SQLite connection holds the database open.
- **Fix:** Stop BHTune and all other readers/writers, then retry. Never delete `-wal`/`-shm`
  sidecars to bypass locks (backup/restore are library APIs, not CLI commands).

## Existing database has an incompatible migration history

- **Symptom:** `database at <path> has an incompatible migration history; back it up and configure a new database file before using this version`
- **Cause:** Unrecognized pre-release migration baseline.
- **Fix:** Back up the old database intact, then configure a new DB path (`--db` / `BHTUNE_DB`
  / `db`). Never edit `_sqlx_migrations` or delete the old file automatically.

## Automatic refresh is waiting for its first index

- **Symptom:** `Auto-refresh: waiting for the first index; run Refresh Index once`
- **Cause:** Auto-refresh is enabled, but no complete index exists yet (the first build is manual).
- **Fix:** Click **Refresh Index** once in the tag browser; scheduling starts after completion.

## Indexing failed or was interrupted

- **Symptom:** `Index: failed` / `Index error: <gateway diagnostic>`, or global search
  unavailable during/after a build.
- **Cause:** Gateway inventory build failed or is still running (a prior complete generation
  may still serve search).
- **Fix:** Resolve the gateway diagnostic and click **Refresh Index**. Use **Cancel Indexing**
  to stop an active build (**Disable Auto-refresh** only stops future scheduling). Lazy browse
  and direct ItemID entry remain available.

## Full-mode browser request rejected by Origin/Host checks

- **Symptom:** HTTP `403` with `{"error": "cross-origin request rejected"}`.
- **Cause:** Browser `Origin` did not match request `Host`/port (often behind a proxy rewriting
  `Host`) or the pinned origin.
- **Fix:** Access via one consistent origin, or set `BHTUNE_ORIGIN` / TOML `origin` to the exact
  external origin (CSRF protection only, not authentication).

## Demo request or run limit reached

- **Symptom:** HTTP `429` (visitor/IP rate limit) or `503` (shared Demo capacity exhausted),
  both with `Retry-After`.
- **Cause:** Fixed Demo ceilings (1 active/visitor, 8 global, 6 starts/10 min, 10 runs/session,
  30 s timeout) — cannot be raised by config.
- **Fix:** Wait for `Retry-After`. See [Demo resource limits](public-simulator-demo.md#resource-limits).
