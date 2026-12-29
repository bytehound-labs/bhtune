# bhtune-driver

Asynchronous `Driver` trait and implementations: COM-free `OpcDaDriver` (via `opcda-bridge`),
in-process `SimulatorDriver` (FOPDT / SOPDT / integrating 2nd-order), `ReplayDriver`, and
`ReadOnlyDriver` (rejects writes and browse).

Search-index auto-refresh defaults off on new enrollment and is persisted per server via
`set_search_index_auto_refresh`; disabling preserves cached tags and active builds.

Documentation: <https://bytehound-labs.github.io/bhtune/architecture/crate-graph>
