use super::super::FORWARDED_CLIENT_IP_HEADER;
use super::super::helpers::{cookie_token, session_cookie_header, token_hash, trusted_proxy};
use super::*;
use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::Request;
use bhtune_core::{ControllerDirection, ControllerType, LoopConfig, LoopTags, ProcessType, Tick};
use bhtune_db::models::{DcsTemplateRow, SampleQuality, TemplateOrigin};
use bhtune_runtime::config::{
    DEMO_COOKIE_NAME, DEMO_CYCLES_COUNT_DEFAULT, DEMO_CYCLES_COUNT_MAX, DEMO_CYCLES_COUNT_MIN,
    DEMO_CYCLES_SKIP_DEFAULT, DEMO_CYCLES_SKIP_MAX, DEMO_CYCLES_SKIP_MIN,
    DEMO_NOISE_PROTECTION_SECS_DEFAULT, DEMO_NOISE_PROTECTION_SECS_MAX,
    DEMO_NOISE_PROTECTION_SECS_MIN, DEMO_RANGE_HIGH, DEMO_RANGE_LOW, DEMO_RELAY_AMP_DEFAULT,
    DEMO_RELAY_AMP_MAX, DEMO_RELAY_AMP_MIN, DEMO_SIM_DEAD_TIME_DEFAULT, DEMO_SIM_GAIN_DEFAULT,
    DEMO_SIM_GAIN_MAX, DEMO_SIM_GAIN_MIN, DEMO_SIM_INITIAL_VALUE_DEFAULT, DEMO_SIM_NOISE_DEFAULT,
    DEMO_SIM_SEED_DEFAULT, DEMO_SIM_SEED_MAX, DEMO_SIM_TAU_DEFAULT, DEMO_TAG_NAME,
    DEMO_TEMPLATE_NAME, DemoPolicy, ServerMode, demo_process_preset,
};
use std::net::SocketAddr;
use tower::ServiceExt;

const DEMO_ORIGIN: &str = "https://demo.test";

fn raw_token(seed: &str) -> String {
    seed.repeat(64 / seed.len())
}

fn cookie(seed: &str) -> String {
    format!("{DEMO_COOKIE_NAME}={}", raw_token(seed))
}

fn with_peer(mut request: Request<Body>, peer: &str) -> Request<Body> {
    request
        .extensions_mut()
        .insert(ConnectInfo::<SocketAddr>(peer.parse().unwrap()));
    request
}

async fn body_text(response: axum::response::Response) -> String {
    String::from_utf8(
        to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap()
}

async fn body_json(response: axum::response::Response) -> serde_json::Value {
    serde_json::from_str(&body_text(response).await).unwrap()
}

fn valid_request(process_type: ProcessType, controller_type: ControllerType) -> serde_json::Value {
    serde_json::json!({
        "tagname": DEMO_TAG_NAME,
        "template": DEMO_TEMPLATE_NAME,
        "process_type": process_type,
        "controller_type": controller_type,
        "relay_amp": DEMO_RELAY_AMP_DEFAULT,
        "cycles_skip": DEMO_CYCLES_SKIP_DEFAULT,
        "cycles_count": DEMO_CYCLES_COUNT_DEFAULT,
        "noise_protection_secs": DEMO_NOISE_PROTECTION_SECS_DEFAULT,
        "driver": "simulator",
        "sim_gain": DEMO_SIM_GAIN_DEFAULT,
        "sim_tau": DEMO_SIM_TAU_DEFAULT,
        "sim_dead_time": DEMO_SIM_DEAD_TIME_DEFAULT,
        "sim_noise": DEMO_SIM_NOISE_DEFAULT,
        "sim_seed": DEMO_SIM_SEED_DEFAULT,
        "sim_initial_pv": DEMO_SIM_INITIAL_VALUE_DEFAULT,
        "sim_initial_mv": DEMO_SIM_INITIAL_VALUE_DEFAULT,
        "pv_range_high": DEMO_RANGE_HIGH,
        "pv_range_low": DEMO_RANGE_LOW,
        "mv_range_high": DEMO_RANGE_HIGH,
        "mv_range_low": DEMO_RANGE_LOW,
        "direction": ControllerDirection::Reverse,
    })
}

async fn seed_owned_run(
    state: &AppState,
    raw_token: &str,
    now: chrono::DateTime<Utc>,
) -> (i64, i64) {
    let session = DemoSessionRow::get_or_create(
        &state.pool,
        &token_hash(raw_token),
        now,
        now + Duration::hours(1),
    )
    .await
    .unwrap();
    let row = DcsTemplateRow::get_by_name(&state.pool, DEMO_TEMPLATE_NAME)
        .await
        .unwrap()
        .unwrap();
    let config = LoopConfig {
        process_type: ProcessType::Flow,
        controller_type: ControllerType::Pi,
        relay_amp_percent: 5.0,
        num_cycles_skip: 1,
        num_cycles_count: 2,
        noise_protection_secs: 0,
        mrft_delay_secs: 0,
    };
    let tags = LoopTags::derive_from_pv_tag(DEMO_TAG_NAME, &row.template);
    let run = TuneRunRow::start_owned(
        &state.pool,
        session.id,
        DEMO_TAG_NAME,
        config,
        row.origin,
        &row.template,
        &tags,
        now,
    )
    .await
    .unwrap();
    (session.id, run.id)
}

async fn insert_one_sample(state: &AppState, run_id: i64, now: chrono::DateTime<Utc>) {
    TuneSampleRow::insert(
        &state.pool,
        run_id,
        0,
        Tick {
            time: now,
            pv: 50.0,
        },
        bhtune_core::MrftState {
            hysteresis: 1.0,
            mv_value_current: 45.0,
            mv_sign_next_step: 1,
            counter_all_switches: 0,
            cycles_completed: 0,
            cycles_remaining: 1,
        },
        SampleQuality::Good,
    )
    .await
    .unwrap();
}

async fn wait_until_inactive(state: &AppState, run_id: i64) {
    tokio::time::timeout(StdDuration::from_secs(2), async {
        while state.active_run.active_run_ids().await.contains(&run_id) {
            tokio::task::yield_now().await;
        }
    })
    .await
    .expect("demo tune task should finish or honour cancellation");
}

#[test]
fn trusted_proxy_and_dedicated_client_ip_rules_fail_closed_and_bucket_ipv6() {
    let peer = "10.0.0.4:443".parse().unwrap();
    assert!(trusted_proxy(peer, Some("10.0.0.4")));
    assert!(!trusted_proxy(peer, Some("10.0.0.5")));
    assert!(trusted_proxy(peer, Some("10.0.0.0/24")));
    assert!(trusted_proxy(peer, Some("0.0.0.0/0")));
    assert!(!trusted_proxy(peer, Some("10.0.1.0/24")));
    assert!(!trusted_proxy(peer, Some("not-a-proxy")));
    assert!(!trusted_proxy(peer, Some("10.0.0.0/not-bits")));
    assert!(!trusted_proxy(peer, Some("2001:db8::/32")));
    assert!(trusted_proxy(
        "[2001:db8::4]:443".parse().unwrap(),
        Some("2001:db8::/32")
    ));
    assert!(trusted_proxy(
        "[2001:db8::4]:443".parse().unwrap(),
        Some("::/0")
    ));
    let mut headers = HeaderMap::new();
    headers.insert(FORWARDED_CLIENT_IP_HEADER, "198.51.100.7".parse().unwrap());
    assert_eq!(
        client_ip(&headers, PeerAddress(peer), Some("10.0.0.0/24")),
        "198.51.100.7"
    );
    assert_eq!(client_ip(&headers, PeerAddress(peer), None), "10.0.0.4");
    headers.insert(
        FORWARDED_CLIENT_IP_HEADER,
        "198.51.100.7, 203.0.113.9".parse().unwrap(),
    );
    assert_eq!(
        client_ip(&headers, PeerAddress(peer), Some("10.0.0.0/24")),
        "10.0.0.4"
    );
    headers.insert(FORWARDED_CLIENT_IP_HEADER, "not-an-ip".parse().unwrap());
    assert_eq!(
        client_ip(&headers, PeerAddress(peer), Some("10.0.0.0/24")),
        "10.0.0.4"
    );
    headers.clear();
    headers.append(FORWARDED_CLIENT_IP_HEADER, "198.51.100.7".parse().unwrap());
    headers.append(FORWARDED_CLIENT_IP_HEADER, "203.0.113.9".parse().unwrap());
    assert_eq!(
        client_ip(&headers, PeerAddress(peer), Some("10.0.0.0/24")),
        "10.0.0.4"
    );
    headers.clear();
    headers.insert("x-forwarded-for", "203.0.113.9".parse().unwrap());
    assert_eq!(
        client_ip(&headers, PeerAddress(peer), Some("10.0.0.0/24")),
        "10.0.0.4"
    );

    let ipv6_peer = PeerAddress("[2001:db8:1:2:1234::1]:443".parse().unwrap());
    assert_eq!(
        client_ip(&HeaderMap::new(), ipv6_peer, None),
        "2001:db8:1:2::/64"
    );
    let mut forwarded_ipv6 = HeaderMap::new();
    forwarded_ipv6.insert(
        FORWARDED_CLIENT_IP_HEADER,
        "2001:db8:abcd:12:ffff::1".parse().unwrap(),
    );
    assert_eq!(
        client_ip(&forwarded_ipv6, PeerAddress(peer), Some("10.0.0.0/24")),
        "2001:db8:abcd:12::/64"
    );
}

#[test]
fn cookie_parser_rejects_ambiguous_or_malformed_values() {
    let mut headers = HeaderMap::new();
    headers.append(
        header::COOKIE,
        format!("ignored; {DEMO_COOKIE_NAME}={}", raw_token("ab"))
            .parse()
            .unwrap(),
    );
    assert_eq!(cookie_token(&headers).unwrap().unwrap(), raw_token("ab"));
    headers.append(
        header::COOKIE,
        format!("{DEMO_COOKIE_NAME}={}", raw_token("cd"))
            .parse()
            .unwrap(),
    );
    assert!(cookie_token(&headers).is_err());

    let mut malformed = HeaderMap::new();
    malformed.insert(
        header::COOKIE,
        format!("{DEMO_COOKIE_NAME}=UPPERCASE").parse().unwrap(),
    );
    assert!(cookie_token(&malformed).is_err());
    malformed.insert(header::COOKIE, HeaderValue::from_bytes(&[0xff]).unwrap());
    assert!(cookie_token(&malformed).is_err());
}

#[test]
fn session_cookie_header_reuses_valid_cookies_and_replaces_missing_or_invalid_ones() {
    let policy = DemoPolicy::default();
    let mut headers = HeaderMap::new();
    let generated = session_cookie_header(&headers, policy).unwrap().unwrap();
    let generated = generated.to_str().unwrap();
    assert!(generated.starts_with(&format!("{DEMO_COOKIE_NAME}=")));
    assert!(generated.contains("HttpOnly"));
    assert!(generated.contains("SameSite=Strict"));

    headers.insert(header::COOKIE, cookie("ab").parse().unwrap());
    assert!(session_cookie_header(&headers, policy).unwrap().is_none());

    headers.insert(
        header::COOKIE,
        format!("{DEMO_COOKIE_NAME}=bad").parse().unwrap(),
    );
    assert!(session_cookie_header(&headers, policy).unwrap().is_some());
}

#[tokio::test]
async fn demo_helpers_map_full_mode_and_capacity_errors() {
    let state = crate::test_support::in_memory_state().await;
    assert!(matches!(ensure_demo(&state), Err(ApiError::NotFound(_))));

    let base = crate::test_support::in_memory_state().await;
    let state = AppState::for_mode(
        base.pool,
        base.config_store,
        ServerMode::Demo,
        DemoPolicy {
            ordinary_request_concurrency: 1,
            ..DemoPolicy::default()
        },
    );
    let ordinary = ordinary_request_permit(&state).unwrap();
    let second = ordinary_request_permit(&state);
    assert!(matches!(second, Err(ApiError::GlobalCapacity { .. })));
    drop(ordinary);

    assert!(matches!(
        prepare_error(
            anyhow::anyhow!("outer").context("demo tune run row limit reached"),
            &state
        ),
        ApiError::GlobalCapacity { .. }
    ));
    assert!(matches!(
        prepare_error(anyhow::anyhow!("ordinary failure"), &state),
        ApiError::Internal(_)
    ));

    assert!(matches!(
        delete_existing_demo_run(&state, 12345, 67890).await,
        Err(ApiError::NotFound(_))
    ));

    let closed = crate::test_support::in_memory_state().await;
    closed.pool.close().await;
    discard_unscheduled_demo_run(&closed, 1, 1).await;
}

#[tokio::test]
async fn shared_routes_require_a_cookie() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let app = crate::build_router(state.clone());
    let shared = app
        .oneshot(Request::get("/api/runs").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(shared.status(), StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn demo_mode_replaces_unavailable_full_api_routes_with_404() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let app = crate::build_router(state);
    let response = app
        .clone()
        .oneshot(
            Request::get("/api/openapi.json")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert!(body_text(response).await.contains("Demo mode"));
}

#[tokio::test]
async fn demo_mode_does_not_mount_preflight_route() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let response = crate::build_router(state)
        .oneshot(with_peer(
            Request::post("/api/runs/preflight")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::METHOD_NOT_ALLOWED);
}

#[tokio::test]
async fn start_requires_peer_connect_info() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let response = crate::build_router(state)
        .oneshot(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert!(body_text(response).await.contains("internal server error"));
}

#[tokio::test]
async fn forbidden_fields_are_rejected_by_presence_before_database_io() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    state.pool.close().await;
    let mut body = valid_request(ProcessType::Flow, ControllerType::Pi);
    body["notes"] = serde_json::Value::Null;
    let request = with_peer(
        Request::post("/api/runs")
            .header(header::ORIGIN, DEMO_ORIGIN)
            .header(header::COOKIE, cookie("ab"))
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .unwrap(),
        "127.0.0.1:12345",
    );
    let response = crate::build_router(state).oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    assert!(String::from_utf8_lossy(&body).contains("'notes'"));
}

#[test]
fn every_process_type_uses_authoritative_controller_compatibility() {
    for process_type in ProcessType::ALL {
        for controller_type in ControllerType::ALL {
            assert_eq!(
                parse_demo_request(valid_request(process_type, controller_type)).is_ok(),
                controller_type.is_allowed_for(process_type),
                "{process_type:?}/{controller_type:?}"
            );
        }
    }
}

#[test]
fn demo_defaults_select_the_model_preset_for_each_process_type() {
    for process_type in ProcessType::ALL {
        let mut value = valid_request(process_type, ControllerType::Pi);
        let object = value.as_object_mut().unwrap();
        object.remove("cycles_skip");
        object.remove("cycles_count");
        object.remove("noise_protection_secs");
        let request = parse_demo_request(value).unwrap();
        let preset = demo_process_preset(process_type);
        assert_eq!(
            bhtune_driver::SimulatorModel::from(request.sim_model),
            preset.model
        );
        assert_eq!(request.sim_tau2, preset.tau2);
        assert_eq!(request.cycles_skip, Some(preset.cycles_skip));
        assert_eq!(request.cycles_count, Some(preset.cycles_count));
    }
}

#[test]
fn demo_rejects_a_model_mismatched_with_process_type() {
    let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
    request["sim_model"] = serde_json::json!("sopdt");
    request["sim_tau2"] = serde_json::json!(0.5);
    let error = parse_demo_request(request).unwrap_err();
    assert!(matches!(error, ApiError::BadRequest(_)));
}

#[test]
fn demo_rejects_missing_sopdt_tau2_and_tau2_on_fopdt() {
    let mut sopdt = valid_request(ProcessType::TemperatureMixing, ControllerType::Pi);
    sopdt["sim_model"] = serde_json::json!("sopdt");
    sopdt["sim_tau2"] = serde_json::Value::Null;
    assert!(matches!(
        parse_demo_request(sopdt),
        Err(ApiError::BadRequest(_))
    ));

    let mut fopdt = valid_request(ProcessType::Flow, ControllerType::Pi);
    fopdt["sim_model"] = serde_json::json!("fopdt");
    fopdt["sim_tau2"] = serde_json::json!(0.5);
    assert!(matches!(
        parse_demo_request(fopdt),
        Err(ApiError::BadRequest(_))
    ));

    let mut out_of_range = valid_request(ProcessType::TemperatureMixing, ControllerType::Pi);
    out_of_range["sim_model"] = serde_json::json!("sopdt");
    out_of_range["sim_tau2"] = serde_json::json!(0.01);
    assert!(matches!(
        parse_demo_request(out_of_range),
        Err(ApiError::BadRequest(_))
    ));
}

#[test]
fn malformed_and_non_demo_start_requests_are_rejected_before_defaults() {
    assert!(parse_demo_request(serde_json::Value::Null).is_err());

    let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
    request.as_object_mut().unwrap().remove("tagname");
    assert!(parse_demo_request(request).is_err());

    let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
    request["relay_amp"] = serde_json::json!("large");
    assert!(parse_demo_request(request).is_err());

    for (field, value) in [
        ("driver", serde_json::json!("opcda")),
        ("template", serde_json::json!("Private custom template")),
        ("tagname", serde_json::json!("Other tag")),
        ("sim_seed", serde_json::json!(DEMO_SIM_SEED_MAX + 1)),
        ("cycles_skip", serde_json::Value::Null),
        ("cycles_count", serde_json::Value::Null),
        ("noise_protection_secs", serde_json::Value::Null),
        ("pv_range_high", serde_json::Value::Null),
        ("mv_range_low", serde_json::Value::Null),
    ] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request[field] = value;
        assert!(parse_demo_request(request).is_err(), "{field}");
    }

    for field in ["sim_tau", "sim_dead_time", "sim_initial_mv"] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request[field] = serde_json::json!(f32::NAN);
        assert!(parse_demo_request(request).is_err(), "{field}");
    }

    let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
    request["mv_range_low"] = serde_json::json!(10.0);
    request["mv_range_high"] = serde_json::json!(9.0);
    assert!(parse_demo_request(request).is_err());
}

#[test]
fn omitted_demo_values_use_the_approved_defaults() {
    let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
    for field in [
        "relay_amp",
        "cycles_skip",
        "cycles_count",
        "noise_protection_secs",
        "sim_gain",
        "sim_tau",
        "sim_dead_time",
        "sim_noise",
        "sim_seed",
        "sim_initial_pv",
        "sim_initial_mv",
        "pv_range_high",
        "pv_range_low",
        "mv_range_high",
        "mv_range_low",
        "direction",
    ] {
        request.as_object_mut().unwrap().remove(field);
    }

    let parsed = parse_demo_request(request).unwrap();
    assert_eq!(parsed.relay_amp, 10.0);
    assert_eq!(parsed.cycles_skip, Some(1));
    assert_eq!(parsed.cycles_count, Some(2));
    assert_eq!(parsed.noise_protection_secs, Some(0));
    assert_eq!(parsed.sim_gain, 1.0);
    assert_eq!(parsed.sim_tau, 0.5);
    assert_eq!(parsed.sim_dead_time, 1.0);
    assert_eq!(parsed.sim_noise, 0.0);
    assert_eq!(parsed.sim_seed, 0);
    assert_eq!(parsed.sim_initial_pv, 50.0);
    assert_eq!(parsed.sim_initial_mv, 50.0);
    assert_eq!(parsed.pv_range_low, Some(0.0));
    assert_eq!(parsed.pv_range_high, Some(100.0));
    assert_eq!(parsed.mv_range_low, Some(0.0));
    assert_eq!(parsed.mv_range_high, Some(100.0));
    assert_eq!(parsed.direction, Some(ControllerDirection::Reverse));
}

#[test]
fn demo_bounds_cover_test_parameters_ranges_initials_and_noise() {
    let mut lower_bounds = valid_request(ProcessType::Flow, ControllerType::Pi);
    lower_bounds["relay_amp"] = serde_json::json!(DEMO_RELAY_AMP_MIN);
    lower_bounds["cycles_skip"] = serde_json::json!(DEMO_CYCLES_SKIP_MIN);
    lower_bounds["cycles_count"] = serde_json::json!(DEMO_CYCLES_COUNT_MIN);
    lower_bounds["noise_protection_secs"] = serde_json::json!(DEMO_NOISE_PROTECTION_SECS_MIN);
    lower_bounds["pv_range_low"] = serde_json::json!(-1_000.0);
    lower_bounds["pv_range_high"] = serde_json::json!(-999.0);
    lower_bounds["mv_range_low"] = serde_json::json!(999.0);
    lower_bounds["mv_range_high"] = serde_json::json!(1_000.0);
    lower_bounds["sim_initial_pv"] = serde_json::json!(-999.5);
    lower_bounds["sim_initial_mv"] = serde_json::json!(999.5);
    lower_bounds["sim_noise"] = serde_json::json!(0.05);
    assert!(parse_demo_request(lower_bounds).is_ok());

    let mut upper_bounds = valid_request(ProcessType::Flow, ControllerType::Pi);
    upper_bounds["relay_amp"] = serde_json::json!(DEMO_RELAY_AMP_MAX);
    upper_bounds["cycles_skip"] = serde_json::json!(DEMO_CYCLES_SKIP_MAX);
    upper_bounds["cycles_count"] = serde_json::json!(DEMO_CYCLES_COUNT_MAX);
    upper_bounds["noise_protection_secs"] = serde_json::json!(DEMO_NOISE_PROTECTION_SECS_MAX);
    upper_bounds["pv_range_low"] = serde_json::json!(-500.0);
    upper_bounds["pv_range_high"] = serde_json::json!(500.0);
    upper_bounds["sim_initial_pv"] = serde_json::json!(500.0);
    upper_bounds["sim_noise"] = serde_json::json!(50.0);
    assert!(parse_demo_request(upper_bounds).is_ok());

    for (field, value) in [
        ("relay_amp", serde_json::json!(20.1)),
        ("cycles_skip", serde_json::json!(3)),
        ("cycles_count", serde_json::json!(4)),
        ("noise_protection_secs", serde_json::json!(4)),
        ("pv_range_low", serde_json::json!(-1000.1)),
        ("sim_initial_pv", serde_json::json!(100.1)),
        ("sim_noise", serde_json::json!(5.1)),
    ] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request[field] = value;
        assert!(parse_demo_request(request).is_err(), "{field}");
    }

    for (low, high) in [(0.0, 0.5), (0.0, 1_000.1), (10.0, 9.0)] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request["pv_range_low"] = serde_json::json!(low);
        request["pv_range_high"] = serde_json::json!(high);
        request["sim_initial_pv"] = serde_json::json!(low);
        assert!(parse_demo_request(request).is_err(), "{low}..{high}");
    }
}

#[test]
fn demo_process_gain_must_be_positive() {
    for gain in [DEMO_SIM_GAIN_MIN, 1.0, DEMO_SIM_GAIN_MAX] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request["sim_gain"] = serde_json::json!(gain);
        assert!(parse_demo_request(request).is_ok());
    }
    for gain in [-DEMO_SIM_GAIN_MAX, -DEMO_SIM_GAIN_MIN, 0.0] {
        let mut request = valid_request(ProcessType::Flow, ControllerType::Pi);
        request["sim_gain"] = serde_json::json!(gain);
        assert!(parse_demo_request(request).is_err());
    }
}

#[tokio::test]
async fn start_rejects_when_session_history_reaches_the_configured_limit() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.demo_policy.max_runs_per_session = 1;
    let token = raw_token("ab");
    let now = Utc::now();
    let (owner_id, run_id) = seed_owned_run(&state, &token, now).await;
    TuneRunRow::complete(&state.pool, run_id, now)
        .await
        .unwrap();

    let mut headers = HeaderMap::new();
    headers.insert(header::COOKIE, cookie("ab").parse().unwrap());
    let result = start_run(
        State(state.clone()),
        headers,
        PeerAddress("127.0.0.1:12345".parse().unwrap()),
        Json(valid_request(ProcessType::Flow, ControllerType::Pi)),
    )
    .await;

    assert!(matches!(
        result,
        Err(ApiError::TooManyRequests {
            message,
            retry_after_secs
        }) if message == "maximum demo runs for this session has been reached"
            && retry_after_secs == state.demo_policy.accepted_start_window_secs
    ));
    assert_eq!(
        TuneRunRow::count_for_demo_session(&state.pool, owner_id)
            .await
            .unwrap(),
        1
    );
}

#[tokio::test]
async fn built_in_templates_are_read_only_and_user_templates_are_hidden() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let mut custom = DcsTemplateRow::get_by_name(&state.pool, DEMO_TEMPLATE_NAME)
        .await
        .unwrap()
        .unwrap()
        .template;
    custom.name = "Private custom template".into();
    DcsTemplateRow::insert(&state.pool, &custom, TemplateOrigin::User, Utc::now())
        .await
        .unwrap();
    let app = crate::build_router(state.clone());
    let list = app
        .clone()
        .oneshot(Request::get("/api/templates").body(Body::empty()).unwrap())
        .await
        .unwrap();
    let templates: serde_json::Value =
        serde_json::from_slice(&to_bytes(list.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert!(
        templates
            .as_array()
            .unwrap()
            .iter()
            .all(|row| row["origin"] == "builtin")
    );
    assert!(
        !templates
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["name"] == custom.name)
    );

    let hidden = app
        .clone()
        .oneshot(
            Request::get("/api/templates/Private%20custom%20template")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(hidden.status(), StatusCode::NOT_FOUND);
    let mutation = app
        .clone()
        .oneshot(
            Request::post("/api/templates")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(mutation.status(), StatusCode::METHOD_NOT_ALLOWED);

    let shown = app
        .oneshot(
            Request::get("/api/templates/Yokogawa%20CentumVP")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(shown.status(), StatusCode::OK);
    assert_eq!(body_json(shown).await["origin"], "builtin");
}

#[tokio::test]
async fn shared_history_is_owner_scoped_and_uses_the_normal_list_shape() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let token_a = raw_token("ab");
    let token_b = raw_token("cd");
    let now = Utc::now();
    let (_, run_a) = seed_owned_run(&state, &token_a, now).await;
    let (_, run_b) = seed_owned_run(&state, &token_b, now + Duration::seconds(1)).await;
    let app = crate::build_router(state);

    let list = app
        .clone()
        .oneshot(
            Request::get("/api/runs?limit=50")
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token_a}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let body: serde_json::Value =
        serde_json::from_slice(&to_bytes(list.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert_eq!(body["returned"], 1);
    assert_eq!(body["total"], 1);
    assert_eq!(body["runs"][0]["id"], run_a);

    let foreign = app
        .oneshot(
            Request::get(format!("/api/runs/{run_b}"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token_a}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(foreign.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn unpersisted_history_is_empty_and_pagination_is_validated_and_capped() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.demo_policy.retained_runs_per_visitor = 1;
    state.demo_policy.max_active_runs_per_visitor = 1;
    let token = raw_token("ab");
    let now = Utc::now();
    let (_, first) = seed_owned_run(&state, &token, now).await;
    let (_, second) = seed_owned_run(&state, &token, now + Duration::seconds(1)).await;
    let app = crate::build_router(state);

    let empty = app
        .clone()
        .oneshot(
            Request::get("/api/runs")
                .header(header::COOKIE, cookie("cd"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(empty.status(), StatusCode::OK);
    assert_eq!(body_json(empty).await["returned"], 0);

    for uri in ["/api/runs?limit=0", "/api/runs?offset=-1"] {
        let response = app
            .clone()
            .oneshot(
                Request::get(uri)
                    .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }

    let capped = app
        .oneshot(
            Request::get("/api/runs?limit=50")
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let capped = body_json(capped).await;
    assert_eq!(capped["returned"], 2);
    assert_eq!(capped["total"], 2);
    assert_eq!(capped["runs"][0]["id"], second);
    assert_eq!(capped["runs"][1]["id"], first);
}

#[tokio::test]
async fn owned_run_detail_and_last_request_include_the_stored_request_when_valid() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let token = raw_token("ab");
    let now = Utc::now();
    let (_, run_id) = seed_owned_run(&state, &token, now).await;
    let request = parse_demo_request(valid_request(ProcessType::Flow, ControllerType::Pi)).unwrap();
    TuneRunRow::record_connection(
        &state.pool,
        run_id,
        None,
        None,
        &serde_json::to_string(&request).unwrap(),
    )
    .await
    .unwrap();
    let app = crate::build_router(state);

    let detail = app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{run_id}"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(detail.status(), StatusCode::OK);
    let detail = body_json(detail).await;
    assert_eq!(detail["id"], run_id);
    assert_eq!(detail["pid_constant_tags"]["proportional"], "P");
    assert_eq!(detail["original_request"]["tagname"], DEMO_TAG_NAME);

    let last = app
        .oneshot(
            Request::get("/api/runs/last-request")
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(last.status(), StatusCode::OK);
    assert_eq!(body_json(last).await["tagname"], DEMO_TAG_NAME);
}

#[tokio::test]
async fn every_run_resource_returns_404_for_a_different_owner() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let owner_token = raw_token("ab");
    let other_token = raw_token("cd");
    let now = Utc::now();
    let (_, run_id) = seed_owned_run(&state, &owner_token, now).await;
    TuneRunRow::complete(&state.pool, run_id, now)
        .await
        .unwrap();
    let app = crate::build_router(state);
    let requests = [
        Request::get(format!("/api/runs/{run_id}"))
            .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other_token}"))
            .body(Body::empty())
            .unwrap(),
        Request::get(format!("/api/runs/{run_id}/stream"))
            .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other_token}"))
            .body(Body::empty())
            .unwrap(),
        Request::get(format!("/api/runs/{run_id}/export"))
            .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other_token}"))
            .body(Body::empty())
            .unwrap(),
        Request::post(format!("/api/runs/{run_id}/cancel"))
            .header(header::ORIGIN, DEMO_ORIGIN)
            .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other_token}"))
            .body(Body::empty())
            .unwrap(),
        Request::delete(format!("/api/runs/{run_id}"))
            .header(header::ORIGIN, DEMO_ORIGIN)
            .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other_token}"))
            .body(Body::empty())
            .unwrap(),
    ];
    for request in requests {
        let response = app.clone().oneshot(request).await.unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }
}

#[tokio::test]
async fn last_request_is_null_until_this_owner_has_started_a_run() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let response = crate::build_router(state)
        .oneshot(
            Request::get("/api/runs/last-request")
                .header(header::COOKIE, cookie("ab"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap()
            .as_ref(),
        b"null"
    );
}

#[tokio::test]
async fn valid_shared_start_is_lazily_persisted_and_can_be_cancelled() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let app = crate::build_router(state.clone());
    let start = app
        .clone()
        .oneshot(with_peer(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(start.status(), StatusCode::CREATED);
    let body: serde_json::Value =
        serde_json::from_slice(&to_bytes(start.into_body(), usize::MAX).await.unwrap()).unwrap();
    let run_id = body["id"].as_i64().unwrap();
    assert_eq!(
        sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM demo_sessions")
            .fetch_one(&state.pool)
            .await
            .unwrap(),
        1
    );
    let cancel = app
        .clone()
        .oneshot(
            Request::post(format!("/api/runs/{run_id}/cancel"))
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(cancel.status(), StatusCode::NO_CONTENT);
    wait_until_inactive(&state, run_id).await;

    let second_start = app
        .clone()
        .oneshot(with_peer(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(second_start.status(), StatusCode::CREATED);
    let second_run_id = body_json(second_start).await["id"].as_i64().unwrap();
    state.active_run.cancel(second_run_id).await;
    wait_until_inactive(&state, second_run_id).await;
}

#[tokio::test]
async fn start_rejects_global_visitor_and_accepted_start_quota_exhaustion() {
    for (policy, expected) in [
        (
            DemoPolicy {
                max_active_runs_global: 0,
                ..DemoPolicy::default()
            },
            StatusCode::SERVICE_UNAVAILABLE,
        ),
        (
            DemoPolicy {
                max_active_runs_per_visitor: 0,
                ..DemoPolicy::default()
            },
            StatusCode::TOO_MANY_REQUESTS,
        ),
    ] {
        let base = crate::test_support::in_memory_state().await;
        let mut state = AppState::for_mode(base.pool, base.config_store, ServerMode::Demo, policy);
        state.allowed_origin = Some(DEMO_ORIGIN.into());
        let response = crate::build_router(state)
            .oneshot(with_peer(
                Request::post("/api/runs")
                    .header(header::ORIGIN, DEMO_ORIGIN)
                    .header(header::COOKIE, cookie("ab"))
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from(
                        valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                    ))
                    .unwrap(),
                "127.0.0.1:12345",
            ))
            .await
            .unwrap();
        assert_eq!(response.status(), expected);
    }

    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    state.demo_policy.accepted_starts_per_token = 1;
    state
        .demo_runtime
        .reserve_accepted_start(
            &token_hash(&raw_token("ab")),
            "127.0.0.1",
            Utc::now(),
            state.demo_policy,
        )
        .await
        .unwrap();
    let response = crate::build_router(state)
        .oneshot(with_peer(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn preparation_failure_releases_accepted_start_quota() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    state.pool.close().await;
    let response = crate::build_router(state)
        .oneshot(with_peer(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn scheduling_conflict_discards_the_prepared_run() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    state.active_run.reserve(999).await.unwrap();
    let response = crate::build_router(state.clone())
        .oneshot(with_peer(
            Request::post("/api/runs")
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, cookie("ab"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    valid_request(ProcessType::Flow, ControllerType::Pi).to_string(),
                ))
                .unwrap(),
            "127.0.0.1:12345",
        ))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(TuneRunRow::count_demo_owned(&state.pool).await.unwrap(), 0);
    state.active_run.release(999).await;
}

#[tokio::test]
async fn owned_completed_stream_ends_with_exactly_one_done_event() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    let token = raw_token("ab");
    let now = Utc::now();
    let (_, run_id) = seed_owned_run(&state, &token, now).await;
    TuneRunRow::complete(&state.pool, run_id, now)
        .await
        .unwrap();
    let response = crate::build_router(state)
        .oneshot(
            Request::get(format!("/api/runs/{run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let body = String::from_utf8(
        to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap();
    assert_eq!(body.matches("event: done").count(), 1);
    assert!(body.contains("\"outcome\":\"completed\""));
    assert!(!body.contains("event: error"));
}

#[tokio::test]
async fn streams_report_missing_deleted_or_unavailable_runs_and_permit_limits() {
    let base = crate::test_support::in_memory_state().await;
    let policy = DemoPolicy {
        max_sse_global: 1,
        max_sse_per_visitor: 1,
        sse_lifetime_secs: 5,
        ..DemoPolicy::default()
    };
    let state = AppState::for_mode(base.pool, base.config_store, ServerMode::Demo, policy);
    let token = raw_token("ab");
    let other = raw_token("cd");
    let now = Utc::now();
    let (_, run_id) = seed_owned_run(&state, &token, now).await;
    let (_, other_run_id) = seed_owned_run(&state, &other, now).await;
    let app = crate::build_router(state.clone());

    let missing = app
        .clone()
        .oneshot(
            Request::get("/api/runs/999999/stream")
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);

    let held = app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(held.status(), StatusCode::OK);

    let global_limited = app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{other_run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(global_limited.status(), StatusCode::SERVICE_UNAVAILABLE);
    drop(held);

    let base = crate::test_support::in_memory_state().await;
    let visitor_policy = DemoPolicy {
        max_sse_global: 2,
        max_sse_per_visitor: 1,
        sse_lifetime_secs: 5,
        ..DemoPolicy::default()
    };
    let visitor_state = AppState::for_mode(
        base.pool,
        base.config_store,
        ServerMode::Demo,
        visitor_policy,
    );
    let (_, visitor_run_id) = seed_owned_run(&visitor_state, &token, now).await;
    let visitor_app = crate::build_router(visitor_state);
    let held = visitor_app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{visitor_run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let visitor_limited = visitor_app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{visitor_run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(visitor_limited.status(), StatusCode::TOO_MANY_REQUESTS);
    drop(held);

    let deleted_before_body = app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    TuneRunRow::delete_for_demo_session(&state.pool, run_id, 1)
        .await
        .unwrap();
    let body = body_text(deleted_before_body).await;
    assert!(body.contains("demo run is no longer available"));

    let unavailable = app
        .oneshot(
            Request::get(format!("/api/runs/{other_run_id}/stream"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={other}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    state.pool.close().await;
    let body = body_text(unavailable).await;
    assert!(body.contains("demo stream unavailable"));
}

#[tokio::test]
async fn stream_lifetime_emits_a_generic_error_and_releases_its_permits() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.demo_policy.sse_lifetime_secs = 0;
    let token = raw_token("ab");
    let (_, run_id) = seed_owned_run(&state, &token, Utc::now()).await;
    let app = crate::build_router(state.clone());
    for _ in 0..2 {
        let response = app
            .clone()
            .oneshot(
                Request::get(format!("/api/runs/{run_id}/stream"))
                    .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let body = String::from_utf8(
            to_bytes(response.into_body(), usize::MAX)
                .await
                .unwrap()
                .to_vec(),
        )
        .unwrap();
        assert_eq!(body.matches("event: error").count(), 1);
        assert!(body.contains("demo stream lifetime exceeded"));
        assert!(!body.contains("event: done"));
    }
}

#[tokio::test]
async fn global_demo_run_capacity_uses_the_global_policy_limit() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.demo_policy.max_tune_run_rows_global = 1;
    assert!(ensure_global_run_capacity(&state).await.is_ok());
    seed_owned_run(&state, &raw_token("ab"), Utc::now()).await;
    assert!(matches!(
        ensure_global_run_capacity(&state).await.unwrap_err(),
        ApiError::GlobalCapacity { .. }
    ));
}

#[tokio::test]
async fn owned_history_retention_keeps_running_rows_and_newest_terminal_rows() {
    let mut state = crate::test_support::in_memory_state().await;
    state.demo_policy.retained_runs_per_visitor = 1;
    let token = raw_token("ab");
    let now = Utc::now();
    let (owner_id, first) = seed_owned_run(&state, &token, now).await;
    TuneRunRow::fail(&state.pool, first, now, "finished")
        .await
        .unwrap();
    let (_, second) = seed_owned_run(&state, &token, now + Duration::seconds(1)).await;
    TuneRunRow::fail(&state.pool, second, now + Duration::seconds(1), "finished")
        .await
        .unwrap();
    let (_, running) = seed_owned_run(&state, &token, now + Duration::seconds(2)).await;
    trim_owned_history(&state, owner_id).await;
    assert!(TuneRunRow::get(&state.pool, first).await.unwrap().is_none());
    assert!(
        TuneRunRow::get(&state.pool, second)
            .await
            .unwrap()
            .is_some()
    );
    assert!(
        TuneRunRow::get(&state.pool, running)
            .await
            .unwrap()
            .is_some()
    );
}

#[tokio::test]
async fn capacity_and_retention_database_failures_are_safe() {
    let state = crate::test_support::in_memory_state().await;
    state.pool.close().await;
    assert!(matches!(
        ensure_global_run_capacity(&state).await.unwrap_err(),
        ApiError::Internal(_)
    ));
    trim_owned_history(&state, 1).await;
}

#[tokio::test]
async fn cancel_delete_and_export_cover_owned_terminal_and_running_variants() {
    let mut state = crate::test_support::in_memory_state().await;
    state.mode = ServerMode::Demo;
    state.allowed_origin = Some(DEMO_ORIGIN.into());
    let token = raw_token("ab");
    let now = Utc::now();
    let (_, running) = seed_owned_run(&state, &token, now).await;
    let (_ctrl_c, cancel_handle) = bhtune_runtime::cancel::CtrlC::manual();
    let (finish, finished) = tokio::sync::oneshot::channel::<()>();
    state
        .active_run
        .start(running, cancel_handle, async move {
            let _ = finished.await;
        })
        .await
        .unwrap();
    let (_, empty_terminal) = seed_owned_run(&state, &token, now + Duration::seconds(1)).await;
    TuneRunRow::complete(&state.pool, empty_terminal, now)
        .await
        .unwrap();
    let (_, sampled_terminal) = seed_owned_run(&state, &token, now + Duration::seconds(2)).await;
    insert_one_sample(&state, sampled_terminal, now).await;
    TuneRunRow::complete(&state.pool, sampled_terminal, now)
        .await
        .unwrap();
    let app = crate::build_router(state.clone());

    let cancel = app
        .clone()
        .oneshot(
            Request::post(format!("/api/runs/{running}/cancel"))
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(cancel.status(), StatusCode::NO_CONTENT);
    finish.send(()).unwrap();
    wait_until_inactive(&state, running).await;

    let conflict = app
        .clone()
        .oneshot(
            Request::delete(format!("/api/runs/{running}"))
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(conflict.status(), StatusCode::CONFLICT);

    let empty_export = app
        .clone()
        .oneshot(
            Request::get(format!("/api/runs/{empty_terminal}/export"))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(empty_export.status(), StatusCode::NOT_FOUND);

    for (format, content_type, extension) in [
        ("csv", "text/csv", "csv"),
        ("json", "application/json", "json"),
    ] {
        let export = app
            .clone()
            .oneshot(
                Request::get(format!(
                    "/api/runs/{sampled_terminal}/export?format={format}"
                ))
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(export.status(), StatusCode::OK);
        assert_eq!(
            export.headers().get(header::CONTENT_TYPE).unwrap(),
            content_type
        );
        assert_eq!(
            export.headers().get(header::CONTENT_DISPOSITION).unwrap(),
            &format!("attachment; filename=\"demo-run-{sampled_terminal}.{extension}\"")
        );
        assert!(!body_text(export).await.is_empty());
    }

    let deleted = app
        .oneshot(
            Request::delete(format!("/api/runs/{sampled_terminal}"))
                .header(header::ORIGIN, DEMO_ORIGIN)
                .header(header::COOKIE, format!("{DEMO_COOKIE_NAME}={token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(deleted.status(), StatusCode::NO_CONTENT);
}
