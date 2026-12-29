---
sidebar_position: 2
---

# Security policy

BHTune can switch live industrial loops to Manual, command MV relay steps, and write PID
constants via an OPC DA gateway. Because security defects can have physical plant impact,
report vulnerabilities privately.

## Supported versions

Pre-release software — security fixes land only on latest `main` (no backports to release
candidates or older artifacts):

| Version                                                           | Supported |
| ----------------------------------------------------------------- | --------- |
| Latest `main`                                                     | Yes       |
| Release candidates (`v0.1.0-rc.*`), older commits/binaries/images | No        |

## Reporting a vulnerability

:::warning[Do not use public issues]

Never report vulnerabilities in public GitHub issues, discussions, or pull requests.

:::

- **Preferred:** [GitHub private vulnerability reporting](https://github.com/bytehound-labs/bhtune/security/advisories/new) (**Security → Report a vulnerability**).
- **Fallback email:** [info@bytehound.ca](mailto:info@bytehound.ca).
- **Include:** Commit/version (`bhtune --version` or `/api/health`), server mode and deployment
  shape (bind address, proxy, configured origin), affected component, reproduction/PoC, and
  expected impact.
- **Rules:** Best-effort handling with no guaranteed SLA; keep details confidential until fixed
  on `main`. Test only against installations you own or are authorized to test (prefer the
  simulator) — never test against unauthorized plant equipment, OPC DA servers, or gateways.

## Threat model

### Full mode (default)

- **No v1 authentication:** Anyone able to reach the HTTP port can tune loops, write/revert PID
  constants, browse/read OPC tags, manage search indexes, and edit templates/config/history.
- **Loopback default:** Binds `127.0.0.1:8787` (Docker binds `0.0.0.0:8787` internally, making
  port publication the opt-in). Never expose Full mode to untrusted networks or the Internet.
- **CSRF protection (not auth):** Mutating methods reject cross-site Fetch Metadata and require
  `Origin` to match `BHTUNE_ORIGIN` / `origin` (when pinned) or request `Host`/port. Requests
  without `Origin` remain allowed for CLI/curl.
- **Plain files:** SQLite DB, TOML config, and logs rely on OS filesystem permissions.

### Demo mode (`BHTUNE_SERVER_MODE=demo`)

Enforced at the router/validator layer, not by hiding UI controls ([Public simulator demo](../guides/public-simulator-demo.md)):

- Mounts only health, capabilities, read-only built-in templates, visitor-scoped simulator
  runs, and the SPA — OPC, PID writes, config/template edits, notes, drafts, OpenAPI, and
  Scalar are unmounted.
- Anonymous `__Host-bhtune_demo_session` cookie (SHA-256 hashed server-side) isolates visitor
  history/quotas (foreign run IDs return `404`). Bounds, request sizes, and quotas are fixed
  application constants.
- Requires one exact HTTPS origin (HTTP allowed only for local loopback), a dedicated SQLite
  DB, a single replica, and upstream TLS/DDoS/rate-limiting. `X-BHTune-Client-IP` is trusted
  only from `trusted_proxy`, which must strip and overwrite inbound copies.

### OPC DA gateway

`opcda-bridge-gateway` is a separate unauthenticated network service (`LocalSystem`,
`0.0.0.0:7600` when installed via Windows NSIS; no firewall rules added). Report gateway
vulnerabilities privately to
[bytehound-labs/opcda-bridge](https://github.com/bytehound-labs/opcda-bridge/security/advisories/new).

## Scope

**In scope:**

- Bypassing Origin/CSRF checks on state-changing requests.
- Escaping Demo mode (reaching Full routes, running non-simulator tunes, exceeding fixed quotas/
  bounds, accessing another visitor's runs, or forging session tokens).
- Path traversal or arbitrary file reads via embedded SPA asset serving.
- SQL, command, or XSS injection via templates, catalogs, config, or requests.
- Secret/token exposure, missing/weakened security headers, or caching of private responses.
- Supply-chain tampering or bypassing release signature/provenance verification.

**Out of scope / known by design:**

- Unauthenticated access to a deliberately exposed Full-mode server or OPC DA gateway, and
  origin-less Full-mode requests (CLI/curl compatibility).
- Full-mode `/api/docs` Scalar UI omitting CSP to load from CDN (unmounted in Demo).
- Shared Demo session cookies (bearer isolation state), single-replica/perimeter DDoS reliance,
  and OS-permission-protected plain DB/config/log files.
- Attacks requiring existing host admin access, file write access, or OPC server/gateway control.

## Related pages

- [Network exposure](../guides/safety.md#network-exposure) · [Public simulator demo](../guides/public-simulator-demo.md) · [Release verification](../guides/release-verification.md) · [Roadmap](../roadmap.md#planned-details)
