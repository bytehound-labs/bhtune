---
sidebar_position: 2
---

# Starting a tune

**New Tune** (`/runs/new`) configures connection, loop mapping, MRFT parameters, simulator
physics, notes, and optional automatic PID write-back. Server validation remains authoritative
on submit.

## Simulator form

- Omits OPC-only fields, **Loop mapping**, and PID write-back; keeps the template selector for
  PID unit/precision formatting.
- Process type automatically selects FOPDT, integrating 2nd-order, or SOPDT physics and updates
  the **Model used** panel ([Simulator model](../simulator-model.md)).
- **Test parameters** populate process-type defaults for cycles skip/count and noise protection
  (a relay holdoff, not a PV filter; excessive noise can still cause false switches). Changing
  process type or clicking **Reset process defaults** resets those three values. Global timing
  lives on [Configuration](templates-and-configuration.md#configuration).

{/* web-ui-screenshot: full-tune-simulator */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-simulator.png?v=a91dea754f1b" alt="Full mode Simulator New Tune form with live-plant fields disabled" />
  </a>
  <figcaption>Simulator mode omits live-plant controls while keeping ranges, direction, MRFT settings, and template units active.</figcaption>
</figure>

## OPC DA connection and mapping

Choose **OPC DA** for Bridge host, Server ProgID, Tag name, Loop mapping, Notes, and optional
automatic PID write-back.

{/* web-ui-screenshot: full-tune-opc */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-opc.png?v=a6cceb2e20b7">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-tune-opc.png?v=a6cceb2e20b7" alt="Full mode OPC DA New Tune form showing connection, test parameters, and Loop mapping" />
  </a>
  <figcaption>OPC DA mode exposes gateway connection, loop mapping, and optional automatic PID settings.</figcaption>
</figure>

### Server discovery and tag browser

- **Browse servers** lists registered ProgIDs on the configured gateway.
- **Browse tags** expands one level at a time, supports **Read selected tag** (copies exact
  ItemID), and restores a saved tag path behind a loading overlay until the exact row is
  visible (using indexed breadcrumbs or scoped live search).
- **Tree controls:** Branch arrows expand/collapse without changing selection (including
  branch+tag rows); clicking a label selects it; double-clicking a branch toggles it and
  double-clicking a leaf selects it with quality verification (`Good` proceeds; `Uncertain`/
  `Bad` prompts an explicit choice).

{/* web-ui-screenshot: full-opc-server-picker */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-server-picker.png?v=faa003b59655">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-server-picker.png?v=faa003b59655" alt="BHTune OPC DA server discovery modal listing available server ProgIDs" />
  </a>
  <figcaption>On-demand OPC DA server discovery fills the exact ProgID.</figcaption>
</figure>

{/* web-ui-screenshot: full-opc-tag-browser */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-browser.png?v=8fd0c5ec0baf">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-browser.png?v=8fd0c5ec0baf" alt="BHTune hierarchical OPC tag browser with a selected tag and a successful quality read" />
  </a>
  <figcaption>Hierarchical tag browser verifying OPC quality on the selected item before mapping.</figcaption>
</figure>

### Namespace search index controls

- **Auto-refresh defaults off** on new/recreated indexes; **Refresh Index** builds manually
  without opting in. **Enable Auto-refresh** persists across restarts; **Disable Auto-refresh**
  stops future scheduling while keeping cached search and active builds (use **Cancel Indexing**
  to stop a build). Countdowns show only for enabled usable indexes with a real next date
  (if enabled with no index yet, the browser prompts `Auto-refresh: waiting for the first index; run Refresh Index once`).
- **Error notices:** Closing Browse acknowledges only displayed terminal index errors for that
  exact gateway/server on the current New Tune page; leaving/reloading or a later failure
  re-arms notices without clearing gateway diagnostics.
- **Delete Index:** Styled confirmation stays open with an inline retryable error on failure;
  lazy browse and direct ItemID entry stay available after deletion.

{/* web-ui-screenshot: full-opc-search-index-delete-confirmation */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-search-index-delete-confirmation.png?v=c71110747210">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-search-index-delete-confirmation.png?v=c71110747210" alt="BHTune failed OPC search-index deletion confirmation with an inline retry error" />
  </a>
  <figcaption>Failed index deletion keeps the confirmation open for retry without altering index state.</figcaption>
</figure>

### Template suffix replacement and loop mapping

Selecting a browsed item reads its exact ItemID first, then replaces the final component after
the last `.`, `!`, or `/` with the template's `process_variable_suffix` (`Area01.FIC101.OUT` →
`Area01.FIC101.PV`, `FCS0201/Control/OUT` → `FCS0201/Control/PV`).

{/* web-ui-screenshot: full-opc-tag-applied */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-applied.png?v=5d232e67b02e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-opc-tag-applied.png?v=5d232e67b02e" alt="BHTune New Tune form showing Area01.FIC101.PV after selecting Area01.FIC101.OUT in the OPC browser" />
  </a>
  <figcaption>Final-component suffix replacement updates Tag name and Loop mapping preview.</figcaption>
</figure>

**Loop mapping** starts collapsed (**Template defaults**) and auto-expands for overrides or
validation errors. Tag rows accept Template or Custom sources; direction/range rows also accept
Fixed values. Changing base Tag name or template resets Custom tags while keeping Fixed values.

## Read-only readiness check

In Full mode, **Check readiness** calls `POST /api/runs/preflight` to show pass/warn/fail
checks and read-only tag values/qualities without creating history, starting a tune, or writing
to the controller (cannot prove future write permission; omitted in Demo).

{/* web-ui-screenshot: full-preflight-report */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-preflight-report.png?v=825827110f7d">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-preflight-report.png?v=825827110f7d" alt="Full mode read-only tune readiness report showing individual checks and OPC tag reads" />
  </a>
  <figcaption>Read-only readiness report showing runtime checks and OPC tag qualities.</figcaption>
</figure>

## Drafts, notes, and automatic PID writes

All editable fields except **Notes** persist to the server-side New Tune draft (Notes always
start blank on reload). Prefill order: **Duplicate this run** > saved draft > newest run >
built-in defaults (**Reset to defaults** clears the draft). For post-run PID review and writes,
see [Runs and history](runs-and-history.md).
