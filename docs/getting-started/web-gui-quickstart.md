---
sidebar_position: 3
---

# Web GUI quickstart

`bhtune-server` bundles the REST/SSE API and React SPA into one executable — no Node runtime
or external web server needed in release builds.

## Build and run

```sh
pnpm install --frozen-lockfile
pnpm --filter bhtune-frontend run build
cargo run --release --locked --bin bhtune-server
```

Build `frontend/dist/` before compiling the release server (and rebuild after frontend edits);
without built assets, the API works while UI routes return `503`. Open `http://127.0.0.1:8787`.

- Configure bind/paths via `--config /path/to/bhtune.toml` or environment variables
  (`bhtune-server --help` lists `healthcheck` and Windows SCM commands).
- Full mode has **no v1 authentication** and defaults to loopback. Same-host `Origin`/`Host`
  checks (or pinned `BHTUNE_ORIGIN` / `origin`) provide CSRF protection only — read
  [Network exposure](../guides/safety.md#network-exposure) before binding off-loopback.
- The header health indicator checks HTTP liveness only, not OPC gateway or controller health.

## Run a simulator tune

1. Open **New Tune** (`/runs/new`) and choose **Simulator**.
2. Pick a template (sets PID units/precision), process/controller type, and relay settings.
3. Click **Start tune** to watch the live PV/Commanded MV trend over SSE.
4. Review the calculated results and restore status once completed.
5. Open **History** (`/runs`) to inspect past runs (including CLI runs sharing the same DB) or
   export samples as CSV/JSON.

Use **Cancel run** to abort and restore; closing the tab does not cancel a run. See
[Web UI overview](../guides/web-ui/overview.md) for screen-by-screen guides.

## Restricted Demo mode

Demo is a separate server-enforced, simulator-only boundary (not Full mode with hidden buttons):
built-in read-only templates, anonymous cookie-scoped visitor history, fixed quotas/bounds, and
no OPC, preflight, config/template edits, notes, drafts, or PID writes. See
[Public simulator demo](../guides/public-simulator-demo.md).

## Frontend development mode

For hot reload against an isolated temporary DB and log directory:

```sh
pnpm install --frozen-lockfile
just dev
```

Starts the API on `:8787` and Vite on `http://localhost:5173` (proxying `/api/*`), cleaning up
temporary state on Ctrl+C. Both listeners are unauthenticated; keep on a trusted network.
Restart after Rust/API changes.

## Explore the API directly

Full mode serves interactive Scalar docs at `/api/docs` and OpenAPI 3.1 at `/api/openapi.json`
(omitted in Demo). Health probe works in both modes:

```sh
curl --fail http://127.0.0.1:8787/api/health
bhtune-server healthcheck
```

## Next steps

- [CLI quickstart](cli-quickstart.md) · [Web UI visual reference](../guides/web-ui/overview.md)
- [Safety guide](../guides/safety.md) · [Configuration reference](../reference/config.md)
