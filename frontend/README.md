# BHTune web GUI frontend

React, TypeScript, Vite, Tailwind CSS, TanStack Query, and `uPlot` SPA embedded into
`bhtune-server`. Uses one `openapi-fetch` client typed by generated `src/api/schema.d.ts`
(never hand-edit). Keep `typescript` aligned with `website/package.json` on the latest major
supported by `openapi-typescript`.

- **Architecture & state model:** [Browser frontend](../docs/architecture/frontend.md)
- **User workflows & screenshots:** [Web UI visual reference](../docs/guides/web-ui/overview.md)
- **Testing & CI gates:** [Contributing guide](../docs/contributing/development.md)

## Development

```sh
pnpm install --frozen-lockfile   # repo root
just dev                         # temp DB + bhtune-server (:8787) + Vite (:5173)
```

Or run `pnpm --filter bhtune-frontend dev` alongside `cargo run -p bhtune-server` (proxies
`/api/*` to `127.0.0.1:8787`; unauthenticated — trusted network only). Build `dist/` before
compiling a release `bhtune-server`.

## Scripts

| Command                 | Purpose                                                  |
| ----------------------- | -------------------------------------------------------- |
| `pnpm dev`              | Vite dev server with HMR (`http://localhost:5173`).      |
| `pnpm build`            | Type-check (`tsc -b`, app + E2E) and build `dist/`.      |
| `pnpm test`             | Run Vitest unit/component tests.                         |
| `pnpm lint`             | Run `oxlint` (warnings fail).                            |
| `pnpm run format:check` | Check Prettier formatting.                               |
| `pnpm run generate:api` | Regenerate `src/api/schema.d.ts` from `../openapi.json`. |
| `pnpm preview`          | Serve the production `dist/` bundle locally.             |

## Documentation screenshots

Run from the repository root (`docs/reference/web-ui-screenshots.json` is the workflow-owned
lock; never commit PNGs):

```sh
pnpm docs:screenshots          # capture Full/Demo PNGs + update lock + gallery
pnpm docs:screenshots:check    # CI-style no-write drift check
pnpm docs:screenshots:validate # verify frontend section coverage & doc markers
pnpm docs:screenshots:gallery  # generate frontend/test-results/docs-screenshots/index.html
```
