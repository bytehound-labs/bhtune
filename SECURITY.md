# Security policy

BHTune controls live industrial PID loops via an OPC DA gateway, so security defects can have
physical consequences. **Never report vulnerabilities in public GitHub issues or PRs.**

## Supported versions

| Version                                                           | Supported |
| ----------------------------------------------------------------- | --------- |
| Latest `main`                                                     | Yes       |
| Release candidates (`v0.1.0-rc.*`), older commits/binaries/images | No        |

## Reporting a vulnerability

- **Preferred:** [GitHub private vulnerability reporting](https://github.com/bytehound-labs/bhtune/security/advisories/new) (**Security → Report a vulnerability**).
- **Fallback:** Email [info@bytehound.ca](mailto:info@bytehound.ca).
- **Gateway vulnerabilities:** Report privately to [bytehound-labs/opcda-bridge](https://github.com/bytehound-labs/opcda-bridge/security/advisories/new).

Include commit/version (`bhtune --version` or `/api/health`), server mode and deployment setup,
affected component, reproduction steps, and expected impact. Test only against installations
you own or are authorized to test (prefer the simulator); never test against unauthorized plant
equipment.

## Threat model & scope

See the full [Security policy & threat model](docs/contributing/security.md) (also published on
the [docs site](https://bytehound-labs.github.io/bhtune/contributing/security)) for Full mode
(`127.0.0.1` loopback default, no v1 auth, CSRF protection), Demo mode (server-enforced
simulator-only boundary, hashed session cookie, fixed quotas), OPC DA gateway assumptions, and
in-scope vs. out-of-scope vulnerability details.

Related: [Network exposure](docs/guides/safety.md#network-exposure) ·
[Public simulator demo](docs/guides/public-simulator-demo.md) ·
[Release verification](docs/guides/release-verification.md) ·
[Roadmap](docs/roadmap.md#planned-details)
