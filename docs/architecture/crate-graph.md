---
sidebar_position: 2
---

# Crate and workspace graph

Cargo separates pure domain logic, tag I/O, persistence, runtime services, and peer adapters;
`frontend/` and `website/` are pnpm workspace packages.

```mermaid
flowchart TD
  CLI[bhtune / bhtune_cli] --> RT[bhtune-runtime]
  SRV[bhtune-server] --> RT
  FE[frontend SPA] -. HTTP / OpenAPI .-> SRV
  RT --> CORE[bhtune-core]
  RT --> DRV[bhtune-driver]
  RT --> DB[bhtune-db]
  DB --> CORE
  DRV --> BRIDGE[opcda-bridge<br/>crates.io]
```

## Workspace members

| Member                   | Kind                 | Responsibility                                                                                   |
| ------------------------ | -------------------- | ------------------------------------------------------------------------------------------------ |
| `bhtune-core`            | Rust lib             | Pure MRFT state machine, PID math, embedded templates; no I/O, async, or clock reads.            |
| `bhtune-driver`          | Rust lib             | `Driver` trait + OPC DA, simulator, and replay drivers; sole production `opcda-bridge` consumer. |
| `bhtune-db`              | Rust lib             | SQLite schema, migrations, repositories, backup/restore, retention.                              |
| `bhtune-runtime`         | Rust lib             | Shared config, bootstrap, logging, drivers, tune/safety/recovery, history, and exports.          |
| `bhtune` (`bhtune_cli`)  | Rust bin + lib       | Terminal/Clap adapter and generated CLI/config reference examples.                               |
| `bhtune-server`          | Rust bin + lib       | Axum HTTP/SSE/OpenAPI adapter and embedded SPA handler; peer of the CLI.                         |
| `bhtune-test-support`    | Unpublished test lib | Shared mock gRPC bridge; never packaged or released.                                             |
| `frontend/` / `website/` | pnpm packages        | React/TypeScript SPA (`openapi-fetch`) and Docusaurus site reading `docs/`.                      |

`fuzz/` and `tests/opcda-yokogawa-fixture/` are separate test-only Cargo workspaces.

## Dependency boundaries

- **Adapter isolation:** `clap`, Axum, and OpenAPI types stay in adapters; `bhtune-runtime`
  never exposes transitive gRPC transport crates, and neither adapter depends on the other.
- **Minimal core:** `bhtune-core` parses embedded TOML and derives optional `utoipa`/`schemars`
  schemas without runtime I/O or clocks ([Engine and time](engine-and-time.md)).
- **Published bridge:** Only `bhtune-driver` depends on `opcda-bridge` (crates.io release,
  never git/path overrides in packaged builds).

## Driver seam

- `Driver` exchanges raw tag strings and returns controller-rejected writes as
  `Ok(WriteOutcome)`, keeping connect/operation/unsupported errors distinct.
- `OpcDaDriver` uses `tokio::sync::Mutex` across awaits; the simulator uses `std::sync::Mutex`
  without awaits — intentionally not unified.
- Gateway metadata and server discovery are pre-connection free functions; browse sessions and
  ItemIDs stay gateway-owned ([Browse contract](../guides/opc-gateway-compatibility.md#browse-and-search-contract)).

See [Runtime topology](topology.md) and [Rust API reference](../reference/api.md).
