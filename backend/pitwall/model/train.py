"""Train the ranking model and score it honestly.

Every score is walk-forward: to predict a race, the model is refitted on earlier
races only. Settings were tuned on 2024-25, so 2026 is an untouched test season.
"""
from __future__ import annotations

from datetime import UTC, datetime

import numpy as np

from .. import store
from ..config import DEFAULT_SEASON, MODEL_PATH
from .features import FEATURES, RaceSample, build_history
from .ranking import RankingModel, Settings, fit, simulate

GRID_ONLY = [list(FEATURES).index(name) for name in ("log_grid", "grid_linear")]

# The previous model (v2.2: 32-feature logistic regression), rescored with this file's
# walk-forward protocol. Its code is in git history before the v3 rewrite.
PREVIOUS_MODEL = {
    2024: {"races": 24, "log_loss": 1.781, "winner_hits": 9, "top3_hits": 21},
    2025: {"races": 24, "log_loss": 1.023, "winner_hits": 12, "top3_hits": 24},
    2026: {"races": 23, "log_loss": 0.975, "winner_hits": 17, "top3_hits": 22},
}


def _only(sample: RaceSample, columns: list[int]) -> RaceSample:
    return RaceSample(sample.season, sample.round, sample.circuit_id, sample.entrants, sample.x[:, columns], sample.dnf_risk)


def walk_forward(samples: list[RaceSample], season: int, settings: Settings) -> tuple[dict, list[dict], dict[int, RankingModel]]:
    races, models, chances, outcomes = [], {}, [], []
    briers = []
    for i, sample in enumerate(samples):
        if sample.season != season:
            continue
        model = fit(samples[:i], settings)
        models[sample.round] = model
        out = simulate(model.strength(sample.x), sample.dnf_risk)
        n = len(sample.x)
        places = np.arange(1, n + 1)  # entrants are stored in finishing order
        order = np.argsort(-out.win)
        briers.append(np.mean((out.podium - (places <= 3)) ** 2))
        chances.extend(out.podium)
        outcomes.extend(places <= 3)
        races.append(
            {
                "round": sample.round,
                "race_name": sample.entrants["race_name"].iloc[0],
                "circuit_id": sample.circuit_id,
                "winner": sample.entrants["driver_code"].iloc[0],
                "favourite": sample.entrants["driver_code"].iloc[int(order[0])],
                "favourite_chance": round(float(out.win[order[0]]), 4),
                "winner_chance": round(float(out.win[0]), 4),
                "winner_rank": int(np.where(order == 0)[0][0]) + 1,
                "finish_error": round(float(np.abs(out.expected_finish - places).mean()), 2),
            }
        )
    winner_chance = np.array([r["winner_chance"] for r in races])
    summary = {
        "races": len(races),
        "log_loss": round(float(-np.log(np.maximum(winner_chance, 1e-4)).mean()), 3),
        "podium_brier": round(float(np.mean(briers)), 4),
        "finish_error": round(float(np.mean([r["finish_error"] for r in races])), 2),
        "winner_hits": sum(r["winner_rank"] == 1 for r in races),
        "top3_hits": sum(r["winner_rank"] <= 3 for r in races),
        "calibration": _calibration(np.array(chances), np.array(outcomes)),
    }
    return summary, races, models


def _calibration(chance: np.ndarray, happened: np.ndarray) -> list[dict]:
    edges = [0, 0.05, 0.15, 0.3, 0.5, 0.7, 1.0001]
    rows = []
    for low, high in zip(edges, edges[1:]):
        inside = (chance >= low) & (chance < high)
        if inside.any():
            rows.append(
                {
                    "predicted": round(float(chance[inside].mean()), 4),
                    "observed": round(float(happened[inside].mean()), 4),
                    "count": int(inside.sum()),
                }
            )
    return rows


def _combine(name: str, by_season: dict[int, dict]) -> dict:
    races = sum(s["races"] for s in by_season.values())
    return {
        "name": name,
        "races": races,
        "log_loss": round(sum(s["log_loss"] * s["races"] for s in by_season.values()) / races, 3),
        "winner_hits": sum(s["winner_hits"] for s in by_season.values()),
        "top3_hits": sum(s["top3_hits"] for s in by_season.values()),
        "by_season": {str(y): {k: s[k] for k in ("races", "log_loss", "winner_hits", "top3_hits")} for y, s in by_season.items()},
    }


def train() -> dict:
    settings = Settings()
    samples, _ = build_history(store.results())
    grid_samples = [_only(s, GRID_ONLY) for s in samples]
    scored = {year: walk_forward(samples, year, settings) for year in PREVIOUS_MODEL}
    grid_only = {year: walk_forward(grid_samples, year, settings)[0] for year in PREVIOUS_MODEL}
    test, races, before_round = scored[DEFAULT_SEASON]
    report = {
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "season": DEFAULT_SEASON,
        "races_trained_on": len(samples),
        "entries_trained_on": int(sum(len(s.x) for s in samples)),
        "test": test,
        "comparison": [
            _combine("This model", {year: result[0] for year, result in scored.items()}),
            _combine("Previous model (v2.2)", PREVIOUS_MODEL),
            _combine("Grid position only", grid_only),
        ],
        "races": races,
    }
    fit(samples, settings).save(MODEL_PATH, settings, report, before_round)
    return report
