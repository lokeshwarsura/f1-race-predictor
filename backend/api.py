from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import CACHE_DIR, DEFAULT_SEASON, SEASONS, reload_asset_caches
from db import init_and_sync_db
from predictor import F1PredictorEngine
from routes.intelligence import router as intelligence_router
from telemetry_service import get_cached_openf1_sessions, get_lap_telemetry

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger("pitwall.api")

engine: F1PredictorEngine | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    reload_asset_caches()
    db_path = init_and_sync_db()
    logger.info("SQLite database ready at %s", db_path)
    engine = F1PredictorEngine()
    logger.info("Loaded ML model bundle %s (%s)", engine.metrics.get("model_version"), engine.metrics.get("selected_model"))
    yield


app = FastAPI(
    title="Pitwall Analytics — F1 Race Prediction & Telemetry API",
    description="Leak-free Formula 1 race prediction, Monte Carlo strategy simulation, official OpenF1 telemetry & championship analytics API (2022–2026).",
    version="2.1.0",
    lifespan=lifespan,
)

cors_origins = os.getenv("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins] or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(intelligence_router)


def _get_engine() -> F1PredictorEngine:
    global engine
    if engine is None:
        reload_asset_caches()
        engine = F1PredictorEngine()
    return engine


class DriverPredictRequest(BaseModel):
    driver_id: str = Field(..., examples=["antonelli"])
    circuit_id: str = Field(default="yas_marina")
    grid: int = Field(default=1, ge=1, le=22)
    constructor_id: str | None = None
    weather: str = Field(default="DRY", pattern="^(?i)(DRY|MIXED|WET)$")


class RacePredictRequest(BaseModel):
    circuit_id: str = Field(default="yas_marina")
    weather: str = Field(default="DRY", pattern="^(?i)(DRY|MIXED|WET)$")
    safety_car_risk: float = Field(default=0.35, ge=0.0, le=1.0)
    custom_grid: list[str] | None = None


class StrategyOverride(BaseModel):
    driver_id: str
    lap: int = Field(..., ge=1, le=80)
    action: str = Field(..., pattern="^(?i)(BOX|PUSH|CONSERVE|BALANCED)$")
    compound: str | None = Field(default=None, pattern="^(?i)(SOFT|MEDIUM|HARD|INTERMEDIATE|WET)$")


class RaceSimulateRequest(BaseModel):
    circuit_id: str = Field(default="yas_marina")
    iterations: int = Field(default=1000, ge=100, le=5000)
    weather: str = Field(default="DRY", pattern="^(?i)(DRY|MIXED|WET)$")
    safety_car_risk: float = Field(default=0.35, ge=0.0, le=1.0)
    chaos_factor: float = Field(default=1.0, ge=0.5, le=2.0)
    custom_grid: list[str] | None = None
    seed: int | None = 42
    strategy_overrides: list[StrategyOverride] | None = None


class CompareRequest(BaseModel):
    driver1_id: str
    driver2_id: str
    circuit_id: str = Field(default="yas_marina")
    grid1: int | None = Field(default=None, ge=1, le=22)
    grid2: int | None = Field(default=None, ge=1, le=22)


@app.get("/")
def root() -> dict[str, Any]:
    eng = _get_engine()
    return {
        "name": "Pitwall Analytics — F1 Race Predictor API",
        "version": "2.1.0",
        "model_version": eng.metrics.get("model_version", "v2.1"),
        "status": "online",
        "model": eng.metrics["selected_model"],
        "seasons": SEASONS,
        "docs": "/docs",
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    eng = _get_engine()
    return {
        "status": "ok",
        "version": "2.1.0",
        "model_loaded": eng.bundle is not None,
        "selected_model": eng.metrics["selected_model"],
        "qualifying_features_enabled": eng.metrics.get("qualifying_features_enabled", False),
        "dataset_races": eng.metrics["dataset_races"],
        "dataset_rows": eng.metrics["dataset_rows"],
        "cached_telemetry_sessions": len(get_cached_openf1_sessions()),
    }


@app.get("/api/overview")
def overview() -> dict[str, Any]:
    return _get_engine().get_overview()


@app.get("/api/drivers")
def drivers() -> list[dict[str, Any]]:
    return _get_engine().get_drivers()


@app.get("/api/constructors")
def constructors() -> list[dict[str, Any]]:
    return _get_engine().get_constructors()


@app.get("/api/circuits")
def circuits() -> list[dict[str, Any]]:
    return _get_engine().get_circuits()


@app.get("/api/calendar")
def calendar(season: int = Query(default=DEFAULT_SEASON, ge=2022, le=2026)) -> list[dict[str, Any]]:
    return _get_engine().get_calendar(season)


@app.get("/api/standings")
def standings(season: int = Query(default=DEFAULT_SEASON, ge=2022, le=2026)) -> dict[str, Any]:
    return _get_engine().get_standings(season)


@app.get("/api/races/{season}/{round_num}")
def race_detail(season: int, round_num: int) -> dict[str, Any]:
    try:
        return _get_engine().get_race_detail(season, round_num)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/predict/driver")
def predict_driver(req: DriverPredictRequest) -> dict[str, Any]:
    return _get_engine().predict_driver(
        driver_id=req.driver_id,
        circuit_id=req.circuit_id,
        grid=req.grid,
        constructor_id=req.constructor_id,
        weather=req.weather,
    )


@app.post("/api/predict/race")
def predict_race(req: RacePredictRequest) -> dict[str, Any]:
    return _get_engine().predict_race(
        circuit_id=req.circuit_id,
        weather=req.weather,
        safety_car_risk=req.safety_car_risk,
        custom_grid=req.custom_grid,
    )


@app.post("/api/simulate/race")
def simulate_race(req: RaceSimulateRequest) -> dict[str, Any]:
    overrides = [o.model_dump() for o in req.strategy_overrides] if req.strategy_overrides else None
    return _get_engine().simulate_race(
        circuit_id=req.circuit_id,
        iterations=req.iterations,
        weather=req.weather,
        safety_car_risk=req.safety_car_risk,
        chaos_factor=req.chaos_factor,
        custom_grid=req.custom_grid,
        seed=req.seed,
        strategy_overrides=overrides,
    )


@app.post("/api/compare")
def compare(req: CompareRequest) -> dict[str, Any]:
    return _get_engine().compare_drivers(
        driver1=req.driver1_id,
        driver2=req.driver2_id,
        circuit_id=req.circuit_id,
        grid1=req.grid1,
        grid2=req.grid2,
    )


@app.get("/api/model/metrics")
def model_metrics() -> dict[str, Any]:
    eng = _get_engine()
    return {
        **eng.metrics,
        "grid_conversion_curve": eng.state["grid_conversion_curve"],
    }


@app.get("/api/telemetry/lap")
def telemetry_lap(
    season: int = Query(default=DEFAULT_SEASON, ge=2022, le=2026),
    circuit_id: str = Query(default="yas_marina"),
    driver1: str = Query(default="antonelli"),
    driver2: str = Query(default="max_verstappen"),
    fetch_live: bool = Query(default=False),
) -> dict[str, Any]:
    eng = _get_engine()
    d1_id = eng._resolve_driver_id(driver1)
    d2_id = eng._resolve_driver_id(driver2)
    d1 = eng.state["driver_snapshots"][d1_id]
    d2 = eng.state["driver_snapshots"][d2_id]
    cal = eng.get_calendar(season)
    race_match = next((r for r in cal if r["circuit_id"] == circuit_id), None)
    race_name = race_match["race_name"] if race_match else f"{circuit_id.replace('_', ' ').title()} Grand Prix"
    return get_lap_telemetry(season, circuit_id, race_name, d1, d2, fetch_live=fetch_live)


@app.get("/api/telemetry/status")
def telemetry_status() -> dict[str, Any]:
    return {
        "cache_dir": str(CACHE_DIR),
        "cached_openf1_sessions": get_cached_openf1_sessions(),
    }


@app.get("/predict")
def legacy_predict(
    grid: int = Query(default=1, ge=1, le=22),
    points: float = Query(default=0.0),  # Ignored intentionally to prevent target leakage
    driver: int = Query(default=12),
    team: int = Query(default=8),
) -> dict[str, Any]:
    legacy_map = {
        12: "max_verstappen",
        17: "perez",
        4: "alonso",
        1: "sainz",
        10: "hamilton",
        2: "leclerc",
        5: "russell",
        9: "norris",
        15: "piastri",
    }
    driver_id = legacy_map.get(driver, "max_verstappen")
    result = _get_engine().predict_driver(driver_id=driver_id, circuit_id="yas_marina", grid=grid)
    return {
        "win_probability": round(result["win_probability"] / 100.0, 4),
        "podium_probability": round(result["podium_probability"] / 100.0, 4),
        "expected_finish": result["expected_finish"],
        "note": "Upgraded leak-free model v2.1; legacy `points` query param is ignored to prevent data leakage.",
    }
