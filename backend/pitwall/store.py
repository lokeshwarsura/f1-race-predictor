"""Read-only access to the committed data files. Each file is parsed once."""
from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

import pandas as pd

from . import config


@lru_cache
def results() -> pd.DataFrame:
    """Race results joined with each driver's qualifying gap to pole."""
    races = pd.read_csv(config.RESULTS_CSV, dtype={"driver_number": str})
    quali = pd.read_csv(config.QUALIFYING_CSV)
    keys = ["season", "round", "driver_id"]
    gaps = quali[keys + ["quali_position", "quali_gap_to_pole_s"]].drop_duplicates(keys)
    merged = races.merge(gaps, on=keys, how="left").rename(columns={"quali_gap_to_pole_s": "quali_gap"})
    return merged.sort_values(["season", "round", "position"]).reset_index(drop=True)


def _json(path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache
def calendar(season: int) -> list[dict[str, Any]]:
    return _json(config.CALENDAR_DIR / f"{season}.json")


@lru_cache
def standings(season: int) -> dict[str, Any]:
    return _json(config.STANDINGS_DIR / f"{season}.json")


@lru_cache
def race_snapshot() -> dict[str, Any]:
    return _json(config.RACE_SNAPSHOT_JSON)


@lru_cache
def metadata() -> dict[str, Any]:
    return _json(config.METADATA_JSON)
