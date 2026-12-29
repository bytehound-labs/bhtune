---
sidebar_position: 5
---

# Public simulator demo

Demo mode is a server-enforced, simulator-only web experience running the same MRFT engine as
Full mode with zero OPC DA or plant access.

## Capabilities

- **Included:** Built-in read-only templates, bounded simulator tuning (one active run per
  visitor), live SSE PV/MV streaming, and visitor-private history (detail, duplicate, export,
  cancel, delete). Every run uses the display label **Simulator demo** (`Sim.PV` / `Sim.MV`).
- **Excluded (routes unmounted, extra fields rejected):** OPC discovery/browse/read, preflight,
  config/template mutation, notes, server drafts, PID write-back, OpenAPI, and Scalar.
- Process type auto-selects FOPDT, SOPDT, or integrating physics ([Simulator model](simulator-model.md));
  noise protection is a switch holdoff, not a PV filter.

## Visual workflow

{/* web-ui-screenshot: demo-tune */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-tune.png?v=801c3bd01fdd">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-tune.png?v=801c3bd01fdd" alt="BHTune Demo simulator tune form with the fixed policy notice and bounded fields" />
  </a>
  <figcaption>Demo form with bounded simulator controls and persistent policy notice.</figcaption>
</figure>

{/* web-ui-screenshot: demo-history */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-history.png?v=0cbc7f423427">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-history.png?v=0cbc7f423427" alt="BHTune Demo visitor history list showing simulator runs for the current session" />
  </a>
  <figcaption>Visitor-scoped history tied to the anonymous browser session.</figcaption>
</figure>

{/* web-ui-screenshot: demo-run-live */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-live.png?v=a58b1708fd7e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-live.png?v=a58b1708fd7e" alt="BHTune Demo live simulator run with a streaming PV and MV trend" />
  </a>
  <figcaption>Live streaming PV/MV trend and cancel workflow.</figcaption>
</figure>

{/* web-ui-screenshot: demo-run-complete */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-complete.png?v=9753c417d28e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-complete.png?v=9753c417d28e" alt="BHTune Demo completed simulator run detail with calculated results and diagnostics" />
  </a>
  <figcaption>Completed simulator run with calculated PID results and exports.</figcaption>
</figure>

## Privacy and session isolation

- Uses a host-only `__Host-bhtune_demo_session` cookie (`Secure`, `HttpOnly`, `SameSite=Strict`,
  24 h expiry). Only its SHA-256 hash is stored; rows are created on the first accepted run.
- Isolation token, not a user account (no auth or recovery). Sharing a browser profile shares
  history; other sessions receive `404` for unknown or foreign run IDs. Local drafts also
  expire after 24 hours.

## Resource limits

Fixed application constants — `[demo]` config may declare matching values for drift detection
but cannot widen them (network DDoS/TLS controls remain required upstream):

| Control                                            |               Limit |
| -------------------------------------------------- | ------------------: |
| Active runs per visitor / global                   |           `1` / `8` |
| Accepted starts per token & client IP              |      `6` per 10 min |
| Accepted runs / retained terminal runs per visitor |         `10` / `10` |
| Total retained Demo-owned run rows                 |             `5,000` |
| Simulator poll interval / run timeout              |   `200 ms` / `30 s` |
| JSON request body                                  |            `32 KiB` |
| SSE connections (visitor / global) / lifetime      | `2` / `32` / `45 s` |
| Ordinary concurrent requests / timeout             |       `64` / `10 s` |

### Simulator contract

| Input                             |                   Default | Accepted range                                            |
| --------------------------------- | ------------------------: | --------------------------------------------------------- |
| Relay amplitude                   |                     `10%` | `1–20%`                                                   |
| Cycles skip / count               |                 `1` / `2` | `0–2` / `1–3`                                             |
| Noise protection                  |                     `0 s` | `0–3 s`                                                   |
| Gain / time constants / dead time | `1.0` / `0.5 s` / `1.0 s` | `0.1–5.0` / `τ, τ₂: 0.05–5 s` / `0–2 s`                   |
| PV/MV range & initial PV/MV       |       `0–100` (`50`/`50`) | `-1000–1000`, ordered span `1–1000`, initial inside range |
| Measurement noise / random seed   |                 `0` / `0` | `0–5%` of PV span / `0–2,147,483,647`                     |

## Self-hosting requirements

- **Single replica & separate DB:** Admission/SSE quotas use in-memory state; never share a DB
  across replicas or with Full mode.
- **Exact HTTPS origin & proxy IP:** Require exact `BHTUNE_ORIGIN` (HTTPS for non-loopback).
  Client IP is trusted only from the configured proxy peer via `X-BHTune-Client-IP` (the proxy
  must strip and overwrite inbound copies; IPv6 quotas group by `/64`).
- **Immutable image deploys:** Deploy by `sha256` digest with one rollback image + DB backup.
  On `main` pushes, [`.github/workflows/docker-publish.yml`](https://github.com/bytehound-labs/bhtune/blob/main/.github/workflows/docker-publish.yml)
  publishes `ghcr.io/bytehound-labs/bhtune:sha-<commit>` + `edge` with build provenance;
  [`.woodpecker.yml`](https://github.com/bytehound-labs/bhtune/blob/main/.woodpecker.yml)
  verifies that attestation before deploying the immutable digest. Public ingress (DNS/Caddy/tunnel)
  remains a separate operator step.

## Security boundary

Demo enforces its boundary at the router and validator layer (private responses send `no-store`,
`noindex`, CSP, and framing/referrer/permissions headers; the frontend fails closed if
capabilities are missing). Treat the session cookie as bearer state and never place secrets,
production data, or OPC connectivity in a Demo instance.
