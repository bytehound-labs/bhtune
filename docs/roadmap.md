---
sidebar_position: 6
---

# Roadmap

Planned capabilities under [AGPL-3.0-or-later](https://github.com/bytehound-labs/bhtune/blob/main/LICENSE).
Nothing below is tied to a release date — real-world usage on the
[issue tracker](https://github.com/bytehound-labs/bhtune/issues) sets priority.

| Area                                     | Status            | Notes                                                                                                       |
| ---------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Stable `v0.1.0` release & versioned docs | Operational gate  | Infrastructure built; awaits approved RC canary and activation ([Release automation](guides/releasing.md)). |
| OPC UA & Modbus drivers                  | Planned           | Additive `bhtune-driver` implementations behind the existing `Driver` trait; no core or schema changes.     |
| Step Test                                | Blocked on bridge | Needs a streaming `Subscribe` RPC in `opcda-bridge` (MRFT only polls).                                      |
| Remote & multi-user auth                 | Planned           | `argon2id` accounts, session cookies, API tokens, per-user write audit, optional TLS and OIDC/SSO.          |
| Multi-loop / batch tuning                | Planned           | Sequential unattended campaigns composing with the existing CLI contract.                                   |

## Planned details

- **First stable release (`v0.1.0`):** `bhtune` anchors the workspace version and `CHANGELOG.md`;
  `release-plz` prepares git-only release PRs; `.github/workflows/release.yml` solely owns
  GitHub Releases and supply-chain artifacts. Exact `X.Y.Z` releases snapshot the newest three
  stable doc versions (excluding `docs/internal/**`). Crates.io publication is out of scope.
- **Additional protocols:** `OpcUaDriver` and `ModbusDriver` plug into `bhtune-driver` without
  altering MRFT math or SQLite schema.
- **Step Test:** Manual single-MV-step alternative to MRFT; awaits value-change subscriptions
  in `opcda-bridge`.
- **Authentication & remote access:** Until auth lands, `bhtune-server` defaults to `127.0.0.1`
  with no login. Planned auth adds accounts, revocable tokens, off-loopback startup warnings,
  and user attribution on `tune_writes`.
- **Batch tuning:** Point the CLI at a list of loops to tune sequentially in unattended campaigns.

## Explicit non-goals

- **Continuous historization:** BHTune records samples only during active runs; it does not
  compete with plant historians (PI, Aspen, or DCS historians).
- **Cross-run chart overlays:** Deferred past v1 — requires new queries only, not schema changes.
- **In-process scheduler:** Scheduled tuning uses OS schedulers invoking the CLI
  ([ADR-0005](architecture/decisions/adr-0005-external-scheduling.md)).

## Contributing

New [DCS/PLC templates](/dcs-templates) are data-only TOML PRs and especially welcome. See
[`CONTRIBUTING.md`](https://github.com/bytehound-labs/bhtune/blob/main/CONTRIBUTING.md).
