# Copilot CLI hooks (`docs-drift.json`)

Repository-level [Copilot CLI hooks](https://docs.github.com/en/copilot/reference/hooks-reference)
backing the documentation contract in [`AGENTS.md`](../../AGENTS.md#documentation-contract).

## How `docs-drift.json` works

- **`sessionStart`** records the starting `HEAD` SHA to `$TMPDIR/bhtune-docs-drift-hook/<sessionId>.start-sha`
  (or `%TEMP%` on Windows) so committed work during the session is covered alongside uncommitted
  edits.
- **`sessionEnd`** diffs `start-sha..HEAD` plus uncommitted files and deletes the marker. If
  Rust, user-visible `frontend/src/**`, or screenshot tooling changed without touching `docs/**`,
  `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `frontend/README.md`, or `website/README.md`, it
  prints a warn-only stderr notice (never blocks).
- Cross-platform (`bash` via `scripts/lib.sh` + `powershell`), dependency-free regex parsing of
  `sessionId`; pure uncommitted renames are an accepted heuristic gap.

## Manual test

```sh
echo '{"sessionId":"test-123","timestamp":0,"cwd":".","source":"new"}' | bash .github/hooks/scripts/docs-drift-session-start.sh
# modify a file under crates/ or frontend/src/ without touching docs
echo '{"sessionId":"test-123","timestamp":0,"cwd":".","reason":"complete"}' | bash .github/hooks/scripts/docs-drift-session-end.sh
```
