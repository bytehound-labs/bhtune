# bhtune-db

Plain, unencrypted SQLite persistence (`sqlx`, WAL mode) for templates, loops, tune runs,
samples, results, write/actuation audits, settings, and library-level `backup_to`/`restore_from`.

- `connect` applies the embedded schema and rejects unknown migration histories without
  rewriting or deleting the file.
- `connect_read_only` opens existing databases without creating files or allowing SQL writes.
- Protect the database file and backups with OS permissions.

Documentation: <https://bytehound-labs.github.io/bhtune/architecture/persistence>
