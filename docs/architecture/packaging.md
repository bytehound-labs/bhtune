---
sidebar_position: 8
---

# Packaging and distribution

All channels bundle `bhtune` and `bhtune-server` together (no separate desktop app). Stable
assets activate with the first stable release (`v0.1.0`); pre-release `edge` Docker images and
validation RCs exist for evaluation.

| Channel                    | Status                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| Windows NSIS installer     | Primary distribution (optional verified 32-bit gateway); attaches on stable release.           |
| Platform archives          | Linux `x86_64-gnu`, macOS `arm64`, Windows `x86_64-msvc` (binaries + `LICENSE` + `README.md`). |
| Docker / GHCR              | `edge` live on `main`; version tags + `latest` on stable release.                              |
| Debian `.deb` / RPM `.rpm` | Prepared in `crates/bhtune-cli/Cargo.toml`; available on stable release.                       |
| Arch `bhtune-bin` (AUR)    | Generator & dry-run CI ready; first publication is a manual post-release step.                 |
| Homebrew / launchd         | Formula template + LaunchDaemon ready; needs a tap and verified release checksums.             |

## Build & packaging invariants

- **Build inputs:** Compile `frontend/dist/` before release Rust builds; build hosts need
  `protoc` and a C compiler for bundled SQLite. Target hosts need no Node, Rust, or SQLite lib.
- **Linux packages:** Ship paired binaries, man pages, shell completions, and the package-
  managed `/usr/bin/bhtune-server` systemd unit (distinct from the manual `/usr/local/bin`
  archive unit). `cargo-deb` uses `depends = "$auto"` (`dpkg-shlibdeps`); `cargo-generate-rpm`
  requires pre-creating `-o`. Packages never auto-enable services and preserve `/etc/bhtune` and
  `/var/lib/bhtune` across upgrades/removal.
- **Arch AUR (`bhtune-bin`):** Binary package from exact stable archive + checksums; `.SRCINFO`
  comes from non-root `makepkg --printsrcinfo` (never hand-edited).
- **Container:** Non-root slim Debian runtime with pinned base digests, `0.0.0.0:8787` internal
  bind, persistent `/var/lib/bhtune` volume, and loopback `bhtune-server healthcheck`.
- **Windows NSIS:** Embeds one pinned, verified official 32-bit gateway (never downloaded at
  runtime) with two-service transactional rollback ([Windows NSIS contract](../getting-started/installation.md#windows-nsis-installer)).
- **Release ownership:** `release-plz` is git-only; `.github/workflows/release.yml` solely owns
  GitHub Releases, checksums, CycloneDX SBOM, Sigstore bundles, and provenance.

See [Installation](../getting-started/installation.md), [Release automation](../guides/releasing.md),
and [Release verification](../guides/release-verification.md).
