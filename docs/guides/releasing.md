---
sidebar_position: 6
---

# Release automation

BHTune uses a fail-closed, single-product release state machine. Side-effecting automation runs
only when repository variable `RELEASE_AUTOMATION_ENABLED` is `true` (default off). Do not
provision `RELEASE_PLZ_TOKEN` until an approved RC passes its canary.

```mermaid
flowchart TD
  Main[Product merge to main] --> RP[release-plz.yml — git-only release PR]
  RP --> Gate[Release integrity + CI + CLA + Sonar]
  Gate --> AM[auto-merge.yml — squash auto-merge]
  AM --> Tag[release-plz tags vX.Y.Z]
  Tag --> Rel[release.yml — rate guard + GitHub Release, packages, SBOM & Sigstore]
```

## Workflow ownership

| Responsibility                                | Owner                                                                 |
| --------------------------------------------- | --------------------------------------------------------------------- |
| Product version, tag, root `CHANGELOG.md`     | `bhtune` via `release-plz` (git-only; no crates.io or GitHub Release) |
| Release prep PR                               | `.github/workflows/release-plz.yml`                                   |
| Release PR integrity gate                     | `.github/workflows/release-integrity.yml`                             |
| Protected-branch squash auto-merge            | `.github/workflows/auto-merge.yml`                                    |
| GitHub Release & supply-chain assets          | `.github/workflows/release.yml` (sole owner)                          |
| Prerelease canary acceptance                  | `.github/workflows/release-canary.yml`                                |
| Windows NSIS installer build & lifecycle test | `.github/workflows/windows-installer.yml`                             |

`release.yml` enforces a fail-closed rate guard (fewer than 3 releases/hour and fewer than
12/24 h across stable + prereleases; API/network errors also block).

## Safe dry runs

```sh
python3 scripts/check_release_automation_test.py
python3 scripts/check_release_plz_config.py
python3 scripts/sync_docs_version.py --repository . --check   # stable release PRs only
```

Manual `workflow_dispatch` dry runs of `release-plz.yml` and `release.yml` never receive the
release PAT and never create PRs, tags, or releases.

## Windows installer workflow

Reusable and separate from `release.yml`. Verifies the pinned official 32-bit gateway in
`installer/windows/opcda-gateway-release.json` (tag, commit, hashes, Sigstore, GitHub
provenance, PE arch, protocol handshake) and embeds it — never downloaded at runtime.

```sh
gh workflow run windows-installer.yml -f mode=dry-run -f source_ref=<branch-or-commit> -f attest=false
```

Runs a disposable `S-1-5-18` SYSTEM lifecycle matrix (1 h budget; 2 min cap per installer run)
covering clean install, gateway opt-in/add-on, upgrades, two-service rollback, ProgramData-
preserving uninstall, conflict refusal, and unchanged firewall fingerprint. Updating the
bundled gateway is a reviewed PR touching `installer/windows/opcda-gateway-release.json` and
`installer/windows/third-party/opcda-bridge/NOTICE.txt`, followed by dry-run + read-only OPC
acceptance.

## Prerelease (RC) acceptance

Keep `RELEASE_AUTOMATION_ENABLED=false` and require explicit maintainer approval:

1. On a temporary branch from accepted `main`, bump workspace version + lockfile to
   `0.1.0-rc.1` (do not merge into `main` or snapshot docs).
2. Push the approved tag so `release.yml` creates the prerelease assets (RPM versions map `-`
   to `~`, e.g. `0.1.0~rc.1`; preserve literal tilde).
3. Run the canary and retain evidence:
   ```sh
   gh workflow run release-canary.yml -f tag=v0.1.0-rc.1
   ```
4. Keep the public RC tag/release as the reference; prereleases are ignored by the stable
   release-content guard.

## First stable release (`v0.1.0`)

Requires first-release baseline commit `2016c5c945d20a42140ec57b6e09f4a49ec98aef` as an ancestor
and real product content beyond release metadata. After RC acceptance and explicit approval:

1. Provision repo-scoped `RELEASE_PLZ_TOKEN` (contents + PR permissions only; never a registry token).
2. Set `RELEASE_AUTOMATION_ENABLED=true` and dispatch `release-plz.yml`.
3. Verify the single PR (`chore(release): prepare v0.1.0`, authored by `mikeboiko`, `release-plz-*`
   branch → `main`) includes root changelog and exact `0.1.0` docs snapshot (retains newest 3
   stable versions, excludes `docs/internal/**`).
4. Let `Release integrity`, CI, CLA, Sonar, and guarded auto-merge land the PR so `release-plz`
   tags `v0.1.0` and `release.yml` publishes the GitHub Release.

## Non-negotiable recovery rules

- **Duplicate release PRs:** Pause automation until one valid PR remains.
- **Tag exists, release failed:** Keep the tag, diagnose, and rerun the exact tag workflow —
  never create a second tag or manual replacement release.
- **Guard/API errors or failed canary:** Block; fix and cut a new approved RC if contents changed.
- **Secrets & approval:** Never print credentials; never enable automation or cut a release
  without explicit approval.

See [Release verification](release-verification.md), [Installation](../getting-started/installation.md),
and [Operator runbook](operator-runbook.md).
