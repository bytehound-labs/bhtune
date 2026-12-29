---
sidebar_position: 3
---

# Runs and history

**History** (`/runs`) lists persisted tunes with URL-encoded filters and pagination (Demo keeps
pagination and private session scoping, omitting Full-only filters). **Run detail**
(`/runs/:id`) displays the live/completed trend, results, configuration, notes, initial readings,
and PID audit trail, with copyable run IDs.

## History list

{/* web-ui-screenshot: full-history */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-history.png?v=cceced53cd95">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-history.png?v=cceced53cd95" alt="BHTune Full mode History page with filterable tune-run rows" />
  </a>
  <figcaption>Filterable, paginated Full-mode run history.</figcaption>
</figure>

{/* web-ui-screenshot: demo-history */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-history.png?v=0cbc7f423427">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-history.png?v=0cbc7f423427" alt="BHTune Demo mode visitor-private History page" />
  </a>
  <figcaption>Demo history scoped exclusively to the current anonymous session (other sessions receive 404).</figcaption>
</figure>

## Live run detail

Active runs stream persisted samples over SSE, plotting **PV** and **Commanded MV** (with a
hidden screen-reader summary of plotted ranges). **Cancel run** triggers the same abort-and-
restore path as CLI Ctrl+C.

{/* web-ui-screenshot: full-run-live */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-live.png?v=c83db87f4354">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-live.png?v=c83db87f4354" alt="BHTune Full mode active run detail with live PV and MV trend and cancellation control" />
  </a>
  <figcaption>Live Full-mode run showing streaming progress, trend, and Cancel run control.</figcaption>
</figure>

{/* web-ui-screenshot: demo-run-live */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-live.png?v=a58b1708fd7e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-live.png?v=a58b1708fd7e" alt="BHTune Demo mode active simulator run detail with live trend" />
  </a>
  <figcaption>Live Demo run with identical streaming and cancellation, without plant controls.</figcaption>
</figure>

## Completed run detail

On completion, **Calculated results** move above the trend (showing template-native P/I/D
labels and controller-ready precision; invalid/unwritable rows show reasons and cannot be
written). Collapsible sections below cover **Summary** (including gateway compatibility badge
when present), **Notes**, **Test configuration**, **Initial readings**, and **PID change
history**. Initial and restored-MV boundary points are chart-only; CSV/JSON downloads contain
persisted samples only. Sampling/latency diagnostics stay in CLI/API/logs rather than a UI badge.

{/* web-ui-screenshot: full-run-complete */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=ad2862b87428">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-run-complete.png?v=ad2862b87428" alt="BHTune Full mode completed run detail with calculated results, trend, summary, notes, and audit sections" />
  </a>
  <figcaption>Completed Full-mode run with calculated results promoted above the trend.</figcaption>
</figure>

{/* web-ui-screenshot: demo-run-complete */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-complete.png?v=9753c417d28e">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/demo-run-complete.png?v=9753c417d28e" alt="BHTune Demo mode completed simulator run detail with calculated results, trend, and summary" />
  </a>
  <figcaption>Completed Demo run showing results and context without write-back controls.</figcaption>
</figure>

## PID review, revert, and guarded deletion

- **Review & write:** Eligible completed OPC DA runs open a confirmation modal naming loop tag,
  response level, exact destination tags, and snapshotted rounded targets. Failures surface in
  the page alert and audit table.
- **Restore previous values:** Reverts the newest successful write via the same modal using
  unrounded recorded originals.
- **Duplicate / Export / Delete:** Duplicate prefills **New Tune**; CSV/JSON exports samples
  only; **Delete tune** uses a locked, retryable confirmation dialog that preserves the run if
  deletion fails and returns to `/runs` on success.

{/* web-ui-screenshot: full-pid-review */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-pid-review.png?v=89ce101592db">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-pid-review.png?v=89ce101592db" alt="BHTune PID review modal showing the exact response level, destination tags, and values before a write" />
  </a>
  <figcaption>Safety review modal confirming exact destination tags and values before live PID write.</figcaption>
</figure>

{/* web-ui-screenshot: full-history-delete-confirmation */}
<figure>
  <a href="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-history-delete-confirmation.png?v=236acd03e961">
    <img src="https://bytehound-labs.github.io/bhtune/generated/web-ui/full-history-delete-confirmation.png?v=236acd03e961" alt="BHTune failed completed-run deletion confirmation with an inline retry error" />
  </a>
  <figcaption>Failed run deletion stays open for inline retry without removing history prematurely.</figcaption>
</figure>
