# bhtune-test-support

Unpublished shared mock gRPC `Bridge` (`MockBridgeService`, `start_mock_server`) for
`bhtune-driver`, `bhtune`, and `bhtune-server` tests — never a product or release artifact.

Declare as a versionless path dev-dependency so `cargo package` strips it cleanly. The empty
`mock-driver` feature guards against dev-dependency cycles (`bhtune-driver` must not enable it).
