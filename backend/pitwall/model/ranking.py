"""Plackett-Luce ranking model.

Each driver gets one strength score. The chance of winning is a softmax over those
scores; second place is a softmax over whoever is left, and so on. Win, podium,
points and expected finish all come from the same simulated finishing orders, so
they always agree with each other.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np

from .features import FEATURES, RaceSample

POINTS = np.array([25, 18, 15, 12, 10, 8, 6, 4, 2, 1], dtype=float)


@dataclass(frozen=True)
class Settings:
    """Chosen on 2024-25 walk-forward log loss. 2026 was not used to pick these."""

    l2: float = 12.0  # shrinkage on standardised weights
    depth: int = 3  # how many finishing places the fit pays attention to
    half_life: float = 45.0  # races until a result counts half as much


@dataclass
class RankingModel:
    weights: np.ndarray
    mean: np.ndarray
    scale: np.ndarray

    def standardise(self, x: np.ndarray) -> np.ndarray:
        return (x - self.mean) / self.scale

    def strength(self, x: np.ndarray) -> np.ndarray:
        score = self.standardise(x) @ self.weights
        return score - score.mean()

    def contributions(self, x: np.ndarray) -> np.ndarray:
        """Each feature's push on a driver's score, relative to the field average."""
        parts = self.standardise(x) * self.weights
        return parts - parts.mean(axis=0)

    def save(self, path: Path, settings: Settings, report: dict, before_round: dict[int, RankingModel]) -> None:
        payload = {
            "before_round": {
                str(r): {"weights": m.weights.tolist(), "mean": m.mean.tolist(), "scale": m.scale.tolist()}
                for r, m in before_round.items()
            },
            "features": list(FEATURES),
            "weights": self.weights.tolist(),
            "mean": self.mean.tolist(),
            "scale": self.scale.tolist(),
            "settings": asdict(settings),
            "report": report,
        }
        path.write_text(json.dumps(payload, indent=1), encoding="utf-8")

    @classmethod
    def load(cls, path: Path) -> tuple[RankingModel, dict]:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if raw["features"] != list(FEATURES):
            raise ValueError("Saved model uses different features. Run: python -m pitwall train")
        return cls.from_dict(raw), raw

    @classmethod
    def from_dict(cls, raw: dict) -> RankingModel:
        return cls(np.array(raw["weights"]), np.array(raw["mean"]), np.array(raw["scale"]))


def fit(samples: list[RaceSample], settings: Settings) -> RankingModel:
    from scipy.optimize import minimize  # only training needs scipy

    stacked = np.vstack([s.x for s in samples])
    mean, scale = stacked.mean(axis=0), stacked.std(axis=0)
    scale[scale == 0] = 1.0

    n_features, n_races = stacked.shape[1], len(samples)
    width = max(len(s.x) for s in samples)
    x = np.zeros((n_races, width, n_features))
    present = np.zeros((n_races, width), dtype=bool)
    for r, s in enumerate(samples):
        # Entrants are sorted by finish; retirements are modelled separately.
        kept = s.x[~s.entrants["is_dnf"].to_numpy(dtype=bool)]
        x[r, : len(kept)] = (kept - mean) / scale
        present[r, : len(kept)] = True

    age = np.arange(n_races)[::-1]
    race_weight = 0.5 ** (age / settings.half_life)
    depth = min(settings.depth, width)
    stage = present[:, :depth] * race_weight[:, None]
    # remaining[r, k, i]: driver i is still unplaced when place k is decided
    remaining = present[:, None, :] & (np.arange(width)[None, None, :] >= np.arange(depth)[None, :, None])

    def loss(w: np.ndarray) -> tuple[float, np.ndarray]:
        u = x @ w
        masked = np.where(remaining, u[:, None, :], -np.inf)
        top = np.max(masked, axis=2, keepdims=True)
        top[~np.isfinite(top)] = 0.0
        exp = np.exp(masked - top)
        total = exp.sum(axis=2, keepdims=True)
        total[total == 0] = 1.0
        log_sum = np.log(total[..., 0]) + top[..., 0]
        expected = np.einsum("rki,rif->rkf", exp / total, x)
        value = (stage * (log_sum - u[:, :depth])).sum() + settings.l2 * w @ w / 2
        grad = np.einsum("rk,rkf->f", stage, expected - x[:, :depth]) + settings.l2 * w
        return value, grad

    result = minimize(loss, np.zeros(n_features), jac=True, method="L-BFGS-B")
    return RankingModel(result.x, mean, scale)


@dataclass
class Outcome:
    win: np.ndarray
    podium: np.ndarray
    points: np.ndarray
    dnf: np.ndarray
    expected_finish: np.ndarray
    expected_points: np.ndarray
    distribution: np.ndarray  # [driver, finishing place]


def simulate(strength: np.ndarray, dnf_risk: np.ndarray, runs: int = 20_000, seed: int = 7) -> Outcome:
    """Draw finishing orders. Adding Gumbel noise to scores samples Plackett-Luce exactly."""
    rng = np.random.default_rng(seed)
    n = len(strength)
    retired = rng.random((runs, n)) < dnf_risk
    score = strength + rng.gumbel(size=(runs, n)) - 1e3 * retired
    place = np.empty((runs, n), dtype=np.int64)
    np.put_along_axis(place, np.argsort(-score, axis=1), np.arange(n)[None, :], axis=1)
    distribution = np.stack([np.bincount(place[:, i], minlength=n) for i in range(n)]) / runs
    prizes = np.zeros(n)
    prizes[: min(n, 10)] = POINTS[: min(n, 10)]
    return Outcome(
        win=distribution[:, 0],
        podium=distribution[:, :3].sum(axis=1),
        points=distribution[:, :10].sum(axis=1),
        dnf=retired.mean(axis=0),
        expected_finish=distribution @ np.arange(1, n + 1),
        expected_points=distribution @ prizes,
        distribution=distribution,
    )
