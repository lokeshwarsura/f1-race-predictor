from __future__ import annotations

import json
from typing import Any

import joblib
import numpy as np
import pandas as pd

from config import (
    CALENDAR_DIR,
    DEFAULT_SEASON,
    DRIVER_PORTRAITS,
    MODEL_BUNDLE_PATH,
    RESULTS_CSV,
    STANDINGS_DIR,
    TEAM_LOGOS,
    get_circuit_profile,
    get_constructor_display,
    get_team_color,
)
from model import FEATURE_COLUMNS, FEATURE_LABELS

F1_POINTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]


class F1PredictorEngine:
    def __init__(self) -> None:
        self.bundle: dict[str, Any] | None = None
        self.results_df: pd.DataFrame | None = None
        self.load()

    def load(self) -> None:
        if MODEL_BUNDLE_PATH.exists():
            try:
                self.bundle = joblib.load(MODEL_BUNDLE_PATH)
            except Exception as exc:  # noqa: BLE001
                import logging
                from model import train_and_save_bundle

                logging.getLogger("pitwall.predictor").warning(
                    "Model bundle failed to load (%s); retraining from committed CSV snapshots...", exc
                )
                train_and_save_bundle()
                self.bundle = joblib.load(MODEL_BUNDLE_PATH)
        else:
            from model import train_and_save_bundle

            train_and_save_bundle()
            self.bundle = joblib.load(MODEL_BUNDLE_PATH)
        if RESULTS_CSV.exists():
            self.results_df = pd.read_csv(RESULTS_CSV)

    @property
    def state(self) -> dict[str, Any]:
        assert self.bundle is not None
        return self.bundle["state"]

    @property
    def metrics(self) -> dict[str, Any]:
        assert self.bundle is not None
        return self.bundle["metrics"]

    def _enrich_driver(self, snap: dict[str, Any]) -> dict[str, Any]:
        d_id = snap["driver_id"]
        cid = snap["constructor_id"]
        return {**snap, "portrait_url": DRIVER_PORTRAITS.get(d_id), "team_logo_url": TEAM_LOGOS.get(cid)}

    def _enriched_circuit(self, circuit_id: str) -> dict[str, Any]:
        stored = self.state["circuit_stats"].get(circuit_id, {})
        fresh = get_circuit_profile(circuit_id)
        return {
            **stored,
            **fresh,
            "overtaking_index": stored.get("overtaking_index", self.state["global_overtaking_index"]),
            "historical_races": stored.get("historical_races", 0),
            "dnf_rate": stored.get("dnf_rate", 12.0),
            "pole_win_rate": stored.get("pole_win_rate", 45.0),
            "recent_winners": stored.get("recent_winners", []),
        }

    def get_drivers(self) -> list[dict[str, Any]]:
        drivers = [self._enrich_driver(s) for s in self.state["driver_snapshots"].values()]
        return sorted(drivers, key=lambda x: (x["season_rank"], -x["season_points"]))

    def get_constructors(self) -> list[dict[str, Any]]:
        teams = [{**t, "team_logo_url": TEAM_LOGOS.get(t["constructor_id"])} for t in self.state["team_snapshots"].values()]
        return sorted(teams, key=lambda x: (x["season_rank"], -x["season_points"]))

    def get_circuits(self) -> list[dict[str, Any]]:
        cids = sorted(self.state["circuit_stats"].keys())
        return sorted([self._enriched_circuit(cid) for cid in cids], key=lambda x: x["name"])

    def get_calendar(self, season: int = DEFAULT_SEASON) -> list[dict[str, Any]]:
        cal_path = CALENDAR_DIR / f"{season}.json"
        if not cal_path.exists():
            return []
        races = json.loads(cal_path.read_text(encoding="utf-8"))
        backtests = self.bundle.get("backtests_2026", {}) if self.bundle else {}
        enriched = []
        for race in races:
            prof = self._enriched_circuit(race["circuit_id"])
            bt = backtests.get(f"{season}_{race['round']}")
            enriched.append(
                {
                    **race,
                    "laps": prof["laps"],
                    "length_km": prof["length_km"],
                    "corners": prof["corners"],
                    "drs_zones": prof["drs_zones"],
                    "type": prof["type"],
                    "svg_path": prof["svg_path"],
                    "has_backtest": bt is not None,
                    "actual_winner": bt["actual_winner"] if bt else None,
                    "actual_winner_code": bt["actual_winner_code"] if bt else None,
                    "winner_hit_top1": bt["winner_hit_top1"] if bt else None,
                    "winner_hit_top3": bt["winner_hit_top3"] if bt else None,
                }
            )
        return enriched

    def get_standings(self, season: int = DEFAULT_SEASON) -> dict[str, Any]:
        st_path = STANDINGS_DIR / f"{season}.json"
        if not st_path.exists():
            return {"season": season, "round": 0, "drivers": [], "constructors": [], "driver_progression": [], "constructor_progression": []}
        data = json.loads(st_path.read_text(encoding="utf-8"))
        for d in data.get("drivers", []):
            d["portrait_url"] = DRIVER_PORTRAITS.get(d["driver_id"])
            d["team_logo_url"] = TEAM_LOGOS.get(d["constructor_id"])
        for c in data.get("constructors", []):
            c["team_logo_url"] = TEAM_LOGOS.get(c["constructor_id"])

        driver_progression: list[dict[str, Any]] = []
        constructor_progression: list[dict[str, Any]] = []
        if self.results_df is not None:
            sdf = self.results_df[self.results_df["season"] == season].copy()
            if not sdf.empty:
                top_drv_codes = [d["driver_code"] for d in data["drivers"][:8]]
                top_cons_ids = [c["constructor_id"] for c in data["constructors"][:6]]
                drv_cum = {code: 0.0 for code in top_drv_codes}
                cons_cum = {cid: 0.0 for cid in top_cons_ids}
                for rnd, grp in sdf.groupby("round", sort=True):
                    race_label = grp.iloc[0]["race_name"].replace(" Grand Prix", "")
                    if len(race_label) > 11:
                        race_label = grp.iloc[0]["locality"][:10]
                    d_row: dict[str, Any] = {"round": int(rnd), "race": race_label}
                    c_row: dict[str, Any] = {"round": int(rnd), "race": race_label}
                    for code in top_drv_codes:
                        drv_cum[code] += float(grp[grp["driver_code"] == code]["points"].sum())
                        d_row[code] = round(drv_cum[code], 1)
                    for cid in top_cons_ids:
                        cons_cum[cid] += float(grp[grp["constructor_id"] == cid]["points"].sum())
                        c_row[get_constructor_display(cid)] = round(cons_cum[cid], 1)
                    driver_progression.append(d_row)
                    constructor_progression.append(c_row)

        return {**data, "driver_progression": driver_progression, "constructor_progression": constructor_progression}

    def get_race_detail(self, season: int, round_num: int) -> dict[str, Any]:
        bt_key = f"{season}_{round_num}"
        backtests = self.bundle.get("backtests_2026", {}) if self.bundle else {}
        if bt_key in backtests:
            bt = backtests[bt_key]
            return {**bt, "has_backtest": True, "circuit": self._enriched_circuit(bt["circuit_id"])}

        if self.results_df is None:
            raise ValueError("Results dataset not loaded")
        sub = self.results_df[(self.results_df["season"] == season) & (self.results_df["round"] == round_num)].sort_values("position")
        if sub.empty:
            raise ValueError(f"Race not found: {season} round {round_num}")
        cid = str(sub.iloc[0]["circuit_id"])
        results = [
            {
                "driver_id": row["driver_id"],
                "driver_code": row["driver_code"],
                "driver_name": row["driver_name"],
                "driver_number": str(row["driver_number"]),
                "constructor_id": row["constructor_id"],
                "team_name": row["team_name"],
                "team_color": get_team_color(row["constructor_id"]),
                "grid": int(row["grid"]),
                "actual_position": int(row["position"]),
                "actual_position_text": str(row["position_text"]),
                "actual_points": float(row["points"]),
                "actual_status": str(row["status"]),
                "predicted_win_prob": None,
                "predicted_podium_prob": None,
                "predicted_finish": None,
                "predicted_rank": None,
            }
            for _, row in sub.iterrows()
        ]
        return {
            "season": season,
            "round": round_num,
            "race_name": str(sub.iloc[0]["race_name"]),
            "circuit_id": cid,
            "date": str(sub.iloc[0]["date"]),
            "has_backtest": False,
            "circuit": self._enriched_circuit(cid),
            "actual_winner": results[0]["driver_name"],
            "actual_winner_code": results[0]["driver_code"],
            "results": results,
        }

    def _default_grid(self) -> list[str]:
        return list(self.state["default_grid_driver_ids"])

    def _resolve_driver_id(self, identifier: str) -> str:
        snaps = self.state["driver_snapshots"]
        if identifier in snaps:
            return identifier
        low = identifier.strip().lower()
        for d_id, snap in snaps.items():
            if snap["driver_code"].lower() == low or snap["driver_name"].lower() == low:
                return d_id
        for d_id, snap in snaps.items():
            if low in snap["driver_name"].lower() or low in d_id.lower():
                return d_id
        return self._default_grid()[0]

    def _build_feature_row(
        self,
        driver_id: str,
        circuit_id: str,
        grid: int,
        constructor_id: str | None = None,
        teammate_grid: int | None = None,
        round_num: int = 24,
    ) -> dict[str, float]:
        snaps = self.state["driver_snapshots"]
        t_snaps = self.state["team_snapshots"]
        circ = self.state["circuit_stats"].get(circuit_id, {})

        drv = snaps[driver_id]
        cid = constructor_id if (constructor_id and constructor_id in t_snaps) else drv["constructor_id"]
        tm = t_snaps[cid]

        clean_grid = max(1, min(22, int(grid)))
        tm_grid = int(teammate_grid) if teammate_grid is not None else clean_grid
        ov_idx = float(circ.get("overtaking_index", self.state["global_overtaking_index"]))

        # Realistic monotonic proxy for hypothetical qualifying gap based on grid slot & driver form
        est_gap_pole = round(min(4.2, max(0.0, (clean_grid - 1) * 0.115 + (drv.get("avg_quali_gap_last5", 0.7) * 0.18 if clean_grid > 1 else 0.0))), 3)
        est_tm_gap = round(min(4.2, max(0.0, (tm_grid - 1) * 0.115)), 3)

        row = {
            "grid": float(clean_grid),
            "grid_inv": float(1.0 / clean_grid),
            "is_front_row": float(clean_grid <= 2),
            "is_top3_grid": float(clean_grid <= 3),
            "is_top10_grid": float(clean_grid <= 10),
            "is_pitlane_start": 0.0,
            "teammate_grid_delta": float(clean_grid - tm_grid),
            "quali_gap_to_pole_s": est_gap_pole,
            "quali_delta_to_teammate_s": float(np.clip(est_gap_pole - est_tm_gap, -3.0, 3.0)),
            "made_q3": float(clean_grid <= 10),
            "driver_win_rate_prior": float(drv["driver_win_rate_prior"]),
            "driver_podium_rate_prior": float(drv["driver_podium_rate_prior"]),
            "driver_points_rate_prior": float(drv["driver_points_rate_prior"]),
            "driver_dnf_rate_prior": float(drv["driver_dnf_rate_prior"]),
            "driver_points_avg_last5": float(drv["driver_points_avg_last5"]),
            "driver_finish_avg_last5": float(drv["driver_finish_avg_last5"]),
            "driver_grid_avg_last5": float(drv["driver_grid_avg_last5"]),
            "driver_season_points_before": float(drv["season_points"]),
            "driver_season_rank_before": float(drv["season_rank"]),
            "driver_season_wins_before": float(drv["season_wins"]),
            "team_win_rate_prior": float(tm["team_win_rate_prior"]),
            "team_podium_rate_prior": float(tm["team_podium_rate_prior"]),
            "team_points_avg_last5": float(tm["team_points_avg_last5"]),
            "team_finish_avg_last5": float(tm["team_finish_avg_last5"]),
            "team_season_points_before": float(tm["season_points"]),
            "team_season_rank_before": float(tm["season_rank"]),
            "team_season_momentum": float(tm["team_season_momentum"]),
            "circuit_driver_finish_avg_prior": float(drv["circuit_avgs"].get(circuit_id, drv["driver_finish_avg_last5"])),
            "circuit_team_finish_avg_prior": float(tm["circuit_avgs"].get(circuit_id, tm["team_finish_avg_last5"])),
            "circuit_overtaking_index": ov_idx,
            "round_num": float(round_num),
            "is_2026_regs": 1.0,
        }
        return {k: row[k] for k in FEATURE_COLUMNS}

    def _explain_factors(self, feat_row: dict[str, float]) -> list[dict[str, Any]]:
        assert self.bundle is not None
        lr = self.bundle["lr_explainer"]
        scaler = lr.named_steps["scaler"]
        clf = lr.named_steps["clf"]
        x_df = pd.DataFrame([[feat_row[c] for c in FEATURE_COLUMNS]], columns=FEATURE_COLUMNS)
        x_scaled = scaler.transform(x_df)[0]
        contribs = x_scaled * clf.coef_[0]
        items = []
        for col, contrib in zip(FEATURE_COLUMNS, contribs):
            if col in {"round_num", "is_2026_regs", "is_pitlane_start"}:
                continue
            items.append(
                {
                    "feature": col,
                    "label": FEATURE_LABELS.get(col, col),
                    "value": round(float(feat_row[col]), 3),
                    "impact": round(float(contrib), 3),
                    "direction": "positive" if contrib >= 0 else "negative",
                }
            )
        items.sort(key=lambda x: abs(x["impact"]), reverse=True)
        return items[:8]

    def _weather_adjust_probs(self, raw_probs: np.ndarray, driver_ids: list[str], weather: str, safety_car_risk: float) -> np.ndarray:
        w = weather.upper()
        temperature = 1.0 + max(0.0, min(1.0, safety_car_risk)) * 0.25 + (0.28 if w == "MIXED" else 0.48 if w == "WET" else 0.0)
        logits = np.log(np.clip(raw_probs, 1e-5, 1.0)) / temperature
        if w in {"MIXED", "WET"}:
            snaps = self.state["driver_snapshots"]
            wet_mult = 0.22 if w == "MIXED" else 0.42
            for i, d_id in enumerate(driver_ids):
                bonus = (min(snaps[d_id]["races_total"], 90) / 90.0) * 0.25 + min(snaps[d_id]["driver_win_rate_prior"], 0.4) * 1.4
                logits[i] += bonus * wet_mult
        shifted = logits - np.max(logits)
        exp_p = np.exp(shifted)
        return exp_p / exp_p.sum()

    def predict_race(
        self,
        circuit_id: str = "yas_marina",
        weather: str = "DRY",
        safety_car_risk: float = 0.35,
        custom_grid: list[str] | None = None,
    ) -> dict[str, Any]:
        assert self.bundle is not None
        snaps = self.state["driver_snapshots"]
        grid_ids = [self._resolve_driver_id(d) for d in (custom_grid or self._default_grid())]
        seen = set()
        ordered_grid = []
        for d in grid_ids + self._default_grid():
            if d not in seen and d in snaps:
                ordered_grid.append(d)
                seen.add(d)

        team_to_grids: dict[str, list[tuple[str, int]]] = {}
        for pos, d_id in enumerate(ordered_grid, start=1):
            team_to_grids.setdefault(snaps[d_id]["constructor_id"], []).append((d_id, pos))

        rows = []
        for pos, d_id in enumerate(ordered_grid, start=1):
            cid = snaps[d_id]["constructor_id"]
            mates = [g for m_id, g in team_to_grids[cid] if m_id != d_id]
            rows.append(self._build_feature_row(d_id, circuit_id, pos, constructor_id=cid, teammate_grid=mates[0] if mates else pos))

        X = pd.DataFrame(rows)[FEATURE_COLUMNS]
        raw_win = np.clip(self.bundle["win_model"].predict_proba(X)[:, 1], 1e-5, 0.99)
        norm_win = self._weather_adjust_probs(raw_win, ordered_grid, weather, safety_car_risk)
        raw_pod = np.clip(self.bundle["podium_model"].predict_proba(X)[:, 1], 0.001, 0.99)
        scaled_pod = np.clip(raw_pod * (3.0 / max(raw_pod.sum(), 1e-4)), 0.005, 0.97)
        raw_pts = np.clip(self.bundle["points_model"].predict_proba(X)[:, 1], 0.01, 0.99)
        scaled_pts = np.clip(raw_pts * (10.0 / max(raw_pts.sum(), 1e-4)), 0.01, 0.99)
        exp_pos = np.clip(self.bundle["position_model"].predict(X), 1.0, float(len(ordered_grid)))

        predictions = []
        for i, d_id in enumerate(ordered_grid):
            drv = snaps[d_id]
            grid_pos = i + 1
            win_pct = float(norm_win[i] * 100.0)
            pred_fin = float(exp_pos[i])
            predictions.append(
                {
                    "driver_id": d_id,
                    "driver_code": drv["driver_code"],
                    "driver_name": drv["driver_name"],
                    "driver_number": drv["driver_number"],
                    "constructor_id": drv["constructor_id"],
                    "team_name": drv["team_name"],
                    "team_color": drv["team_color"],
                    "portrait_url": DRIVER_PORTRAITS.get(d_id),
                    "grid": grid_pos,
                    "win_probability": round(win_pct, 2),
                    "podium_probability": round(float(scaled_pod[i] * 100.0), 1),
                    "points_probability": round(float(scaled_pts[i] * 100.0), 1),
                    "expected_finish": round(pred_fin, 2),
                    "position_delta": round(grid_pos - pred_fin, 2),
                    "dnf_risk_pct": round(float(drv["driver_dnf_rate_prior"]) * (1.28 if weather.upper() == "WET" else 1.12 if weather.upper() == "MIXED" else 1.0) * 100.0, 1),
                }
            )

        predictions.sort(key=lambda x: x["win_probability"], reverse=True)
        for rank, item in enumerate(predictions, start=1):
            item["predicted_rank"] = rank
        total_pct = sum(x["win_probability"] for x in predictions)
        if predictions and abs(total_pct - 100.0) > 1e-4:
            predictions[0]["win_probability"] = round(predictions[0]["win_probability"] + (100.0 - total_pct), 2)

        return {
            "circuit": self._enriched_circuit(circuit_id),
            "weather": weather.upper(),
            "safety_car_risk": round(float(safety_car_risk), 2),
            "model_used": self.metrics["selected_model"],
            "favorite": predictions[0],
            "predictions": predictions,
        }

    def predict_driver(self, driver_id: str, circuit_id: str = "yas_marina", grid: int = 1, constructor_id: str | None = None, weather: str = "DRY") -> dict[str, Any]:
        resolved_id = self._resolve_driver_id(driver_id)
        drv = self.state["driver_snapshots"][resolved_id]
        clean_grid = max(1, min(22, int(grid)))
        default_grid = [d for d in self._default_grid() if d != resolved_id]
        default_grid.insert(clean_grid - 1, resolved_id)
        race_pred = self.predict_race(circuit_id=circuit_id, weather=weather, custom_grid=default_grid)
        drv_race_row = next(x for x in race_pred["predictions"] if x["driver_id"] == resolved_id)
        feat_row = self._build_feature_row(resolved_id, circuit_id, clean_grid, constructor_id=constructor_id or drv["constructor_id"])
        win_p = drv_race_row["win_probability"]
        tier = "Heavy Favorite" if win_p >= 35 else "Primary Contender" if win_p >= 18 else "Dark Horse" if win_p >= 8 else "Podium Threat" if drv_race_row["podium_probability"] >= 20 else "Points Outsider"
        confidence = "High" if win_p >= 18 else "Medium" if drv_race_row["podium_probability"] >= 20 else "Moderate"

        return {
            "driver": self._enrich_driver(drv),
            "circuit": race_pred["circuit"],
            "grid": clean_grid,
            "weather": weather.upper(),
            "model_used": self.metrics["selected_model"],
            "win_probability": win_p,
            "podium_probability": drv_race_row["podium_probability"],
            "points_probability": drv_race_row["points_probability"],
            "expected_finish": drv_race_row["expected_finish"],
            "position_delta": drv_race_row["position_delta"],
            "predicted_rank": drv_race_row["predicted_rank"],
            "dnf_risk_pct": drv_race_row["dnf_risk_pct"],
            "tier": tier,
            "confidence": confidence,
            "factors": self._explain_factors(feat_row),
            "top_rival": race_pred["predictions"][1] if drv_race_row["predicted_rank"] == 1 else race_pred["predictions"][0],
        }

    def simulate_race(
        self,
        circuit_id: str = "yas_marina",
        iterations: int = 1000,
        weather: str = "DRY",
        safety_car_risk: float = 0.35,
        chaos_factor: float = 1.0,
        custom_grid: list[str] | None = None,
        seed: int | None = 42,
        strategy_overrides: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Run Monte Carlo simulation + physics-grounded replay supporting live Pit Wall strategy overrides."""
        iterations = max(100, min(5000, int(iterations)))
        chaos_factor = max(0.5, min(2.0, float(chaos_factor)))
        weather = weather.upper()
        rng = np.random.default_rng(seed)

        base_pred = self.predict_race(circuit_id=circuit_id, weather=weather, safety_car_risk=safety_car_risk, custom_grid=custom_grid)
        drivers = sorted(base_pred["predictions"], key=lambda x: x["grid"])
        n = len(drivers)
        circ = base_pred["circuit"]
        total_laps = int(circ.get("laps", 57))
        overtaking = float(circ.get("overtaking", 0.60))

        exp_finishes = np.array([d["expected_finish"] for d in drivers], dtype=float)
        grids = np.array([d["grid"] for d in drivers], dtype=float)
        grid_weight = 0.55 - overtaking * 0.32
        win_strength = np.array([d["win_probability"] for d in drivers], dtype=float)
        pace_mean = (1.0 - grid_weight) * exp_finishes + grid_weight * grids - np.log1p(win_strength) * 0.45

        base_sigma = (1.55 + overtaking * 1.15) * chaos_factor * (1.28 if weather == "MIXED" else 1.48 if weather == "WET" else 1.0)
        dnf_probs = np.array([min(0.45, d["dnf_risk_pct"] / 100.0 * chaos_factor) for d in drivers])

        noise = rng.normal(0.0, base_sigma, size=(iterations, n))
        sc_occurs = rng.random(size=(iterations, 1)) < safety_car_risk
        sc_noise = np.where(sc_occurs, rng.normal(0.0, 1.35 * chaos_factor, size=(iterations, n)), 0.0)
        is_dnf = rng.random(size=(iterations, n)) < dnf_probs[None, :]
        scores = pace_mean[None, :] + noise + sc_noise + np.where(is_dnf, 100.0 + rng.random((iterations, n)), 0.0)
        order = np.argsort(scores, axis=1)
        ranks = np.empty_like(order)
        ranks[np.arange(iterations)[:, None], order] = np.arange(1, n + 1)

        points_lookup = np.zeros(n + 1, dtype=float)
        for i, p in enumerate(F1_POINTS_TABLE):
            if i + 1 <= n:
                points_lookup[i + 1] = p

        mc_results = []
        for i, d in enumerate(drivers):
            fin_arr = ranks[:, i]
            dnf_arr = is_dnf[:, i]
            valid_fin = fin_arr[~dnf_arr]
            mc_results.append(
                {
                    **d,
                    "mc_win_pct": round(float((fin_arr == 1).mean() * 100.0), 2),
                    "mc_podium_pct": round(float((fin_arr <= 3).mean() * 100.0), 1),
                    "mc_points_pct": round(float((fin_arr <= 10).mean() * 100.0), 1),
                    "mc_dnf_pct": round(float(dnf_arr.mean() * 100.0), 1),
                    "mc_avg_finish": round(float(valid_fin.mean()) if len(valid_fin) else float(n), 2),
                    "mc_expected_points": round(float(np.mean(np.where(dnf_arr, 0.0, points_lookup[fin_arr]))), 2),
                    "mc_best_finish": int(fin_arr.min()),
                    "mc_worst_finish": int(fin_arr.max()),
                    "position_distribution": [round(float((fin_arr == pos).mean() * 100.0), 1) for pos in range(1, n + 1)],
                }
            )
        mc_results.sort(key=lambda x: (x["mc_win_pct"], x["mc_expected_points"]), reverse=True)

        replay = self._build_race_replay(drivers, circ, total_laps, weather, safety_car_risk, chaos_factor, rng, strategy_overrides or [])
        return {
            "circuit": circ,
            "weather": weather,
            "iterations": iterations,
            "safety_car_risk": safety_car_risk,
            "chaos_factor": chaos_factor,
            "safety_car_rate_pct": round(float(sc_occurs.mean() * 100.0), 1),
            "strategy_overrides_applied": len(strategy_overrides or []),
            "most_likely_winner": mc_results[0],
            "results": mc_results,
            "replay": replay,
        }

    def _build_race_replay(
        self,
        drivers: list[dict[str, Any]],
        circ: dict[str, Any],
        total_laps: int,
        weather: str,
        safety_car_risk: float,
        chaos_factor: float,
        rng: np.random.Generator,
        strategy_overrides: list[dict[str, Any]],
    ) -> dict[str, Any]:
        n = len(drivers)
        base_lap_s = float(circ.get("base_lap_s", 88.0))
        tire_wear_rate = float(circ.get("tire_wear", 0.65))
        overtaking = float(circ.get("overtaking", 0.60))
        pit_stats = circ.get("pit_stats") or {}
        real_pit_loss = float(pit_stats.get("median_pit_loss_s", 21.8))
        pit_w_start = int(pit_stats.get("pit_window_start", max(10, int(total_laps * 0.26))))
        pit_w_end = int(pit_stats.get("pit_window_end", max(16, int(total_laps * 0.44))))

        # Index user-issued strategy commands by (driver_id, lap)
        override_map: dict[tuple[str, int], list[dict[str, Any]]] = {}
        for ov in strategy_overrides:
            did = self._resolve_driver_id(str(ov.get("driver_id", "")))
            lap_num = int(ov.get("lap", 1))
            override_map.setdefault((did, lap_num), []).append(ov)

        car_state = []
        for idx, d in enumerate(drivers):
            if weather == "WET":
                start_comp, pit1, next_comp = "WET", int(total_laps * rng.uniform(0.45, 0.56)), "INTERMEDIATE"
            elif weather == "MIXED":
                start_comp = "INTERMEDIATE" if idx % 3 == 0 else "SOFT"
                pit1 = int(total_laps * rng.uniform(0.28, 0.40))
                next_comp = "MEDIUM" if start_comp == "INTERMEDIATE" else "INTERMEDIATE"
            else:
                start_comp = "SOFT" if idx < 6 else ("MEDIUM" if idx < 16 else "HARD")
                if start_comp == "SOFT":
                    pit1 = int(rng.integers(max(9, pit_w_start - 2), max(11, pit_w_end)))
                    next_comp = "MEDIUM"
                elif start_comp == "MEDIUM":
                    pit1 = int(rng.integers(max(12, pit_w_start + 2), max(16, pit_w_end + 8)))
                    next_comp = "HARD"
                else:
                    pit1 = int(total_laps * rng.uniform(0.56, 0.68))
                    next_comp = "SOFT"
            pit2 = int(total_laps * rng.uniform(0.62, 0.76)) if (tire_wear_rate > 0.74 and start_comp == "SOFT" and weather == "DRY") else None
            pace_offset = (d["expected_finish"] - 1.0) * 0.085 - (0.09 if d["win_probability"] > 20 else 0.0)
            car_state.append(
                {
                    "driver_id": d["driver_id"],
                    "driver_code": d["driver_code"],
                    "driver_name": d["driver_name"],
                    "driver_number": d["driver_number"],
                    "team_name": d["team_name"],
                    "team_color": d["team_color"],
                    "grid": d["grid"],
                    "base_pace": base_lap_s + pace_offset,
                    "total_time": idx * 0.42,
                    "compound": start_comp,
                    "stint_laps": 0,
                    "wear": 0.0,
                    "pit_stops": 0,
                    "pit_plan": [p for p in [pit1, pit2] if p is not None and 7 < p < total_laps - 3],
                    "mode": "BALANCED",  # PUSH | BALANCED | CONSERVE
                    "status": "RUNNING",
                    "dnf_lap": None,
                    "stints": [{"compound": start_comp, "start_lap": 1, "end_lap": total_laps}],
                }
            )

        dnf_count = int(rng.binomial(2, min(0.85, 0.35 * chaos_factor)))
        if dnf_count > 0:
            for c_idx in rng.choice(n, size=min(dnf_count, n), replace=False):
                if car_state[c_idx]["grid"] > 3 or rng.random() < 0.25:
                    car_state[c_idx]["dnf_lap"] = int(rng.integers(5, max(8, total_laps - 5)))

        sc_start = sc_end = None
        if rng.random() < safety_car_risk:
            sc_start = int(rng.integers(max(6, int(total_laps * 0.22)), max(10, int(total_laps * 0.68))))
            sc_end = min(total_laps - 4, sc_start + 3)

        events: list[dict[str, Any]] = [
            {"lap": 1, "type": "START", "message": f"Lights out at {circ['name']}! {total_laps} laps · Median pit loss {real_pit_loss:.1f}s."}
        ]
        lap_frames: list[dict[str, Any]] = []
        gap_trace: list[dict[str, Any]] = []
        top6_codes = [c["driver_code"] for c in sorted(car_state, key=lambda x: x["grid"])[:6]]

        comp_pace_delta = {"SOFT": -0.65, "MEDIUM": 0.0, "HARD": 0.55, "INTERMEDIATE": 4.2, "WET": 8.5}
        comp_deg_mult = {"SOFT": 1.65, "MEDIUM": 1.0, "HARD": 0.62, "INTERMEDIATE": 1.15, "WET": 0.9}

        for lap in range(1, total_laps + 1):
            is_sc = sc_start is not None and sc_end is not None and sc_start <= lap <= sc_end
            if sc_start == lap:
                events.append({"lap": lap, "type": "SC", "message": "SAFETY CAR deployed — field neutralized, undercut pit window open."})
            if sc_end is not None and lap == sc_end + 1:
                events.append({"lap": lap, "type": "GREEN", "message": "Safety Car ending. Green flag racing resumes."})

            if weather == "WET":
                lap_weather, track_temp, rain_prob, grip = ("HEAVY RAIN" if lap % 19 < 11 else "LIGHT RAIN"), round(19.5 + np.sin(lap / 8.0) * 1.6, 1), 85, "LOW"
            elif weather == "MIXED":
                if total_laps * 0.25 <= lap <= total_laps * 0.58:
                    lap_weather, track_temp, rain_prob, grip = "LIGHT RAIN", round(23.0 + np.cos(lap / 6.0) * 1.4, 1), 62, "MEDIUM"
                else:
                    lap_weather, track_temp, rain_prob, grip = "CLOUDY", round(28.5 + np.sin(lap / 10.0) * 2.0, 1), 28, "MEDIUM-HIGH"
            else:
                lap_weather, track_temp, rain_prob, grip = "DRY", round(34.5 + np.sin(lap / 12.0) * 2.8, 1), 6, "HIGH"
            air_temp = round(track_temp - 7.5, 1)

            running_prev = [c["total_time"] for c in car_state if c["status"] == "RUNNING"]
            leader_prev = min(running_prev) if running_prev else 0.0

            for c in car_state:
                if c["status"] == "DNF":
                    continue
                if c["dnf_lap"] == lap:
                    c["status"] = "DNF"
                    events.append({"lap": lap, "type": "DNF", "message": f"{c['driver_code']} ({c['team_name']}) retires."})
                    continue

                # Apply real interactive strategy overrides!
                forced_box_comp = None
                for ov in override_map.get((c["driver_id"], lap), []):
                    action = str(ov.get("action", "")).upper()
                    if action == "BOX":
                        forced_box_comp = str(ov.get("compound") or "MEDIUM").upper()
                        events.append({"lap": lap, "type": "STRATEGY", "message": f"TEAM CALL: {c['driver_code']} ordered to BOX for {forced_box_comp}."})
                    elif action in {"PUSH", "CONSERVE", "BALANCED"}:
                        c["mode"] = action
                        events.append({"lap": lap, "type": "STRATEGY", "message": f"TEAM CALL: {c['driver_code']} switched to {action} engine/tire mode."})

                pitted = False
                if forced_box_comp is not None or lap in c["pit_plan"]:
                    old_comp = c["compound"]
                    if forced_box_comp is not None:
                        new_comp = forced_box_comp
                        # Cancel scheduled stop soon after manual box
                        c["pit_plan"] = [p for p in c["pit_plan"] if p > lap + 8]
                    else:
                        new_comp = "WET" if lap_weather == "HEAVY RAIN" else "INTERMEDIATE" if lap_weather == "LIGHT RAIN" else ("MEDIUM" if old_comp == "SOFT" else "HARD" if old_comp == "MEDIUM" else "SOFT")
                    c["stints"][-1]["end_lap"] = lap
                    c["stints"].append({"compound": new_comp, "start_lap": lap + 1, "end_lap": total_laps})
                    c["compound"] = new_comp
                    c["stint_laps"] = 0
                    c["wear"] = 0.0
                    c["pit_stops"] += 1
                    pit_loss = (real_pit_loss * 0.62) if is_sc else real_pit_loss
                    c["total_time"] += pit_loss
                    pitted = True
                    if forced_box_comp is None and len([e for e in events if e["lap"] == lap and e["type"] == "PIT"]) < 3:
                        events.append({"lap": lap, "type": "PIT", "message": f"{c['driver_code']} boxes ({old_comp[0]}→{new_comp[0]}, {pit_loss:.1f}s loss)."})

                mode_pace = -0.38 if c["mode"] == "PUSH" else (0.34 if c["mode"] == "CONSERVE" else 0.0)
                mode_deg = 1.42 if c["mode"] == "PUSH" else (0.70 if c["mode"] == "CONSERVE" else 1.0)

                c["stint_laps"] += 1
                deg_inc = (1.65 + tire_wear_rate * 1.45) * comp_deg_mult.get(c["compound"], 1.0) * mode_deg * (0.45 if is_sc else 1.0)
                c["wear"] = min(100.0, c["wear"] + deg_inc)

                fuel_penalty = (total_laps - lap) * 0.032
                deg_penalty = (c["wear"] / 100.0) ** 1.7 * 2.15
                lap_noise = rng.normal(0.0, (0.35 + overtaking * 0.30) * chaos_factor)
                lap_time = c["base_pace"] + comp_pace_delta.get(c["compound"], 0.0) + mode_pace + fuel_penalty + deg_penalty + lap_noise
                if is_sc:
                    lap_time = max(lap_time, base_lap_s + 24.0)
                    c["total_time"] = leader_prev + (c["total_time"] - leader_prev) * 0.25 + lap_time
                else:
                    c["total_time"] += lap_time
                c["last_lap_time"] = round(float(lap_time + (((real_pit_loss * 0.62) if is_sc else real_pit_loss) if pitted else 0.0)), 3)

            ordered = sorted(car_state, key=lambda x: (1 if x["status"] == "DNF" else 0, x["total_time"]))
            leader_time = ordered[0]["total_time"] if ordered else 0.0
            standings = []
            gap_row: dict[str, Any] = {"lap": lap}
            for pos, c in enumerate(ordered, start=1):
                gap = 0.0 if pos == 1 else max(0.0, c["total_time"] - leader_time)
                if c["driver_code"] in top6_codes and c["status"] == "RUNNING":
                    gap_row[c["driver_code"]] = round(float(gap), 2)
                progress = ((lap * 0.995) - (gap / base_lap_s)) % 1.0 if c["status"] == "RUNNING" else 0.0
                standings.append(
                    {
                        "position": pos,
                        "driver_id": c["driver_id"],
                        "driver_code": c["driver_code"],
                        "driver_name": c["driver_name"],
                        "driver_number": c["driver_number"],
                        "team_name": c["team_name"],
                        "team_color": c["team_color"],
                        "grid": c["grid"],
                        "gap_s": round(float(gap), 2),
                        "last_lap_s": c.get("last_lap_time", round(base_lap_s, 3)),
                        "compound": c["compound"],
                        "wear": round(float(c["wear"]), 1),
                        "stint_laps": c["stint_laps"],
                        "pit_stops": c["pit_stops"],
                        "mode": c["mode"],
                        "status": c["status"],
                        "track_progress": round(float(progress), 4),
                    }
                )
            gap_trace.append(gap_row)

            if lap == total_laps:
                events.append({"lap": lap, "type": "FINISH", "message": f"CHECKERED FLAG: {standings[0]['driver_name']} wins at {circ['name']}."})

            lap_frames.append(
                {
                    "lap": lap,
                    "flag": "SAFETY CAR" if is_sc else ("CHECKERED" if lap == total_laps else "GREEN"),
                    "drs_enabled": (not is_sc) and (lap >= 2) and (lap_weather != "HEAVY RAIN"),
                    "weather": {"condition": lap_weather, "track_temp": track_temp, "air_temp": air_temp, "rain_prob": rain_prob, "grip": grip},
                    "standings": standings,
                }
            )

        stint_summary = [
            {"driver_code": c["driver_code"], "team_color": c["team_color"], "stints": c["stints"], "status": c["status"]}
            for c in sorted(car_state, key=lambda x: (1 if x["status"] == "DNF" else 0, x["total_time"]))
        ]
        return {
            "total_laps": total_laps,
            "frames": lap_frames,
            "gap_trace": gap_trace,
            "top6_drivers": [
                {"driver_code": c["driver_code"], "team_color": c["team_color"]}
                for c in car_state
                if c["driver_code"] in top6_codes
            ],
            "events": events,
            "stint_summary": stint_summary[:12],
        }

    def compare_drivers(self, driver1: str, driver2: str, circuit_id: str = "yas_marina", grid1: int | None = None, grid2: int | None = None) -> dict[str, Any]:
        d1_id = self._resolve_driver_id(driver1)
        d2_id = self._resolve_driver_id(driver2)
        snaps = self.state["driver_snapshots"]
        s1 = self._enrich_driver(snaps[d1_id])
        s2 = self._enrich_driver(snaps[d2_id])
        g1 = int(grid1) if grid1 is not None else max(1, min(22, int(round(s1["driver_grid_avg_last5"]))))
        g2 = int(grid2) if grid2 is not None else max(1, min(22, int(round(s2["driver_grid_avg_last5"]))))
        p1 = self.predict_driver(d1_id, circuit_id=circuit_id, grid=g1)
        p2 = self.predict_driver(d2_id, circuit_id=circuit_id, grid=g2)

        def radar_scores(snap: dict[str, Any]) -> dict[str, int]:
            return {
                "pace": int(np.clip(100 - (snap["driver_finish_avg_last5"] - 1) * 4.5, 25, 99)),
                "qualifying": int(np.clip(100 - (snap["driver_grid_avg_last5"] - 1) * 4.5, 25, 99)),
                "form": int(np.clip(35 + snap["driver_points_avg_last5"] * 2.6, 25, 99)),
                "reliability": int(np.clip((1.0 - snap["driver_dnf_rate_prior"]) * 100, 40, 99)),
                "racecraft": int(np.clip(62 + (snap["driver_grid_avg_last5"] - snap["driver_finish_avg_last5"]) * 6.5, 30, 99)),
                "circuit": int(np.clip(100 - (snap["circuit_avgs"].get(circuit_id, snap["driver_finish_avg_last5"]) - 1) * 4.5, 25, 99)),
            }

        r1, r2 = radar_scores(snaps[d1_id]), radar_scores(snaps[d2_id])
        return {
            "circuit": p1["circuit"],
            "driver1": {"profile": s1, "prediction": p1, "scores": r1},
            "driver2": {"profile": s2, "prediction": p2, "scores": r2},
            "radar": [{"metric": k.capitalize(), s1["driver_code"]: r1[k], s2["driver_code"]: r2[k]} for k in ["pace", "qualifying", "form", "reliability", "racecraft", "circuit"]],
        }

    def get_overview(self) -> dict[str, Any]:
        standings = self.get_standings(DEFAULT_SEASON)
        calendar = self.get_calendar(DEFAULT_SEASON)
        latest_race = calendar[-1] if calendar else None
        featured_circuit = latest_race["circuit_id"] if latest_race else "yas_marina"
        race_preview = self.predict_race(circuit_id=featured_circuit, weather="DRY")
        recent_winners = [
            {
                "round": r["round"],
                "race_name": r["race_name"],
                "date": r["date"],
                "circuit_id": r["circuit_id"],
                "winner_name": r["actual_winner"],
                "winner_code": r["actual_winner_code"],
                "hit_top1": r["winner_hit_top1"],
                "hit_top3": r["winner_hit_top3"],
            }
            for r in calendar[-6:]
        ][::-1]
        return {
            "season": DEFAULT_SEASON,
            "completed_rounds": standings.get("round", 0),
            "driver_leader": standings["drivers"][0] if standings.get("drivers") else None,
            "constructor_leader": standings["constructors"][0] if standings.get("constructors") else None,
            "top_drivers": standings["drivers"][:6],
            "top_constructors": standings["constructors"][:6],
            "featured_circuit": race_preview["circuit"],
            "top_predictions": race_preview["predictions"][:10],
            "recent_winners": recent_winners,
            "model_summary": {
                "model_version": self.metrics.get("model_version", "v2.1"),
                "selected_model": self.metrics["selected_model"],
                "dataset_races": self.metrics["dataset_races"],
                "dataset_rows": self.metrics["dataset_rows"],
                "feature_count": self.metrics["feature_count"],
                "best_metrics": self.metrics["best_metrics"],
                "leakage_status": self.metrics["leakage_audit"]["status"],
            },
        }
