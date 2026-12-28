---
sidebar_position: 5
---

# Persistence and migration policy

CLI and server share one plain, unencrypted SQLite database via `bhtune-db` (protect it with
host filesystem permissions; Demo isolates visitors in application queries).

## Record layout

Stable filterable fields are flat columns; nested evolving payloads use `json_valid` JSON with
typed Rust decoding. Enum columns and `CHECK` constraints match serde `snake_case`. Results and
writes stay separate; partial writes keep absent values `NULL`.

| Tables                                                                            | Responsibility                                                                                  |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `dcs_templates`, `loops`, `settings`                                              | Template catalog/origins, saved loops, and Full-mode settings/draft.                            |
| `tune_runs`                                                                       | Lifecycle, effective config, template/tag/connection snapshots, restore status, recovery state. |
| `tune_samples`                                                                    | Ordered UTC / PV / quality / commanded-MV samples for trends and exports.                       |
| `tune_results`                                                                    | Per-level calculations, validity, and invalid reasons.                                          |
| `tune_writes`                                                                     | PID write/revert targets, originals, readbacks, and rollback outcomes.                          |
| `tune_mv_actuations`                                                              | Accepted relay/restore MV commands, deadlines, readbacks, and statuses.                         |
| `live_operation_{owners,claims}`, `live_mutation_steps`, `tune_recovery_attempts` | Cross-process ownership, mutation audit, and explicit recovery records.                         |
| `demo_sessions`                                                                   | SHA-256 session tokens and visitor-owned simulator history.                                     |

## Snapshots, startup, and migrations

- **Pre-mutation snapshots:** Runs capture template, `pid_rounding`, tags, request, and OPC
  connection before mutating so write/revert/recovery cannot drift with later edits.
- **Template seeding:** Startup re-applies `builtin`/`catalog` templates only to rows with the
  same origin; never auto-edits `user` rows ([Template origins](../dcs-templates.md#where-templates-come-from)).
- **Migrations:** Pre-v0.1 uses one embedded baseline (`crates/bhtune-db/migrations/0001_initial.sql`).
  Writable and read-only opens reject unrecognized version/checksum histories before use —
  preserve a verified backup and configure a new DB file rather than editing `_sqlx_migrations`.
  Forward migrations apply after v0.1.

## Retention, backup, and restore

- **Retention:** Opt-in via positive `retention_days` (shared cutoff across CLI/server startup,
  periodic sweeps, and `history prune`). Startup sweep errors are fatal; periodic errors log
  and continue. Deleting cascades samples/results/writes; runs with unresolved recovery remain
  protected.
- **Library APIs (`backup_to` / `restore_from`):** Not CLI commands. `VACUUM INTO` captures
  consistent WAL-inclusive snapshots. `restore_from` consumes the pool, probes exclusivity
  (point-in-time, not a held lock), checks integrity, snapshots before replacing via same-dir
  temp + rename, and returns `DatabaseInUse` if busy. Stop all DB users before replacing
  ([Backup procedure](../guides/operator-runbook.md#10-backup-restore-retention-and-export)).
