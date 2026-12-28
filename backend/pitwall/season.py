"""Championship tables, points progression and race results for one season."""
from __future__ import annotations

from typing import Any

import pandas as pd

from . import store
from .catalog import get_constructor_display, get_team_color


def _season(season: int) -> pd.DataFrame:
    df = store.results()
    return df[df["season"] == season]


def overview(season: int) -> dict[str, Any]:
    df = _season(season)
    table = store.standings(season)
    rounds = sorted(df["round"].unique())
    official = {d["driver_id"]: d["points"] for d in table["drivers"]}
    # Sprint points are missing from race results; official totals include them.
    drivers = [_driver_row(d, df[df["driver_id"] == d["driver_id"]], rounds) for d in table["drivers"]]
    teams = [_team_row(t, df[df["constructor_id"] == t["constructor_id"]], rounds) for t in table["constructors"]]
    races = []
    for rnd, race in df.groupby("round"):
        race = race.sort_values("position")
        pole = race[race["quali_position"] == 1]
        races.append(
            {
                "round": int(rnd),
                "race_name": race["race_name"].iloc[0],
                "country": race["country"].iloc[0],
                "circuit_id": race["circuit_id"].iloc[0],
                "date": race["date"].iloc[0],
                "pole": pole["driver_code"].iloc[0] if len(pole) else None,
                "podium": [{"code": r.driver_code, "name": r.driver_name, "color": get_team_color(r.constructor_id)} for r in race.head(3).itertuples()],
            }
        )
    return {
        "season": season,
        "drivers": drivers,
        "teams": teams,
        "races": races,
        "sprint_points_excluded": any(abs(official[d["driver_id"]] - d["race_points"][-1]) > 0.01 for d in drivers),
    }


def _cumulative(rows: pd.DataFrame, rounds: list[int]) -> list[float]:
    return rows.groupby("round")["points"].sum().reindex(rounds, fill_value=0).cumsum().round(1).tolist()


def _driver_row(entry: dict[str, Any], rows: pd.DataFrame, rounds: list[int]) -> dict[str, Any]:
    finishes = rows.set_index("round")
    return {
        "position": entry["position"],
        "driver_id": entry["driver_id"],
        "code": entry["driver_code"],
        "name": entry["driver_name"],
        "team": entry["team_name"],
        "color": get_team_color(entry["constructor_id"]),
        "points": entry["points"],
        "wins": entry["wins"],
        "podiums": int(rows["is_podium"].sum()),
        "poles": int((rows["quali_position"] == 1).sum()),
        "dnfs": int(rows["is_dnf"].sum()),
        "average_grid": _mean(rows.loc[rows["grid"] > 0, "grid"]),
        "average_finish": _mean(rows.loc[rows["is_dnf"] == 0, "position"]),
        "average_gap": _mean(rows["quali_gap"], 3),
        "race_points": _cumulative(rows, rounds),
        "results": [
            None if r not in finishes.index else {"place": int(finishes.at[r, "position"]), "dnf": bool(finishes.at[r, "is_dnf"])}
            for r in rounds
        ],
    }


def _team_row(entry: dict[str, Any], rows: pd.DataFrame, rounds: list[int]) -> dict[str, Any]:
    lineup = rows.groupby(["driver_code"])["points"].sum().sort_values(ascending=False)
    return {
        "position": entry["position"],
        "constructor_id": entry["constructor_id"],
        "name": get_constructor_display(entry["constructor_id"], entry["team_name"]),
        "color": get_team_color(entry["constructor_id"]),
        "points": entry["points"],
        "wins": entry["wins"],
        "podiums": int(rows["is_podium"].sum()),
        "poles": int((rows["quali_position"] == 1).sum()),
        "dnfs": int(rows["is_dnf"].sum()),
        "average_gap": _mean(rows["quali_gap"], 3),
        "race_points": _cumulative(rows, rounds),
        "lineup": lineup.index.tolist(),
    }


def _mean(values: pd.Series, digits: int = 1) -> float | None:
    return None if values.dropna().empty else round(float(values.mean()), digits)


def race(season: int, round_num: int) -> dict[str, Any]:
    df = _season(season)
    rows = df[df["round"] == round_num].sort_values("position")
    if rows.empty:
        raise KeyError(f"No round {round_num} in {season}.")
    return {
        "season": season,
        "round": round_num,
        "race_name": rows["race_name"].iloc[0],
        "results": [
            {
                "position": int(r.position), "code": r.driver_code, "name": r.driver_name,
                "team": r.team_name, "color": get_team_color(r.constructor_id),
                "grid": int(r.grid), "points": float(r.points), "laps": int(r.laps),
                "status": r.status, "dnf": bool(r.is_dnf),
            }
            for r in rows.itertuples()
        ],
    }
