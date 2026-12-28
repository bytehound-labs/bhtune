---
sidebar_position: 1
---

# Installation

:::info[Pre-release status]

BHTune has not yet cut its first stable release (`v0.1.0`). Published
[Releases](https://github.com/bytehound-labs/bhtune/releases) contain validation-only release
candidates. Use the pre-release Docker `edge` image or [build from source](#prerequisites) for
evaluation. Windows NSIS, Debian, RPM, and Arch AUR assets activate with the first stable
release.

:::

Verify every release download with the
[Release verification guide](../guides/release-verification.md) (SHA-256, Sigstore, and GitHub
provenance) before installing.

## Distribution paths

| Path                  | Artifact                                               | Service model                                                                  | Persistent state                                 |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------ |
| Windows NSIS          | `bhtune-vX.Y.Z-windows-x86_64-installer.exe`           | `BhtuneServer` (`LocalService`); optional `OpcdaBridgeGateway` (`LocalSystem`) | `%ProgramData%\ByteHound\bhtune\`                |
| Windows archive       | Windows `.zip`                                         | Manual SCM (`LocalSystem`)                                                     | Explicit `--config` path                         |
| Arch / Debian / RPM   | `bhtune-bin` / `.deb` / `.rpm`                         | systemd (`DynamicUser=true`)                                                   | `/etc/bhtune`, `/var/lib/bhtune`                 |
| Portable Linux        | Linux `.tar.gz`                                        | Manual systemd or foreground                                                   | Operator-selected paths                          |
| macOS (Apple Silicon) | macOS `.tar.gz`                                        | Supplied LaunchDaemon or foreground                                            | `/usr/local/etc/bhtune`, `/usr/local/var/bhtune` |
| Docker                | `ghcr.io/bytehound-labs/bhtune` (`edge` / version tag) | Container process                                                              | `/var/lib/bhtune` volume                         |

## Windows NSIS installer

Run the verified installer as an administrator. It installs `bhtune.exe` and
`bhtune-server.exe` to `%ProgramFiles%\ByteHound\bhtune\`, registers `BhtuneServer` as an
automatic `NT AUTHORITY\LocalService` service with an absolute `--config` path, verifies
`/api/health` and the package version, and stores data/logs/rollback state under
`%ProgramData%\ByteHound\bhtune\`.

### Optional local OPC DA gateway

The installer embeds the pinned, verified 32-bit `opcda-bridge-gateway` (never downloaded at
runtime), registered as `OpcdaBridgeGateway` (`LocalSystem`) with state under
`%ProgramData%\ByteHound\bhtune\gateway\`.

:::warning[Gateway network boundary]

`OpcdaBridgeGateway` is unauthenticated and listens on `0.0.0.0:7600`. The installer never
creates or modifies Windows Firewall rules. Interactive clean installs select it after showing
this warning; silent clean installs require explicit `/INSTALL_GATEWAY=1`.

:::

### Silent flags

| Flag                            | Purpose                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `/S`                            | Silent install (returns nonzero exit code on fatal error).                                     |
| `/ADD_TO_PATH=0`                | Skip adding `%ProgramFiles%\ByteHound\bhtune\` to machine `PATH`.                              |
| `/START_SERVICE=0`              | Install without starting `BhtuneServer`.                                                       |
| `/INSTALL_GATEWAY=1\|0`         | Opt into the bundled gateway on clean install/add-on (cannot remove an already-owned gateway). |
| `/START_GATEWAY=1\|0`           | Final state for a newly installed gateway (managed upgrades preserve prior state).             |
| `/CUSTOM_DB_BACKUP_CONFIRMED=1` | Acknowledge an independently backed-up external SQLite database.                               |

```powershell
# BHTune only
.\bhtune-vX.Y.Z-windows-x86_64-installer.exe /S

# BHTune + local gateway (started)
.\bhtune-vX.Y.Z-windows-x86_64-installer.exe /S /INSTALL_GATEWAY=1

# BHTune + local gateway (validated, left stopped)
.\bhtune-vX.Y.Z-windows-x86_64-installer.exe /S /INSTALL_GATEWAY=1 /START_GATEWAY=0
```

### Upgrades, external databases, and uninstall

- **Atomic upgrades:** Validates service ownership and TCP `7600` before stopping services,
  retains exactly one verified rollback backup (including gateway ProgramData), validates
  candidates transiently, and restores each service's prior running/stopped state.
- **External DB boundary:** Automatic DB backup/rollback covers only the installer-managed
  ProgramData database (`db` + `-wal`/`-shm`). External, relative, missing, or inaccessible
  paths fail closed; rerunning with `/CUSTOM_DB_BACKUP_CONFIRMED=1` requires granting
  `NT AUTHORITY\LocalService` read/write access on the DB file and its parent directory.
- **Traces & recovery:** Transaction diagnostics write to
  `%ProgramData%\ByteHound\bhtune\installer\{install,uninstall}-trace.jsonl`; interrupted runs
  recover from the journal on next launch.
- **Uninstall:** Two-pass marker-checked removal of Program Files, services, shortcut, and
  `PATH`; preserves all of `%ProgramData%\ByteHound\bhtune\` (no auto-delete option).

Verify after install (include gateway checks when enabled):

```powershell
sc.exe qc BhtuneServer
Invoke-RestMethod http://127.0.0.1:8787/api/health
sc.exe qc OpcdaBridgeGateway
& "$env:ProgramFiles\ByteHound\bhtune\bhtune.exe" opc --output json gateway-info --bridge-host 127.0.0.1:7600
& "$env:ProgramFiles\ByteHound\bhtune\bhtune.exe" opc --output json servers --bridge-host 127.0.0.1:7600
```

## Windows release archive

Fallback when NSIS is unavailable. Keep both binaries together and pin an explicit absolute
`--config` file — manual `bhtune-server.exe install` runs as `LocalSystem`, whose `%APPDATA%`
differs from an interactive user's profile:

```powershell
New-Item -ItemType Directory -Force C:\ProgramData\bhtune | Out-Null
@'
db = 'C:\ProgramData\bhtune\bhtune.db'

[log]
dir = 'C:\ProgramData\bhtune\logs'
'@ | Set-Content -Encoding utf8 C:\ProgramData\bhtune\bhtune.toml
& .\bhtune-server.exe --config C:\ProgramData\bhtune\bhtune.toml install
& .\bhtune-server.exe start
& .\bhtune-server.exe status
Invoke-RestMethod http://127.0.0.1:8787/api/health
```

Stop the service before manual binary upgrades, retain the prior archive, and copy `bhtune.db`
with its `-wal`/`-shm` sidecars together. `bhtune-server.exe uninstall` preserves config and
data.

## Linux packages

Arch (`bhtune-bin`), Debian/Ubuntu (`.deb`), and RPM (`.rpm`) install `bhtune`,
`bhtune-server`, man pages, shell completions, and `/usr/bin/bhtune-server` under systemd
(`DynamicUser=true`, `/etc/bhtune`, `/var/lib/bhtune`, loopback bind, no firewall changes).
Packages reload systemd without enabling or starting the service; upgrades preserve state and
data; removal keeps `/etc/bhtune` and `/var/lib/bhtune`.

```sh
# Debian / Ubuntu
sudo apt install ./bhtune_<version>_amd64.deb

# RPM (Fedora / RHEL / Rocky)
sudo dnf install ./bhtune-<version>-1.x86_64.rpm

# Arch Linux (AUR, after first verified stable publication)
git clone https://aur.archlinux.org/bhtune-bin.git && cd bhtune-bin && makepkg -si
```

Enable and verify:

```sh
sudo systemctl enable --now bhtune-server
curl --fail http://127.0.0.1:8787/api/health
bhtune simulate --output json > /tmp/bhtune-simulator.json
```

Note: Debian packages require `dpkg-shlibdeps` (`depends = "$auto"`); reject `.deb` artifacts
built with an empty `Depends:` field. Verify the AUR commit per
[Release verification](../guides/release-verification.md#9-verify-the-aur-commit).

## Portable Linux archive

Extract into a versioned directory and fetch the manual systemd unit (`/usr/local/bin`) from
the matching immutable release tag (archives contain binaries, `LICENSE`, and `README.md` only):

```sh
tag=vX.Y.Z
sudo mkdir -p "/opt/bhtune/$tag"
sudo tar -xzf "bhtune-$tag-x86_64-unknown-linux-gnu.tar.gz" -C "/opt/bhtune/$tag"
sudo install -m755 "/opt/bhtune/$tag/bhtune" /usr/local/bin/bhtune
sudo install -m755 "/opt/bhtune/$tag/bhtune-server" /usr/local/bin/bhtune-server
curl --fail --location --output /tmp/bhtune-server.service \
  "https://raw.githubusercontent.com/bytehound-labs/bhtune/$tag/packaging/systemd/manual/bhtune-server.service"
sudo install -Dm644 /tmp/bhtune-server.service /etc/systemd/system/bhtune-server.service
rm -f /tmp/bhtune-server.service
sudo systemctl daemon-reload && sudo systemctl enable --now bhtune-server
curl --fail http://127.0.0.1:8787/api/health
```

## macOS archive (Apple Silicon)

Install both binaries and fetch the tag-matched LaunchDaemon plist (adjust `/usr/local` to
`/opt/homebrew` if preferred):

```sh
tag=vX.Y.Z
sudo install -m755 bhtune /usr/local/bin/bhtune
sudo install -m755 bhtune-server /usr/local/bin/bhtune-server
sudo mkdir -p /usr/local/etc/bhtune /usr/local/var/bhtune /usr/local/var/log
curl --fail --location --output /tmp/com.bytehound-labs.bhtune-server.plist \
  "https://raw.githubusercontent.com/bytehound-labs/bhtune/$tag/packaging/launchd/com.bytehound-labs.bhtune-server.plist"
sudo install -m644 /tmp/com.bytehound-labs.bhtune-server.plist /Library/LaunchDaemons/
rm -f /tmp/com.bytehound-labs.bhtune-server.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/com.bytehound-labs.bhtune-server.plist
curl --fail http://127.0.0.1:8787/api/health
```

## Docker

Multi-stage images publish to [GHCR](https://github.com/bytehound-labs/bhtune/pkgs/container/bhtune)
(`edge` on `main`; version tags + `latest` on stable releases). Inside the container,
`BHTUNE_BIND=0.0.0.0:8787` and `BHTUNE_DB=/var/lib/bhtune/bhtune.db`.

```sh
docker pull ghcr.io/bytehound-labs/bhtune:edge
docker run -d --name bhtune \
  -p 8787:8787 \
  -v bhtune-data:/var/lib/bhtune \
  ghcr.io/bytehound-labs/bhtune:edge
curl --fail http://127.0.0.1:8787/api/health
docker exec bhtune bhtune simulate --output json
```

- **Upgrade / rollback:** Pull the target image, `docker rm -f bhtune`, and rerun with the same
  `bhtune-data` volume. Never run `docker volume rm` without a verified database backup.
- **Health check:** Docker runs `bhtune-server healthcheck` (loopback HTTP liveness only, not
  DB readiness or plant safety).
- **Host `/etc/hosts`:** If OPC gateway names live in Linux `/etc/hosts`, add
  `--mount type=bind,source=/etc/hosts,target=/etc/hosts,readonly` (or use `--add-host`/DNS).
- **Reverse proxy:** Set `BHTUNE_ORIGIN` when a proxy rewrites `Host` (CSRF protection, not
  authentication).

## Prerequisites

To build from source (no proprietary SDKs required):

- **Rust `stable`** (MSRV **1.94**, edition 2024).
- **`protoc`** on `PATH` (`protobuf-compiler` on Linux, `brew install protobuf` on macOS,
  `choco install protoc` on Windows).
- **`pnpm` 11.22.0** (optional — only needed to build the web frontend).

### Build the CLI and server

```sh
git clone https://github.com/bytehound-labs/bhtune.git
cd bhtune
cargo build --workspace --release --locked
```

Produces `target/release/bhtune` and `target/release/bhtune-server`.

### Build the web frontend (optional)

`bhtune-server` embeds `frontend/dist/` at Rust compile time (`rust-embed`). Build the frontend
first and rebuild the server after frontend changes:

```sh
pnpm install --frozen-lockfile
pnpm --filter bhtune-frontend run build
cargo build -p bhtune-server --release --locked
```

## Where BHTune stores its data

Both `bhtune` and `bhtune-server` share one default data directory unless overridden via
`--db` / `BHTUNE_DB` / `bhtune.toml` ([Configuration reference](../reference/config.md)):

| Platform     | Default directory                                            |
| ------------ | ------------------------------------------------------------ |
| Linux, macOS | `$XDG_DATA_HOME/bhtune/` (fallback `~/.local/share/bhtune/`) |
| Windows      | `%APPDATA%\bhtune\`                                          |

Contains `bhtune.db` (plain SQLite) and `logs/` (rotating `tracing` logs). History is retained
forever unless you enable `retention_days` or run `bhtune history prune`
([CLI quickstart](cli-quickstart.md#look-at-what-it-calculated)).

## Run as a background service

Register `bhtune-server` with your OS service manager for always-on deployments:

| Platform         | Recommended path                                                                                                 | Control commands                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Windows (NSIS)   | [Windows NSIS installer](#windows-nsis-installer) (`LocalService`, auto-config)                                  | `Start-Service` / `Stop-Service BhtuneServer`                        |
| Windows (manual) | [Windows release archive](#windows-release-archive) with pinned `--config` (`LocalSystem`)                       | `bhtune-server.exe install \| start \| stop \| status \| uninstall`  |
| Linux (systemd)  | [Linux packages](#linux-packages) (`/usr/bin`) or [Portable archive](#portable-linux-archive) (`/usr/local/bin`) | `systemctl status \| restart \| disable --now bhtune-server`         |
| macOS (launchd)  | [macOS archive](#macos-archive-apple-silicon) (`LaunchDaemon`)                                                   | `launchctl print \| bootout system/com.bytehound-labs.bhtune-server` |

For source builds on Linux/macOS, install `target/release/bhtune-server` to `/usr/local/bin/`
and use [`packaging/systemd/manual/bhtune-server.service`](https://github.com/bytehound-labs/bhtune/blob/main/packaging/systemd/manual/bhtune-server.service)
or [`packaging/launchd/com.bytehound-labs.bhtune-server.plist`](https://github.com/bytehound-labs/bhtune/blob/main/packaging/launchd/com.bytehound-labs.bhtune-server.plist).

## Next steps

- [CLI quickstart](cli-quickstart.md) · [Web GUI quickstart](web-gui-quickstart.md)
- [Operator runbook](../guides/operator-runbook.md) · [Safety guide](../guides/safety.md) · [Release verification](../guides/release-verification.md)
