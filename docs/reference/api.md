# Rust API reference

Generated [rustdoc](https://doc.rust-lang.org/rustdoc/) for every crate in the workspace,
published at [`/api/`](pathname:///api/) and rebuilt on every `main` merge touching `crates/**`.

:::info[Rust API vs. HTTP API]

This page indexes **internal Rust crate documentation** for contributors. The **HTTP REST API**
is documented as OpenAPI 3.1 and served interactively via Scalar at `/api/docs` on a running
Full-mode `bhtune-server` ([Explore the API directly](../getting-started/web-gui-quickstart.md#explore-the-api-directly)).

:::

No BHTune crate is published to crates.io (`release-plz` is git-only, and package metadata
does not imply a stable public Rust API; see [Release automation](../guides/releasing.md)).

| Crate | Kind | Responsibility |
| --- | --- | --- |
| [`bhtune_core`](pathname:///api/bhtune_core/index.html) | library | Pure MRFT state machine, PID math, and embedded templates — no I/O, async, or clock reads. |
| [`bhtune_driver`](pathname:///api/bhtune_driver/index.html) | library | `Driver` trait plus OPC DA (`opcda-bridge`), FOPDT/SOPDT/integrating simulator, and replay drivers. |
| [`bhtune_db`](pathname:///api/bhtune_db/index.html) | library | Plain SQLite schema (`sqlx`, WAL mode), migrations, repositories, backup/restore, and retention. |
| [`bhtune_runtime`](pathname:///api/bhtune_runtime/index.html) | library | Shared configuration, bootstrap, logging, drivers, tune/safety/recovery orchestration, history, and exports. |
| [`bhtune_cli`](pathname:///api/bhtune_cli/index.html) | library | Terminal adapter: CLI argument parsing, output formatting, and generated CLI/config references. |
| [`bhtune`](pathname:///api/bhtune/index.html) | binary | `bhtune` executable entry point (thin wrapper over `bhtune_cli`). |
| [`bhtune_server`](pathname:///api/bhtune_server/index.html) | binary + library | Axum HTTP/SSE/OpenAPI adapter serving the REST API and embedded React SPA; peer of the CLI. |

See [Crate graph](../architecture/crate-graph.md) and the
[`AGENTS.md` crate map](https://github.com/bytehound-labs/bhtune/blob/main/AGENTS.md#crate-map)
for dependency boundaries.

