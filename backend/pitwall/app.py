"""FastAPI application. Routes stay thin: each one calls a single service function."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import Annotated, Any, Literal

from fastapi import FastAPI, HTTPException, Path, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

from . import __version__, season, store, strategy, telemetry
from .catalog import CIRCUIT_PROFILES
from .config import DEFAULT_SEASON, SEASONS
from .forecast import Forecaster


@lru_cache
def forecaster() -> Forecaster:
    return Forecaster()


@asynccontextmanager
async def lifespan(_: FastAPI):
    forecaster()  # load before the first request, not during it
    yield


app = FastAPI(title="Pitwall API", version=__version__, lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

Season = Annotated[int, Path(ge=SEASONS[0], le=SEASONS[-1])]
Conditions = Literal["dry", "mixed", "wet"]


class ForecastRequest(BaseModel):
    round: int | None = Field(None, description="2026 round. Leave out to use today's form at circuit_id.")
    circuit_id: str | None = None
    grid: list[str] | None = Field(None, max_length=30, description="Driver ids from pole to last.")
    conditions: Conditions = "dry"


class Stint(BaseModel):
    compound: Literal["SOFT", "MEDIUM", "HARD"]
    laps: int = Field(ge=1, le=80)


class RaceRequest(BaseModel):
    round: int | None = None
    circuit_id: str | None = None
    grid: list[str] | None = Field(None, max_length=30)
    driver_id: str
    stints: list[Stint] = Field(min_length=2, max_length=5)
    safety_car: Literal["none", "random", "certain"] = "random"
    seed: int = Field(1, ge=0, le=1_000_000)


def _forecast(round_num: int | None, circuit_id: str | None, grid: list[str] | None, conditions: str) -> dict[str, Any]:
    if round_num is None and circuit_id is None:
        raise HTTPException(422, "Send either a round or a circuit_id.")
    try:
        return forecaster().forecast(round_num, circuit_id, grid, conditions)
    except KeyError as exc:
        raise HTTPException(404, exc.args[0]) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/")
@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "version": __version__, "trained_at": forecaster().report["trained_at"]}


@app.get("/api/bootstrap")
def bootstrap() -> dict[str, Any]:
    """Everything the interface needs for its menus."""
    return {
        "season": DEFAULT_SEASON,
        "seasons": SEASONS,
        "data_updated": store.metadata()["updated_at"],
        "races": [{k: r[k] for k in ("round", "race_name", "date", "circuit_id", "locality", "country")} for r in store.calendar(DEFAULT_SEASON)],
        "circuits": sorted(({"circuit_id": cid, "name": c["name"], "country": c["country"]} for cid, c in CIRCUIT_PROFILES.items()), key=lambda c: c["country"]),
    }


@app.post("/api/forecast")
def forecast(req: ForecastRequest) -> dict[str, Any]:
    return _forecast(req.round, req.circuit_id, req.grid, req.conditions)


@app.get("/api/seasons/{year}")
def season_overview(year: Season) -> dict[str, Any]:
    return season.overview(year)


@app.get("/api/seasons/{year}/races/{round_num}")
def race_result(year: Season, round_num: int) -> dict[str, Any]:
    try:
        return season.race(year, round_num)
    except KeyError as exc:
        raise HTTPException(404, exc.args[0]) from exc


@app.get("/api/strategy/{circuit_id}")
def strategy_overview(circuit_id: str) -> dict[str, Any]:
    if circuit_id not in CIRCUIT_PROFILES:
        raise HTTPException(404, f"Unknown circuit '{circuit_id}'.")
    return strategy.overview(circuit_id)


@app.post("/api/strategy/race")
def strategy_race(req: RaceRequest) -> dict[str, Any]:
    field = _forecast(req.round, req.circuit_id, req.grid, "dry")
    try:
        return strategy.race(
            field["circuit"]["circuit_id"], field["drivers"], req.driver_id,
            [(s.compound, s.laps) for s in req.stints], req.safety_car, req.seed,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/api/telemetry")
def telemetry_sessions() -> list[dict[str, Any]]:
    return telemetry.sessions()


@app.get("/api/telemetry/{circuit_id}")
def telemetry_compare(circuit_id: str, a: Annotated[str, Query()], b: Annotated[str, Query()]) -> dict[str, Any]:
    try:
        return telemetry.compare(circuit_id, a, b)
    except telemetry.TelemetryUnavailable as exc:
        raise HTTPException(404, str(exc)) from exc


@app.get("/api/model")
def model_report() -> dict[str, Any]:
    engine = forecaster()
    return {**engine.report, "settings": engine.settings, "weights": engine.weights()}
