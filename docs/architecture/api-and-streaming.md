---
sidebar_position: 6
---

# HTTP API and live streaming

`bhtune-server` exposes one OpenAPI 3.1 contract checked in as `openapi.json` (CI drift-gated
together with the frontend's generated TypeScript schema). Full mode serves
`GET /api/openapi.json` and interactive Scalar UI at `GET /api/docs`; Demo omits both
([Demo security boundary](../guides/public-simulator-demo.md#security-boundary)).

## Adapter and runtime boundary

- `StartRunRequest` and CLI `TuneArgs` both convert to `ValidatedTuneRequest` in
  `bhtune-runtime`; `POST /api/runs` returns `201` after preparation and runs asynchronously.
  Cancel signals the task and awaits a terminal outcome (closing a tab never cancels).
- `POST /api/runs/preflight` (Full only) uses a read-only template pool and `ReadOnlyDriver` —
  no history, background task, writes, or index refresh.
- Post-run PID write/revert share the runtime's verified audit path and durable live-operation
  guard ([Safety model](safety-model.md#durable-ownership-and-recovery)). A processed write can
  return HTTP `200` with `writes[].success = false` — inspect the audit payload, not just HTTP
  status.

## Live run stream (SSE)

`GET /api/runs/{id}/stream` streams persisted initial readings, ordered samples, and a final
`done` event directly from SQLite — no separate in-memory history or broadcast store. On
`done`, the browser closes `EventSource` and refreshes the run-detail query. Reconnects replay
persisted records cleanly.

## Browser assets and fallback rules

Release builds embed `frontend/dist/` (`rust-embed`); debug builds serve from disk. `build.rs`
ensures the directory exists before embedding, but `frontend/dist/` must still be built before
release compilation.

| Request                                | Response                              |
| -------------------------------------- | ------------------------------------- |
| `index.html` or client-side route      | SPA shell (`Cache-Control: no-cache`) |
| Hashed static asset                    | MIME type + immutable caching         |
| Missing path with dotted final segment | `404` (never HTML)                    |
| Unknown `/api/*` route                 | JSON `404`                            |
| UI request with unbuilt frontend       | Actionable `503` (API stays up)       |

See [Browser frontend](frontend.md), [Rust API reference](../reference/api.md), and
[Explore the API](../getting-started/web-gui-quickstart.md#explore-the-api-directly).
