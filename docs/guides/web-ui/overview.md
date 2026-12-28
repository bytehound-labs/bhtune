---
sidebar_position: 1
---

# Web UI overview

BHTune's browser SPA is served directly by `bhtune-server`. The server advertises capabilities
for **Full** or **Demo** mode before the UI renders. Click any screenshot to open full size.

## Application shell

- **Header:** Primary navigation, Catppuccin light/dark theme toggle, HTTP liveness dot (does
  **not** test OPC gateway or controller health), and a version-matched **Docs** link routing
  via `/version` (exact snapshot for retained stable releases, **Next** for prereleases/newer
  builds, or Git-tag source docs once a snapshot ages out of the 3-release window).
- **Sticky layout:** Long **New Tune** and run-detail views show a desktop **On this page**
  outline and sticky action bar.

## Accessibility & keyboard navigation

- Associated form labels/validation, focus-trapped modals (`Escape`/backdrop dismiss when idle),
  and accessible listbox search results.
- **OPC tag tree:** `↑`/`↓` visible rows, `Home`/`End` first/last row, `←` collapse/parent,
  `→` expand/first child, `Enter`/`Space` select ItemID. Branch arrows expand/collapse without
  changing selection (including branch-and-tag nodes) while keeping row focus.

## Full mode vs. Demo mode

| Capability                                       | Full mode              | Demo mode                    |
| ------------------------------------------------ | ---------------------- | ---------------------------- |
| Simulator tunes & SSE trends                     | Yes                    | Yes (fixed bounds & quotas)  |
| OPC DA discovery, browse, live tunes & preflight | Yes                    | No (routes unmounted)        |
| Templates & `/config` editing                    | Yes                    | Read-only built-in templates |
| PID write-back & revert                          | Yes                    | No                           |
| History scope                                    | Installation SQLite DB | Private 24 h cookie session  |

{/* web-ui-screenshot: full-tune-simulator */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b" alt="BHTune Full mode New Tune page with the Simulator driver selected" />
  </a>
  <figcaption>Full mode opens on New Tune; simulator selection omits live-plant controls.</figcaption>
</figure>

{/* web-ui-screenshot: demo-tune */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-tune.png?v=801c3bd01fdd">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-tune.png?v=801c3bd01fdd" alt="BHTune Demo mode simulator tune form with the persistent Demo policy notice" />
  </a>
  <figcaption>Demo mode keeps bounded simulator controls with one persistent policy notice.</figcaption>
</figure>

## Next guides

- [Starting a tune](starting-a-tune.md) · [Runs and history](runs-and-history.md) · [Templates and configuration](templates-and-configuration.md) · [Public simulator demo](../public-simulator-demo.md)
