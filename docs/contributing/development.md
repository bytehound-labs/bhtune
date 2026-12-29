---
sidebar_position: 1
---

# Contributing and development

Keep contributions focused, covered by tests and docs, and open-source only. Sign the
[CLA](https://github.com/bytehound-labs/bhtune/blob/main/CLA.md) before your first merge (the
PR bot posts the one-line comment to sign).

## Workflow and commits

- **Trunk-based:** Short-lived `<type>/<description>` branches from `main` (no `develop` or
  release branches). Open a focused PR, repair checks on the same branch, and squash-merge only
  after maintainer review and explicit merge approval.
- **Conventional Commits:** `<type>(<scope>): <description>`. Release-worthy types: `feat`,
  `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `revert`. Never add a Copilot
  `Co-authored-by` trailer.
- **Architecture boundaries:** `bhtune-runtime` owns shared config, bootstrap, logging,
  drivers, tune/safety/recovery, history, and exports. `bhtune` (CLI) and `bhtune-server`
  (HTTP/SPA) are peer adapters — keep `clap`, Axum, OpenAPI, and transitive gRPC types out of
  runtime APIs ([Crate graph](../architecture/crate-graph.md)).
- **Tooling:** Rust `stable` (MSRV **1.94**, edition **2024**), `protoc`, `pnpm 11.22.0`,
  pinned Ruff (`ruff check scripts`, `ruff format --check scripts`,
  `python3 -m unittest discover -s scripts -p '*_test.py'`), `lefthook install` (use
  `LEFTHOOK=0` if `.env` is absent so Bitwarden sync never clears the shared note).

## Local task runner (`just`)

Optional `just` recipes mirror CI (`pnpm install --frozen-lockfile` first):

| Recipe                                  | Purpose                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `just check`                            | Rust fmt, strict Clippy/rustdoc, tests, `deny`/`machete`, generated-doc drift, workspace build. |
| `just fmt` / `just fmt check`           | Format Rust / verify formatting.                                                                |
| `just lint` / `just test` / `just deny` | Individual locked lint, test, or dependency checks.                                             |
| `just cov`                              | Generate LCOV coverage (`lcov.info`).                                                           |
| `just gen`                              | Regenerate OpenAPI, CLI/config refs, man pages, shell completions, and TS API schema.           |
| `just fe`                               | License check, API client drift, Prettier, oxlint, Vitest, and frontend build.                  |
| `just e2e`                              | Build server + frontend, install Chromium, run Full and Demo Playwright suites serially.        |
| `just dev`                              | Temp DB/logs, API on `0.0.0.0:8787`, Vite on `http://localhost:5173`; cleans up on Ctrl+C.      |

## Lint policy

`[workspace.lints]` in root `Cargo.toml` governs all product/test-support targets (`fuzz/` and
`tests/opcda-yokogawa-fixture/` are separate workspaces):

- **Denied:** Production `unsafe`, `dbg!`, `todo!`, `unimplemented!`, default Clippy groups,
  and `unwrap`/`expect`/panic in production code (always return typed errors so loop restore
  cannot be skipped).
- **Suppressions:** Fix findings rather than suppressing. Justified exceptions use minimal
  `#[expect(lint, reason = "...")]`. Never weaken lints or use `NOSONAR` to hide actionable
  issues. Test-only `unsafe` requires scoped `#[expect(unsafe_code, reason = "...")]` plus an
  inline `// SAFETY:` comment; native COM stays in the unpublished fixture only.
- **Dependencies:** Open-source only (`cargo deny check`, `pnpm run check:licenses`,
  `cargo machete`, `pnpm run check:dead-code`). Never widen license allowlists reflexively.
  Update manifests and lockfiles together and re-verify MSRV on Cargo bumps.

## Testing

- **Rust unit/integration:** `cargo test --workspace --locked`. Keep `bhtune-core` clock/I/O-
  free. Split large unit suites into `foo/tests.rs` (or `foo/tests/<module>.rs`) via
  `#[cfg(test)] mod tests;`.
- **100% line coverage:** CI rejects any zero-hit canonical LCOV `DA` line in product source
  (`just cov`). Add focused tests for changed behavior and edge cases.
- **Frontend & Playwright E2E:** `pnpm --filter bhtune-frontend run test` (Vitest) and real
  Full/Demo Playwright suites (`PLAYWRIGHT_MODE=full|demo`, `openssl` needed for Demo HTTPS;
  shared OPC helpers live in `frontend/e2e/support/opcBrowser.ts`):
  ```sh
  pnpm --filter bhtune-frontend run build && cargo build -p bhtune-server --locked
  PLAYWRIGHT_MODE=full pnpm --filter bhtune-frontend exec playwright test --project=full
  PLAYWRIGHT_MODE=demo pnpm --filter bhtune-frontend exec playwright test --project=demo
  ```

### Windows native OPC DA smoke

Disposable, plant-free Windows host only. Exercises real `bhtune` CLI + pinned verified x86
`opcda-bridge-gateway` + unpublished synthetic `ByteHound.BHTuneOpcDaSmoke.1` COM fixture
(read-only preflight without DB creation, paged browse/close, manual index, Yokogawa
temperature/PID tune with Moderate write-back and restore). Never runs against plant equipment,
port `7600`, or existing COM classes.

- Preserves real OPCEnum (adds fixture catalog only when absent from both hives). Default User
  scope requires non-elevated UAC; Machine scope is explicit on a disposable host (never
  auto-elevates). Firewall rules independently require administrator permission.
- Local reproduction (PowerShell ≥ 7.4, Rustup, MSVC x86 tools, `protoc`, `gh`, Cosign,
  `cargo-deny`):
  ```powershell
  rustup toolchain install stable-x86_64-pc-windows-msvc --profile minimal --component rustfmt --component clippy --target i686-pc-windows-msvc
  cargo +stable-x86_64-pc-windows-msvc fmt --manifest-path tests/opcda-yokogawa-fixture/Cargo.toml --all --check
  cargo +stable-x86_64-pc-windows-msvc clippy --manifest-path tests/opcda-yokogawa-fixture/Cargo.toml --target i686-pc-windows-msvc --target-dir target/opcda-yokogawa-fixture --all-targets --all-features --locked -- -D warnings
  cargo +stable-x86_64-pc-windows-msvc test --manifest-path tests/opcda-yokogawa-fixture/Cargo.toml --target i686-pc-windows-msvc --target-dir target/opcda-yokogawa-fixture --locked -- --test-threads=1
  cargo deny --manifest-path tests/opcda-yokogawa-fixture/Cargo.toml --target i686-pc-windows-msvc --locked --config deny.toml check
  pwsh -NoProfile -File scripts/test-opcda-yokogawa.ps1 -RegistrationScope Machine -ArtifactsDirectory target/opcda-yokogawa-smoke
  ```
- Plant-free mocked script checks (no gateway/COM):
  `scripts/test-opcda-yokogawa-cleanup.Tests.ps1` and
  `scripts/test-opcda-yokogawa-process.Tests.ps1`.

## CI gates

Run the smallest affected check first, then all applicable gates:

| Area         | Commands                                                                                                                                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rust         | `cargo fmt --all --check`; `RUSTDOCFLAGS='-D warnings' cargo doc --workspace --no-deps`; `cargo clippy --workspace --all-targets --all-features --locked -- -D warnings`; `cargo test --workspace --locked`; `cargo deny check`; `cargo machete`; `cargo build --workspace --locked` |
| Coverage     | `cargo llvm-cov --workspace --locked --lcov --output-path lcov.info`                                                                                                                                                                                                                 |
| Codegen      | `just gen` (`gen_openapi`, `gen_docs`, `generate:api`) — commit source-driven diffs; never hand-edit outputs                                                                                                                                                                         |
| Frontend     | `pnpm --filter bhtune-frontend run format:check`, `lint`, `test`, `build`                                                                                                                                                                                                            |
| Docs site    | `pnpm --filter bhtune-website run format:check`, `lint`, `typecheck`, `test`, `build` (broken links/anchors fail)                                                                                                                                                                    |
| Workspace JS | `pnpm run check:licenses`; `pnpm run check:dead-code`                                                                                                                                                                                                                                |
| Packaging    | `cargo package --workspace --locked --no-verify`; `python3 scripts/aurpkg_test.py`; `shellcheck scripts/aurpkg`; `shfmt -d scripts/aurpkg`                                                                                                                                           |

- **Required statuses (preserve exact names):** `Required validation status`, `Required coverage status`,
  `Required E2E status`, `Required Sonar quality status`.
- **SonarQube (`bytehound-labs_bhtune`):** Zero `OPEN`/`CONFIRMED` issues on PR and `main`.
  `SONAR_TOKEN` lives in ignored `.env` (`rbw unlock && rbw sync && ds sync`); never print or
  commit it.
- **Security gates:** CodeQL, Semgrep, Gitleaks, `actionlint`, and `zizmor`. Keep
  least-privilege permissions and SHA-pinned Actions; never use `pull_request_target` for fork
  secrets.

## Documentation and Web UI screenshots

- Update `README.md`, relevant `docs/`, generated references (`just gen`), and `AGENTS.md` (if
  invariants change) alongside behavior changes. Never hand-edit `docs/reference/cli.md`,
  `docs/reference/config.md`, `openapi.json`, `frontend/src/api/schema.d.ts`, `man/`, or
  `completions/`.
- **Web UI screenshots:** PNGs are never committed; `docs/reference/web-ui-screenshots.json` is
  the workflow-owned lock mapping `documentationId`/`data-doc-section` markers to deterministic
  Playwright captures (`1440x1100` viewport; `content-fit` for short pages):
  ```sh
  pnpm docs:screenshots          # capture + update lock + gallery
  pnpm docs:screenshots:check    # CI-style no-write verification
  pnpm docs:screenshots:validate # verify section coverage & doc markers
  pnpm docs:screenshots:gallery  # generate frontend/test-results/docs-screenshots/index.html
  ```
  The README demo GIF `bhtune-tune-demo.gif` is likewise generated-only and never committed, but
  it is unlocked: it has no manifest entry or content hash, so validation is structural only (GIF
  header, 800px width, positive height, at most 5 MB). Encoding lives in
  `scripts/web-ui-screenshots.mjs` (`encodeTuneDemoGif`) and requires `ffmpeg` locally. If the demo
  story changes and browsers cache the old image, manually bump a `?v=` query on the README GIF
  URL; the lock rewrite does not hash it.
- **Contributing a DCS/PLC template:** Add a new uniquely named `[[template]]` to
  `crates/bhtune-core/templates/builtin.toml` ([DCS/PLC templates](../dcs-templates.md#contributing-a-template)).
- **Releases:** `release-plz` is git-only; `.github/workflows/release.yml` solely owns GitHub
  Releases ([Release automation](../guides/releasing.md)).

## Pull requests and license

One logical change per PR using the repository template, exact validation results, clean scoped
staging, passing CI/CLA/Sonar, and explicit maintainer approval before squash merge.
Contributions are licensed under [AGPL-3.0-or-later](https://github.com/bytehound-labs/bhtune/blob/main/LICENSE)
subject to the [CLA](https://github.com/bytehound-labs/bhtune/blob/main/CLA.md).
