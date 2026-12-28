# bhtune-runtime

Shared application services for the peer `bhtune` CLI and `bhtune-server` HTTP adapters:
configuration resolution, DB bootstrap/seeding, logging, retention, cancellation, drivers,
read-only preflight, MRFT execution/safety, PID write-back/revert, recovery, and exports.

Transport-neutral: keeps `clap`, Axum, OpenAPI, and transitive gRPC transport types out of
runtime APIs. Applies snapshotted template PID precision to new writes/previews while leaving
raw calculations, originals, readbacks, rollback, revert, and recovery unrounded.

Documentation: <https://bytehound-labs.github.io/bhtune/architecture/crate-graph>
