"""Tyre strategy: find the fastest plan for a circuit, then race it against the field.

Pit-lane loss comes from 2026 races. Tyre pace, wear and overtaking difficulty are
estimates from the circuit profiles in catalog.py, and the API labels them that way.
"""
from __future__ import annotations

from itertools import product
from typing import Any

import numpy as np

from . import store
from .catalog import get_circuit_profile
from .config import DEFAULT_SEASON

COMPOUNDS = ("SOFT", "MEDIUM", "HARD")
PACE = {"SOFT": -0.65, "MEDIUM": 0.0, "HARD": 0.55}  # seconds a lap against a fresh medium
WEAR = {"SOFT": (0.042, 0.055, 1.18), "MEDIUM": (0.025, 0.032, 1.12), "HARD": (0.014, 0.019, 1.08)}
MIN_STINT = 6
DEFAULT_PIT_LOSS = 22.0
SAFETY_CAR_LAPS = 4
SAFETY_CAR_PIT_FACTOR = 0.55  # a stop costs less while the field is slow

Plan = list[tuple[str, int]]  # (compound, laps)


def pit_loss(circuit_id: str) -> tuple[float, bool]:
    """Seconds lost by a stop, and whether that was measured in a real race."""
    stats = get_circuit_profile(circuit_id)["pit_stats"] or {}
    loss = stats.get("median_pit_loss_s")
    return (float(loss), True) if loss else (DEFAULT_PIT_LOSS, False)


def lap_penalty(circuit_id: str) -> dict[str, np.ndarray]:
    """Seconds lost on each lap of a stint, by compound. Index 0 is the first lap."""
    profile = get_circuit_profile(circuit_id)
    age = np.arange(1, profile["laps"] + 1)
    return {c: PACE[c] + (a + b * profile["tire_wear"]) * age**p for c, (a, b, p) in WEAR.items()}


def best_plans(circuit_id: str) -> list[dict[str, Any]]:
    """Fastest version of every one- and two-stop compound sequence, quickest first."""
    laps = get_circuit_profile(circuit_id)["laps"]
    loss, _ = pit_loss(circuit_id)
    cost = {c: np.concatenate([[0.0], np.cumsum(p)]) for c, p in lap_penalty(circuit_id).items()}
    plans: list[tuple[float, Plan]] = []
    for a, b in product(COMPOUNDS, repeat=2):
        if a == b:
            continue  # the rules require two compounds in a dry race
        first = np.arange(MIN_STINT, laps - MIN_STINT + 1)
        total = cost[a][first] + cost[b][laps - first] + loss
        k = int(total.argmin())
        plans.append((float(total[k]), [(a, int(first[k])), (b, int(laps - first[k]))]))
    grid_a, grid_b = np.meshgrid(np.arange(MIN_STINT, laps), np.arange(MIN_STINT, laps), indexing="ij")
    grid_c = laps - grid_a - grid_b
    valid = grid_c >= MIN_STINT
    for a, b, c in product(COMPOUNDS, repeat=3):
        if a == b == c:
            continue
        total = np.where(valid, cost[a][grid_a] + cost[b][grid_b] + cost[c][np.where(valid, grid_c, 0)] + 2 * loss, np.inf)
        i, j = np.unravel_index(total.argmin(), total.shape)
        plans.append((float(total[i, j]), [(a, int(grid_a[i, j])), (b, int(grid_b[i, j])), (c, int(grid_c[i, j]))]))
    plans.sort(key=lambda p: p[0])
    best = plans[0][0]
    seen: set[tuple] = set()
    unique = []
    for t, p in plans:
        # Stint order barely changes total time, so list each set of stints once, softest first.
        ordered = sorted(p, key=lambda stint: COMPOUNDS.index(stint[0]))
        if tuple(ordered) not in seen:
            seen.add(tuple(ordered))
            unique.append({"stops": len(p) - 1, "delta_s": round(t - best, 1), "stints": _stints(ordered)})
    return unique


def _stints(plan: Plan) -> list[dict[str, Any]]:
    return [{"compound": c, "laps": n} for c, n in plan]


def overview(circuit_id: str) -> dict[str, Any]:
    profile = get_circuit_profile(circuit_id)
    loss, measured = pit_loss(circuit_id)
    plans = best_plans(circuit_id)
    # Two of each stop count shows the real choice, not eight near-identical plans.
    shown = [p for p in plans if p["stops"] == 1][:3] + [p for p in plans if p["stops"] == 2][:3]
    stats = profile["pit_stats"] or {}
    return {
        "circuit_id": circuit_id,
        "laps": profile["laps"],
        "pit_loss_s": round(loss, 1),
        "pit_loss_measured": measured,
        "stops_per_driver": stats.get("avg_stops_per_driver"),
        "plans": sorted(shown, key=lambda p: p["delta_s"]),
        "tyre_curves": {c: p[:40].round(3).tolist() for c, p in lap_penalty(circuit_id).items()},
        "actual_stints": actual_stints() if circuit_id == store.calendar(DEFAULT_SEASON)[-1]["circuit_id"] else None,
    }


def actual_stints() -> list[dict[str, Any]]:
    """Stints the teams really ran in the last race of the season (OpenF1)."""
    snapshot = store.race_snapshot()
    race = store.results()
    race = race[(race["season"] == DEFAULT_SEASON) & (race["round"] == race.loc[race["season"] == DEFAULT_SEASON, "round"].max())]
    by_code: dict[str, list] = {}
    codes = {str(d["driver_number"]): d["code"] for d in snapshot["drivers"]}
    for stint in sorted(snapshot["stints"], key=lambda s: s["stint_number"]):
        if stint["lap_start"] and stint["lap_end"] and stint["lap_end"] >= stint["lap_start"]:
            by_code.setdefault(codes.get(str(stint["driver_number"]), "?"), []).append(
                {"compound": stint["compound"] or "UNKNOWN", "laps": stint["lap_end"] - stint["lap_start"] + 1}
            )
    return [{"position": int(r.position), "code": r.driver_code, "stints": by_code[r.driver_code]} for r in race.itertuples() if r.driver_code in by_code]


def race(circuit_id: str, drivers: list[dict[str, Any]], focus: str, plan: Plan, safety_car: str, seed: int, runs: int = 300) -> dict[str, Any]:
    """Run the race many times with `focus` on `plan`; return the odds and one full replay."""
    profile = get_circuit_profile(circuit_id)
    laps, n = profile["laps"], len(drivers)
    if focus not in [d["driver_id"] for d in drivers]:
        raise ValueError("That driver is not on the grid.")
    if sum(length for _, length in plan) != laps:
        raise ValueError(f"Stints must add up to {laps} laps.")
    if len({c for c, _ in plan}) < 2:
        raise ValueError("A dry race needs at least two different compounds.")
    drivers = sorted(drivers, key=lambda d: d["grid"])
    rng = np.random.default_rng(seed)
    loss, _ = pit_loss(circuit_id)
    penalty = np.stack([lap_penalty(circuit_id)[c] for c in COMPOUNDS])

    # The field picks from the quick plans, staggered so everyone does not stop together.
    menu = [p for p in best_plans(circuit_id) if p["delta_s"] < 8][:4]
    plans: list[Plan] = []
    for i, d in enumerate(drivers):
        if d["driver_id"] == focus:
            plans.append(plan)
            continue
        stints = [(s["compound"], s["laps"]) for s in menu[i % len(menu)]["stints"]]
        shift = int(rng.integers(-3, 4))
        first, last = stints[0], stints[-1]
        if first[1] + shift >= MIN_STINT and last[1] - shift >= MIN_STINT:
            stints[0], stints[-1] = (first[0], first[1] + shift), (last[0], last[1] - shift)
        plans.append(stints)
    max_stints = max(len(p) for p in plans)
    compound = np.array([[COMPOUNDS.index(p[min(k, len(p) - 1)][0]) for k in range(max_stints)] for p in plans])
    stop_lap = np.array([[sum(x[1] for x in p[: k + 1]) if k < len(p) - 1 else 999 for k in range(max_stints)] for p in plans])

    strength = np.array([d["strength"] for d in drivers])
    pace = -0.11 * (strength - strength.max())  # seconds a lap slower than the quickest car
    pace = pace + rng.normal(0, 0.16, (runs, n))  # how the car feels on the day
    retire = np.where(rng.random((runs, n)) < [d["dnf"] for d in drivers], rng.integers(2, laps, (runs, n)), 999)
    chance = {"none": 0.0, "random": profile["safety_car_prob"], "certain": 1.0}[safety_car]
    sc_start = np.where(rng.random(runs) < chance, rng.integers(5, max(6, laps - 8), runs), 999)
    defend = 1.1 - 0.9 * profile["overtaking"]  # pace advantage needed to pass

    sims, cars = np.arange(runs)[:, None], np.arange(n)
    clock = np.tile(cars * 0.35, (runs, 1)).astype(float)
    stint = np.zeros((runs, n), dtype=int)
    age = np.zeros((runs, n), dtype=int)
    frames = []
    for lap in range(1, laps + 1):
        running = retire > lap
        under_sc = (lap >= sc_start) & (lap < sc_start + SAFETY_CAR_LAPS)
        tyre = compound[cars, stint]
        lap_time = profile["base_lap_s"] + pace + penalty[tyre, age] + (laps - lap) * 0.032 + rng.normal(0, 0.22, (runs, n))
        lap_time = np.where(under_sc[:, None], profile["base_lap_s"] * 1.4, lap_time)
        age += 1

        due = stop_lap[cars, stint]
        # Teams bring a stop forward if a safety car makes it cheap.
        early = under_sc[:, None] & (due < 999) & (due - lap <= 10) & (age >= MIN_STINT)
        pit = running & (lap < laps) & ((due <= lap) | early)
        cost = np.where(under_sc[:, None], loss * SAFETY_CAR_PIT_FACTOR, loss)
        previous = clock
        clock = clock + lap_time + pit * cost
        stint, age = stint + pit, np.where(pit, 0, age)

        clock = np.where(running, clock, np.inf)
        order = np.argsort(clock, axis=1)
        ahead = clock[sims, order][:, 0].copy()
        front = order[:, 0]
        rows = np.arange(runs)
        for place in range(1, n):
            car = order[:, place]
            t = clock[rows, car]
            was_behind = previous[rows, car] > previous[rows, front]
            pitted = pit[rows, car] | pit[rows, front]
            # Following closely without the pace to pass costs time; queue behind the SC.
            close = np.isfinite(t) & (t - ahead < 0.45)
            stuck = close & was_behind & ~pitted & (lap_time[rows, front] - lap_time[rows, car] < defend)
            t = np.where(stuck, ahead + 0.45, t)
            bunched = under_sc & np.isfinite(t) & ~pitted
            t = np.where(bunched, np.minimum(t, ahead + 0.8), t)
            t = np.maximum(t, ahead)
            clock[rows, car] = t
            ahead, front = np.where(np.isfinite(t), t, ahead), np.where(np.isfinite(t), car, front)

        # Keep the classification of the first run as the replay.
        ranked = np.argsort(clock[0], kind="stable")
        lead = clock[0, ranked[0]]
        frames.append(
            {
                "lap": lap,
                "safety_car": bool(under_sc[0]),
                "cars": [
                    {
                        "i": int(c),
                        "gap": round(float(clock[0, c] - lead), 2) if running[0, c] else None,
                        "tyre": COMPOUNDS[compound[c, stint[0, c]]],
                        "age": int(age[0, c]),
                        "pit": bool(pit[0, c]),
                    }
                    for c in ranked
                ],
            }
        )

    # Retired cars are classified last, the ones that got furthest first.
    final = np.where(np.isfinite(clock), clock, 1e9 - np.minimum(retire, 998) * 1e3)
    place = np.argsort(np.argsort(final, axis=1), axis=1) + 1
    me = next(i for i, d in enumerate(drivers) if d["driver_id"] == focus)
    mine = place[:, me]
    return {
        "laps": laps,
        "runs": runs,
        "drivers": [{k: d[k] for k in ("driver_id", "code", "name", "team", "color", "grid")} | {"stints": _stints(p)} for d, p in zip(drivers, plans)],
        "focus": {
            "driver_id": focus,
            "average_finish": round(float(mine.mean()), 1),
            "win": round(float((mine == 1).mean()), 3),
            "podium": round(float((mine <= 3).mean()), 3),
            "points": round(float((mine <= 10).mean()), 3),
            "distribution": (np.bincount(mine, minlength=n + 1)[1:] / runs).round(4).tolist(),
        },
        "frames": frames,
    }
