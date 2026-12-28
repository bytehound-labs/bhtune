---
sidebar_position: 7
---

# OPC gateway compatibility

Before mutating a live loop (`bhtune tune`, `bhtune history revert`, or Web UI Write/Revert),
BHTune verifies protocol-version overlap with `opcda-bridge` using the gateway's own metadata
— no extra config required. Read-only discovery, browse, search, and tag reads never block on
incompatibility; they include the compatibility result in their response.

## Compatibility states

| State            | Live tune / write / revert                                                | Read-only inspection                                  |
| ---------------- | ------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Full**         | Proceeds                                                                  | All supported features active                         |
| **Partial**      | Proceeds with warning                                                     | Non-overlapping optional features degrade             |
| **Unknown**      | Proceeds with warning                                                     | Reports unverified protocol metadata                  |
| **Incompatible** | Refused before any mutation (CLI exit `1`, no running row or write audit) | Still returns available data + incompatibility report |

Upgrade `opcda-bridge` or BHTune when core protocol ranges do not overlap — never bypass the
refusal.

## Where snapshots appear

- `bhtune opc gateway-info` (table or `--output json` under `compatibility`)
- `bhtune history show <id>` and `GET /api/runs/{id}` (`gateway_compatibility`, frozen at run start)
- `GET /api/opc/capabilities`, browse, search, and read API responses
- Run detail page **Summary** badge (live OPC DA runs with a stored snapshot)

## Browse and search contract

- **Gateway-owned hierarchy:** Browse uses opaque sessions, node keys, bounded pages, and
  continuation tokens. Never infer tree hierarchy by splitting ItemID punctuation. Close CLI
  sessions with `bhtune opc close <session-id>` (the browser closes its session with the modal).
- **Optional indexed search:** Capability-gated; missing index never blocks lazy browsing,
  manual tag entry, or live reads, and never silently falls back to slow live search.
- **Auto-refresh defaults off:** New/recreated indexes start opted out; manual **Refresh
  Index** / retries never opt in. **Disable Auto-refresh** preserves cached search and active
  builds (use **Cancel Indexing** to stop an active build). Countdowns require an enabled
  usable index with a real next-refresh date. No `index.enabled`/`index.paused` override exists.
- **Error notices:** Closing Browse acknowledges only terminal index-error notices displayed
  for that exact gateway/server on the current New Tune page; raw gateway status and future
  failures stay intact. See [Starting a tune](web-ui/starting-a-tune.md#opc-da-connection-and-mapping)
  and [Frontend OPC navigation](../architecture/frontend.md#opc-navigation).
