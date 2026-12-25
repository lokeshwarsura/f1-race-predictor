from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query

from config import DEFAULT_SEASON
from db import get_dataset_sources
from services.analytics_service import (
    get_circuit_intelligence,
    get_constructor_analytics,
    get_driver_analytics,
    get_historical_timing_board,
    get_strategy_analysis,
    get_tire_analysis,
    get_weather_intelligence,
)

router = APIRouter(prefix="/api", tags=["Intelligence & Analytics"])


@router.get("/analytics/drivers")
def driver_analytics(season: int = Query(default=DEFAULT_SEASON, ge=2022, le=2026)) -> dict[str, Any]:
    return get_driver_analytics(season)


@router.get("/analytics/constructors")
def constructor_analytics(season: int = Query(default=DEFAULT_SEASON, ge=2022, le=2026)) -> dict[str, Any]:
    return get_constructor_analytics(season)


@router.get("/strategy")
def strategy_analysis(
    circuit_id: str = Query(default="yas_marina"),
    safety_car_lap: int | None = Query(default=None, ge=1, le=78),
) -> dict[str, Any]:
    return get_strategy_analysis(circuit_id=circuit_id, safety_car_lap=safety_car_lap)


@router.get("/tires")
def tire_analysis(circuit_id: str = Query(default="yas_marina")) -> dict[str, Any]:
    return get_tire_analysis(circuit_id=circuit_id)


@router.get("/circuits/{circuit_id}/intelligence")
def circuit_intelligence(circuit_id: str) -> dict[str, Any]:
    return get_circuit_intelligence(circuit_id)


@router.get("/weather")
def weather_intelligence() -> dict[str, Any]:
    return get_weather_intelligence()


@router.get("/timing")
def historical_timing(lap: int | None = Query(default=None, ge=1, le=80)) -> dict[str, Any]:
    return get_historical_timing_board(lap_number=lap)


@router.get("/data/sources")
def data_sources() -> dict[str, Any]:
    return {"sources": get_dataset_sources()}
