"""Pre-race features.

`FormBook` replays history one race at a time. Call `features()` before a race and
`update()` after it, so a feature can never see the race it describes. Training and
live forecasts use this same class, which is what keeps them consistent.
"""
from __future__ import annotations

import copy
import math
from collections import defaultdict
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from ..catalog import get_team_lineage

FEATURES: dict[str, str] = {
    "log_grid": "Grid slot",
    "grid_linear": "Grid slot (depth of field)",
    "grid_x_overtaking": "Overtaking difficulty at this grid slot",
    "quali_gap": "Qualifying gap to pole",
    "driver_finish": "Driver race form",
    "driver_grid": "Driver qualifying form",
    "team_finish": "Team race form",
    "team_grid": "Team qualifying form",
    "driver_points_share": "Driver points this season",
    "team_points_share": "Team points this season",
    "vs_teammate": "Results against teammates",
    "circuit_history": "Record at this circuit",
}

# Correlated features are explained together: single weights would be misleading.
GROUPS: dict[str, list[str]] = {
    "Grid position": ["log_grid", "grid_linear", "grid_x_overtaking"],
    "Qualifying pace": ["quali_gap"],
    "Driver form": ["driver_finish", "driver_grid", "driver_points_share", "vs_teammate"],
    "Team form": ["team_finish", "team_grid", "team_points_share"],
    "Circuit record": ["circuit_history"],
}

MAX_GAP_S = 4.0
MIDFIELD = 0.5  # percentile used when nothing is known about a driver or team


@dataclass
class Decayed:
    """Exponentially decayed mean, shrunk towards a prior worth `strength` races."""

    decay: float
    prior: float = MIDFIELD
    strength: float = 2.0
    total: float = 0.0
    weight: float = 0.0

    def add(self, value: float) -> None:
        self.total = self.total * self.decay + value
        self.weight = self.weight * self.decay + 1.0

    @property
    def value(self) -> float:
        return (self.total + self.prior * self.strength) / (self.weight + self.strength)


def _book(decay: float, prior: float = MIDFIELD, strength: float = 2.0):
    return defaultdict(lambda: Decayed(decay, prior, strength))


@dataclass
class FormBook:
    driver_finish: dict = field(default_factory=lambda: _book(0.88))
    driver_grid: dict = field(default_factory=lambda: _book(0.85))
    team_finish: dict = field(default_factory=lambda: _book(0.93, strength=4.0))
    team_grid: dict = field(default_factory=lambda: _book(0.91, strength=4.0))
    teammate: dict = field(default_factory=lambda: _book(0.95, prior=0.0, strength=6.0))
    circuit_driver: dict = field(default_factory=lambda: _book(0.8, prior=0.0, strength=2.5))
    circuit_moves: dict = field(default_factory=lambda: _book(0.9, prior=0.15, strength=3.0))
    driver_dnf: dict = field(default_factory=lambda: _book(0.97, prior=0.12, strength=14.0))
    team_dnf: dict = field(default_factory=lambda: _book(0.97, prior=0.12, strength=14.0))
    driver_points: dict = field(default_factory=lambda: defaultdict(float))
    team_points: dict = field(default_factory=lambda: defaultdict(float))
    rounds_done: dict = field(default_factory=lambda: defaultdict(int))

    def features(self, season: int, circuit_id: str, entrants: pd.DataFrame) -> pd.DataFrame:
        """One row per entrant. `entrants` needs driver_id, constructor_id, grid and quali_gap."""
        n = len(entrants)
        grid = clean_grid(entrants["grid"])
        rounds = max(self.rounds_done[season], 1)
        # How much this circuit shuffles the order, relative to the average track.
        shuffle = self.circuit_moves[circuit_id].value - 0.15
        gaps = entrants["quali_gap"].fillna(MAX_GAP_S).clip(0, MAX_GAP_S)
        rows = []
        for driver, constructor, slot, gap in zip(entrants["driver_id"], entrants["constructor_id"], grid, gaps):
            team = get_team_lineage(constructor)
            log_grid = math.log(slot)
            rows.append(
                {
                    "log_grid": log_grid,
                    "grid_linear": (slot - 1) / max(n - 1, 1),
                    "grid_x_overtaking": log_grid * shuffle * 10,
                    "quali_gap": math.sqrt(gap),
                    "driver_finish": self.driver_finish[driver].value,
                    "driver_grid": self.driver_grid[driver].value,
                    "team_finish": self.team_finish[team].value,
                    "team_grid": self.team_grid[team].value,
                    "driver_points_share": self.driver_points[season, driver] / (25 * rounds),
                    "team_points_share": self.team_points[season, team] / (43 * rounds),
                    "vs_teammate": self.teammate[driver].value,
                    "circuit_history": self.circuit_driver[circuit_id, driver].value,
                }
            )
        return pd.DataFrame(rows, index=entrants.index, columns=list(FEATURES))

    def dnf_risk(self, driver: str, constructor: str) -> float:
        return (self.driver_dnf[driver].value + self.team_dnf[get_team_lineage(constructor)].value) / 2

    def update(self, race: pd.DataFrame) -> None:
        season, circuit = int(race["season"].iloc[0]), race["circuit_id"].iloc[0]
        n = len(race)
        span = max(n - 1, 1)
        race = race.assign(slot=clean_grid(race["grid"]), team=race["constructor_id"].map(get_team_lineage))
        finish_pct = dict(zip(race["driver_id"], (race["position"] - 1) / span))
        finished = {d for d, dnf in zip(race["driver_id"], race["is_dnf"]) if not dnf}

        for row in race.itertuples():
            self.driver_grid[row.driver_id].add((row.slot - 1) / span)
            self.team_grid[row.team].add((row.slot - 1) / span)
            self.driver_dnf[row.driver_id].add(float(row.is_dnf))
            self.team_dnf[row.team].add(float(row.is_dnf))
            self.driver_points[season, row.driver_id] += row.points
            self.team_points[season, row.team] += row.points
            if row.driver_id not in finished:
                continue  # a retirement says nothing about pace
            pct = finish_pct[row.driver_id]
            self.circuit_driver[circuit, row.driver_id].add(pct - self.driver_finish[row.driver_id].value)
            self.circuit_moves[circuit].add(abs(row.position - row.slot) / span)
            mates = [d for d, t in zip(race["driver_id"], race["team"]) if t == row.team and d != row.driver_id and d in finished]
            if mates:
                self.teammate[row.driver_id].add(pct - finish_pct[mates[0]])
        for row in race.itertuples():
            if row.driver_id in finished:
                self.driver_finish[row.driver_id].add(finish_pct[row.driver_id])
                self.team_finish[row.team].add(finish_pct[row.driver_id])
        self.rounds_done[season] += 1


def clean_grid(grid: pd.Series) -> np.ndarray:
    """Grid 0 means a pit-lane start, which is last on the road."""
    values = grid.to_numpy(dtype=float)
    return np.where(values <= 0, len(values), values)


@dataclass
class RaceSample:
    season: int
    round: int
    circuit_id: str
    entrants: pd.DataFrame
    x: np.ndarray
    dnf_risk: np.ndarray
    book: FormBook | None = None  # form as it stood before this race


def build_history(results: pd.DataFrame, keep_books_for: int | None = None) -> tuple[list[RaceSample], FormBook]:
    """Replay every race in order. Optionally keep the pre-race form for one season."""
    book, samples = FormBook(), []
    ordered = results.sort_values(["season", "round", "position"])
    for (season, rnd), race in ordered.groupby(["season", "round"], sort=True):
        race = race.reset_index(drop=True)
        circuit = race["circuit_id"].iloc[0]
        x = book.features(int(season), circuit, race).to_numpy()
        risk = np.array([book.dnf_risk(d, c) for d, c in zip(race["driver_id"], race["constructor_id"])])
        before = copy.deepcopy(book) if season == keep_books_for else None
        samples.append(RaceSample(int(season), int(rnd), circuit, race, x, risk, before))
        book.update(race)
    return samples, book
