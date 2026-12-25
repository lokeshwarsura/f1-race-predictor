from __future__ import annotations

import json
import math
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import requests

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import CALENDAR_DIR, CACHE_DIR, DATA_DIR, JOLPICA_BASE_URL, QUALIFYING_CSV, SEASONS  # noqa: E402

CIRCUIT_PATHS_JSON = DATA_DIR / "circuit_paths.json"
PIT_STATS_JSON = DATA_DIR / "circuit_pit_stats.json"
OPENF1_CACHE_DIR = CACHE_DIR / "openf1"
OPENF1_CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Map Jolpica circuit_id -> bacinger/f1-circuits filename id
GEOJSON_ID_MAP = {
    "albert_park": "au-1953",
    "shanghai": "cn-2004",
    "suzuka": "jp-1962",
    "miami": "us-2022",
    "villeneuve": "ca-1978",
    "monaco": "mc-1929",
    "catalunya": "es-1991",
    "red_bull_ring": "at-1969",
    "silverstone": "gb-1948",
    "spa": "be-1925",
    "hungaroring": "hu-1986",
    "zandvoort": "nl-1948",
    "monza": "it-1922",
    "madring": "es-2026",
    "baku": "az-2016",
    "sepang": "my-1999",
    "marina_bay": "sg-2008",
    "americas": "us-2012",
    "rodriguez": "mx-1962",
    "interlagos": "br-1940",
    "vegas": "us-2023",
    "losail": "qa-2004",
    "yas_marina": "ae-2009",
    "bahrain": "bh-2002",
    "jeddah": "sa-2021",
    "imola": "it-1953",
}


def _fetch_json(url: str, params: dict[str, Any] | None = None, retries: int = 6, timeout: int = 25) -> Any:
    last_err = None
    for attempt in range(retries):
        try:
            resp = requests.get(url, params=params, timeout=timeout)
            if resp.status_code == 429:
                wait = int(resp.headers.get("Retry-After", 0) or 0) or (3 * (attempt + 1))
                last_err = f"429 rate limited ({wait}s)"
                time.sleep(wait)
                continue
            resp.raise_for_status()
            return resp.json()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def _parse_lap_time_s(value: str | None) -> float | None:
    if not value:
        return None
    try:
        s = value.strip()
        if ":" in s:
            mins, secs = s.split(":", 1)
            return int(mins) * 60.0 + float(secs)
        return float(s)
    except Exception:  # noqa: BLE001
        return None


def _project_coords_to_svg(coords: list[list[float]], width: float = 340.0, height: float = 200.0, pad: float = 18.0) -> dict[str, Any]:
    lons = np.array([c[0] for c in coords], dtype=float)
    lats = np.array([c[1] for c in coords], dtype=float)
    cos_lat = math.cos(math.radians(float(np.mean(lats))))
    xs = (lons - lons.mean()) * cos_lat
    ys = -(lats - lats.mean())  # invert Y for SVG screen coordinates

    x_min, x_max = float(xs.min()), float(xs.max())
    y_min, y_max = float(ys.min()), float(ys.max())
    span_x = max(x_max - x_min, 1e-9)
    span_y = max(y_max - y_min, 1e-9)
    scale = min((width - 2 * pad) / span_x, (height - 2 * pad) / span_y)

    sx = (xs - (x_min + x_max) / 2.0) * scale + width / 2.0
    sy = (ys - (y_min + y_max) / 2.0) * scale + height / 2.0

    # Downsample slightly if extremely dense while keeping sharp corners
    if len(sx) > 140:
        idx = np.linspace(0, len(sx) - 1, 140).astype(int)
        sx = sx[idx]
        sy = sy[idx]

    def build_path(x_arr: np.ndarray, y_arr: np.ndarray, close: bool = False) -> str:
        pts = [f"{x_arr[0]:.1f} {y_arr[0]:.1f}"] + [f"L {x:.1f} {y:.1f}" for x, y in zip(x_arr[1:], y_arr[1:])]
        return "M " + " ".join(pts) + (" Z" if close else "")

    n = len(sx)
    s1_end = max(2, int(n * 0.33))
    s2_end = max(s1_end + 2, int(n * 0.67))
    # Close sector 3 back to start
    s3_x = np.append(sx[s2_end:], sx[0])
    s3_y = np.append(sy[s2_end:], sy[0])

    # Create 12 normalized mini-sector path segments for track dominance visualization
    segments = []
    seg_count = 12
    for i in range(seg_count):
        a = int(i * (n - 1) / seg_count)
        b = int((i + 1) * (n - 1) / seg_count)
        seg_x = sx[a : b + 1]
        seg_y = sy[a : b + 1]
        if i == seg_count - 1:
            seg_x = np.append(seg_x, sx[0])
            seg_y = np.append(seg_y, sy[0])
        if len(seg_x) >= 2:
            segments.append(build_path(seg_x, seg_y, close=False))

    return {
        "svg_path": build_path(sx, sy, close=True),
        "sector_paths": [
            build_path(sx[: s1_end + 1], sy[: s1_end + 1]),
            build_path(sx[s1_end : s2_end + 1], sy[s1_end : s2_end + 1]),
            build_path(s3_x, s3_y),
        ],
        "mini_sectors": segments,
        "start_point": [round(float(sx[0]), 1), round(float(sy[0]), 1)],
        "viewbox": f"0 0 {int(width)} {int(height)}",
    }


def fetch_real_circuit_paths() -> None:
    print("Fetching real GPS GeoJSON circuit outlines from bacinger/f1-circuits...")
    out: dict[str, Any] = {}
    for cid, gid in GEOJSON_ID_MAP.items():
        url = f"https://raw.githubusercontent.com/bacinger/f1-circuits/master/circuits/{gid}.geojson"
        try:
            geo = _fetch_json(url, retries=3, timeout=15)
            feat = geo["features"][0]
            geom = feat["geometry"]
            coords = geom["coordinates"] if geom["type"] == "LineString" else geom["coordinates"][0]
            proj = _project_coords_to_svg(coords)
            props = feat.get("properties", {})
            out[cid] = {
                **proj,
                "geojson_id": gid,
                "official_length_m": props.get("length"),
                "first_gp": props.get("firstgp"),
                "opened": props.get("opened"),
            }
            print(f"  OK {cid:15s} ({gid}) -> {len(coords)} GPS pts")
        except Exception as exc:  # noqa: BLE001
            print(f"  WARN {cid}: {exc}")
    CIRCUIT_PATHS_JSON.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved {len(out)} real circuit SVG geometries to {CIRCUIT_PATHS_JSON}")


def fetch_qualifying_all_seasons() -> None:
    print("Fetching 2022–2026 qualifying times from Jolpica...")
    all_rows: list[dict[str, Any]] = []
    for season in SEASONS:
        q_cache = DATA_DIR / f"qualifying_{season}.csv"
        if q_cache.exists():
            print(f"  Using cached qualifying_{season}.csv")
            all_rows.extend(pd.read_csv(q_cache).to_dict(orient="records"))
            continue

        season_rows: list[dict[str, Any]] = []
        limit = 100
        offset = 0
        total = None
        while total is None or offset < total:
            payload = _fetch_json(f"{JOLPICA_BASE_URL}/{season}/qualifying.json", params={"limit": limit, "offset": offset})
            mr = payload["MRData"]
            total = int(mr["total"])
            for race in mr["RaceTable"]["Races"]:
                rnd = int(race["round"])
                q_results = race.get("QualifyingResults", [])
                parsed_entries = []
                for qr in q_results:
                    q1 = _parse_lap_time_s(qr.get("Q1"))
                    q2 = _parse_lap_time_s(qr.get("Q2"))
                    q3 = _parse_lap_time_s(qr.get("Q3"))
                    best_q = min([t for t in [q1, q2, q3] if t is not None], default=None)
                    parsed_entries.append((qr, q1, q2, q3, best_q))

                pole_time = min([e[4] for e in parsed_entries if e[4] is not None], default=None)
                for qr, q1, q2, q3, best_q in parsed_entries:
                    drv = qr["Driver"]
                    cons = qr["Constructor"]
                    gap_pole = (best_q - pole_time) if (best_q is not None and pole_time is not None) else None
                    season_rows.append(
                        {
                            "season": season,
                            "round": rnd,
                            "driver_id": drv["driverId"],
                            "constructor_id": cons["constructorId"],
                            "quali_position": int(qr.get("position", 20) or 20),
                            "q1_s": round(q1, 3) if q1 is not None else np.nan,
                            "q2_s": round(q2, 3) if q2 is not None else np.nan,
                            "q3_s": round(q3, 3) if q3 is not None else np.nan,
                            "best_quali_s": round(best_q, 3) if best_q is not None else np.nan,
                            "quali_gap_to_pole_s": round(gap_pole, 3) if gap_pole is not None else np.nan,
                            "made_q2": int(q2 is not None),
                            "made_q3": int(q3 is not None),
                        }
                    )
            offset += limit
            if total is not None and offset < total:
                time.sleep(0.85)

        pd.DataFrame(season_rows).to_csv(q_cache, index=False)
        all_rows.extend(season_rows)
        print(f"  -> {season}: {len(season_rows)} qualifying entries")
        time.sleep(0.8)

    df_q = pd.DataFrame(all_rows).sort_values(["season", "round", "quali_position"]).reset_index(drop=True)
    df_q.to_csv(QUALIFYING_CSV, index=False)
    print(f"Saved {len(df_q)} total qualifying rows to {QUALIFYING_CSV}")


def fetch_2026_pit_stop_stats() -> None:
    print("Fetching real 2026 circuit pit stop statistics from Jolpica...")
    cal_path = CALENDAR_DIR / "2026.json"
    if not cal_path.exists():
        return
    calendar = json.loads(cal_path.read_text(encoding="utf-8"))
    stats: dict[str, Any] = {}
    if PIT_STATS_JSON.exists():
        stats = json.loads(PIT_STATS_JSON.read_text(encoding="utf-8"))

    for race in calendar:
        cid = race["circuit_id"]
        rnd = race["round"]
        if cid in stats:
            continue
        try:
            payload = _fetch_json(f"{JOLPICA_BASE_URL}/2026/{rnd}/pitstops.json", params={"limit": 100}, retries=4)
            races = payload["MRData"]["RaceTable"]["Races"]
            stops = races[0].get("PitStops", []) if races else []
            if not stops:
                continue
            durations = []
            first_stop_laps = {}
            stop_counts: dict[str, int] = {}
            for st in stops:
                drv = st["driverId"]
                lap = int(st["lap"])
                stop_num = int(st["stop"])
                stop_counts[drv] = max(stop_counts.get(drv, 0), stop_num)
                if stop_num == 1 and 2 <= lap <= 65:
                    first_stop_laps[drv] = lap
                dur = _parse_lap_time_s(st.get("duration"))
                if dur is not None and 15.0 <= dur <= 45.0:
                    durations.append(dur)

            stats[cid] = {
                "season": 2026,
                "round": rnd,
                "total_stops": len(stops),
                "avg_stops_per_driver": round(float(np.mean(list(stop_counts.values()))), 2) if stop_counts else 1.5,
                "median_pit_lap_1": int(np.median(list(first_stop_laps.values()))) if first_stop_laps else 20,
                "pit_window_start": int(np.percentile(list(first_stop_laps.values()), 25)) if first_stop_laps else 16,
                "pit_window_end": int(np.percentile(list(first_stop_laps.values()), 75)) if first_stop_laps else 25,
                "median_pit_loss_s": round(float(np.median(durations)), 2) if durations else 22.0,
            }
            print(f"  OK R{rnd:02d} {cid:14s}: {len(stops)} stops, median L{stats[cid]['median_pit_lap_1']}, loss {stats[cid]['median_pit_loss_s']}s")
            time.sleep(0.65)
        except Exception as exc:  # noqa: BLE001
            print(f"  WARN pitstops {cid}: {exc}")

    PIT_STATS_JSON.write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print(f"Saved pit stop stats for {len(stats)} circuits to {PIT_STATS_JSON}")


def prefetch_openf1_telemetry() -> None:
    print("Pre-caching real 2026 OpenF1 Qualifying telemetry for marquee circuits...")
    sessions = _fetch_json("https://api.openf1.org/v1/sessions", params={"year": 2026, "session_name": "Qualifying"})
    target_circuits = {
        "yas_marina": ("Yas Marina", [12, 1, 63, 4, 44, 16, 81]),
        "monza": ("Monza", [12, 1, 63, 4, 44, 16, 81]),
        "monaco": ("Monte Carlo", [12, 1, 63, 4, 44, 16, 81]),
        "silverstone": ("Silverstone", [12, 1, 63, 4, 44, 16, 81]),
        "spa": ("Spa-Francorchamps", [12, 1, 63, 4, 44, 16, 81]),
        "suzuka": ("Suzuka", [12, 1, 63, 4, 44, 16, 81]),
    }

    for cid, (needle, drv_nums) in target_circuits.items():
        out_path = OPENF1_CACHE_DIR / f"2026_{cid}_Q.json"
        if out_path.exists():
            print(f"  Using cached {out_path.name}")
            continue
        match = next(
            (s for s in sessions if needle.lower() in s.get("circuit_short_name", "").lower() or needle.lower() in s.get("location", "").lower()),
            None,
        )
        if not match:
            print(f"  WARN no OpenF1 session match for {cid}")
            continue
        sk = match["session_key"]
        print(f"  Fetching OpenF1 session {sk} ({match['circuit_short_name']})...")

        # Real session weather
        weather_info = None
        try:
            w_list = _fetch_json("https://api.openf1.org/v1/weather", params={"session_key": sk}, retries=3)
            if w_list:
                w = w_list[-1]
                weather_info = {
                    "air_temp_c": w.get("air_temperature"),
                    "track_temp_c": w.get("track_temperature"),
                    "humidity_pct": w.get("humidity"),
                    "wind_speed_ms": w.get("wind_speed"),
                    "pressure_hpa": w.get("pressure"),
                    "rainfall": w.get("rainfall", 0),
                }
        except Exception:  # noqa: BLE001
            pass

        drivers_payload: dict[str, Any] = {}
        for num in drv_nums:
            try:
                laps = _fetch_json("https://api.openf1.org/v1/laps", params={"session_key": sk, "driver_number": num}, retries=3)
                valid = [l for l in laps if l.get("lap_duration") and l.get("date_start") and l.get("duration_sector_1") and l.get("duration_sector_2") and l.get("duration_sector_3")]
                if not valid:
                    continue
                best = min(valid, key=lambda x: x["lap_duration"])
                # Fetch car_data from lap start
                cd_url = f"https://api.openf1.org/v1/car_data?session_key={sk}&driver_number={num}&date>={best['date_start']}"
                cd = _fetch_json(cd_url, retries=3)
                # Filter samples strictly to lap duration window
                lap_end_ts = pd.Timestamp(best["date_start"]) + pd.Timedelta(seconds=float(best["lap_duration"]) + 0.5)
                lap_pts = [p for p in cd if pd.Timestamp(p["date"]) <= lap_end_ts]
                if len(lap_pts) < 40:
                    continue
                # Downsample/interpolate cleanly to 120 normalized distance points
                t0 = pd.Timestamp(lap_pts[0]["date"]).timestamp()
                ts = np.array([pd.Timestamp(p["date"]).timestamp() - t0 for p in lap_pts], dtype=float)
                spd = np.array([float(p.get("speed") or 0) for p in lap_pts], dtype=float)
                thr = np.array([float(p.get("throttle") or 0) for p in lap_pts], dtype=float)
                brk = np.array([float(p.get("brake") or 0) for p in lap_pts], dtype=float)
                gear = np.array([float(p.get("n_gear") or 0) for p in lap_pts], dtype=float)
                rpm = np.array([float(p.get("rpm") or 0) for p in lap_pts], dtype=float)

                # Integrate speed -> cumulative distance along lap
                dt = np.diff(ts, prepend=ts[0])
                dist = np.cumsum((spd / 3.6) * np.maximum(dt, 0.0))
                total_dist = float(dist[-1]) if dist[-1] > 100 else 1.0
                norm_d = np.linspace(0.0, total_dist, 120)

                s_i = np.interp(norm_d, dist, spd)
                t_i = np.interp(norm_d, dist, thr)
                b_i = np.interp(norm_d, dist, brk)
                g_i = np.rint(np.interp(norm_d, dist, gear)).astype(int)
                r_i = np.rint(np.interp(norm_d, dist, rpm)).astype(int)
                time_i = np.interp(norm_d, dist, ts)

                drivers_payload[str(num)] = {
                    "driver_number": num,
                    "lap_number": int(best["lap_number"]),
                    "lap_time_s": round(float(best["lap_duration"]), 3),
                    "sectors": [
                        round(float(best["duration_sector_1"]), 3),
                        round(float(best["duration_sector_2"]), 3),
                        round(float(best["duration_sector_3"]), 3),
                    ],
                    "distance_total_m": round(total_dist, 1),
                    "speed": [round(float(x), 1) for x in s_i],
                    "throttle": [round(float(x), 1) for x in t_i],
                    "brake": [round(float(x), 1) for x in b_i],
                    "gear": [int(x) for x in g_i],
                    "rpm": [int(x) for x in r_i],
                    "time_s": [round(float(x), 3) for x in time_i],
                }
                time.sleep(0.35)
            except Exception as exc:  # noqa: BLE001
                print(f"    WARN drv #{num}: {exc}")

        if len(drivers_payload) >= 2:
            out_path.write_text(
                json.dumps(
                    {
                        "season": 2026,
                        "session_key": sk,
                        "circuit_id": cid,
                        "circuit_short_name": match["circuit_short_name"],
                        "session_date": match["date_start"],
                        "weather": weather_info,
                        "drivers": drivers_payload,
                    }
                ),
                encoding="utf-8",
            )
            print(f"  OK Saved {out_path.name} ({len(drivers_payload)} drivers, real OpenF1 telemetry)")
        time.sleep(0.5)


if __name__ == "__main__":
    fetch_real_circuit_paths()
    fetch_qualifying_all_seasons()
    fetch_2026_pit_stop_stats()
    prefetch_openf1_telemetry()

