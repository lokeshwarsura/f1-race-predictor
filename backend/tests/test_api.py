from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api import app  # noqa: E402
from model import FEATURE_COLUMNS  # noqa: E402


def test_no_post_race_leakage_in_features() -> None:
    forbidden = {"points", "position", "winner", "is_winner", "is_podium", "is_points", "is_dnf", "status", "laps"}
    overlap = forbidden.intersection(set(FEATURE_COLUMNS))
    assert not overlap, f"Forbidden post-race target leakage columns found: {overlap}"
    assert "quali_gap_to_pole_s" in FEATURE_COLUMNS
    assert "quali_delta_to_teammate_s" in FEATURE_COLUMNS


def test_api_health_and_overview() -> None:
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "ok"
        assert body["dataset_races"] >= 100
        assert body["qualifying_features_enabled"] is True

        ov = client.get("/api/overview")
        assert ov.status_code == 200
        ov_data = ov.json()
        assert ov_data["season"] == 2026
        assert ov_data["driver_leader"] is not None
        assert len(ov_data["top_predictions"]) == 10


def test_real_gps_circuit_geometry() -> None:
    with TestClient(app) as client:
        circs = client.get("/api/circuits").json()
        monaco = next(c for c in circs if c["circuit_id"] == "monaco")
        assert monaco["is_real_geometry"] is True
        assert len(monaco["sector_paths"]) == 3
        assert len(monaco["mini_sectors"]) == 12
        assert monaco["start_point"] is not None
        assert monaco["pole_win_rate"] > 0


def test_race_prediction_sums_to_100() -> None:
    with TestClient(app) as client:
        r = client.post(
            "/api/predict/race",
            json={"circuit_id": "yas_marina", "weather": "DRY", "safety_car_risk": 0.35},
        )
        assert r.status_code == 200
        preds = r.json()["predictions"]
        assert len(preds) >= 20
        assert abs(sum(p["win_probability"] for p in preds) - 100.0) < 0.05


def test_driver_prediction_and_legacy_route() -> None:
    with TestClient(app) as client:
        r = client.post(
            "/api/predict/driver",
            json={"driver_id": "max_verstappen", "circuit_id": "monaco", "grid": 1, "weather": "DRY"},
        )
        assert r.status_code == 200
        d = r.json()
        assert 0.0 < d["win_probability"] <= 100.0
        assert len(d["factors"]) >= 5

        leg = client.get("/predict?grid=1&points=25&driver=12&team=8")
        leg0 = client.get("/predict?grid=1&points=0&driver=12&team=8")
        assert leg.status_code == 200
        assert leg.json()["win_probability"] == leg0.json()["win_probability"]


def test_monte_carlo_and_real_strategy_override() -> None:
    with TestClient(app) as client:
        base = client.post(
            "/api/simulate/race",
            json={"circuit_id": "yas_marina", "iterations": 250, "weather": "DRY", "seed": 42},
        ).json()
        mutated = client.post(
            "/api/simulate/race",
            json={
                "circuit_id": "yas_marina",
                "iterations": 250,
                "weather": "DRY",
                "seed": 42,
                "strategy_overrides": [
                    {"driver_id": "antonelli", "lap": 5, "action": "BOX", "compound": "HARD"},
                    {"driver_id": "antonelli", "lap": 6, "action": "PUSH"},
                ],
            },
        ).json()
        assert mutated["strategy_overrides_applied"] == 2
        assert len(mutated["replay"]["gap_trace"]) == mutated["replay"]["total_laps"]

        base_l6 = next(c for c in base["replay"]["frames"][5]["standings"] if c["driver_id"] == "antonelli")
        mut_l6 = next(c for c in mutated["replay"]["frames"][5]["standings"] if c["driver_id"] == "antonelli")
        assert mut_l6["compound"] == "HARD"
        assert mut_l6["mode"] == "PUSH"
        assert mut_l6["pit_stops"] == base_l6["pit_stops"] + 1


def test_model_diagnostics_and_openf1_telemetry() -> None:
    with TestClient(app) as client:
        m = client.get("/api/model/metrics").json()
        assert m["model_version"] in {"v2.1", "v2.2"}
        assert "Grid-Only Baseline" in [x["model"] for x in m["model_comparison"]]
        assert "precision" in m["model_comparison"][1]["late_2026_holdout"]
        assert "recall" in m["model_comparison"][1]["late_2026_holdout"]
        assert "f1_score" in m["model_comparison"][1]["late_2026_holdout"]
        assert len(m["walkforward_trend"]) == 23
        assert len(m["roc_curves"]) >= 2
        assert len(m["calibration_curve"]) >= 3
        assert len(m["expected_vs_actual_2026"]) >= 8

        tel = client.get("/api/telemetry/lap?season=2026&circuit_id=yas_marina&driver1=antonelli&driver2=max_verstappen").json()
        assert tel["source"] == "openf1_cached"
        assert len(tel["dominance"]) == 12
        assert tel["weather"] is not None

        bt = client.get("/api/races/2026/23")
        assert bt.status_code == 200 and bt.json()["has_backtest"] is True
        assert client.get("/api/races/2026/99").status_code == 404


def test_season_integrity_and_intelligence_modules() -> None:
    with TestClient(app) as client:
        d24 = {d["driver_id"]: d for d in client.get("/api/analytics/drivers?season=2024").json()["drivers"]}
        d26 = {d["driver_id"]: d for d in client.get("/api/analytics/drivers?season=2026").json()["drivers"]}
        assert d24["hamilton"]["constructor_id"] == "mercedes"
        assert d26["hamilton"]["constructor_id"] == "ferrari"
        assert d26["antonelli"]["constructor_id"] == "mercedes"
        assert d26["sainz"]["constructor_id"] == "williams"
        assert d26["perez"]["constructor_id"] == "cadillac"

        c26 = client.get("/api/analytics/constructors?season=2026").json()
        assert len(c26["constructors"]) == 11

        strat = client.get("/api/strategy?circuit_id=yas_marina&safety_car_lap=22").json()
        assert strat["data_status"] == "ESTIMATE_WITH_EMPIRICAL_PIT_LOSS"
        assert len(strat["strategies"]) == 4

        tires = client.get("/api/tires?circuit_id=yas_marina").json()
        assert tires["degradation_model"]["data_status"] == "ESTIMATE"
        assert tires["actual_2026_stints"]["data_status"] == "ACTUAL_HISTORICAL"
        assert len(tires["actual_2026_stints"]["stints"]) >= 50

        ci = client.get("/api/circuits/silverstone/intelligence").json()
        assert ci["circuit"]["is_real_geometry"] is True
        assert len(ci["historical_races"]) >= 4

        wx = client.get("/api/weather").json()
        assert wx["is_live"] is False
        assert wx["live_status"] == "HISTORICAL_SESSION_DATA"
        assert len(wx["series"]) >= 20

        tm = client.get("/api/timing?lap=58").json()
        assert tm["is_live"] is False
        assert tm["data_mode"] == "HISTORICAL_SESSION_DATA"
        assert len(tm["rows"]) >= 18

        src = client.get("/api/data/sources").json()
        assert len(src["sources"]) >= 4


if __name__ == "__main__":
    tests = [
        test_no_post_race_leakage_in_features,
        test_api_health_and_overview,
        test_real_gps_circuit_geometry,
        test_race_prediction_sums_to_100,
        test_driver_prediction_and_legacy_route,
        test_monte_carlo_and_real_strategy_override,
        test_model_diagnostics_and_openf1_telemetry,
        test_season_integrity_and_intelligence_modules,
    ]
    for fn in tests:
        fn()
        print(f"PASS: {fn.__name__}")
    print(f"All {len(tests)} tests passed.")
