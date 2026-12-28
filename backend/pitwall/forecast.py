"""Race forecasts: a real 2026 race as seen before lights out, or a what-if."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from . import store
from .catalog import CIRCUIT_PROFILES, get_circuit_profile, get_constructor_display, get_team_color
from .config import DEFAULT_SEASON, MODEL_PATH
from .model.features import FEATURES, GROUPS, FormBook, build_history
from .model.ranking import RankingModel, simulate

# Wet races are less predictable, but the results data has no weather column to learn
# from. These flatten the forecast by hand and are shown to the user as an assumption.
CONDITIONS = {"dry": 1.0, "mixed": 1.3, "wet": 1.6}


class Forecaster:
    def __init__(self) -> None:
        self.model, raw = RankingModel.load(MODEL_PATH)
        self.report: dict[str, Any] = raw["report"]
        self.settings: dict[str, Any] = raw["settings"]
        self.before_round = {int(r): RankingModel.from_dict(m) for r, m in raw["before_round"].items()}
        samples, self.latest_form = build_history(store.results(), keep_books_for=DEFAULT_SEASON)
        self.races = {s.round: s for s in samples if s.season == DEFAULT_SEASON}
        self.last_round = max(self.races)
        entrants = pd.concat([s.entrants for s in samples])
        by_slot = entrants[entrants["grid"] > 0].groupby("grid")["quali_gap"].median()
        self.typical_gap = np.maximum.accumulate(by_slot.reindex(range(1, 23)).interpolate().ffill().to_numpy())

    def weights(self) -> dict[str, float]:
        """Share of the model's total weight per group of features."""
        size = dict(zip(FEATURES, np.abs(self.model.weights)))
        total = sum(size.values())
        return {group: round(sum(size[f] for f in names) / total, 4) for group, names in GROUPS.items()}

    def forecast(self, round_num: int | None, circuit_id: str | None, grid: list[str] | None, conditions: str) -> dict[str, Any]:
        """Forecast 2026 round `round_num`, or today's form at `circuit_id` if no round is given."""
        if round_num is not None:
            if round_num not in self.races:
                raise KeyError(f"Round {round_num} is not in the {DEFAULT_SEASON} season.")
            sample = self.races[round_num]
            model, book, circuit_id = self.before_round[round_num], sample.book, sample.circuit_id
            entrants, actual = self._starting_order(sample.entrants), sample.entrants
        else:
            sample = self.races[self.last_round]
            model, book, actual = self.model, self.latest_form, None
            if circuit_id not in CIRCUIT_PROFILES:
                raise KeyError(f"Unknown circuit '{circuit_id}'.")
            # No qualifying yet, so line drivers up by recent qualifying form.
            form = sample.entrants["driver_id"].map(lambda d: book.driver_grid[d].value)
            entrants = sample.entrants.assign(form=form).sort_values("form").drop(columns="form").reset_index(drop=True)
            entrants["grid"] = range(1, len(entrants) + 1)
            entrants["quali_gap"] = self.typical_gap[: len(entrants)]

        official = entrants["driver_id"].tolist()
        changed = bool(grid) and grid != official
        if changed:
            if sorted(grid) != sorted(official):
                raise ValueError("The grid must list every entered driver exactly once.")
            # Gaps belong to grid slots, not drivers: P1 is always the pole time.
            gaps = np.sort(entrants["quali_gap"].fillna(4.0).to_numpy())
            entrants = entrants.set_index("driver_id").loc[grid].reset_index()
            entrants["grid"] = range(1, len(entrants) + 1)
            entrants["quali_gap"] = gaps

        return self._describe(model, book, circuit_id, entrants, actual, conditions, official, changed, round_num)

    @staticmethod
    def _starting_order(entrants: pd.DataFrame) -> pd.DataFrame:
        order = entrants["grid"].where(entrants["grid"] > 0, 99)
        return entrants.assign(_o=order).sort_values("_o", kind="stable").drop(columns="_o").reset_index(drop=True)

    def _describe(self, model, book: FormBook, circuit_id, entrants, actual, conditions, official, changed, round_num) -> dict[str, Any]:
        x = book.features(DEFAULT_SEASON, circuit_id, entrants).to_numpy()
        risk = np.array([book.dnf_risk(d, c) for d, c in zip(entrants["driver_id"], entrants["constructor_id"])])
        strength = model.strength(x) / CONDITIONS[conditions]
        out = simulate(strength, risk)
        parts = model.contributions(x)
        columns = {name: i for i, name in enumerate(FEATURES)}
        finish = {} if actual is None or changed else dict(zip(actual["driver_id"], zip(actual["position"], actual["is_dnf"])))

        drivers = []
        for i, row in enumerate(entrants.itertuples()):
            place, dnf = finish.get(row.driver_id, (None, None))
            drivers.append(
                {
                    "driver_id": row.driver_id,
                    "code": row.driver_code,
                    "name": row.driver_name,
                    "team": get_constructor_display(row.constructor_id, row.team_name),
                    "color": get_team_color(row.constructor_id),
                    "grid": i + 1,
                    "win": round(float(out.win[i]), 4),
                    "podium": round(float(out.podium[i]), 4),
                    "points": round(float(out.points[i]), 4),
                    "dnf": round(float(out.dnf[i]), 4),
                    "expected_finish": round(float(out.expected_finish[i]), 2),
                    "expected_points": round(float(out.expected_points[i]), 2),
                    "distribution": out.distribution[i].round(4).tolist(),
                    "strength": round(float(strength[i]), 3),
                    "reasons": [
                        {"label": group, "impact": round(float(sum(parts[i, columns[f]] for f in names)), 3)}
                        for group, names in GROUPS.items()
                    ],
                    "actual_finish": None if place is None else int(place),
                    "actual_dnf": None if dnf is None else bool(dnf),
                }
            )
        ranked = sorted(drivers, key=lambda d: (-d["win"], d["expected_finish"]))
        return {
            "round": round_num,
            "race_name": None if actual is None else actual["race_name"].iloc[0],
            "date": None if actual is None else actual["date"].iloc[0],
            "circuit": circuit_summary(circuit_id),
            "conditions": conditions,
            "grid_changed": changed,
            "official_grid": official,
            "drivers": ranked,
        }


def circuit_summary(circuit_id: str) -> dict[str, Any]:
    profile = get_circuit_profile(circuit_id)
    past = store.results()
    past = past[past["circuit_id"] == circuit_id]
    winners = past[past["position"] == 1].sort_values("season", ascending=False)
    poles = past[past["grid"] == 1]
    return {
        **{k: profile[k] for k in ("circuit_id", "name", "country", "locality", "laps", "length_km", "corners", "type", "svg_path", "mini_sectors", "start_point", "viewbox")},
        "races": len(winners),
        "pole_wins": int((poles["position"] == 1).sum()),
        "dnf_rate": round(float(past["is_dnf"].mean()), 3) if len(past) else None,
        "winners": [
            {"season": int(w.season), "code": w.driver_code, "name": w.driver_name, "grid": int(w.grid), "color": get_team_color(w.constructor_id)}
            for w in winners.itertuples()
        ],
    }
