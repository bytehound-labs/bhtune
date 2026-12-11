//! `bhtune` — the headless adapter (Rust library target `bhtune_cli`).
//!
//! Builds the `bhtune` binary: a scriptable, no-GUI way to run an MRFT tune and inspect its
//! history, intended for scheduled/unattended use (cron, CI, batch tuning campaigns) as well
//! as interactive terminal use.
//!
//! - [`args`] — the `clap` derive `Cli`/`Command` definitions and the wrapper enums adapting
//!   `bhtune-core`'s domain enums to `clap::ValueEnum` (required by Rust's orphan rule).
//! - [`config`], [`db`], [`driver`], [`logging`], and [`retention`] — re-exports of
//!   `bhtune-runtime` services used by CLI command handlers. Configuration precedence,
//!   database bootstrap/seeding, driver construction, logging, and retention behavior are
//!   shared with the HTTP adapter rather than implemented here.
//! - [`commands`] — one module per subcommand family: `check`, `tune`/`simulate`,
//!   `template`, `history`, `export`, `opc`.
//! - [`output`] — CLI-specific `--output table|json` formatting and error presentation;
//!   shared sample export serialization is provided by `bhtune-runtime`.
//!
//! `main.rs` stays a one-line delegator to [`run`]; `run_with_cli` is the internal entry
//! point, kept separate so tests can exercise it against an already-parsed [`args::Cli`]
//! without needing to control `std::env::args()` — mirroring `opcda-bridge-client`'s
//! `run`/`run_with_cli` split. Logging is initialized in [`run`], not `run_with_cli`, for
//! the same reason: it keeps tracing setup (and its process-global, only-succeeds-once
//! subscriber installation) entirely out of `run_with_cli`'s own large, injection-based test
//! suite -- see `logging`'s test module doc comment.
//!
//! Non-interactive/scheduled use (cron, CI, batch campaigns) is `tune`/`simulate`'s
//! `--yes`/`--write-pid <level>` flags (bypassing the interactive write-back prompt) plus
//! the global `[tuning]` timing configuration, which mandatorily bounds unattended runs and
//! caps individual driver operations, and this module's distinguished exit codes
//! ([`EXIT_ABORTED`], [`EXIT_TIMED_OUT`],
//! [`EXIT_POOR_QUALITY`], [`EXIT_ACTUATION_FAILED`], [`EXIT_WRITE_BACK_FAILED`],
//! [`EXIT_RESTORE_INCOMPLETE`]), so a
//! scheduler can tell "aborted", "timed out", "the plant data couldn't be trusted", "test ran
//! but the write-back failed", "the loop may not have been fully restored", and "never ran at
//! all" apart without parsing stdout. See AGENTS.md's `cli-automation`/`cli-safety` sections.

#![cfg_attr(
    test,
    allow(
        clippy::unwrap_used,
        clippy::expect_used,
        clippy::panic,
        reason = "unit tests may use unwrap, expect, and panic; production code must return typed errors"
    )
)]

pub mod args;
pub mod commands;
pub mod output;
pub use bhtune_runtime::{cancel, config, db, driver, gateway, logging, retention};

use std::process::ExitCode;

use clap::Parser;

use args::{Cli, Command};
use output::OutputFormat;

enum DatabaseCommand {
    Tune(Box<args::TuneArgs>),
    Simulate(args::SimulateArgs),
    Template(args::TemplateCommand),
    History(args::HistoryCommand),
    RestoreLoop(args::RestoreLoopArgs),
    Export(args::ExportArgs),
    Opc {
        output: OutputFormat,
        command: args::OpcCommand,
    },
}

/// Process exited normally, and if this was `tune`/`simulate`, any PID write-back either
/// succeeded or was cleanly skipped. Equal to [`ExitCode::SUCCESS`].
pub const EXIT_SUCCESS: u8 = 0;
/// A setup problem (bad flags, an unreadable config file, a database error, an unexpected
/// driver error) prevented the command from running to completion at all. Equal to
/// [`ExitCode::FAILURE`].
pub const EXIT_FAILURE: u8 = 1;
/// A `tune`/`simulate` run was aborted (Ctrl+C) before it finished; the loop was restored to
/// its pre-test mode. Distinct from [`EXIT_FAILURE`] so a scheduler can tell "someone
/// intentionally stopped this" apart from "this broke".
pub const EXIT_ABORTED: u8 = 2;
/// A `tune`/`simulate` run completed the MRFT test itself, but writing the selected PID
/// constants back to the DCS failed (the write was rejected, errored, or its confirmation
/// readback didn't match). Distinct from both [`EXIT_SUCCESS`] (nothing to report) and
/// [`EXIT_FAILURE`] (the test itself never produced a result) so an unattended
/// `--write-pid`/`--yes` run can tell "the test ran fine but the loop was NOT updated" apart
/// from either of those. See `commands::tune::TuneOutcome` and AGENTS.md's `cli-automation`
/// section.
pub const EXIT_WRITE_BACK_FAILED: u8 = 3;
/// A `tune`/`simulate` run was aborted because `[tuning].timeout_secs` elapsed before the
/// engine reported completion; the loop was restored to its pre-test mode, exactly like
/// [`EXIT_ABORTED`]. Distinct from it so a scheduler's alerting can tell "this run had to be
/// killed for running too long" (possibly a stuck relay, a misconfigured tag mapping, or a
/// stalled driver read -- worth investigating) apart from "an operator stopped it on
/// purpose" (routine). See `commands::tune::TuneOutcome::TimedOut` and AGENTS.md's
/// `cli-safety` section.
pub const EXIT_TIMED_OUT: u8 = 4;
/// A `tune`/`simulate` run was aborted because a driver reported a non-`Good` OPC quality
/// for a tuning-critical reading (finding 5 of the live-plant safety review): an initial
/// reading, the transition-to-manual setpoint capture, or an in-flight PV poll sample, and
/// (for the in-flight case) the global Config > OPC quality policy rejected `Uncertain`, or
/// the quality was `Bad` rather than merely `Uncertain`. The loop was restored to its pre-test
/// mode, exactly like [`EXIT_ABORTED`]/[`EXIT_TIMED_OUT`]. Distinct from both so a scheduler's alerting can
/// tell "the plant data itself couldn't be trusted" apart from a user-initiated stop or a
/// run that simply took too long. See `commands::tune::TuneOutcome::PoorQuality` and
/// AGENTS.md's `safety-quality` section.
pub const EXIT_POOR_QUALITY: u8 = 5;
/// A `tune`/`simulate` run ended (via normal completion, Ctrl+C, or a timeout) without being
/// able to confirm the loop was fully restored to its pre-test mode/MV/setpoint -- either a
/// second Ctrl+C was received while the restore was in flight, or
/// `[tuning].restore_timeout_secs` elapsed first. Distinct from every other exit code because
/// it means the loop may have
/// been left mutated with no further attempt made to fix it: an operator must check it by
/// hand, using the tag/value named in the warning printed to stderr. See
/// `commands::tune::TuneOutcome::RestoreIncomplete` and AGENTS.md's `safety-cancellation`
/// section.
pub const EXIT_RESTORE_INCOMPLETE: u8 = 6;
/// A live OPC DA tune was aborted because an accepted MV command could not be confirmed at
/// the controller before its deadline or before a replacement relay command was required.
/// The ordinary restore path still ran; [`EXIT_RESTORE_INCOMPLETE`] takes precedence if that
/// restore could not itself be confirmed.
pub const EXIT_ACTUATION_FAILED: u8 = 7;
/// A `check` preflight completed, but one or more checks failed or `--strict` rejected a
/// warning. The command never starts a tune.
pub const EXIT_CHECK_FAILED: u8 = 8;

/// Parses real CLI arguments, initializes structured logging, and runs, returning a process
/// exit code.
///
/// Logging is resolved and initialized here rather than in `run_with_cli` -- see the crate
/// doc comment. It reads the config file once, purely for `[log]` settings; `run_with_cli`
/// reads it again moments later for the database path and other settings. That small,
/// one-time duplication keeps `run_with_cli`'s own extensively unit-tested call path (which
/// never touches a real log directory) fully decoupled from tracing setup, which can only
/// ever be installed once per process. A logging setup failure (e.g. an unwritable log
/// directory) is deliberately non-fatal -- see [`logging::init_tracing`] -- so it never
/// prevents the actual command (and its `println!`-based result) from running.
///
/// [`cancel::CtrlC::install`] is called here, as the very first line, rather than inside
/// `run_with_cli` or anywhere later -- deliberately earlier than the Ctrl+C listener's
/// strict minimum requirement (registered once before the polling loop starts), so that a
/// Ctrl+C pressed during config loading, logging setup, database open/migrate/seed, or the
/// initial-readings/mode-transition sequence is also captured rather than lost or hitting
/// the OS default (process kill, skipping the loop restore entirely). See
/// `safety-cancellation` in AGENTS.md.
pub async fn run() -> ExitCode {
    let ctrl_c = cancel::CtrlC::install();
    let cli = Cli::parse();

    let output_format = cli.command.output_format();
    let config = match load_startup_config(cli.config.as_deref(), output_format) {
        Ok(config) => config,
        Err(code) => return code,
    };
    let default_log_dir = config::default_log_dir_from(
        std::env::var("XDG_DATA_HOME").ok().as_deref(),
        std::env::var("HOME").ok().as_deref(),
        std::env::var("APPDATA").ok().as_deref(),
        cfg!(target_os = "windows"),
    );
    let log_settings = logging::resolve_log_settings(
        cli.log_level.clone(),
        cli.log_dir.clone(),
        cli.log_format.clone(),
        cli.log_rotation.clone(),
        &config.log,
        &default_log_dir,
    );
    // Held for the rest of this function's scope, which is the whole remaining lifetime of
    // the process (`main.rs` immediately returns whatever `ExitCode` this call resolves to)
    // -- dropping it any earlier would risk silently truncating buffered log lines.
    let _log_guard = logging::init_tracing(&log_settings);

    run_with_cli_and_ctrl_c(cli, ctrl_c).await
}

fn load_startup_config(
    path: Option<&std::path::Path>,
    output: OutputFormat,
) -> Result<config::BhtuneConfig, ExitCode> {
    config::load_config(path).map_err(|error| fail(&error, output))
}

/// Test-facing entry point: exercises [`run_with_cli_and_ctrl_c`] against an already-parsed
/// [`args::Cli`] with a manually-created, untriggered cancellation handle, so the large
/// existing test suite built around this function never installs a real process-wide signal
/// handler -- see `cancel`'s module doc comment for why that matters beyond just this crate's
/// own tests.
/// Real process startup ([`run`]) calls [`run_with_cli_and_ctrl_c`] directly with a real,
/// installed [`cancel::CtrlC`] instead of going through this wrapper. `#[cfg(test)]`-gated
/// (rather than merely unused outside tests) because it is an injection seam for the crate's
/// tests and callers should use [`run`] for process startup.
#[cfg(test)]
pub(crate) async fn run_with_cli(cli: Cli) -> ExitCode {
    let (ctrl_c, _handle) = cancel::CtrlC::manual();
    run_with_cli_and_ctrl_c(cli, ctrl_c).await
}

/// Loads the config file, resolves the database path, dispatches to the requested
/// subcommand, and reports any error.
///
/// Config loading and DB-path resolution happen here (not inside `db::open` or each
/// `commands::*::run`) because this is the one call site that has access to real process
/// environment variables (`XDG_DATA_HOME`/`HOME`/`APPDATA`) -- everything downstream of this
/// function takes already-resolved values or the loaded [`config::BhtuneConfig`] itself,
/// keeping the config-precedence logic in `config.rs` fully unit-testable by injection.
async fn run_with_cli_and_ctrl_c(cli: Cli, mut ctrl_c: cancel::CtrlC) -> ExitCode {
    // Captured before `cli.command` is moved into the dispatch match below, so a config/db
    // error can still be reported in the format the command actually asked for.
    let output_format = cli.command.output_format();

    let config = match config::load_config(cli.config.as_deref()) {
        Ok(config) => config,
        Err(e) => return fail(&e, output_format),
    };
    let db_path = config::resolve_db_path(
        cli.db,
        &config,
        std::env::var("XDG_DATA_HOME").ok().as_deref(),
        std::env::var("HOME").ok().as_deref(),
        std::env::var("APPDATA").ok().as_deref(),
        cfg!(target_os = "windows"),
    );
    let user_templates = match config::load_user_templates(
        cli.templates,
        &config,
        std::env::var("XDG_CONFIG_HOME").ok().as_deref(),
        std::env::var("HOME").ok().as_deref(),
        std::env::var("APPDATA").ok().as_deref(),
        cfg!(target_os = "windows"),
    ) {
        Ok(templates) => templates,
        Err(e) => return fail(&e, output_format),
    };
    let retention_days = config::resolve_retention_days(cli.retention_days, &config);

    let command = match cli.command {
        Command::Check(args) => {
            let database = match db::open_read_only(&db_path).await {
                Ok(database) => database,
                Err(error) => return fail(&error, output_format),
            };
            let result =
                commands::check::run(args, &config, database.as_ref(), user_templates.as_deref())
                    .await;
            return match result {
                Ok(code) => code,
                Err(error) => fail(&error, output_format),
            };
        }
        Command::Tune(args) => DatabaseCommand::Tune(Box::new(args)),
        Command::Simulate(args) => DatabaseCommand::Simulate(args),
        Command::Template { command } => DatabaseCommand::Template(command),
        Command::History { command } => DatabaseCommand::History(command),
        Command::RestoreLoop(args) => DatabaseCommand::RestoreLoop(args),
        Command::Export(args) => DatabaseCommand::Export(args),
        Command::Opc { output, command } => DatabaseCommand::Opc { output, command },
    };

    match db::open(&db_path, user_templates, retention_days).await {
        Err(e) => fail(&e, output_format),
        Ok(pool) => {
            let result: anyhow::Result<ExitCode> = match command {
                DatabaseCommand::Tune(args) => {
                    commands::tune::run_with_ctrl_c(&pool, *args, &config, &mut ctrl_c)
                        .await
                        .map(tune_outcome_exit_code)
                }
                DatabaseCommand::Simulate(args) => commands::tune::run_with_ctrl_c(
                    &pool,
                    args.into_tune_args(),
                    &config,
                    &mut ctrl_c,
                )
                .await
                .map(tune_outcome_exit_code),
                DatabaseCommand::Template(command) => commands::template::run(&pool, command)
                    .await
                    .map(|()| ExitCode::SUCCESS),
                DatabaseCommand::History(command) => {
                    commands::history::run(&pool, command, &config)
                        .await
                        .map(|()| ExitCode::SUCCESS)
                }
                DatabaseCommand::RestoreLoop(args) => {
                    commands::recovery::run(&pool, args, &mut ctrl_c).await
                }
                DatabaseCommand::Export(args) => commands::export::run(&pool, args)
                    .await
                    .map(|()| ExitCode::SUCCESS),
                DatabaseCommand::Opc { output, command } => {
                    commands::opc::run_with_output(&pool, command, &config, output)
                        .await
                        .map(|()| ExitCode::SUCCESS)
                }
            };
            match result {
                Ok(code) => code,
                Err(e) => fail(&e, output_format),
            }
        }
    }
}

/// Maps a completed `tune`/`simulate` invocation's [`commands::tune::TuneOutcome`] to a
/// process exit code -- the one place [`EXIT_ABORTED`]/[`EXIT_WRITE_BACK_FAILED`] are chosen.
fn tune_outcome_exit_code(outcome: commands::tune::TuneOutcome) -> ExitCode {
    match outcome {
        commands::tune::TuneOutcome::Completed => ExitCode::SUCCESS,
        commands::tune::TuneOutcome::Aborted => ExitCode::from(EXIT_ABORTED),
        commands::tune::TuneOutcome::TimedOut => ExitCode::from(EXIT_TIMED_OUT),
        commands::tune::TuneOutcome::WriteBackFailed => ExitCode::from(EXIT_WRITE_BACK_FAILED),
        commands::tune::TuneOutcome::PoorQuality => ExitCode::from(EXIT_POOR_QUALITY),
        commands::tune::TuneOutcome::ActuationFailed => ExitCode::from(EXIT_ACTUATION_FAILED),
        commands::tune::TuneOutcome::RestoreIncomplete => ExitCode::from(EXIT_RESTORE_INCOMPLETE),
    }
}

fn fail(err: &anyhow::Error, format: OutputFormat) -> ExitCode {
    eprintln!("{}", output::format_error(err, format));
    ExitCode::from(EXIT_FAILURE)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::args::{Command, ControllerTypeArg, DriverKindArg, ProcessTypeArg, TuneArgs};
    use clap::Parser;
    use std::path::PathBuf;

    fn temp_db_path() -> (tempfile::TempDir, PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("bhtune.db");
        (dir, path)
    }

    #[tokio::test]
    async fn run_with_cli_returns_failure_for_pre_squash_migration_history() {
        use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

        let (dir, db) = temp_db_path();
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                SqliteConnectOptions::new()
                    .filename(&db)
                    .create_if_missing(true),
            )
            .await
            .unwrap();
        sqlx::query(
            "CREATE TABLE _sqlx_migrations (\
                version BIGINT PRIMARY KEY, description TEXT NOT NULL, \
                installed_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, \
                success BOOLEAN NOT NULL, checksum BLOB NOT NULL, execution_time BIGINT NOT NULL\
            )",
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query(
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) \
             VALUES (1, 'initial schema', TRUE, zeroblob(48), 0)",
        )
        .execute(&pool)
        .await
        .unwrap();
        pool.close().await;
        let config = dir.path().join("bhtune.toml");
        std::fs::write(&config, "").unwrap();

        let exit_code = run_with_cli(Cli {
            db: Some(db.clone()),
            config: Some(config),
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: Some(dir.path().join("logs")),
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        })
        .await;

        assert_eq!(exit_code, ExitCode::FAILURE);
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(SqliteConnectOptions::new().filename(&db).read_only(true))
            .await
            .unwrap();
        let migrated_tables: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM sqlite_schema WHERE type = 'table' AND name = 'tune_runs'",
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(migrated_tables, 0);
    }

    #[tokio::test]
    async fn run_with_cli_config_load_failure_is_exit_failure() {
        // An existing *file* occupying where a parent directory needs to go is a hard,
        // portable error: `db::ensure_parent_dir`'s `create_dir_all` auto-creates a merely
        // *missing* directory tree (deliberate first-run UX, see that function's doc
        // comment) on every platform, so a bare nonexistent path is not reliably a failure
        // trigger at all -- confirmed by hand, it does not fail on Linux either. What
        // `create_dir_all` can never do on any OS is turn an existing regular file into a
        // directory, so nesting the DB path under a plain file forces a portable, guaranteed
        // failure. (An earlier version of this test used a hardcoded Unix-style absolute
        // path like `/nonexistent-dir/bhtune.db`, relying on root-owned `/` rejecting
        // directory creation for an unprivileged user -- that's a Linux permissions quirk,
        // not a portable one: a leading `/`/`\` with no drive letter resolves relative to
        // the current drive on Windows, and the `windows` CI job caught it landing somewhere
        // writable there instead of failing.)
        let dir = tempfile::tempdir().unwrap();
        let blocker = dir.path().join("blocker");
        std::fs::write(&blocker, b"not a directory").unwrap();
        let cli = Cli {
            db: Some(blocker.join("bhtune.db")),
            config: None,
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::FAILURE);
    }

    #[tokio::test]
    async fn run_with_cli_explicit_config_path_failure_is_exit_failure() {
        // An explicit `--config` path that doesn't exist is a hard error (unlike
        // auto-discovery, which silently falls back to defaults) -- confirms `run_with_cli`
        // surfaces `config::load_config`'s error before ever touching the database.
        let cli = Cli {
            db: None,
            config: Some(PathBuf::from("/nonexistent/bhtune.toml")),
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::FAILURE);
    }

    #[tokio::test]
    async fn run_with_cli_templates_load_failure_is_exit_failure() {
        // An explicit `--templates` path that doesn't exist is a hard error (unlike
        // auto-discovery, which is not an error) -- confirms `run_with_cli` surfaces
        // `config::load_user_templates`'s error before ever calling `db::open`.
        let (_dir, db) = temp_db_path();
        let cli = Cli {
            db: Some(db),
            config: None,
            templates: Some(PathBuf::from("/nonexistent/templates.toml")),
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::FAILURE);
    }

    #[tokio::test]
    async fn run_with_cli_success_is_exit_success() {
        let (_dir, db) = temp_db_path();
        let cli = Cli {
            db: Some(db),
            config: None,
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::SUCCESS);
    }

    #[tokio::test]
    async fn check_does_not_create_or_bootstrap_a_missing_database() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("missing.db");
        let cli = Cli {
            db: Some(db.clone()),
            config: None,
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Check(crate::args::CheckArgs {
                tune: TuneArgs {
                    tagname: "Sim.Loop1.PV".to_string(),
                    template: "Yokogawa CentumVP".to_string(),
                    process_type: ProcessTypeArg::Flow,
                    controller_type: ControllerTypeArg::Pi,
                    relay_amp: 10.0,
                    cycles_skip: None,
                    cycles_count: Some(2),
                    noise_protection_secs: Some(0),
                    mrft_delay: 0,
                    driver: DriverKindArg::Simulator,
                    bridge_host: None,
                    server: None,
                    sim_model: crate::args::SimulatorModelArg::Fopdt,
                    sim_gain: 1.0,
                    sim_tau: 0.01,
                    sim_tau2: None,
                    sim_dead_time: 0.025,
                    sim_noise: 0.0,
                    sim_seed: 0,
                    sim_initial_pv: 50.0,
                    sim_initial_mv: 50.0,
                    pv_range_high: Some(100.0),
                    pv_range_low: Some(0.0),
                    mv_range_high: Some(100.0),
                    mv_range_low: Some(0.0),
                    direction: Some(crate::args::DirectionArg::Reverse),
                    tag_overrides: None,
                    poll_interval_ms: 5,
                    timeout_secs: 5,
                    notes: None,
                    yes: false,
                    write_pid: None,
                    op_timeout_secs: 30,
                    restore_timeout_secs: 30,
                    output: OutputFormat::Json,
                },
                strict: false,
            }),
        };

        assert_eq!(run_with_cli(cli).await, ExitCode::SUCCESS);
        assert!(!db.exists());
    }

    #[tokio::test]
    async fn check_returns_exit_failure_when_opc_server_is_missing() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("missing.db");
        let config = dir.path().join("bhtune.toml");
        std::fs::write(&config, "").unwrap();
        let cli = Cli::try_parse_from([
            "bhtune".to_string(),
            "--db".to_string(),
            db.display().to_string(),
            "--config".to_string(),
            config.display().to_string(),
            "check".to_string(),
            "--driver".to_string(),
            "opcda".to_string(),
            "--tagname".to_string(),
            "Area1.LIC101.PV".to_string(),
            "--template".to_string(),
            "Yokogawa CentumVP".to_string(),
            "--process-type".to_string(),
            "flow".to_string(),
            "--controller-type".to_string(),
            "pi".to_string(),
            "--relay-amp".to_string(),
            "5".to_string(),
            "--output".to_string(),
            "json".to_string(),
        ])
        .unwrap();

        assert_eq!(run_with_cli(cli).await, ExitCode::from(EXIT_FAILURE));
        assert!(!db.exists());
    }

    #[tokio::test]
    async fn check_returns_exit_failure_when_read_only_database_open_fails() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path();
        let config = dir.path().join("bhtune.toml");
        std::fs::write(&config, "").unwrap();
        let cli = Cli::try_parse_from([
            "bhtune".to_string(),
            "--db".to_string(),
            db.display().to_string(),
            "--config".to_string(),
            config.display().to_string(),
            "check".to_string(),
            "--driver".to_string(),
            "simulator".to_string(),
            "--tagname".to_string(),
            "Sim.Loop1.PV".to_string(),
            "--template".to_string(),
            "Yokogawa CentumVP".to_string(),
            "--process-type".to_string(),
            "flow".to_string(),
            "--controller-type".to_string(),
            "pi".to_string(),
            "--relay-amp".to_string(),
            "5".to_string(),
            "--output".to_string(),
            "json".to_string(),
        ])
        .unwrap();

        assert_eq!(run_with_cli(cli).await, ExitCode::from(EXIT_FAILURE));
        assert!(db.is_dir());
    }

    #[tokio::test]
    async fn run_with_cli_command_error_is_exit_failure() {
        let (_dir, db) = temp_db_path();
        let cli = Cli {
            db: Some(db),
            config: None,
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Tune(TuneArgs {
                tagname: "Unit1.LIC101.PV".to_string(),
                template: "Nonexistent Template".to_string(),
                process_type: ProcessTypeArg::Flow,
                controller_type: ControllerTypeArg::Pi,
                relay_amp: 10.0,
                cycles_skip: None,
                cycles_count: None,
                noise_protection_secs: None,
                mrft_delay: 0,
                driver: DriverKindArg::Simulator,
                bridge_host: None,
                server: None,
                sim_model: crate::args::SimulatorModelArg::Fopdt,
                sim_gain: 1.0,
                sim_tau: 2.0,
                sim_tau2: None,
                sim_dead_time: 5.0,
                sim_noise: 0.0,
                sim_seed: 0,
                sim_initial_pv: 50.0,
                sim_initial_mv: 50.0,
                pv_range_high: Some(100.0),
                pv_range_low: Some(0.0),
                mv_range_high: Some(100.0),
                mv_range_low: Some(0.0),
                direction: Some(crate::args::DirectionArg::Reverse),
                tag_overrides: None,
                poll_interval_ms: 800,
                // Keep this dispatch test bounded even if a mutation prevents the
                // simulator from completing.
                timeout_secs: 30,
                notes: None,
                yes: false,
                write_pid: None,
                op_timeout_secs: 30,
                restore_timeout_secs: 30,
                output: OutputFormat::Table,
            }),
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::FAILURE);
    }

    #[test]
    fn fail_prints_and_returns_exit_failure_in_table_format() {
        let err = anyhow::anyhow!("boom");
        assert_eq!(fail(&err, OutputFormat::Table), ExitCode::FAILURE);
    }

    #[test]
    fn fail_returns_exit_failure_in_json_format_too() {
        // `fail`'s exit code is always `EXIT_FAILURE` regardless of the requested output
        // format -- only the printed message shape changes (see `output::format_error`).
        let err = anyhow::anyhow!("boom");
        assert_eq!(fail(&err, OutputFormat::Json), ExitCode::FAILURE);
    }

    #[test]
    fn tune_outcome_exit_code_maps_every_variant() {
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::Completed),
            ExitCode::SUCCESS
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::Aborted),
            ExitCode::from(EXIT_ABORTED)
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::TimedOut),
            ExitCode::from(EXIT_TIMED_OUT)
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::WriteBackFailed),
            ExitCode::from(EXIT_WRITE_BACK_FAILED)
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::PoorQuality),
            ExitCode::from(EXIT_POOR_QUALITY)
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::ActuationFailed),
            ExitCode::from(EXIT_ACTUATION_FAILED)
        );
        assert_eq!(
            tune_outcome_exit_code(commands::tune::TuneOutcome::RestoreIncomplete),
            ExitCode::from(EXIT_RESTORE_INCOMPLETE)
        );
    }

    #[test]
    fn check_failure_uses_exit_code_eight() {
        assert_eq!(EXIT_CHECK_FAILED, 8);
        assert_eq!(ExitCode::from(EXIT_CHECK_FAILED), ExitCode::from(8));
    }

    /// Every `SimulateArgs` field explicitly set to a fast-converging demo run (mirroring
    /// `commands::tune::tests::fast_simulator_args`), so `Command::Simulate`'s dispatch test
    /// below finishes in well under a second rather than using the real 800 ms default.
    fn fast_simulate_args() -> crate::args::SimulateArgs {
        crate::args::SimulateArgs {
            tagname: "Sim.Loop1.PV".to_string(),
            template: "Yokogawa CentumVP".to_string(),
            process_type: ProcessTypeArg::Flow,
            controller_type: ControllerTypeArg::Pi,
            relay_amp: 10.0,
            cycles_skip: Some(1),
            cycles_count: Some(2),
            noise_protection_secs: Some(0),
            mrft_delay: 0,
            sim_model: crate::args::SimulatorModelArg::Fopdt,
            sim_gain: 1.0,
            sim_tau: 0.01,
            sim_tau2: None,
            sim_dead_time: 0.025,
            sim_noise: 0.0,
            sim_seed: 0,
            sim_initial_pv: 50.0,
            sim_initial_mv: 50.0,
            poll_interval_ms: 5,
            // Keep this dispatch test bounded even if a mutation prevents the
            // simulator from completing.
            timeout_secs: 5,
            notes: Some("dispatch test".to_string()),
            yes: false,
            write_pid: None,
            op_timeout_secs: 30,
            restore_timeout_secs: 30,
            output: OutputFormat::Table,
        }
    }

    #[tokio::test]
    async fn run_with_cli_dispatches_simulate_history_export_and_opc() {
        let (_dir, db) = temp_db_path();

        assert_eq!(
            run_with_cli(Cli {
                db: Some(db.clone()),
                config: None,
                templates: None,
                retention_days: None,
                log_level: None,
                log_dir: None,
                log_format: None,
                log_rotation: None,
                command: Command::Simulate(fast_simulate_args()),
            })
            .await,
            ExitCode::SUCCESS
        );

        // Look the run up directly so `History`/`Export` dispatch against a real run id
        // rather than a placeholder that would only exercise their own error paths.
        let pool = bhtune_db::connect(&db).await.unwrap();
        let runs = bhtune_db::models::TuneRunRow::list(
            &pool,
            &bhtune_db::models::TuneRunFilter::default(),
            bhtune_db::models::Pagination::first(1),
        )
        .await
        .unwrap();
        let run_id = runs[0].id;
        pool.close().await;

        assert_eq!(
            run_with_cli(Cli {
                db: Some(db.clone()),
                config: None,
                templates: None,
                retention_days: None,
                log_level: None,
                log_dir: None,
                log_format: None,
                log_rotation: None,
                command: Command::History {
                    command: crate::args::HistoryCommand::Show {
                        run_id,
                        output: OutputFormat::Table,
                    },
                },
            })
            .await,
            ExitCode::SUCCESS
        );

        assert_eq!(
            run_with_cli(Cli {
                db: Some(db.clone()),
                config: None,
                templates: None,
                retention_days: None,
                log_level: None,
                log_dir: None,
                log_format: None,
                log_rotation: None,
                command: Command::Export(crate::args::ExportArgs {
                    run_id,
                    format: crate::args::ExportFormat::Json,
                    output: None,
                }),
            })
            .await,
            ExitCode::SUCCESS
        );

        // `Command::Opc`'s own subcommand behavior is already covered directly in
        // `commands::opc`'s tests; here we only need to prove the dispatch arm is reached —
        // an unreachable gateway host fails promptly and still counts as "dispatched".
        assert_eq!(
            run_with_cli(Cli {
                db: Some(db.clone()),
                config: None,
                templates: None,
                retention_days: None,
                log_level: None,
                log_dir: None,
                log_format: None,
                log_rotation: None,
                command: Command::Opc {
                    output: OutputFormat::Table,
                    command: crate::args::OpcCommand::Read {
                        bridge_host: Some("127.0.0.1:1".to_string()),
                        server: Some("Sim.Server".to_string()),
                        tags: vec!["Unit1.LIC101.PV".to_string()],
                    },
                },
            })
            .await,
            ExitCode::FAILURE
        );

        assert_eq!(
            run_with_cli(Cli {
                db: Some(db),
                config: None,
                templates: None,
                retention_days: None,
                log_level: None,
                log_dir: None,
                log_format: None,
                log_rotation: None,
                command: Command::RestoreLoop(crate::args::RestoreLoopArgs {
                    run_id: 999_999,
                    bridge_host: None,
                    server: None,
                    yes: true,
                    output: OutputFormat::Table,
                }),
            })
            .await,
            ExitCode::FAILURE
        );
    }

    #[tokio::test]
    async fn run_with_cli_resolves_db_path_from_config_file_when_cli_flag_is_unset() {
        let (_dir, db) = temp_db_path();
        let mut config_file = tempfile::NamedTempFile::new().unwrap();
        use std::io::Write;
        writeln!(config_file, "db = {:?}", db.to_str().unwrap()).unwrap();

        let cli = Cli {
            db: None,
            config: Some(config_file.path().to_path_buf()),
            templates: None,
            retention_days: None,
            log_level: None,
            log_dir: None,
            log_format: None,
            log_rotation: None,
            command: Command::Template {
                command: crate::args::TemplateCommand::List,
            },
        };
        assert_eq!(run_with_cli(cli).await, ExitCode::SUCCESS);
        assert!(db.exists());
    }

    #[test]
    fn startup_config_errors_use_the_requested_failure_format() {
        let missing = std::path::Path::new("config-that-does-not-exist.toml");
        assert_eq!(
            load_startup_config(Some(missing), OutputFormat::Table),
            Err(ExitCode::FAILURE)
        );
    }

    #[cfg(test)]
    mod config_example_tests {
        use crate::config::{
            BhtuneConfig, DemoPolicy, ServerMode, resolve_demo_policy_from_config,
        };

        #[test]
        fn example_config_declares_the_approved_demo_contract() {
            let config: BhtuneConfig =
                toml::from_str(include_str!("../bhtune.example.toml")).unwrap();
            assert_eq!(config.server_mode, Some(ServerMode::Full));
            assert_eq!(
                resolve_demo_policy_from_config(&config).unwrap(),
                DemoPolicy::default()
            );
        }
    }
}
