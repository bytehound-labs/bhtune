import type { Page, Route } from "@playwright/test";
import type { components } from "../../src/api/schema";

type SearchIndexStatus = components["schemas"]["OpcSearchIndexStatusResponse"];

const template = {
  name: "Yokogawa CentumVP",
  versions: ["R5", "R6"],
  description: "Yokogawa CentumVP tag conventions.",
  source: "CentumVP field mapping reference",
  process_variable_suffix: "PV",
  manipulated_variable_suffix: "OUT",
  setpoint_variable_suffix: "SP",
  upper_pv_range_suffix: "PV_HI",
  lower_pv_range_suffix: "PV_LO",
  upper_mv_range_suffix: "OUT_HI",
  lower_mv_range_suffix: "OUT_LO",
  controller_mode_suffix: "MODE",
  mode_manual_value: "MAN",
  mode_auto_value: "AUT",
  mode_attribute_suffix: "MODE_ATTR",
  mode_attribute_program_value: "PRG",
  controller_direction_suffix: "DIR",
  controller_action_direct_value: "1",
  proportional_constant_suffix: "P",
  integral_constant_suffix: "I",
  derivative_constant_suffix: "D",
  proportional_type: "gain",
  integral_type: "reset_time",
  derivative_type: "derivative_time",
  integral_unit: "minutes",
  derivative_unit: "minutes",
  pid_rounding: { kind: "decimal_places", digits: 1 },
  revert_mode: true,
};

const userTemplate = {
  ...template,
  name: "Example Template",
  versions: ["1.0"],
  description: "A user-owned example template for documentation.",
  source: "Documentation fixture",
  origin: "user",
  pid_rounding: { kind: "significant_digits", digits: 3 },
};

const templates = [
  { ...template, origin: "builtin" },
  {
    ...template,
    name: "Allen-Bradley PlantPAx",
    pid_rounding: { kind: "significant_digits", digits: 3 },
    versions: ["3.0", "3.5", "4.0"],
    description: "Allen-Bradley PlantPAx tag conventions.",
    process_variable_suffix: "PV",
    origin: "builtin",
  },
  {
    ...template,
    name: "Honeywell Experion",
    pid_rounding: { kind: "significant_digits", digits: 3 },
    versions: ["R400", "R410", "R430"],
    description: "Honeywell Experion tag conventions.",
    origin: "builtin",
  },
  userTemplate,
];

const capabilities = {
  mode: "full",
  demo: false,
  drivers: ["opcda", "simulator"],
  actions: {
    browse_opc: true,
    cancel_run: true,
    delete_run: true,
    edit_notes: true,
    export_run: true,
    list_history: true,
    manage_config: true,
    manage_templates: true,
    revert_pid: true,
    start_opcda_tune: true,
    start_simulator_tune: true,
    stream_run: true,
    write_pid: true,
  },
  security: {
    allowed_origin: "http://127.0.0.1:18787",
    exact_origin_required_for_mutations: false,
    https_required: false,
    loopback_http_allowed: true,
    trusted_proxy_configured: false,
    forwarded_client_ip_header: null,
    cookie: null,
  },
};

const demoCapabilities = {
  mode: "demo",
  demo: true,
  drivers: ["simulator"],
  actions: {
    browse_opc: false,
    cancel_run: true,
    delete_run: true,
    edit_notes: false,
    export_run: true,
    list_history: true,
    manage_config: false,
    manage_templates: false,
    revert_pid: false,
    start_opcda_tune: false,
    start_simulator_tune: true,
    stream_run: true,
    write_pid: false,
  },
  security: {
    allowed_origin: "https://127.0.0.1:18789",
    exact_origin_required_for_mutations: true,
    https_required: true,
    loopback_http_allowed: true,
    trusted_proxy_configured: false,
    forwarded_client_ip_header: null,
    cookie: {
      name: "__Host-bhtune_demo_session",
      path: "/",
      same_site: "Strict",
      max_age_secs: 86400,
      http_only: true,
      secure: true,
    },
  },
  restrictions: {
    simulator_only: true,
    built_in_templates_only: true,
    custom_tag_mappings_allowed: false,
    direction_must_match_process_gain: false,
    fixed_tag_name: true,
    notes_allowed: false,
    automatic_pid_write_allowed: false,
    post_run_pid_write_allowed: false,
  },
  quotas: {
    accepted_start_window_secs: 600,
    accepted_starts_per_client_ip: 6,
    accepted_starts_per_token: 6,
    max_active_runs_global: 8,
    max_active_runs_per_visitor: 1,
    max_runs_per_session: 10,
    max_json_body_bytes: 32768,
    max_sse_global: 32,
    max_sse_per_visitor: 2,
    max_tune_run_rows_global: 5000,
    ordinary_request_concurrency: 64,
    ordinary_request_timeout_secs: 10,
    retained_runs_per_visitor: 10,
    sse_lifetime_secs: 45,
  },
  demo_policy: {
    accepted_start_window_secs: 600,
    accepted_starts_per_client_ip: 6,
    accepted_starts_per_token: 6,
    cleanup_interval_secs: 300,
    max_active_runs_global: 8,
    max_active_runs_per_visitor: 1,
    max_runs_per_session: 10,
    max_json_body_bytes: 32768,
    max_sse_global: 32,
    max_sse_per_visitor: 2,
    max_tune_run_rows_global: 5000,
    ordinary_request_concurrency: 64,
    ordinary_request_timeout_secs: 10,
    poll_interval_ms: 200,
    retained_runs_per_visitor: 10,
    run_timeout_secs: 30,
    session_ttl_secs: 86400,
    sse_lifetime_secs: 45,
  },
  simulator: {
    template: "Yokogawa CentumVP",
    tag_name: "Simulator",
    templates: ["Yokogawa CentumVP"],
    process_types: ["flow", "pressure_line", "pressure_vessel", "level"],
    controller_types: ["p", "pi"],
    compatibility: [
      { process_type: "flow", controller_types: ["p", "pi"] },
      { process_type: "pressure_line", controller_types: ["p", "pi"] },
      { process_type: "pressure_vessel", controller_types: ["p", "pi"] },
      { process_type: "level", controller_types: ["p", "pi"] },
    ],
    process_presets: [
      {
        process_type: "flow",
        sim_model: "fopdt",
        sim_gain: 1,
        sim_tau: 0.5,
        sim_tau2: null,
        sim_dead_time: 1,
        cycles_skip: 1,
        cycles_count: 2,
        noise_protection_secs: 0,
      },
      {
        process_type: "pressure_line",
        sim_model: "fopdt",
        sim_gain: 1.5,
        sim_tau: 0.8,
        sim_tau2: null,
        sim_dead_time: 0.6,
        cycles_skip: 1,
        cycles_count: 2,
        noise_protection_secs: 0,
      },
      {
        process_type: "pressure_vessel",
        sim_model: "integrating_sopdt",
        sim_gain: 0.8,
        sim_tau: 0.4,
        sim_tau2: null,
        sim_dead_time: 0.3,
        cycles_skip: 1,
        cycles_count: 1,
        noise_protection_secs: 0,
      },
      {
        process_type: "level",
        sim_model: "integrating_sopdt",
        sim_gain: 0.5,
        sim_tau: 0.6,
        sim_tau2: null,
        sim_dead_time: 0.4,
        cycles_skip: 1,
        cycles_count: 1,
        noise_protection_secs: 0,
      },
    ],
    defaults: {
      template: "Yokogawa CentumVP",
      tag_name: "Simulator",
      controller_type: "pi",
      direction: "reverse",
      poll_interval_ms: 200,
      run_timeout_secs: 30,
      relay_amp: 10,
      cycles_skip: 1,
      cycles_count: 2,
      noise_protection_secs: 0,
      sim_gain: 1,
      sim_model: "fopdt",
      sim_tau: 0.5,
      sim_tau2: null,
      sim_dead_time: 1,
      sim_noise: 0,
      sim_seed: 0,
      sim_initial_pv: 50,
      sim_initial_mv: 50,
      pv_range: { min: 0, max: 100 },
      mv_range: { min: 0, max: 100 },
    },
    limits: {
      relay_amp: { min: 1, max: 20 },
      cycles_skip: { min: 0, max: 2 },
      cycles_count: { min: 1, max: 3 },
      noise_protection_secs: { min: 0, max: 3 },
      sim_gain: { min: 0.1, max: 5, absolute_min: null },
      sim_tau: { min: 0.05, max: 5 },
      sim_tau2: { min: 0.05, max: 5 },
      sim_dead_time: { min: 0, max: 2 },
      sim_seed: { min: 0, max: 4294967295 },
      range_endpoint: { min: -1000, max: 1000 },
      range_span: { min: 1, max: 1000 },
      max_noise_fraction_of_pv_span: 0.05,
    },
  },
};

const config = {
  config_path: "/home/operator/.config/bhtune/bhtune.toml",
  backup_path: null,
  revision: "docs-fixture-revision",
  effective: {
    allow_uncertain_quality: true,
    retention_days: 90,
    tuning: {
      mrft_delay_secs: 5,
      poll_interval_ms: 800,
      timeout_secs: 3600,
      op_timeout_secs: 30,
      restore_timeout_secs: 30,
    },
  },
  source: {
    allow_uncertain_quality: "default",
    retention_days: "bhtune.toml",
    tuning: {
      mrft_delay_secs: "default",
      poll_interval_ms: "default",
      timeout_secs: "default",
      op_timeout_secs: "default",
      restore_timeout_secs: "default",
    },
  },
  toml: {
    allow_uncertain_quality: true,
    retention_days: 90,
    tuning: {
      mrft_delay_secs: null,
      poll_interval_ms: null,
      timeout_secs: null,
      op_timeout_secs: null,
      restore_timeout_secs: null,
    },
  },
};

const initialReadings = {
  controller_direction: "reverse",
  mode_attribute_raw: "PRG",
  mode_raw: "AUT",
  mv_ini: 50,
  mv_range_high: 100,
  mv_range_low: 0,
  pv_ini: 50,
  pv_range_high: 100,
  pv_range_low: 0,
  setpoint_ini: 50,
};

const configSnapshot = {
  controller_type: "pi",
  mrft_delay_secs: 5,
  noise_protection_secs: 0,
  num_cycles_count: 2,
  num_cycles_skip: 1,
  process_type: "flow",
  relay_amp_percent: 10,
};

const sample = (
  tickIndex: number,
  pv: number,
  mv: number,
  elapsedMs = tickIndex * 1000,
) => ({
  tick_index: tickIndex,
  pv_quality: "good",
  sample: {
    pv,
    time: new Date(Date.UTC(2025, 0, 1) + elapsedMs).toISOString(),
  },
  state: {
    counter_all_switches: tickIndex,
    cycles_completed: Math.floor(tickIndex / 2),
    cycles_remaining: Math.max(0, 2 - Math.floor(tickIndex / 2)),
    hysteresis: 1,
    mv_sign_next_step: tickIndex % 2 === 0 ? 1 : -1,
    mv_value_current: mv,
  },
});

const GIF_DEMO_SAMPLE_COUNT = 120;

function buildGifDemoSamples() {
  const samples: ReturnType<typeof sample>[] = [];
  const step = 1 - Math.exp(-1 / 6);
  let pv = 50;
  for (let tick = 0; tick < GIF_DEMO_SAMPLE_COUNT; tick += 1) {
    const mv =
      tick === 0 || tick >= GIF_DEMO_SAMPLE_COUNT - 2
        ? 50
        : Math.floor((tick - 1) / 20) % 2 === 0
          ? 60
          : 40;
    if (tick > 0) {
      const target = 50 + 0.9 * (mv - 50);
      pv = Math.round((pv + step * (target - pv)) * 100) / 100;
    }
    const cyclesCompleted = Math.max(0, Math.min(2, Math.floor(tick / 40) - 1));
    const base = sample(tick, pv, mv);
    samples.push({
      ...base,
      state: {
        counter_all_switches: Math.floor(tick / 20),
        cycles_completed: cyclesCompleted,
        cycles_remaining: 2 - cyclesCompleted,
        hysteresis: 1,
        mv_sign_next_step: Math.floor(tick / 20) % 2 === 0 ? 1 : -1,
        mv_value_current: mv,
      },
    });
  }
  return samples;
}

export const gifDemoSamples = buildGifDemoSamples();

const completedRun = {
  id: 4242,
  tag_name: "Area01.FIC101.PV",
  driver: "opcda",
  outcome: "completed",
  started_at: "2025-01-01T00:00:00.000Z",
  completed_at: "2025-01-01T00:02:00.000Z",
  config: configSnapshot,
  initial_readings: initialReadings,
  template_name: "Yokogawa CentumVP",
  template_origin: "builtin",
  pid_rounding: { kind: "decimal_places", digits: 1 },
  allow_uncertain_quality: true,
  notes: "Review the moderate response before applying it to the loop.",
  opc_server: "Yokogawa.Example",
  bridge_host: "gateway.example:7600",
  pid_constant_tags: {
    proportional: "Area01.FIC101.P",
    integral: "Area01.FIC101.I",
    derivative: "Area01.FIC101.D",
  },
  pid_parameter_labels: {
    proportional: "Kp",
    integral: "Ti",
    derivative: "Td",
  },
  original_request: null,
  restore_status: "confirmed",
  restore_detail: "All original loop values restored and verified.",
  failure_reason: null,
  effective_tuning: {
    mrft_delay_secs: 5,
    poll_interval_ms: 800,
    timeout_secs: 3600,
    op_timeout_secs: 30,
    restore_timeout_secs: 30,
  },
  results: [
    {
      response_level: "aggressive",
      status: "valid",
      kp: 1.45,
      ti_minutes: 0.42,
      td_minutes: 0,
      proportional: 1.45,
      integral: 0.42,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "aggressive",
        proportional: { value: 1.5, display: "1.5" },
        integral: { value: 0.4, display: "0.4" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
    {
      response_level: "moderate",
      status: "valid",
      kp: 1.12,
      ti_minutes: 0.58,
      td_minutes: 0,
      proportional: 1.12,
      integral: 0.58,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "moderate",
        proportional: { value: 1.1, display: "1.1" },
        integral: { value: 0.6, display: "0.6" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
    {
      response_level: "sluggish",
      status: "valid",
      kp: 0.84,
      ti_minutes: 0.82,
      td_minutes: 0,
      proportional: 0.84,
      integral: 0.82,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "sluggish",
        proportional: { value: 0.8, display: "0.8" },
        integral: { value: 0.8, display: "0.8" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
  ],
  writes: [
    {
      id: 7,
      kind: "write",
      response_level: "moderate",
      written_at: "2025-01-01T00:03:00.000Z",
      success: true,
      error_message: null,
      proportional_written: 1.1,
      integral_written: 0.6,
      derivative_written: 0,
      proportional_readback: 1.1,
      integral_readback: 0.6,
      derivative_readback: 0,
      proportional_previous: 0.9,
      integral_previous: 0.7,
      derivative_previous: 0,
      rollback_state: null,
      rollback_error: null,
    },
  ],
  mv_actuations: [],
  timing_metrics: {
    basis: "live_monotonic",
    requested_interval_ms: 800,
    sample_gap_count: 14,
    mean_sample_gap_ms: 800,
    max_sample_gap_ms: 812,
    missed_poll_opportunity_count: 0,
    measured_oscillation_period_ms: 9600,
    approximate_samples_per_period: 12,
    sampling_adequacy: "adequate",
    poll_latency: {
      pv_read: { count: 15, mean_ms: 12, max_ms: 22 },
      mv_write: { count: 5, mean_ms: 9, max_ms: 15 },
      mv_verification: { count: 0, mean_ms: null, max_ms: null },
      sample_persist: { count: 15, mean_ms: 3, max_ms: 7 },
      tick_work: { count: 15, mean_ms: 18, max_ms: 31 },
    },
  },
  samples: [
    sample(0, 50, 50),
    sample(1, 51.2, 60),
    sample(2, 52.4, 40),
    sample(3, 53.1, 60),
    sample(4, 51.8, 40),
    sample(5, 50.4, 50),
  ],
};

const fullCompletedRun = {
  ...completedRun,
  completed_at: "2025-01-01T00:00:32.264Z",
  config: {
    ...configSnapshot,
    mrft_delay_secs: 0,
    noise_protection_secs: 3,
  },
  initial_readings: {
    ...initialReadings,
    pv_ini: 175,
    pv_range_high: 350,
    setpoint_ini: 175,
  },
  notes: null,
  restore_detail: null,
  effective_tuning: {
    ...completedRun.effective_tuning,
    mrft_delay_secs: 0,
  },
  results: [
    {
      response_level: "aggressive",
      status: "valid",
      kp: 0.6799082,
      ti_minutes: 0.035861094,
      td_minutes: 0,
      proportional: 147.07867,
      integral: 2.1516657,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "aggressive",
        proportional: { value: 147.1, display: "147.1" },
        integral: { value: 2.2, display: "2.2" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
    {
      response_level: "moderate",
      status: "valid",
      kp: 0.4552822,
      ti_minutes: 0.035861094,
      td_minutes: 0,
      proportional: 219.64398,
      integral: 2.1516657,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "moderate",
        proportional: { value: 219.6, display: "219.6" },
        integral: { value: 2.2, display: "2.2" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
    {
      response_level: "sluggish",
      status: "valid",
      kp: 0.34070787,
      ti_minutes: 0.035861094,
      td_minutes: 0,
      proportional: 293.50656,
      integral: 2.1516657,
      derivative: 0,
      invalid_reason: null,
      controller_values: {
        response_level: "sluggish",
        proportional: { value: 293.5, display: "293.5" },
        integral: { value: 2.2, display: "2.2" },
        derivative: { value: 0, display: "0.0" },
      },
      controller_target_error: null,
    },
  ],
  writes: [
    {
      id: 7,
      kind: "write",
      response_level: "moderate",
      written_at: "2025-01-01T00:00:35.015Z",
      success: true,
      error_message: null,
      proportional_written: 219.6,
      integral_written: 2.2,
      derivative_written: 0,
      proportional_readback: 219.6,
      integral_readback: 2.2,
      derivative_readback: 0,
      proportional_previous: 139.1,
      integral_previous: 2.3,
      derivative_previous: 0,
      rollback_state: null,
      rollback_error: null,
    },
  ],
  timing_metrics: {
    basis: "live_monotonic",
    requested_interval_ms: 800,
    sample_gap_count: 18,
    mean_sample_gap_ms: 1444.478777777778,
    max_sample_gap_ms: 3000.164,
    missed_poll_opportunity_count: 7,
    measured_oscillation_period_ms: 6500.500291585922,
    approximate_samples_per_period: 4.500239388484789,
    sampling_adequacy: "marginal",
    poll_latency: {
      pv_read: { count: 19, mean_ms: 996.9438903157894, max_ms: 1010.15302 },
      mv_write: { count: 7, mean_ms: 1004.5861864285716, max_ms: 1024.816452 },
      mv_verification: {
        count: 6,
        mean_ms: 993.3692978333332,
        max_ms: 999.325991,
      },
      sample_persist: {
        count: 19,
        mean_ms: 0.443432894736842,
        max_ms: 0.822709,
      },
      tick_work: {
        count: 19,
        mean_ms: 1367.8787723157895,
        max_ms: 2024.720557,
      },
    },
  },
  samples: [
    sample(0, 175, 60, 3259),
    sample(1, 192.5, 60, 5260),
    sample(2, 205.62, 60, 6259),
    sample(3, 208.9, 40, 7260),
    sample(4, 174.92, 40, 9259),
    sample(5, 148.72, 40, 10259),
    sample(6, 142.17, 60, 11259),
    sample(7, 175.13, 60, 13260),
    sample(8, 201.28, 40, 14262),
    sample(9, 174.44, 40, 16259),
    sample(10, 148.6, 40, 17259),
    sample(11, 142.14, 60, 18259),
    sample(12, 175.12, 60, 20260),
    sample(13, 201.27, 40, 21260),
    sample(14, 174.44, 40, 23260),
    sample(15, 148.6, 50, 24260),
    sample(16, 170.76, 50, 27260),
    sample(17, 173.94, 50, 28271),
    sample(18, 174.73, 50, 29260),
  ],
};

const demoCompletedRun = {
  ...completedRun,
  driver: "simulator",
  tag_name: "Simulator",
  template_origin: "builtin",
  opc_server: null,
  bridge_host: null,
  pid_constant_tags: null,
  writes: [],
  mv_actuations: [],
  notes: null,
  original_request: null,
  timing_metrics: {
    ...completedRun.timing_metrics,
    basis: "simulated_fixed_step",
    requested_interval_ms: 200,
    mean_sample_gap_ms: 200,
    max_sample_gap_ms: 200,
  },
};

const liveRun = {
  ...completedRun,
  outcome: "running",
  completed_at: null,
  results: [],
  writes: [],
  restore_status: null,
  restore_detail: null,
  timing_metrics: null,
  samples: [sample(0, 50, 50), sample(1, 51, 60)],
};

const demoLiveRun = {
  ...demoCompletedRun,
  outcome: "running",
  completed_at: null,
  results: [],
  timing_metrics: null,
  samples: [sample(0, 50, 50), sample(1, 51, 60)],
};

type RunSummarySource = {
  id: number;
  tag_name: string;
  driver: string;
  outcome: string;
  config: { process_type: string };
  started_at: string;
  notes: string | null;
};

const runSummary = (run: RunSummarySource) => ({
  id: run.id,
  tag_name: run.tag_name,
  driver: run.driver,
  outcome: run.outcome,
  process_type: run.config.process_type,
  started_at: run.started_at,
  notes: run.notes,
});

const browseNode = (
  nodeKey: string,
  displayName: string,
  kind: "branch" | "item",
  itemId: string | null = null,
) => ({
  node_key: nodeKey,
  display_name: displayName,
  kind,
  item_id: itemId,
});

const browsePage = (nodes: ReturnType<typeof browseNode>[]) => ({
  session_id: "docs-session",
  nodes,
  next_page_token: null,
  complete: true,
  organization: "hierarchical",
  source: "da2",
  warning: null,
});

const searchIndexStatus: SearchIndexStatus = {
  server: "Yokogawa.Example",
  state: "not_indexed",
  active_generation: 0,
  auto_refresh_enabled: false,
  database_bytes: 0,
  entry_count: 0,
  unique_item_count: 0,
  organization: "hierarchical",
  source: "da2",
  scheduler: {
    circuit_open: false,
    consecutive_failures: 0,
    last_attempt_at: null,
    last_success_at: null,
    last_success_duration_ms: null,
    next_refresh_at: null,
    retry_after: null,
  },
  progress: null,
  started_at: null,
  completed_at: null,
  last_error: null,
};

type FullFixtureState = {
  templates: typeof templates;
  completedRun: typeof fullCompletedRun | null;
  liveRun: typeof liveRun;
  searchIndexStatus: typeof searchIndexStatus;
  deleteAttempts: {
    searchIndex: number;
    run: number;
    template: number;
  };
};

function createFullFixtureState(searchIndexReady = false): FullFixtureState {
  return {
    templates: templates.map((item) => ({ ...item })),
    completedRun: { ...fullCompletedRun },
    liveRun: { ...liveRun, id: 4243 },
    searchIndexStatus: searchIndexReady
      ? {
          ...searchIndexStatus,
          state: "ready",
          active_generation: 7,
          auto_refresh_enabled: true,
          database_bytes: 8192,
          entry_count: 128,
          unique_item_count: 128,
          completed_at: "2025-01-01T00:01:00.000Z",
        }
      : { ...searchIndexStatus },
    deleteAttempts: {
      searchIndex: 0,
      run: 0,
      template: 0,
    },
  };
}

function fulfillJson(route: Route, value: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(value),
  });
}

async function delayForDelete() {
  await new Promise((resolve) => setTimeout(resolve, 350));
}

async function json(page: Page, pattern: string, value: unknown) {
  await page.route(pattern, (route) => fulfillJson(route, value));
}

async function installCommonRoutes(
  page: Page,
  demo: boolean,
  fullState?: FullFixtureState,
) {
  await json(page, "**/api/health", {
    status: "ok",
    version: "0.1.0-docs",
  });
  await json(
    page,
    "**/api/capabilities",
    demo ? demoCapabilities : capabilities,
  );
  await page.route("**/api/templates", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    return fulfillJson(route, fullState?.templates ?? templates);
  });
  await page.route("**/api/runs/draft", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(null),
    }),
  );
  await json(page, "**/api/runs/last-request", null);
  await page.route("**/api/templates/*", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    const path = new URL(route.request().url()).pathname;
    const name = decodeURIComponent(path.slice(path.lastIndexOf("/") + 1));
    const selected = (fullState?.templates ?? templates).find(
      (item) => item.name === name,
    );
    if (!selected) {
      return fulfillJson(route, { error: "Template not found." }, 404);
    }
    return fulfillJson(route, selected);
  });
  await json(page, "**/api/runs/draft", null);
  await json(page, "**/api/runs/last-request", null);
  await json(page, "**/api/config", config);
  await json(page, "**/api/health", { status: "ok", version: "docs-fixture" });
  await page.route("**/api/runs?*", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    const listedRuns = fullState
      ? [
          ...(fullState.completedRun ? [fullState.completedRun] : []),
          fullState.liveRun,
        ]
      : [demoCompletedRun, demoLiveRun];
    return fulfillJson(route, {
      returned: listedRuns.length,
      total: listedRuns.length,
      runs: listedRuns.map((run) => runSummary(run)),
    });
  });
}

export async function installFullRoutes(
  page: Page,
  options: { searchIndexReady?: boolean } = {},
) {
  const state = createFullFixtureState(options.searchIndexReady);
  await installCommonRoutes(page, false, state);
  await json(page, "**/api/opc/servers*", {
    servers: ["Yokogawa.Example", "Kepware.KEPServerEX.V6"],
  });
  await page.route("**/api/opc/search-index/status*", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    return fulfillJson(route, state.searchIndexStatus);
  });
  await page.route("**/api/opc/search-index*", async (route) => {
    if (route.request().method() !== "DELETE") {
      return route.fallback();
    }
    state.deleteAttempts.searchIndex += 1;
    await delayForDelete();
    if (state.deleteAttempts.searchIndex === 1) {
      return fulfillJson(route, { error: "Fixture delete failure." }, 503);
    }
    state.searchIndexStatus = {
      ...state.searchIndexStatus,
      state: "not_indexed",
      active_generation: 0,
      auto_refresh_enabled: false,
      database_bytes: 0,
      entry_count: 0,
      unique_item_count: 0,
      completed_at: null,
    };
    return fulfillJson(route, state.searchIndexStatus);
  });
  await page.route("**/api/opc/browse*", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    const url = new URL(route.request().url());
    const parentNodeKey = url.searchParams.get("parent_node_key");
    const nodes =
      parentNodeKey === "area01"
        ? [
            browseNode("fic101", "Area01.FIC101", "branch"),
            browseNode("pic201", "Area01.PIC201", "branch"),
          ]
        : parentNodeKey === "fic101"
          ? [
              browseNode("pv", "Area01.FIC101.PV", "item", "Area01.FIC101.PV"),
              browseNode(
                "out",
                "Area01.FIC101.OUT",
                "item",
                "Area01.FIC101.OUT",
              ),
              browseNode("sp", "Area01.FIC101.SP", "item", "Area01.FIC101.SP"),
            ]
          : [
              browseNode("area01", "Area01", "branch"),
              browseNode("area02", "Area02", "branch"),
            ];
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(browsePage(nodes)),
    });
  });
  await page.route("**/api/opc/browse/sessions/*", (route) =>
    route.request().method() === "DELETE"
      ? fulfillJson(route, { closed: true })
      : route.fallback(),
  );
  await json(page, "**/api/opc/read*", {
    tag: "Area01.FIC101.OUT",
    value: "42.5",
    quality: "good",
    timestamp: null,
  });
  await page.route("**/api/runs/4242/stream", (route) =>
    route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: [
        `event: initial\ndata: ${JSON.stringify(initialReadings)}\n\n`,
        `event: sample\ndata: ${JSON.stringify(sample(0, 50, 50))}\n\n`,
        `event: sample\ndata: ${JSON.stringify(sample(1, 51, 60))}\n\n`,
      ].join(""),
    }),
  );
  await page.route("**/api/runs/4242", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    if (!state.completedRun) {
      return fulfillJson(route, { error: "Run not found." }, 404);
    }
    return fulfillJson(route, state.completedRun);
  });
  await page.route("**/api/runs/4242", async (route) => {
    if (route.request().method() !== "DELETE") {
      return route.fallback();
    }
    state.deleteAttempts.run += 1;
    await delayForDelete();
    if (state.deleteAttempts.run === 1) {
      return fulfillJson(route, { error: "Fixture delete failure." }, 503);
    }
    state.completedRun = null;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/runs/4243", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    return fulfillJson(route, state.liveRun);
  });
  await page.route("**/api/templates/*", async (route) => {
    if (route.request().method() !== "DELETE") {
      return route.fallback();
    }
    const path = new URL(route.request().url()).pathname;
    const name = decodeURIComponent(path.slice(path.lastIndexOf("/") + 1));
    state.deleteAttempts.template += 1;
    await delayForDelete();
    if (state.deleteAttempts.template === 1) {
      return fulfillJson(route, { error: "Fixture delete failure." }, 503);
    }
    state.templates = state.templates.filter((item) => item.name !== name);
    return route.fulfill({ status: 204 });
  });
}

export async function installDemoRoutes(page: Page, allowedOrigin?: string) {
  await installCommonRoutes(page, true);
  if (allowedOrigin !== undefined) {
    await json(page, "**/api/capabilities", {
      ...demoCapabilities,
      security: {
        ...demoCapabilities.security,
        allowed_origin: allowedOrigin,
      },
    });
  }
  await page.route("**/api/runs/4242", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    return fulfillJson(route, demoCompletedRun);
  });
  await page.route("**/api/runs/4243", (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    return fulfillJson(route, demoLiveRun);
  });
  await page.route("**/api/runs/4242/stream", (route) =>
    route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: [
        `event: initial\ndata: ${JSON.stringify(initialReadings)}\n\n`,
        `event: sample\ndata: ${JSON.stringify(sample(0, 50, 50))}\n\n`,
        `event: sample\ndata: ${JSON.stringify(sample(1, 51, 60))}\n\n`,
      ].join(""),
    }),
  );
}

export const runningFullRun = liveRun;
export const runningDemoRun = demoLiveRun;
export const completedFullRun = completedRun;
export const completedDemoRun = demoCompletedRun;
