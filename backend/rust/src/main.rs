use axum::{extract::{Query, State}, http::Method, response::IntoResponse, routing::get, Json, Router};
use chrono::{Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{env, net::SocketAddr, sync::Arc, time::Duration as StdDuration};
use tokio::sync::Mutex;
use tower_http::{cors::{Any, CorsLayer}, trace::TraceLayer};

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

async fn health() -> Json<Value> {
    Json(json!({"status": "ok", "provider": "Banco Central do Brasil — PTAX"}))
}

async fn quotes(State(state): State<AppState>, Query(period): Query<Period>) -> impl IntoResponse {
    let days = period.days.unwrap_or(30);
    if !(1..=365).contains(&days) {
        return (axum::http::StatusCode::BAD_REQUEST, Json(json!({"detail": "days deve estar entre 1 e 365"}))).into_response();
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
        ptax_date(start), ptax_date(end)
    );
    let result = state.client.get(url).send().await;
    let response = match result {
        Ok(response) if response.status().is_success() => response,
        Ok(_) | Err(_) => return (axum::http::StatusCode::BAD_GATEWAY, Json(json!({"detail": "A fonte PTAX não respondeu."}))).into_response(),
    };
    let payload: Value = match response.json().await {
        Ok(value) if value.get("value").and_then(Value::as_array).is_some() => value,
        _ => return (axum::http::StatusCode::BAD_GATEWAY, Json(json!({"detail": "Resposta PTAX inválida."}))).into_response(),
    };
    *state.cache.lock().await = Some((days, now, payload.clone()));
    Json(payload).into_response()
}

#[tokio::main]
async fn main() {
    let state = AppState {
        client: reqwest::Client::builder().timeout(StdDuration::from_secs(15)).build().expect("HTTP client"),
        cache: Arc::new(Mutex::new(None)),
    };
    let cors = CorsLayer::new().allow_origin(Any).allow_methods([Method::GET]).allow_headers(Any);
    let app = Router::new().route("/api/health", get(health)).route("/api/quotes", get(quotes))
        .layer(cors).layer(TraceLayer::new_for_http()).with_state(state);
    let host = env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = env::var("PORT").ok().and_then(|value| value.parse::<u16>().ok()).unwrap_or(8000);
    let address: SocketAddr = format!("{host}:{port}").parse().expect("HOST and PORT must form a valid socket address");
    let listener = tokio::net::TcpListener::bind(address).await.expect("bind server");
    println!("PTAX Pulse API listening on http://{address}");
    axum::serve(listener, app).await.expect("serve API");
}
