"""Paths and season settings. Everything else about F1 lives in catalog.py."""
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
MODEL_PATH = BACKEND_DIR.parent / "models" / "ranking_model.json"

RESULTS_CSV = DATA_DIR / "f1_results_2022_2026.csv"
QUALIFYING_CSV = DATA_DIR / "f1_qualifying_2022_2026.csv"
CIRCUIT_PATHS_JSON = DATA_DIR / "circuit_paths.json"
PIT_STATS_JSON = DATA_DIR / "circuit_pit_stats.json"
RACE_SNAPSHOT_JSON = DATA_DIR / "openf1_2026_race_snapshot.json"
METADATA_JSON = DATA_DIR / "metadata.json"
STANDINGS_DIR = DATA_DIR / "standings"
CALENDAR_DIR = DATA_DIR / "calendar"
CACHE_DIR = BACKEND_DIR / "cache"
OPENF1_CACHE_DIR = CACHE_DIR / "openf1"

SEASONS = [2022, 2023, 2024, 2025, 2026]
DEFAULT_SEASON = SEASONS[-1]
JOLPICA_BASE_URL = "https://api.jolpi.ca/ergast/f1"
