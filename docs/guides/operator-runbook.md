---
sidebar_position: 3
---

# Operator runbook

Operational procedures for running, inspecting, backing up, upgrading, and recovering an
installed BHTune instance. Pair with the [Safety guide](safety.md) and your site's control-loop
procedures.

## 1. Installation acceptance

Confirm all items before accepting an installation:

- Artifact verified via [Release verification](release-verification.md) (SHA-256, Sigstore, provenance).
- Server bound to `127.0.0.1:8787` (unless an off-loopback bind is explicitly documented) and
  no firewall rules were added by any installer or package.
- `GET /api/health` returns `status: "ok"` and the expected version (liveness only — never
  proof of gateway, controller, or plant readiness).
- A simulator tune completes and appears in history.
- Service account, config, database, and log paths match the distribution model; operator can
  restart the service and read logs.
- **If Windows NSIS owns `OpcdaBridgeGateway`:** runs as `LocalSystem` from managed paths,
  owns every TCP `7600` listener (including `0.0.0.0:7600`), matches its embedded SHA-256
  contract, and `bhtune opc --output json gateway-info --bridge-host 127.0.0.1:7600` reports
  the pinned version and compatible protocol ranges.

## 2. Identify the installation

Do not mix service files or paths across installation methods:

| Distribution           | Binary / service                                                                  | Config                                                      | Data & logs                                           | Service account                         |
| ---------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| Windows NSIS           | `%ProgramFiles%\ByteHound\bhtune\`; `BhtuneServer`, optional `OpcdaBridgeGateway` | `%ProgramData%\ByteHound\bhtune\bhtune.toml` (+ `gateway\`) | `%ProgramData%\ByteHound\bhtune\{data,logs,gateway}\` | `LocalService` (gateway: `LocalSystem`) |
| Windows manual archive | Operator path; `bhtune-server.exe install`                                        | Pinned `--config` path                                      | Configured/user data dir                              | `LocalSystem`                           |
| Arch / Debian / RPM    | `/usr/bin/bhtune-server`; `bhtune-server.service`                                 | `/etc/bhtune/`                                              | `/var/lib/bhtune/` (`logs/`)                          | `DynamicUser=true`                      |
| macOS archive          | `/usr/local/bin/bhtune-server`                                                    | `/usr/local/etc/bhtune/`                                    | `/usr/local/var/bhtune/`, `/usr/local/var/log/`       | `root` (LaunchDaemon)                   |
| Docker                 | `/usr/local/bin/bhtune-server` (in container)                                     | Env vars / mounted config                                   | `/var/lib/bhtune` volume                              | Non-root container user                 |

## 3. Service control and logs

### Windows NSIS (elevated PowerShell)

```powershell
Get-Service BhtuneServer; sc.exe qc BhtuneServer
Invoke-RestMethod http://127.0.0.1:8787/api/health
Stop-Service BhtuneServer; Start-Service BhtuneServer
```

Logs: `C:\ProgramData\ByteHound\bhtune\logs\`. Installer traces/rollback:
`C:\ProgramData\ByteHound\bhtune\installer\` (keep during investigations).

If `OpcdaBridgeGateway` is installer-owned (unauthenticated, `0.0.0.0:7600`, no auto firewall):

```powershell
sc.exe qc OpcdaBridgeGateway
Get-NetTCPConnection -State Listen -LocalPort 7600
& "$env:ProgramFiles\ByteHound\bhtune\bhtune.exe" opc --output json gateway-info --bridge-host 127.0.0.1:7600
& "$env:ProgramFiles\ByteHound\bhtune\bhtune.exe" opc --output json servers --bridge-host 127.0.0.1:7600
```

### Linux systemd

```sh
sudo systemctl status bhtune-server --no-pager
sudo systemctl restart bhtune-server
sudo journalctl -u bhtune-server -n 100 --no-pager
systemctl show bhtune-server --property=User,DynamicUser,ExecStart,StateDirectory,ConfigurationDirectory
curl --fail http://127.0.0.1:8787/api/health
```

### macOS LaunchDaemon

```sh
sudo launchctl print system/com.bytehound-labs.bhtune-server
sudo launchctl kickstart -k system/com.bytehound-labs.bhtune-server
tail -n 100 /usr/local/var/log/bhtune-server.log /usr/local/var/log/bhtune-server.error.log
curl --fail http://127.0.0.1:8787/api/health
```

### Docker

```sh
docker ps --filter name=bhtune
docker logs --tail 100 bhtune
docker inspect --format='{{.State.Health.Status}}' bhtune
docker exec bhtune bhtune-server healthcheck
```

### Application logging

Both CLI and server write ANSI-free rotating logs (`bhtune.log`, daily by default) to the
resolved log directory and attach console diagnostics to **stderr** (never stdout). Override
with `--log-level` / `--log-dir` / `--log-format` / `--log-rotation` or `RUST_LOG`:

```toml
[log]
level = "info"
format = "pretty"  # or "json"
rotation = "daily" # "hourly" | "never"
```

Logging setup is best-effort; confirm the service account can write the log directory rather
than assuming `/api/health` proves logging works.

## 4. Configuration and localhost access

Open `http://127.0.0.1:8787`. Before editing `bhtune.toml`: stop the service, back up the DB +
`-wal`/`-shm` and current config, make one change, start the service, verify `/api/health`, and
run the simulator smoke test. The browser **Configuration** page writes the same `bhtune.toml`
atomically with a timestamped backup and `409` stale-revision guard (startup-only keys like
`bind` and `db` remain file/env settings).

## 5. Simulator smoke test

```sh
bhtune simulate --output json > /tmp/bhtune-simulate.json
python3 -m json.tool /tmp/bhtune-simulate.json >/dev/null
bhtune history list --limit 1
```

Stop and diagnose if the simulator fails before attempting any OPC DA work.

## 6. Read-only OPC checks

```sh
bhtune opc gateway-info --bridge-host gateway.plant.local:7600
bhtune opc servers --bridge-host gateway.plant.local:7600
bhtune opc browse --server Matrikon.OPC.Simulation.1 --bridge-host gateway.plant.local:7600
bhtune opc read --server Matrikon.OPC.Simulation.1 --bridge-host gateway.plant.local:7600 Area01.FIC101.PV
bhtune opc close <session-id> --bridge-host gateway.plant.local:7600
```

Use exact gateway-returned ProgIDs and ItemIDs. Read-only checks never prove write permission.

## 7. Pre-tune live-loop checklist

1. Confirm exact loop, ProgID, gateway host, PV ItemID, and template mapping.
2. Confirm the loop is safe for Manual mode and the approved relay amplitude.
3. Verify PV/MV ranges, initial MV, host/gateway responsiveness, and poll interval vs. expected
   oscillation period.
4. Review `[tuning]` timeouts (`timeout_secs`, `op_timeout_secs`, `restore_timeout_secs >= 4`).
5. Run `bhtune check` (or Web UI **Check readiness**).
6. Decide on PID write-back (omitting `--write-pid` still mutates mode/MV).

## 8. Start, observe, cancel, and review

- **CLI:** Run `bhtune tune ... --output json > run.json`. First Ctrl+C aborts and restores;
  second Ctrl+C abandons restore (**exit `6`**). Inspect `bhtune history show <id>` and
  [exit codes](safety.md#scripting-and-exit-codes) — a `Completed` run can still have a failed
  PID write-back (exit `3`).
- **Web GUI:** Start from `/runs/new`, monitor the live SSE trend, and use **Cancel run** (never
  just close the tab).

## 9. Review and apply PID constants

Inspect the trend, result validity, and template units first (`marginal` sampling adequacy is
advisory; review before applying). Apply via `--write-pid <level> --yes` or Web UI **Review &
write**. BHTune pre-reads, verifies each constant, and rolls back confirmed partial writes.
Undo or recover a failed rollback with:

```sh
bhtune history revert <run-id> --yes
```

## 10. Backup, restore, retention, and export

Always stop every process using SQLite before copying, and keep `bhtune.db`, `-wal`, and `-shm`
together:

```sh
set -eu
sudo systemctl stop bhtune-server
sudo cp -a /var/lib/bhtune/bhtune.db /safe/location/
for sidecar in bhtune.db-wal bhtune.db-shm; do
  [ -e "/var/lib/bhtune/$sidecar" ] && sudo cp -a "/var/lib/bhtune/$sidecar" /safe/location/
done
sudo systemctl start bhtune-server
```

Portable exports and on-demand retention pruning (retention is off by default; runs with
unresolved recovery are protected from deletion):

```sh
bhtune export <run-id> --format json --output "run-<run-id>.json"
bhtune history prune --older-than-days 30 --dry-run
bhtune history prune --older-than-days 30
```

## 11. Upgrade, rollback, and removal

Record current version, service state, config, health output, and a DB backup before upgrading;
keep one known-good artifact for rollback:

- **Windows NSIS:** Validates ownership + port `7600`, retains one rollback snapshot (BHTune +
  gateway ProgramData), preserves service states. External DBs require independent backup +
  `/CUSTOM_DB_BACKUP_CONFIRMED=1`. Uninstall preserves `%ProgramData%\ByteHound\bhtune\`.
- **Arch / Debian / RPM:** Preserves `/etc/bhtune`, `/var/lib/bhtune`, and stopped state on
  upgrade; removal keeps data.
- **Manual archives:** Stop service, swap both binaries as a matched pair, verify `/api/health`.
- **Docker:** Pull target digest/tag, recreate container with the same `/var/lib/bhtune` volume.

## 12. Incident response

| Incident                           | Action                                                                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Service won't start**            | Do not touch DB while running; capture service status/logs (`systemctl`, `sc query`, `launchctl`, `docker logs`), check bind/DB/log permissions for the service account, then verify `/api/health` and simulator.                                 |
| **Incomplete restore (exit `6`)**  | **Do not start another tune.** Record run ID, MV tag, and logs; verify actual mode, MV, SP, and mode attribute directly at the DCS/PLC.                                                                                                           |
| **Interrupted live tune**          | Inspect `<database-file>.recovery/` exported by Full-mode startup (never auto-contacts controllers). For explicitly eligible runs only, run `bhtune restore-loop <run-id> --yes --output table` and check every step; otherwise recover manually. |
| **MV actuation failed (exit `7`)** | Check actual MV at the DCS/PLC and `bhtune history show <id>`; keep loop under manual control until verified.                                                                                                                                     |
| **Incompatible migration history** | Stop all BHTune processes, keep a verified backup of the old pre-release DB intact, and configure a new DB path. Never edit `_sqlx_migrations`.                                                                                                   |
| **Failed upgrade / rollback**      | Keep services stopped, preserve installer/package logs, service configs, DB + sidecars, and (on Windows) gateway PID/port `7600` evidence. Stop services cleanly — never kill processes by name.                                                  |

## Related procedures

- [Installation](../getting-started/installation.md) · [Safety](safety.md) · [Release verification](release-verification.md) · [Release automation](releasing.md)
