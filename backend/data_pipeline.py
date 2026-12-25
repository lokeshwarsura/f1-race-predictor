import json
import time
from datetime import datetime, timezone
from typing import Any

import pandas as pd
import requests

from config import (
    CALENDAR_DIR,
    JOLPICA_BASE_URL,
    METADATA_JSON,
    RESULTS_CSV,
    SEASONS,
    STANDINGS_DIR,
    get_constructor_display,
    get_team_color,
    get_team_lineage,
)

STANDINGS_DIR.mkdir(parents=True, exist_ok=True)
CALENDAR_DIR.mkdir(parents=True, exist_ok=True)


def _fetch_json(url: str, params: dict[str, Any] | None = None, retries: int = 7) -> dict[str, Any]:
    last_err: Exception | str | None = None
    for attempt in range(retries):
        try:
            resp = requests.get(url, params=params, timeout=25)
            if resp.status_code == 429:
                wait = int(resp.headers.get("Retry-After", 0) or 0) or (3 * (attempt + 1))
                last_err = f"HTTP 429 (rate limited, waited {wait}s)"
                time.sleep(wait)
                continue
            resp.raise_for_status()
            return resp.json()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def fetch_season_results(season: int) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    limit = 100
    offset = 0
    total = None

    while total is None or offset < total:
        payload = _fetch_json(
            f"{JOLPICA_BASE_URL}/{season}/results.json",
            params={"limit": limit, "offset": offset},
        )
        mrdata = payload["MRData"]
        total = int(mrdata["total"])
        races = mrdata["RaceTable"]["Races"]

        for race in races:
            round_num = int(race["round"])
            race_name = race["raceName"]
            race_date = race["date"]
            circuit = race["Circuit"]
            circuit_id = circuit["circuitId"]
            circuit_name = circuit["circuitName"]
            locality = circuit["Location"]["locality"]
            country = circuit["Location"]["country"]

            for res in race.get("Results", []):
                driver = res["Driver"]
                constructor = res["Constructor"]
                constructor_id = constructor["constructorId"]
                position_text = str(res.get("positionText", ""))
                position_order = int(res.get("position", 20))
                status = str(res.get("status", "Finished"))
                finished = position_text.isdigit()
                grid_raw = int(res.get("grid", 0) or 0)
                laps = int(res.get("laps", 0) or 0)
                points = float(res.get("points", 0.0) or 0.0)
                fastest_lap = res.get("FastestLap", {})
                fl_rank = int(fastest_lap.get("rank", 99)) if fastest_lap.get("rank") else 99
                fl_time = fastest_lap.get("Time", {}).get("time")

                rows.append(
                    {
                        "season": season,
                        "round": round_num,
                        "race_name": race_name,
                        "date": race_date,
                        "circuit_id": circuit_id,
                        "circuit_name": circuit_name,
                        "locality": locality,
                        "country": country,
                        "driver_id": driver["driverId"],
                        "driver_code": driver.get("code") or driver["familyName"][:3].upper(),
                        "driver_number": str(res.get("number") or driver.get("permanentNumber") or ""),
                        "driver_name": f"{driver['givenName']} {driver['familyName']}",
                        "nationality": driver.get("nationality", ""),
                        "constructor_id": constructor_id,
                        "team_lineage": get_team_lineage(constructor_id),
                        "team_name": get_constructor_display(constructor_id, constructor["name"]),
                        "grid": grid_raw,
                        "position": position_order,
                        "position_text": position_text,
                        "points": points,
                        "laps": laps,
                        "status": status,
                        "is_finished": int(finished),
                        "is_dnf": int(not finished and status not in {"Finished"} and not status.startswith("+")),
                        "is_winner": int(position_order == 1),
                        "is_podium": int(position_order <= 3),
                        "is_points": int(position_order <= 10),
                        "fastest_lap_rank": fl_rank,
                        "fastest_lap_time": fl_time or "",
                    }
                )

        offset += limit
        if total is not None and offset < total:
            time.sleep(0.85)

    return rows


def fetch_season_calendar(season: int) -> list[dict[str, Any]]:
    payload = _fetch_json(f"{JOLPICA_BASE_URL}/{season}.json", params={"limit": 40})
    races = payload["MRData"]["RaceTable"]["Races"]
    calendar = []
    for race in races:
        circuit = race["Circuit"]
        calendar.append(
            {
                "season": season,
                "round": int(race["round"]),
                "race_name": race["raceName"],
                "date": race["date"],
                "time": race.get("time", ""),
                "circuit_id": circuit["circuitId"],
                "circuit_name": circuit["circuitName"],
                "locality": circuit["Location"]["locality"],
                "country": circuit["Location"]["country"],
                "lat": float(circuit["Location"].get("lat", 0) or 0),
                "lng": float(circuit["Location"].get("long", 0) or 0),
            }
        )
    return calendar


def fetch_season_standings(season: int) -> dict[str, Any]:
    d_payload = _fetch_json(f"{JOLPICA_BASE_URL}/{season}/driverStandings.json")
    c_payload = _fetch_json(f"{JOLPICA_BASE_URL}/{season}/constructorStandings.json")

    d_lists = d_payload["MRData"]["StandingsTable"]["StandingsLists"]
    c_lists = c_payload["MRData"]["StandingsTable"]["StandingsLists"]

    drivers = []
    if d_lists:
        for item in d_lists[0].get("DriverStandings", []):
            drv = item["Driver"]
            cons = item["Constructors"][0] if item.get("Constructors") else {}
            cid = cons.get("constructorId", "unknown")
            drivers.append(
                {
                    "position": int(item.get("position", 0) or 0),
                    "position_text": item.get("positionText", ""),
                    "driver_id": drv["driverId"],
                    "driver_code": drv.get("code") or drv["familyName"][:3].upper(),
                    "driver_number": str(drv.get("permanentNumber") or ""),
                    "driver_name": f"{drv['givenName']} {drv['familyName']}",
                    "nationality": drv.get("nationality", ""),
                    "constructor_id": cid,
                    "team_name": get_constructor_display(cid, cons.get("name", "")),
                    "team_color": get_team_color(cid),
                    "points": float(item.get("points", 0) or 0),
                    "wins": int(item.get("wins", 0) or 0),
                }
            )

    constructors = []
    if c_lists:
        for item in c_lists[0].get("ConstructorStandings", []):
            cons = item["Constructor"]
            cid = cons["constructorId"]
            constructors.append(
                {
                    "position": int(item.get("position", 0) or 0),
                    "constructor_id": cid,
                    "team_name": get_constructor_display(cid, cons["name"]),
                    "nationality": cons.get("nationality", ""),
                    "team_color": get_team_color(cid),
                    "points": float(item.get("points", 0) or 0),
                    "wins": int(item.get("wins", 0) or 0),
                }
            )

    return {
        "season": season,
        "round": int(d_lists[0]["round"]) if d_lists else 0,
        "drivers": drivers,
        "constructors": constructors,
    }


def refresh_all_data(seasons: list[int] | None = None) -> dict[str, Any]:
    target_seasons = seasons or SEASONS
    all_rows: list[dict[str, Any]] = []
    season_summary: dict[str, Any] = {}

    for season in target_seasons:
        cache_csv = RESULTS_CSV.parent / f"season_{season}.csv"
        cal_path = CALENDAR_DIR / f"{season}.json"
        st_path = STANDINGS_DIR / f"{season}.json"

        if cache_csv.exists() and cal_path.exists() and st_path.exists():
            print(f"Using cached {season} dataset ({cache_csv.name})...")
            rows = pd.read_csv(cache_csv).to_dict(orient="records")
        else:
            print(f"Fetching {season} results, calendar, and standings from Jolpica...")
            rows = fetch_season_results(season)
            pd.DataFrame(rows).to_csv(cache_csv, index=False)
            time.sleep(0.75)

            calendar = fetch_season_calendar(season)
            cal_path.write_text(json.dumps(calendar, indent=2), encoding="utf-8")
            time.sleep(0.75)

            standings = fetch_season_standings(season)
            st_path.write_text(json.dumps(standings, indent=2), encoding="utf-8")
            time.sleep(1.0)

        all_rows.extend(rows)

        races_count = len({r["round"] for r in rows})
        season_summary[str(season)] = {
            "races": races_count,
            "entries": len(rows),
            "drivers": len({r["driver_id"] for r in rows}),
            "constructors": len({r["constructor_id"] for r in rows}),
        }
        print(f"  -> {season}: {races_count} races, {len(rows)} entries")

    df = pd.DataFrame(all_rows)
    df = df.sort_values(["season", "round", "position"]).reset_index(drop=True)
    df.to_csv(RESULTS_CSV, index=False)

    metadata = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "source": "Jolpica-Ergast Formula 1 API (https://api.jolpi.ca/ergast/f1)",
        "seasons": target_seasons,
        "total_races": int(df[["season", "round"]].drop_duplicates().shape[0]),
        "total_entries": int(len(df)),
        "unique_drivers": int(df["driver_id"].nunique()),
        "unique_circuits": int(df["circuit_id"].nunique()),
        "season_summary": season_summary,
    }
    METADATA_JSON.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Saved {len(df)} total rows across {metadata['total_races']} races to {RESULTS_CSV}")
    return metadata


if __name__ == "__main__":
    refresh_all_data()
