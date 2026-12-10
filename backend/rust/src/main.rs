use axum::{
    extract::{Query, State},
    http::{header, HeaderValue, Method, StatusCode},
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{env, net::SocketAddr, str::FromStr, sync::Arc, time::Duration as StdDuration};
use tokio::sync::Mutex;
use tower_http::{
    cors::CorsLayer,
    set_header::SetResponseHeaderLayer,
    trace::TraceLayer,
};

const PTAX: &str = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata";
const CACHE_SECONDS: u64 = 45;

#[derive(Clone)]
struct AppState {
    client: reqwest::Client,
    cache: Arc<Mutex<Option<(i64, i64, Value)>>>,
}

#[derive(Deserialize)]
struct Period {
    days: Option<i64>,
}

fn ptax_date(date: chrono::DateTime<Utc>) -> String {
    date.format("%m-%d-%Y").to_string()
}

fn cors_origins() -> Vec<HeaderValue> {
    env::var("CORS_ORIGINS")
        .unwrap_or_default()
        .split(',')
        .filter_map(|origin| {
            let origin = origin.trim();
            if origin.is_empty() {
                None
            } else {
                match HeaderValue::from_str(origin) {
                    Ok(value) => Some(value),
                    Err(_) => {
                        eprintln!("Ignoring invalid CORS origin in CORS_ORIGINS");
                        None
                    }
                }
            }
        })
        .collect()
}

async fn health() -> Json<Value> {
    Json(json!({"status": "ok", "provider": "Banco Central do Brasil — PTAX"}))
}

async fn quotes(State(state): State<AppState>, Query(period): Query<Period>) -> impl IntoResponse {
    let days = period.days.unwrap_or(30);
    if !(1..=365).contains(&days) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"detail": "days deve estar entre 1 e 365"})),
        )
            .into_response();
    }

    let now = Utc::now().timestamp();
    {
        let cache = state.cache.lock().await;
        if let Some((cached_days, cached_at, payload)) = cache.as_ref() {
            if *cached_days == days && now - *cached_at < CACHE_SECONDS as i64 {
                return Json(payload.clone()).into_response();
            }
        }
    }

    let end = Utc::now();
    let start = end - Duration::days(days);
    let url = format!(
        "{PTAX}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@dataInicial='{}'&@dataFinalCotacao='{}'&$format=json&$top=1000",
        ptax_date(start),
        ptax_date(end)
    );
    let response = match state.client.get(url).send().await {
        Ok(response) if response.status().is_success() => response,
        Ok(_) | Err(_) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({"detail": "A fonte PTAX não respondeu."})),
            )
                .into_response();
        }
    };
    let payload: Value = match response.json().await {
        Ok(value) if value.get("value").and_then(Value::as_array).is_some() => value,
        _ => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({"detail": "Resposta PTAX inválida."})),
            )
                .into_response();
        }
    };

    *state.cache.lock().await = Some((days, now, payload.clone()));
    Json(payload).into_response()
}

#[tokio::main]
async fn main() {
    let state = AppState {
        client: reqwest::Client::builder()
            .timeout(StdDuration::from_secs(15))
            .user_agent("stackPilot-PTAX/1.1")
            .build()
            .expect("HTTP client"),
        cache: Arc::new(Mutex::new(None)),
    };

    // Same-origin requests do not need CORS. Set an explicit comma-separated
    // allowlist only when the browser frontend is hosted on another origin.
    let cors = CorsLayer::new()
        .allow_origin(cors_origins())
        .allow_methods([Method::GET])
        .allow_headers([header::ACCEPT]);

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/quotes", get(quotes))
        .layer(SetResponseHeaderLayer::overwriting(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overwriting(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overwriting(
            header::REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        .layer(SetResponseHeaderLayer::overwriting(
            header::CACHE_CONTROL,
            HeaderValue::from_static("no-store"),
        ))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let host = env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = env::var("PORT")
        .ok()
        .and_then(|value| value.parse::<u16>().ok())
        .unwrap_or(8000);
    let address: SocketAddr = format!("{host}:{port}")
        .parse()
        .expect("HOST and PORT must form a valid socket address");
    let listener = tokio::net::TcpListener::bind(address)
        .await
        .expect("bind server");
    println!("PTAX API listening on http://{address}");
    axum::serve(listener, app).await.expect("serve API");
}
