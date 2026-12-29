# bhtune

Headless CLI adapter (`bhtune` binary and `bhtune_cli` library) over `bhtune-runtime` for
read-only preflight (`bhtune check`), MRFT tunes, simulation, templates, history/exports, and
OPC DA diagnostics.

- `bhtune check` is strictly read-only (no history or writes; `--write-pid` checks tag
  readability only).
- PID previews and new writes use the run's snapshotted template precision; raw JSON fields,
  originals, readbacks, rollback, and `history revert` stay unrounded.
- Live OPC DA connects through the separate `opcda-bridge` gateway; simulation runs in-process.

Documentation: <https://bytehound-labs.github.io/bhtune/reference/cli>
