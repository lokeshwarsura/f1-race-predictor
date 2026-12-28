"""Qualifying-lap telemetry from OpenF1. Only recorded data: if a lap is missing, say so."""
from __future__ import annotations

import json
import re
from typing import Any

import numpy as np
import pandas as pd
import requests

from . import store
from .catalog import get_circuit_profile, get_team_color
from .config import DEFAULT_SEASON, OPENF1_CACHE_DIR

OPENF1 = "https://api.openf1.org/v1"
MINI_SECTORS = 12


class TelemetryUnavailable(Exception):
    pass


def _cache_path(circuit_id: str):
    # circuit_id reaches the file system, so only known circuits are allowed
    if not re.fullmatch(r"[a-z_]+", circuit_id) or circuit_id not in {r["circuit_id"] for r in store.calendar(DEFAULT_SEASON)}:
        raise TelemetryUnavailable(f"No {DEFAULT_SEASON} qualifying session at '{circuit_id}'.")
    return OPENF1_CACHE_DIR / f"{DEFAULT_SEASON}_{circuit_id}_Q.json"


def _entrants(circuit_id: str) -> pd.DataFrame:
    df = store.results()
    race = df[(df["season"] == DEFAULT_SEASON) & (df["circuit_id"] == circuit_id)]
    return race.sort_values("quali_position").drop_duplicates("driver_id")


def sessions() -> list[dict[str, Any]]:
    """Every qualifying session of the season, and which drivers are already saved."""
    out = []
    for race in store.calendar(DEFAULT_SEASON):
        path = _cache_path(race["circuit_id"])
        saved = set(json.loads(path.read_text(encoding="utf-8"))["drivers"]) if path.exists() else set()
        out.append(
            {
                "circuit_id": race["circuit_id"],
                "race_name": race["race_name"],
                "drivers": [
                    {
                        "driver_id": r.driver_id, "code": r.driver_code, "name": r.driver_name,
                        "color": get_team_color(r.constructor_id), "saved": str(r.driver_number) in saved,
                    }
                    for r in _entrants(race["circuit_id"]).itertuples()
                ],
            }
        )
    return out


def compare(circuit_id: str, first: str, second: str) -> dict[str, Any]:
    if first == second:
        raise TelemetryUnavailable("Pick two different drivers.")
    _cache_path(circuit_id)  # rejects unknown circuits
    entrants = _entrants(circuit_id).set_index("driver_id")
    missing = [d for d in (first, second) if d not in entrants.index]
    if missing:
        raise TelemetryUnavailable(f"{missing[0]} did not take part in this session.")
    people = [entrants.loc[d] for d in (first, second)]
    session = _load_session(circuit_id, [str(p["driver_number"]) for p in people])
    laps = [session["drivers"][str(p["driver_number"])] for p in people]

    speed = [np.array(lap["speed"]) for lap in laps]
    # Car data is sampled about four times a second, so its clock can miss the line by a
    # few tenths. Stretch each trace to match the official lap time.
    time = [np.array(lap["time_s"]) * lap["lap_time_s"] / lap["time_s"][-1] for lap in laps]
    chunks = np.array_split(np.arange(len(speed[0])), MINI_SECTORS)
    circuit = get_circuit_profile(circuit_id)
    return {
        "circuit": circuit,
        "session_date": session["session_date"],
        "weather": session.get("weather"),
        "distance_m": np.linspace(0, circuit["length_km"] * 1000, len(speed[0])).round().astype(int).tolist(),
        "gap_s": (time[1] - time[0]).round(3).tolist(),  # positive: first driver is ahead
        "mini_sectors": [int(speed[1][c].mean() > speed[0][c].mean()) for c in chunks],
        "drivers": [
            {
                "driver_id": driver, "code": p["driver_code"], "name": p["driver_name"],
                "color": get_team_color(p["constructor_id"]), "team": p["team_name"],
                "lap_time_s": lap["lap_time_s"], "sectors": lap["sectors"],
                "speed": lap["speed"], "throttle": lap["throttle"], "brake": lap["brake"], "gear": lap["gear"],
                "top_speed": max(lap["speed"]),
                "full_throttle": round(float((np.array(lap["throttle"]) > 95).mean()), 3),
            }
            for driver, p, lap in zip((first, second), people, laps)
        ],
    }


def _load_session(circuit_id: str, numbers: list[str]) -> dict[str, Any]:
    path = _cache_path(circuit_id)
    session = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
    if session and all(n in session["drivers"] for n in numbers):
        return session
    try:
        session = session or _find_session(circuit_id)
        for number in numbers:
            if number not in session["drivers"]:
                lap = _fetch_fastest_lap(int(session["session_key"]), int(number))
                if lap is None:
                    raise TelemetryUnavailable(f"OpenF1 has no complete lap for car {number} in this session.")
                session["drivers"][number] = lap
    except requests.RequestException as exc:
        raise TelemetryUnavailable("OpenF1 did not respond. Try again shortly, or pick a saved session.") from exc
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(session), encoding="utf-8")
    return session


def _find_session(circuit_id: str) -> dict[str, Any]:
    race = next(r for r in store.calendar(DEFAULT_SEASON) if r["circuit_id"] == circuit_id)
    response = requests.get(f"{OPENF1}/sessions", params={"year": DEFAULT_SEASON, "session_name": "Qualifying"}, timeout=12)
    response.raise_for_status()
    race_day = pd.Timestamp(race["date"])
    # Match on date: qualifying is the day before the race, whatever the venue is called.
    match = next((s for s in response.json() if 0 <= (race_day - pd.Timestamp(s["date_start"][:10])).days <= 2), None)
    if match is None:
        raise TelemetryUnavailable("OpenF1 has no qualifying session for this race.")
    weather = requests.get(f"{OPENF1}/weather", params={"session_key": match["session_key"]}, timeout=12)
    latest = weather.json()[-1] if weather.ok and weather.json() else None
    return {
        "season": DEFAULT_SEASON,
        "session_key": match["session_key"],
        "circuit_id": circuit_id,
        "session_date": match["date_start"],
        "weather": latest and {
            "air_temp_c": latest.get("air_temperature"), "track_temp_c": latest.get("track_temperature"),
            "humidity_pct": latest.get("humidity"), "wind_speed_ms": latest.get("wind_speed"), "rainfall": latest.get("rainfall", 0),
        },
        "drivers": {},
    }


def _fetch_fastest_lap(session_key: int, driver_number: int) -> dict[str, Any] | None:
    laps_r = requests.get(
        f"{OPENF1}/laps",
        params={"session_key": session_key, "driver_number": driver_number},
        timeout=12,
    )
    if laps_r.status_code != 200:
        return None
    laps = laps_r.json()
    valid = [
        lap for lap in laps
        if lap.get("lap_duration") and lap.get("date_start")
        and all(lap.get(f"duration_sector_{i}") for i in (1, 2, 3))
    ]
    if not valid:
        return None
    best = min(valid, key=lambda x: x["lap_duration"])
    cd_r = requests.get(
        f"{OPENF1}/car_data?session_key={session_key}&driver_number={driver_number}&date>={best['date_start']}",
        timeout=15,
    )
    if cd_r.status_code != 200:
        return None
    cd = cd_r.json()
    end_ts = pd.Timestamp(best["date_start"]) + pd.Timedelta(seconds=float(best["lap_duration"]) + 0.5)
    pts = [p for p in cd if pd.Timestamp(p["date"]) <= end_ts]
    if len(pts) < 40:
        return None

    t0 = pd.Timestamp(pts[0]["date"]).timestamp()
    ts = np.array([pd.Timestamp(p["date"]).timestamp() - t0 for p in pts], dtype=float)
    spd = np.array([float(p.get("speed") or 0) for p in pts], dtype=float)
    thr = np.array([float(p.get("throttle") or 0) for p in pts], dtype=float)
    brk = np.array([float(p.get("brake") or 0) for p in pts], dtype=float)
    gear = np.array([float(p.get("n_gear") or 0) for p in pts], dtype=float)
    rpm = np.array([float(p.get("rpm") or 0) for p in pts], dtype=float)

    dt = np.diff(ts, prepend=ts[0])
    dist = np.cumsum((spd / 3.6) * np.maximum(dt, 0.0))
    total_dist = float(dist[-1]) if dist[-1] > 100 else 1.0
    norm_d = np.linspace(0.0, total_dist, 120)

    return {
        "driver_number": driver_number,
        "lap_number": int(best["lap_number"]),
        "lap_time_s": round(float(best["lap_duration"]), 3),
        "sectors": [
            round(float(best["duration_sector_1"]), 3),
            round(float(best["duration_sector_2"]), 3),
            round(float(best["duration_sector_3"]), 3),
        ],
        "distance_total_m": round(total_dist, 1),
        "speed": [round(float(x), 1) for x in np.interp(norm_d, dist, spd)],
        "throttle": [round(float(x), 1) for x in np.interp(norm_d, dist, thr)],
        "brake": [round(float(x), 1) for x in np.interp(norm_d, dist, brk)],
        "gear": [int(x) for x in np.rint(np.interp(norm_d, dist, gear))],
        "rpm": [int(x) for x in np.rint(np.interp(norm_d, dist, rpm))],
        "time_s": [round(float(x), 3) for x in np.interp(norm_d, dist, ts)],
    }
