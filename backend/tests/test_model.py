import numpy as np
import pandas as pd

from pitwall import store
from pitwall.model.features import FEATURES, GROUPS, build_history
from pitwall.model.ranking import Settings, fit, simulate


def test_features_never_see_their_own_race_or_later():
    """Rewriting a race's results must not change that race's features, or earlier ones."""
    results = store.results()
    cut = (results["season"] == 2025) & (results["round"] == 10)
    later = (results["season"] > 2025) | ((results["season"] == 2025) & (results["round"] >= 10))
    tampered = results.copy()
    tampered.loc[later, "points"] = 0
    tampered.loc[later, "is_dnf"] = 1
    tampered.loc[cut, "position"] = tampered.loc[cut, "position"].to_numpy()[::-1]

    def upto(frame):
        samples, _ = build_history(frame)
        out = {}
        for s in samples:
            if (s.season, s.round) <= (2025, 10):
                order = np.argsort(s.entrants["driver_id"].to_numpy())
                out[s.season, s.round] = s.x[order]
        return out

    before, after = upto(results), upto(tampered)
    for key, x in before.items():
        np.testing.assert_allclose(x, after[key], err_msg=f"leak into {key}")


def test_groups_cover_every_feature_once():
    assert sorted(f for names in GROUPS.values() for f in names) == sorted(FEATURES)


def test_simulated_probabilities_are_coherent():
    out = simulate(np.array([2.0, 1.0, 0.0, -1.0] * 5), np.full(20, 0.1))
    np.testing.assert_allclose(out.distribution.sum(axis=0), 1)
    np.testing.assert_allclose(out.distribution.sum(axis=1), 1)
    np.testing.assert_allclose([out.win.sum(), out.podium.sum(), out.points.sum()], [1, 3, 10])
    assert np.all(out.win <= out.podium) and np.all(out.podium <= out.points)
    assert out.win[0] > out.win[3]


def test_fit_recovers_a_predictive_feature():
    rng = np.random.default_rng(0)
    results = []
    for rnd in range(1, 31):
        order = rng.permutation(10)
        for position, driver in enumerate(order, start=1):
            results.append({"season": 2025, "round": rnd, "circuit_id": "monza", "driver_id": f"d{driver}", "constructor_id": f"t{driver // 2}",
                            "grid": position, "quali_gap": position * 0.1, "position": position, "points": 0.0, "is_dnf": 0})
    samples, _ = build_history(pd.DataFrame(results))
    model = fit(samples, Settings(l2=1.0))
    assert model.weights[list(FEATURES).index("log_grid")] < 0  # further back is worse
    assert model.strength(samples[-1].x).argmax() == 0
