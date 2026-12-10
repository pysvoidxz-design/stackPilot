"""PTAX proxy service with a shared frontend API contract."""

from __future__ import annotations

import asyncio
import os
import time
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import Response

PTAX_URL = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata"
CACHE_SECONDS = 45
app = FastAPI(title="PTAX Pulse API", version="1.1.0", description="Proxy leve para as cotações OData PTAX do Banco Central.")

# CORS is disabled by default; configure only exact trusted browser origins.
CORS_ORIGINS = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET"],
    allow_headers=["Accept"],
)
_cache: dict[int, tuple[float, dict[str, Any]]] = {}
_cache_lock = asyncio.Lock()


@app.middleware("http")
async def security_headers(request: Request, call_next: Any) -> Response:
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


def ptax_date(value: time.struct_time) -> str:
    return time.strftime("%m-%d-%Y", value)


def make_url(days: int) -> str:
    end = time.gmtime()
    start_epoch = time.time() - days * 24 * 60 * 60
    start = time.gmtime(start_epoch)
    params = {
        "@dataInicial": f"'{ptax_date(start)}'",
        "@dataFinalCotacao": f"'{ptax_date(end)}'",
        "$format": "json",
        "$top": "1000",
    }
    query = "&".join(f"{key}={httpx.QueryParams({key: value})[key]}" for key, value in params.items())
    return f"{PTAX_URL}/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?{query}"


async def get_quotes(days: int) -> dict[str, Any]:
    now = time.monotonic()
    async with _cache_lock:
        cached = _cache.get(days)
        if cached and now - cached[0] < CACHE_SECONDS:
            return cached[1]
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(make_url(days), headers={"Accept": "application/json"})
                response.raise_for_status()
                payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="A fonte PTAX não respondeu com dados válidos.") from exc
        if not isinstance(payload.get("value"), list):
            raise HTTPException(status_code=502, detail="A resposta recebida não contém a série de cotações.")
        _cache[days] = (time.monotonic(), payload)
        return payload


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "provider": "Banco Central do Brasil — PTAX"}


@app.get("/api/quotes")
async def quotes(days: int = Query(default=30, ge=1, le=365)) -> dict[str, Any]:
    """Return the OData envelope for USD/BRL bulletins in the requested period."""
    return await get_quotes(days)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8000")), reload=False)
