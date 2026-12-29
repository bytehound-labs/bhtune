---
sidebar_position: 4
---

# Safety model

Both CLI and browser runs enforce one shared runtime safety boundary before, during, and after
every live loop mutation:

- **Pre-mutation validation:** Request inputs and live initial readings are validated before
  switching to Manual; read-only preflight (`bhtune check` / `/api/runs/preflight`) runs the
  same checks without preparation or writes.
- **Bounded I/O & cancellation:** One persistent signal interrupts both idle waits and
  in-flight driver calls. Whole-run, per-operation, and restore budgets stay independent; an
  accepted authoritative MV restore extends its deadline to preserve the full 4 s confirmation
  window.
- **Uniform quality policy:** `Good` passes, `Bad` always fails, `Uncertain` follows
  `allow_uncertain_quality`.
- **Physical MV verification:** Accepted OPC DA writes are confirmed by bounded readback; an
  unconfirmed relay aborts without issuing a replacement step.
- **Best-effort restoration:** Every exit path attempts all applicable steps independently and
  flags incomplete restores distinctly (exit `6`; non-atomic Auto release can precede SP/mode-
  attribute failures).
- **Authorized, verified PID writes:** Separate explicit confirmation (`--yes` / review modal),
  pre-read, per-constant readback, partial rollback, and audit persistence.

## Durable ownership and recovery

- **Cross-process guard:** Live mutations/recoveries hold an OS exclusive database lock plus a
  conditional DB controller/MV claim, heartbeating every 5 seconds. Neither an in-memory HTTP
  registry nor a stale heartbeat is recovery authority — a paused owner holding the OS lock
  blocks takeover.
- **Pre-mutation provenance:** Template, effective tags, request, OPC connection, initial
  readings, policies, and restore intent are persisted before live writes. Failed follow-up
  metadata writes mark the run `failed` (or remove it if that update fails).
- **Fail-closed orphan recovery:** Full-mode startup exports evidence to
  `<database-file>.recovery/` and marks only evidence-complete owned OPC runs eligible without
  contacting controllers. `bhtune restore-loop <run-id> --yes` uses the recorded connection,
  reports every step, and fails closed on incomplete restore or audit persistence. Unresolved
  recovery rows are exempt from retention and deletion.

See the [Safety guide](../guides/safety.md) and [Persistence](persistence.md).
