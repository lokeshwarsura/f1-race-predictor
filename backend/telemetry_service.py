from __future__ import annotations

import hashlib
import json
from typing import Any

import numpy as np
import pandas as pd
import requests

from config import OPENF1_CACHE_DIR, get_circuit_profile, get_team_color


def _compute_dominance(samples: list[dict[str, Any]], c1: str, c2: str, seg_count: int = 12) -> list[dict[str, Any]]:
    """Compute mini-sector dominance comparing average speed between driver 1 and driver 2."""
    n = len(samples)
    out = []
    for i in range(seg_count):
        a = int(i * n / seg_count)
        b = int((i + 1) * n / seg_count)
        chunk = samples[a:b]
        if not chunk:
            continue
        avg1 = float(np.mean([p[f"{c1}_speed"] for p in chunk]))
        avg2 = float(np.mean([p[f"{c2}_speed"] for p in chunk]))
        winner = c1 if avg1 >= avg2 else c2
        out.append({"segment": i, "winner_code": winner, "delta_kmh": round(avg1 - avg2, 1)})
    return out


def _build_response_from_openf1_pair(
    cached: dict[str, Any],
    circuit_id: str,
    driver1: dict[str, Any],
    driver2: dict[str, Any],
    source_tag: str,
) -> dict[str, Any] | None:
    d1_num = str(driver1.get("driver_number", ""))
    d2_num = str(driver2.get("driver_number", ""))
    drivers_map = cached.get("drivers", {})
    if d1_num not in drivers_map or d2_num not in drivers_map:
        return None

    p1 = drivers_map[d1_num]
    p2 = drivers_map[d2_num]
    c1 = driver1["driver_code"]
    c2 = driver2["driver_code"]
    circ = get_circuit_profile(circuit_id)
    max_dist = float(circ["length_km"]) * 1000.0
    n = len(p1["speed"])
    dists = np.linspace(0.0, max_dist, n)

    t1 = np.array(p1["time_s"], dtype=float)
    t2 = np.array(p2["time_s"], dtype=float)
    delta = t1 - t2  # negative = driver1 ahead

    samples = [
        {
            "distance_m": int(dists[i]),
            f"{c1}_speed": p1["speed"][i],
            f"{c2}_speed": p2["speed"][i],
            f"{c1}_throttle": p1["throttle"][i],
            f"{c2}_throttle": p2["throttle"][i],
            f"{c1}_brake": p1["brake"][i],
            f"{c2}_brake": p2["brake"][i],
            f"{c1}_gear": p1["gear"][i],
            f"{c2}_gear": p2["gear"][i],
            f"{c1}_rpm": p1.get("rpm", [0] * n)[i],
            f"{c2}_rpm": p2.get("rpm", [0] * n)[i],
            "delta_s": round(float(delta[i]), 3),
        }
        for i in range(n)
    ]

    s1_sec = p1["sectors"]
    s2_sec = p2["sectors"]
    sectors = [
        {"sector": f"Sector {idx + 1}", c1: s1_sec[idx], c2: s2_sec[idx], "delta_s": round(s1_sec[idx] - s2_sec[idx], 3)}
        for idx in range(3)
    ]

    return {
        "source": source_tag,
        "source_label": f"Official 2026 OpenF1 Telemetry ({cached.get('circuit_short_name', circ['name'])} Q)",
        "session_key": cached.get("session_key"),
        "session_date": cached.get("session_date"),
        "weather": cached.get("weather"),
        "available_driver_numbers": [int(k) for k in drivers_map.keys()],
        "samples": samples,
        "sectors": sectors,
        "dominance": _compute_dominance(samples, c1, c2, 12),
        "summary": {
            c1: {
                "lap_number": p1.get("lap_number"),
                "lap_time_s": p1["lap_time_s"],
                "top_speed_kmh": int(max(p1["speed"])),
                "avg_speed_kmh": int(np.mean(p1["speed"])),
                "full_throttle_pct": round(float(np.mean(np.array(p1["throttle"]) > 92) * 100), 1),
            },
            c2: {
                "lap_number": p2.get("lap_number"),
                "lap_time_s": p2["lap_time_s"],
                "top_speed_kmh": int(max(p2["speed"])),
                "avg_speed_kmh": int(np.mean(p2["speed"])),
                "full_throttle_pct": round(float(np.mean(np.array(p2["throttle"]) > 92) * 100), 1),
            },
        },
    }


def _fetch_openf1_driver_lap(session_key: int, driver_number: int) -> dict[str, Any] | None:
    laps_r = requests.get(
        "https://api.openf1.org/v1/laps",
        params={"session_key": session_key, "driver_number": driver_number},
        timeout=12,
    )
    if laps_r.status_code != 200:
        return None
    laps = laps_r.json()
    valid = [
        l for l in laps
        if l.get("lap_duration") and l.get("date_start")
        and l.get("duration_sector_1") and l.get("duration_sector_2") and l.get("duration_sector_3")
    ]
    if not valid:
        return None
    best = min(valid, key=lambda x: x["lap_duration"])
    cd_r = requests.get(
        f"https://api.openf1.org/v1/car_data?session_key={session_key}&driver_number={driver_number}&date>={best['date_start']}",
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


def _try_live_openf1(season: int, circuit_id: str, race_name: str, driver1: dict[str, Any], driver2: dict[str, Any]) -> dict[str, Any] | None:
    cache_path = OPENF1_CACHE_DIR / f"{season}_{circuit_id}_Q.json"
    cached: dict[str, Any] | None = None
    if cache_path.exists():
        cached = json.loads(cache_path.read_text(encoding="utf-8"))
        # If both drivers already cached, return instantly!
        res = _build_response_from_openf1_pair(cached, circuit_id, driver1, driver2, "openf1_cached")
        if res is not None:
            return res

    try:
        if cached is None:
            s_r = requests.get("https://api.openf1.org/v1/sessions", params={"year": season, "session_name": "Qualifying"}, timeout=10)
            if s_r.status_code != 200:
                return None
            circ = get_circuit_profile(circuit_id)
            needle = circ["locality"].lower()
            sessions = s_r.json()
            match = next(
                (s for s in sessions if needle in s.get("location", "").lower() or needle in s.get("circuit_short_name", "").lower()),
                None,
            )
            if not match:
                return None
            weather_info = None
            w_r = requests.get("https://api.openf1.org/v1/weather", params={"session_key": match["session_key"]}, timeout=10)
            if w_r.status_code == 200 and w_r.json():
                w = w_r.json()[-1]
                weather_info = {
                    "air_temp_c": w.get("air_temperature"),
                    "track_temp_c": w.get("track_temperature"),
                    "humidity_pct": w.get("humidity"),
                    "wind_speed_ms": w.get("wind_speed"),
                    "pressure_hpa": w.get("pressure"),
                    "rainfall": w.get("rainfall", 0),
                }
            cached = {
                "season": season,
                "session_key": match["session_key"],
                "circuit_id": circuit_id,
                "circuit_short_name": match["circuit_short_name"],
                "session_date": match["date_start"],
                "weather": weather_info,
                "drivers": {},
            }

        sk = int(cached["session_key"])
        updated = False
        for drv in (driver1, driver2):
            num_str = str(drv.get("driver_number", ""))
            if num_str and num_str.isdigit() and num_str not in cached["drivers"]:
                payload = _fetch_openf1_driver_lap(sk, int(num_str))
                if payload:
                    cached["drivers"][num_str] = payload
                    updated = True
        if updated:
            cache_path.write_text(json.dumps(cached), encoding="utf-8")
        return _build_response_from_openf1_pair(cached, circuit_id, driver1, driver2, "openf1_live")
    except Exception:  # noqa: BLE001
        return None


def _synthesize_physics_telemetry(circuit_id: str, driver1: dict[str, Any], driver2: dict[str, Any]) -> dict[str, Any]:
    circ = get_circuit_profile(circuit_id)
    length_m = float(circ["length_km"]) * 1000.0
    top_speed = float(circ["top_speed_kmh"])
    base_lap_s = float(circ["base_lap_s"])
    corners = int(circ["corners"])

    seed = int(hashlib.md5(circuit_id.encode("utf-8")).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)
    n_pts = 120
    dist = np.linspace(0, length_m, n_pts)
    norm_d = dist / length_m

    num_zones = max(4, min(9, corners // 2))
    centers = np.linspace(0.08, 0.92, num_zones) + rng.uniform(-0.025, 0.025, size=num_zones)
    min_corner_speed = 74.0 if circ["type"] == "Street" else 108.0
    speed_env = np.full(n_pts, top_speed * 0.96)
    for idx, c in enumerate(centers):
        width = rng.uniform(0.035, 0.065)
        dip_target = rng.uniform(min_corner_speed, min_corner_speed + (95 if idx % 2 == 0 else 52))
        dip = (top_speed * 0.96 - dip_target) * np.exp(-0.5 * ((norm_d - c) / width) ** 2)
        speed_env = np.minimum(speed_env, top_speed * 0.96 - dip)

    d1_pace = np.clip(1.0 + (8.0 - driver1.get("driver_grid_avg_last5", 10.0)) * 0.0022, 0.975, 1.022)
    d2_pace = np.clip(1.0 + (8.0 - driver2.get("driver_grid_avg_last5", 10.0)) * 0.0022, 0.975, 1.022)

    c1 = driver1["driver_code"]
    c2 = driver2["driver_code"]
    s1 = np.clip(speed_env * d1_pace + np.sin(norm_d * 18.0) * 3.2, 62.0, top_speed + 4.0)
    s2 = np.clip(speed_env * d2_pace + np.cos(norm_d * 15.0) * 3.4, 62.0, top_speed + 4.0)

    def derive_controls(speed_arr: np.ndarray):
        ds = np.gradient(speed_arr)
        throttle = np.clip(np.where(ds >= -1.2, 82.0 + (speed_arr / top_speed) * 20.0, 12.0 + ds * 2.0), 0.0, 100.0)
        brake = np.clip(np.where(ds < -3.0, -ds * 8.5, 0.0), 0.0, 100.0)
        throttle = np.where(brake > 22.0, 0.0, throttle)
        gear = np.clip(np.ceil(speed_arr / (top_speed / 8.0)), 1, 8).astype(int)
        return throttle, brake, gear

    t1, b1, g1 = derive_controls(s1)
    t2, b2, g2 = derive_controls(s2)

    dx = length_m / (n_pts - 1)
    dt1 = dx / np.maximum(s1 / 3.6, 15.0)
    dt2 = dx / np.maximum(s2 / 3.6, 15.0)
    scale_factor = base_lap_s / max(float(dt1.sum()), 1.0)
    dt1 *= scale_factor
    dt2 *= scale_factor
    delta = np.cumsum(dt1 - dt2)

    samples = [
        {
            "distance_m": int(dist[i]),
            f"{c1}_speed": round(float(s1[i]), 1),
            f"{c2}_speed": round(float(s2[i]), 1),
            f"{c1}_throttle": round(float(t1[i]), 1),
            f"{c2}_throttle": round(float(t2[i]), 1),
            f"{c1}_brake": round(float(b1[i]), 1),
            f"{c2}_brake": round(float(b2[i]), 1),
            f"{c1}_gear": int(g1[i]),
            f"{c2}_gear": int(g2[i]),
            "delta_s": round(float(delta[i]), 3),
        }
        for i in range(n_pts)
    ]

    sec_splits = [slice(0, 40), slice(40, 82), slice(82, 120)]
    sectors = [
        {"sector": f"Sector {idx + 1}", c1: round(float(dt1[sl].sum()), 3), c2: round(float(dt2[sl].sum()), 3), "delta_s": round(float(dt1[sl].sum() - dt2[sl].sum()), 3)}
        for idx, sl in enumerate(sec_splits)
    ]

    return {
        "source": "physics_model",
        "source_label": f"Calibrated Lap Model ({circ['name']} — OpenF1 uncached)",
        "session_key": None,
        "session_date": None,
        "weather": None,
        "available_driver_numbers": [],
        "samples": samples,
        "sectors": sectors,
        "dominance": _compute_dominance(samples, c1, c2, 12),
        "summary": {
            c1: {"lap_number": None, "lap_time_s": round(float(dt1.sum()), 3), "top_speed_kmh": int(np.max(s1)), "avg_speed_kmh": int(np.mean(s1)), "full_throttle_pct": round(float(np.mean(t1 > 90) * 100), 1)},
            c2: {"lap_number": None, "lap_time_s": round(float(dt2.sum()), 3), "top_speed_kmh": int(np.max(s2)), "avg_speed_kmh": int(np.mean(s2)), "full_throttle_pct": round(float(np.mean(t2 > 90) * 100), 1)},
        },
    }


def get_cached_openf1_sessions() -> list[dict[str, Any]]:
    sessions = []
    for p in sorted(OPENF1_CACHE_DIR.glob("*_Q.json")):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            sessions.append({
                "circuit_id": d.get("circuit_id"),
                "season": d.get("season"),
                "session_key": d.get("session_key"),
                "drivers_count": len(d.get("drivers", {})),
            })
        except Exception:  # noqa: BLE001
            continue
    return sessions


def get_lap_telemetry(
    season: int,
    circuit_id: str,
    race_name: str,
    driver1: dict[str, Any],
    driver2: dict[str, Any],
    fetch_live: bool = False,
) -> dict[str, Any]:
    data = None
    cache_path = OPENF1_CACHE_DIR / f"{season}_{circuit_id}_Q.json"
    if cache_path.exists():
        cached = json.loads(cache_path.read_text(encoding="utf-8"))
        data = _build_response_from_openf1_pair(cached, circuit_id, driver1, driver2, "openf1_cached")

    if data is None and fetch_live:
        data = _try_live_openf1(season, circuit_id, race_name, driver1, driver2)

    if data is None:
        data = _synthesize_physics_telemetry(circuit_id, driver1, driver2)

    return {
        **data,
        "circuit": get_circuit_profile(circuit_id),
        "season": season,
        "race_name": race_name,
        "driver1": {
            "driver_id": driver1["driver_id"],
            "driver_code": driver1["driver_code"],
            "driver_name": driver1["driver_name"],
            "driver_number": driver1.get("driver_number"),
            "team_name": driver1["team_name"],
            "team_color": driver1.get("team_color") or get_team_color(driver1["constructor_id"]),
        },
        "driver2": {
            "driver_id": driver2["driver_id"],
            "driver_code": driver2["driver_code"],
            "driver_name": driver2["driver_name"],
            "driver_number": driver2.get("driver_number"),
            "team_name": driver2["team_name"],
            "team_color": driver2.get("team_color") or get_team_color(driver2["constructor_id"]),
        },
    }
