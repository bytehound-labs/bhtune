---
sidebar_position: 7
---

# Browser frontend

React + TypeScript SPA in `frontend/` communicating exclusively with `bhtune-server`.

## API client & UI primitives

- Single `openapi-fetch` client (`frontend/src/api/client.ts`) typed by generated `schema.d.ts`,
  managed with TanStack Query (no swappable transport abstraction).
- Shared form, error, loading, and `Modal`/`ConfirmModal` primitives (never browser `alert`/
  `confirm`/`prompt`); server validation remains authoritative.

## Form state and mapping

- **Prefill precedence (Full):** Duplicate run > SQLite server draft > newest run > defaults.
  Drafts persist all editable fields except **Notes** (always blank on reload). Demo uses a
  separate expiring browser draft.
- **Mapping resets:** Changing base Tag name or template resets Custom tags to Template sources
  while keeping Fixed direction/range values ([Starting a tune](../guides/web-ui/starting-a-tune.md)).

## Live trends and PID review

- `EventSource` streams samples during active runs; completion closes SSE and refreshes history.
- One `uPlot` instance renders **PV** and **Commanded MV** (updating in place; short runs
  reserve 12 poll intervals; initial/restored-MV points are presentation-only). Measured MV and
  sampling/latency diagnostics stay in CLI/API/logs, not a browser badge.
- Results display backend-rounded strings from the run's snapshotted precision; Write and
  Revert share one confirmation modal naming loop, destination tags, and exact values.

## OPC navigation

- Uses opaque gateway sessions, node keys, page tokens, and breadcrumbs; branch arrows expand/
  collapse independently from label selection and preserve roving keyboard focus.
- Saved-tag restoration covers the mounted tree with a shared loading overlay until the exact
  row is visible; errors, missing tags, cancellation, and fallback selection always clear it.
- Closing Browse acknowledges only displayed terminal index-error notices for that exact
  gateway/server (page-local, never persisted; new attempts/builds re-arm; raw status preserved).
  See [Browse contract](../guides/opc-gateway-compatibility.md#browse-and-search-contract).

## Serving & testing

Release embeds `frontend/dist/` in `bhtune-server`; Vite dev proxy (`just dev`) is dev-only;
`website/` (Docusaurus) is a separate static docs build. Playwright validates real Full/Demo
browser flows ([Testing](https://github.com/bytehound-labs/bhtune/blob/main/CONTRIBUTING.md#testing)).
