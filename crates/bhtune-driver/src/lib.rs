//! `bhtune-driver` — the extensibility seam.
//!
//! Defines a single async [`Driver`] trait abstracting all tag I/O (`read`/`write`/
//! browse/search) so `bhtune-core`'s tuning engine never knows what it is talking to. Three
//! implementations exist:
//!
//! - [`opcda`]: the primary driver for v1 ([`OpcDaDriver`]), over the `opcda-bridge`
//!   crates.io dependency (Windows OPC DA via a network gateway — no COM/DCOM dependency in
//!   this process). Also home to [`get_opcda_gateway_info`], [`check_gateway_compatibility`],
//!   and [`list_opcda_servers`], standalone pre-connection functions for gateway diagnostics,
//!   gateway protocol compatibility checks, and OPC DA server discovery (see those functions'
//!   doc comments for why they aren't `Driver`/`OpcDaDriver` methods).
//! - [`simulator`]: in-process FOPDT, SOPDT, and integrating second-order process models
//!   ([`SimulatorDriver`]), used for fully automated E2E tests on CI (no Windows, no
//!   Kepware, no external process) and as a demo mode. Also home to [`VirtualPid`], a
//!   standalone PID controller for closed-loop validation/demos.
//! - [`replay`]: feeds a recorded golden-master trace ([`ReplayDriver`]) back through the
//!   engine, for regression validation — see that module's doc comment for why this
//!   complements, rather than duplicates, the pure-engine parity test in `bhtune-core`.
//!
//! `OpcUaDriver` and `ModbusDriver` are roadmap items
//! (see `docs/roadmap.md`) that can slot in without requiring changes to `bhtune-core`.
//!
//! - [`driver`] — the [`Driver`] trait itself.
//! - [`types`] — the plain data types ([`TagId`], [`TagValue`], [`TagWrite`],
//!   [`WriteOutcome`], browse-page, capability, and search types) that cross the trait boundary.
//! - [`error`] — the crate's error type, [`DriverError`].
//! - [`opcda`] — [`OpcDaDriver`], the OPC DA implementation, gateway diagnostics, gateway
//!   compatibility checks ([`OpcDaGatewayCompatibility`]), and [`list_opcda_servers`].
//! - [`simulator`] — [`SimulatorDriver`], [`FopdtProcess`]/[`FopdtConfig`], and
//!   [`VirtualPid`]/[`VirtualPidConfig`].
//! - [`replay`] — [`ReplayDriver`], [`ReplaySample`], and [`RecordedWrite`].

#![cfg_attr(
    test,
    allow(
        clippy::unwrap_used,
        clippy::expect_used,
        clippy::panic,
        reason = "unit tests may use unwrap, expect, and panic; production code must return typed errors"
    )
)]

pub mod driver;
pub mod error;
pub mod opcda;
pub mod readonly;
pub mod replay;
pub mod simulator;
pub mod types;

pub use driver::Driver;
pub use error::{DriverError, DriverResult};
pub use opcda::{
    DEFAULT_INDEX_SEARCH_MAX_RESULTS, DEFAULT_PAGE_SIZE, DEFAULT_SEARCH_MAX_RESULTS,
    OpcDaCompatibilitySource, OpcDaCompatibilityStatus, OpcDaDriver, OpcDaFeatureCompatibility,
    OpcDaFeatureCompatibilityStatus, OpcDaGatewayCompatibility, OpcDaGatewayFeature,
    OpcDaGatewayFeatureSupport, OpcDaGatewayInfo, OpcDaProtocolRange, check_gateway_compatibility,
    close_opcda_browse_session, get_opcda_gateway_info, list_opcda_servers,
};
pub use readonly::ReadOnlyDriver;
pub use replay::{RecordedWrite, ReplayDriver, ReplaySample, ReplayTraceExhausted};
pub use simulator::{
    FopdtConfig, FopdtProcess, SimulatorDriver, SimulatorModel, SimulatorProcess,
    SimulatorProcessConfig, VirtualPid, VirtualPidConfig,
};
pub use types::{
    BrowseBreadcrumb, BrowseNode, BrowseNodeKind, BrowsePage, BrowsePageRequest, BrowseSource,
    DriverCapabilities, IndexSchedulerDiagnostics, IndexedSearchMatch, IndexedSearchProgress,
    NamespaceOrganization, Quality, SearchCompleted, SearchEvent, SearchIndexControlAction,
    SearchIndexRequest, SearchIndexResponse, SearchIndexState, SearchIndexStatus, SearchMatch,
    SearchMatchMode, SearchProgress, SearchRequest, TagId, TagValue, TagWrite, WriteOutcome,
};
