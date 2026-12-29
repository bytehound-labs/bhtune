# Contributing to BHTune

See the [Contributing & development guide](docs/contributing/development.md) on the
[documentation site](https://bytehound-labs.github.io/bhtune/contributing/development) for the
complete workflow, tooling, testing, packaging, and release reference.

## Quick start

- **CLA:** Read and sign [CLA.md](CLA.md) before your first merge (the PR bot supplies the
  one-line sign comment).
- **Trunk-based PRs:** Branch `<type>/<description>` from `main`, use
  [Conventional Commits](https://www.conventionalcommits.org/) (no Copilot `Co-authored-by`
  trailer), pass all checks + CLA + Sonar, and wait for explicit maintainer approval before
  squash-merging.
- **Prerequisites:** Rust `stable` (MSRV **1.94**, edition **2024**), `protoc`, `pnpm 11.22.0`,
  optional `just` and `lefthook install` (use `LEFTHOOK=0` when `.env` is absent so Bitwarden
  sync is not triggered).
- **Security:** Report vulnerabilities privately via [SECURITY.md](SECURITY.md)
  ([full policy](docs/contributing/security.md)).

## Lint policy

`[workspace.lints]` in `Cargo.toml` denies production `unsafe`, `dbg!`, `todo!`,
`unimplemented!`, and `unwrap`/`expect`/panic. Fix findings or use minimal
`#[expect(lint, reason = "...")]`; never weaken lints or add `NOSONAR`. All dependencies must
be open-source (`cargo deny check`, `pnpm run check:licenses`, `cargo machete`,
`pnpm run check:dead-code`). Full details:
[Lint policy](docs/contributing/development.md#lint-policy).

## Testing

Run `cargo test --workspace --locked`, `pnpm --filter bhtune-frontend run test`, and Full/Demo
Playwright suites (`just e2e`). Product source must maintain 100% canonical LCOV `DA` line
coverage (`just cov`). Full commands: [Testing](docs/contributing/development.md#testing).

### Windows native OPC DA smoke

Disposable plant-free Windows host only (synthetic `ByteHound.BHTuneOpcDaSmoke.1` COM fixture

- pinned official x86 gateway; never touches plant equipment or port `7600`). Exact MSVC x86
  toolchain commands and mocked script tests:
  [Windows native OPC DA smoke](docs/contributing/development.md#windows-native-opc-da-smoke).

## CI

Run the smallest affected check first, then all applicable gates (`just check`, `just cov`,
`just fe`, `just e2e`, `pnpm --filter bhtune-website run format:check && run lint && run typecheck && run test && run build`,
`pnpm run check:licenses`, `pnpm run check:dead-code`). Regenerate codegen outputs with
`just gen` — never hand-edit generated files. Full matrix & Sonar rules:
[CI gates](docs/contributing/development.md#ci-gates).

## Web UI screenshots

PNGs are never committed; `docs/reference/web-ui-screenshots.json` is the workflow-owned text
lock validated against `documentationId`/`data-doc-section` markers (`pnpm docs:screenshots`,
`docs:screenshots:check`, `docs:screenshots:validate`, `docs:screenshots:gallery`).
`bhtune-tune-demo.gif` is likewise generated-only and never committed, but it is unlocked: it has
no manifest entry or content hash, is checked structurally only (GIF header, 800px width,
positive height, at most 5 MB), and local encoding requires `ffmpeg`. Full policy:
[Documentation and Web UI screenshots](docs/contributing/development.md#documentation-and-web-ui-screenshots).

## License

Contributions are licensed under [AGPL-3.0-or-later](LICENSE), subject to the [CLA](CLA.md).
