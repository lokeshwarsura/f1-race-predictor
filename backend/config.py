import json
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data"
MODELS_DIR = PROJECT_ROOT / "models"
CACHE_DIR = BACKEND_DIR / "cache"

DATA_DIR.mkdir(parents=True, exist_ok=True)
MODELS_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

RESULTS_CSV = DATA_DIR / "f1_results_2022_2026.csv"
QUALIFYING_CSV = DATA_DIR / "f1_qualifying_2022_2026.csv"
CIRCUIT_PATHS_JSON = DATA_DIR / "circuit_paths.json"
PIT_STATS_JSON = DATA_DIR / "circuit_pit_stats.json"
OPENF1_CACHE_DIR = CACHE_DIR / "openf1"
OPENF1_CACHE_DIR.mkdir(parents=True, exist_ok=True)

STANDINGS_DIR = DATA_DIR / "standings"
CALENDAR_DIR = DATA_DIR / "calendar"
METADATA_JSON = DATA_DIR / "metadata.json"

MODEL_BUNDLE_PATH = MODELS_DIR / "f1_predictor_bundle.joblib"
LEGACY_MODEL_PATH = MODELS_DIR / "f1_model.pkl"

SEASONS = [2022, 2023, 2024, 2025, 2026]
DEFAULT_SEASON = 2026
JOLPICA_BASE_URL = "https://api.jolpi.ca/ergast/f1"

CONSTRUCTOR_DISPLAY_MAP = {
    "mercedes": "Mercedes",
    "ferrari": "Ferrari",
    "red_bull": "Red Bull Racing",
    "mclaren": "McLaren",
    "aston_martin": "Aston Martin",
    "alpine": "Alpine",
    "williams": "Williams",
    "rb": "Racing Bulls",
    "alphatauri": "AlphaTauri",
    "haas": "Haas",
    "audi": "Audi",
    "sauber": "Kick Sauber",
    "alfa": "Alfa Romeo",
    "cadillac": "Cadillac",
}

CONSTRUCTOR_LINEAGE_MAP = {
    "alphatauri": "rb",
    "rb": "rb",
    "alfa": "audi",
    "sauber": "audi",
    "audi": "audi",
}

TEAM_COLORS = {
    "mercedes": "#27F4D2",
    "ferrari": "#E8002D",
    "red_bull": "#3671C6",
    "mclaren": "#FF8000",
    "aston_martin": "#229971",
    "alpine": "#FF87BC",
    "williams": "#64C4FF",
    "rb": "#6692FF",
    "alphatauri": "#5E8FAA",
    "haas": "#B6BABD",
    "audi": "#D62828",
    "sauber": "#52E252",
    "alfa": "#C92D4B",
    "cadillac": "#C9A84C",
}

DRIVER_PORTRAITS = {
    "max_verstappen": "/images/max.png",
    "hamilton": "/images/hamilton.png",
    "alonso": "/images/alonso.png",
    "sainz": "/images/sainz.png",
    "perez": "/images/perez.png",
}

TEAM_LOGOS = {
    "red_bull": "/images/redbull.png",
    "ferrari": "/images/ferrari.png",
    "mercedes": "/images/mercedes.png",
    "aston_martin": "/images/astonmartin.png",
}

CIRCUIT_PROFILES = {
    "albert_park": {"name": "Albert Park Circuit", "country": "Australia", "locality": "Melbourne", "laps": 58, "length_km": 5.278, "base_lap_s": 80.5, "corners": 14, "drs_zones": 4, "overtaking": 0.62, "tire_wear": 0.58, "safety_car_prob": 0.55, "rain_prob": 0.22, "type": "Street-Hybrid", "downforce": "Medium", "top_speed_kmh": 328},
    "shanghai": {"name": "Shanghai International Circuit", "country": "China", "locality": "Shanghai", "laps": 56, "length_km": 5.451, "base_lap_s": 94.5, "corners": 16, "drs_zones": 2, "overtaking": 0.72, "tire_wear": 0.74, "safety_car_prob": 0.35, "rain_prob": 0.24, "type": "Permanent", "downforce": "Medium-High", "top_speed_kmh": 334},
    "suzuka": {"name": "Suzuka Circuit", "country": "Japan", "locality": "Suzuka", "laps": 53, "length_km": 5.807, "base_lap_s": 91.8, "corners": 18, "drs_zones": 1, "overtaking": 0.42, "tire_wear": 0.80, "safety_car_prob": 0.38, "rain_prob": 0.28, "type": "Permanent", "downforce": "High", "top_speed_kmh": 324},
    "miami": {"name": "Miami International Autodrome", "country": "USA", "locality": "Miami", "laps": 57, "length_km": 5.412, "base_lap_s": 90.2, "corners": 19, "drs_zones": 3, "overtaking": 0.65, "tire_wear": 0.64, "safety_car_prob": 0.42, "rain_prob": 0.22, "type": "Street-Hybrid", "downforce": "Medium-Low", "top_speed_kmh": 335},
    "villeneuve": {"name": "Circuit Gilles Villeneuve", "country": "Canada", "locality": "Montreal", "laps": 70, "length_km": 4.361, "base_lap_s": 74.8, "corners": 14, "drs_zones": 3, "overtaking": 0.68, "tire_wear": 0.56, "safety_car_prob": 0.62, "rain_prob": 0.30, "type": "Street-Hybrid", "downforce": "Low-Medium", "top_speed_kmh": 336},
    "monaco": {"name": "Circuit de Monaco", "country": "Monaco", "locality": "Monte Carlo", "laps": 78, "length_km": 3.337, "base_lap_s": 74.2, "corners": 19, "drs_zones": 1, "overtaking": 0.14, "tire_wear": 0.38, "safety_car_prob": 0.68, "rain_prob": 0.18, "type": "Street", "downforce": "Maximum", "top_speed_kmh": 292},
    "catalunya": {"name": "Circuit de Barcelona-Catalunya", "country": "Spain", "locality": "Barcelona", "laps": 66, "length_km": 4.657, "base_lap_s": 77.6, "corners": 14, "drs_zones": 2, "overtaking": 0.50, "tire_wear": 0.85, "safety_car_prob": 0.25, "rain_prob": 0.12, "type": "Permanent", "downforce": "High", "top_speed_kmh": 326},
    "red_bull_ring": {"name": "Red Bull Ring", "country": "Austria", "locality": "Spielberg", "laps": 71, "length_km": 4.318, "base_lap_s": 67.2, "corners": 10, "drs_zones": 3, "overtaking": 0.74, "tire_wear": 0.65, "safety_car_prob": 0.32, "rain_prob": 0.26, "type": "Permanent", "downforce": "Medium", "top_speed_kmh": 324},
    "silverstone": {"name": "Silverstone Circuit", "country": "UK", "locality": "Silverstone", "laps": 52, "length_km": 5.891, "base_lap_s": 89.2, "corners": 18, "drs_zones": 2, "overtaking": 0.66, "tire_wear": 0.86, "safety_car_prob": 0.38, "rain_prob": 0.34, "type": "Permanent", "downforce": "High", "top_speed_kmh": 328},
    "spa": {"name": "Circuit de Spa-Francorchamps", "country": "Belgium", "locality": "Spa", "laps": 44, "length_km": 7.004, "base_lap_s": 106.8, "corners": 19, "drs_zones": 2, "overtaking": 0.78, "tire_wear": 0.76, "safety_car_prob": 0.42, "rain_prob": 0.44, "type": "Permanent", "downforce": "Low-Medium", "top_speed_kmh": 342},
    "hungaroring": {"name": "Hungaroring", "country": "Hungary", "locality": "Budapest", "laps": 70, "length_km": 4.381, "base_lap_s": 79.4, "corners": 14, "drs_zones": 2, "overtaking": 0.36, "tire_wear": 0.74, "safety_car_prob": 0.28, "rain_prob": 0.18, "type": "Permanent", "downforce": "Maximum", "top_speed_kmh": 318},
    "zandvoort": {"name": "Circuit Zandvoort", "country": "Netherlands", "locality": "Zandvoort", "laps": 72, "length_km": 4.259, "base_lap_s": 73.6, "corners": 14, "drs_zones": 2, "overtaking": 0.34, "tire_wear": 0.78, "safety_car_prob": 0.42, "rain_prob": 0.30, "type": "Permanent", "downforce": "High", "top_speed_kmh": 318},
    "monza": {"name": "Autodromo Nazionale Monza", "country": "Italy", "locality": "Monza", "laps": 53, "length_km": 5.793, "base_lap_s": 81.8, "corners": 11, "drs_zones": 2, "overtaking": 0.78, "tire_wear": 0.52, "safety_car_prob": 0.32, "rain_prob": 0.16, "type": "Permanent", "downforce": "Minimum", "top_speed_kmh": 352},
    "madring": {"name": "Circuito de Madring", "country": "Spain", "locality": "Madrid", "laps": 57, "length_km": 5.474, "base_lap_s": 88.4, "corners": 20, "drs_zones": 2, "overtaking": 0.55, "tire_wear": 0.68, "safety_car_prob": 0.45, "rain_prob": 0.12, "type": "Street-Hybrid", "downforce": "Medium-High", "top_speed_kmh": 330},
    "baku": {"name": "Baku City Circuit", "country": "Azerbaijan", "locality": "Baku", "laps": 51, "length_km": 6.003, "base_lap_s": 104.2, "corners": 20, "drs_zones": 2, "overtaking": 0.72, "tire_wear": 0.48, "safety_car_prob": 0.72, "rain_prob": 0.10, "type": "Street", "downforce": "Low", "top_speed_kmh": 348},
    "sepang": {"name": "Sepang International Circuit", "country": "Malaysia", "locality": "Kuala Lumpur", "laps": 56, "length_km": 5.543, "base_lap_s": 94.0, "corners": 15, "drs_zones": 2, "overtaking": 0.74, "tire_wear": 0.82, "safety_car_prob": 0.35, "rain_prob": 0.48, "type": "Permanent", "downforce": "Medium-High", "top_speed_kmh": 334},
    "marina_bay": {"name": "Marina Bay Street Circuit", "country": "Singapore", "locality": "Marina Bay", "laps": 62, "length_km": 4.940, "base_lap_s": 93.4, "corners": 19, "drs_zones": 4, "overtaking": 0.40, "tire_wear": 0.72, "safety_car_prob": 0.78, "rain_prob": 0.34, "type": "Street", "downforce": "Maximum", "top_speed_kmh": 318},
    "americas": {"name": "Circuit of The Americas", "country": "USA", "locality": "Austin", "laps": 56, "length_km": 5.513, "base_lap_s": 96.4, "corners": 20, "drs_zones": 2, "overtaking": 0.70, "tire_wear": 0.80, "safety_car_prob": 0.36, "rain_prob": 0.16, "type": "Permanent", "downforce": "Medium-High", "top_speed_kmh": 332},
    "rodriguez": {"name": "Autódromo Hermanos Rodríguez", "country": "Mexico", "locality": "Mexico City", "laps": 71, "length_km": 4.304, "base_lap_s": 79.8, "corners": 17, "drs_zones": 3, "overtaking": 0.62, "tire_wear": 0.60, "safety_car_prob": 0.34, "rain_prob": 0.14, "type": "Permanent", "downforce": "High (Altitude)", "top_speed_kmh": 348},
    "interlagos": {"name": "Autódromo José Carlos Pace", "country": "Brazil", "locality": "São Paulo", "laps": 71, "length_km": 4.309, "base_lap_s": 72.8, "corners": 15, "drs_zones": 2, "overtaking": 0.72, "tire_wear": 0.70, "safety_car_prob": 0.52, "rain_prob": 0.40, "type": "Permanent", "downforce": "Medium-High", "top_speed_kmh": 330},
    "vegas": {"name": "Las Vegas Strip Circuit", "country": "USA", "locality": "Las Vegas", "laps": 50, "length_km": 6.201, "base_lap_s": 94.6, "corners": 17, "drs_zones": 2, "overtaking": 0.80, "tire_wear": 0.44, "safety_car_prob": 0.48, "rain_prob": 0.06, "type": "Street", "downforce": "Low", "top_speed_kmh": 350},
    "losail": {"name": "Lusail International Circuit", "country": "Qatar", "locality": "Lusail", "laps": 57, "length_km": 5.419, "base_lap_s": 83.2, "corners": 16, "drs_zones": 1, "overtaking": 0.50, "tire_wear": 0.90, "safety_car_prob": 0.30, "rain_prob": 0.04, "type": "Permanent", "downforce": "High", "top_speed_kmh": 328},
    "yas_marina": {"name": "Yas Marina Circuit", "country": "UAE", "locality": "Abu Dhabi", "laps": 58, "length_km": 5.281, "base_lap_s": 86.2, "corners": 16, "drs_zones": 2, "overtaking": 0.62, "tire_wear": 0.62, "safety_car_prob": 0.30, "rain_prob": 0.04, "type": "Permanent", "downforce": "Medium", "top_speed_kmh": 334},
    "bahrain": {"name": "Bahrain International Circuit", "country": "Bahrain", "locality": "Sakhir", "laps": 57, "length_km": 5.412, "base_lap_s": 92.6, "corners": 15, "drs_zones": 3, "overtaking": 0.76, "tire_wear": 0.84, "safety_car_prob": 0.30, "rain_prob": 0.05, "type": "Permanent", "downforce": "Medium", "top_speed_kmh": 332},
    "jeddah": {"name": "Jeddah Corniche Circuit", "country": "Saudi Arabia", "locality": "Jeddah", "laps": 50, "length_km": 6.174, "base_lap_s": 90.4, "corners": 27, "drs_zones": 3, "overtaking": 0.66, "tire_wear": 0.50, "safety_car_prob": 0.65, "rain_prob": 0.04, "type": "Street", "downforce": "Low-Medium", "top_speed_kmh": 344},
    "imola": {"name": "Autodromo Enzo e Dino Ferrari", "country": "Italy", "locality": "Imola", "laps": 63, "length_km": 4.909, "base_lap_s": 78.6, "corners": 19, "drs_zones": 1, "overtaking": 0.36, "tire_wear": 0.62, "safety_car_prob": 0.44, "rain_prob": 0.28, "type": "Permanent", "downforce": "Medium-High", "top_speed_kmh": 324},
}

DEFAULT_CIRCUIT_PROFILE = {
    "name": "Grand Prix Circuit", "country": "International", "locality": "Circuit",
    "laps": 57, "length_km": 5.300, "base_lap_s": 88.0, "corners": 16, "drs_zones": 2,
    "overtaking": 0.60, "tire_wear": 0.65, "safety_car_prob": 0.38, "rain_prob": 0.18,
    "type": "Permanent", "downforce": "Medium", "top_speed_kmh": 330,
}

FALLBACK_SVG_PATH = "M 46 122 L 146 130 L 238 118 L 276 92 L 266 58 L 218 46 L 168 62 L 112 58 L 62 76 L 44 102 Z"

_CIRCUIT_PATHS_CACHE: dict | None = None
_PIT_STATS_CACHE: dict | None = None


def _load_circuit_paths() -> dict:
    global _CIRCUIT_PATHS_CACHE
    if _CIRCUIT_PATHS_CACHE is None:
        if CIRCUIT_PATHS_JSON.exists():
            _CIRCUIT_PATHS_CACHE = json.loads(CIRCUIT_PATHS_JSON.read_text(encoding="utf-8"))
        else:
            _CIRCUIT_PATHS_CACHE = {}
    return _CIRCUIT_PATHS_CACHE


def _load_pit_stats() -> dict:
    global _PIT_STATS_CACHE
    if _PIT_STATS_CACHE is None:
        if PIT_STATS_JSON.exists():
            _PIT_STATS_CACHE = json.loads(PIT_STATS_JSON.read_text(encoding="utf-8"))
        else:
            _PIT_STATS_CACHE = {}
    return _PIT_STATS_CACHE


def reload_asset_caches() -> None:
    global _CIRCUIT_PATHS_CACHE, _PIT_STATS_CACHE
    _CIRCUIT_PATHS_CACHE = None
    _PIT_STATS_CACHE = None


def get_circuit_profile(circuit_id: str) -> dict:
    base = CIRCUIT_PROFILES.get(circuit_id, {**DEFAULT_CIRCUIT_PROFILE, "name": circuit_id.replace("_", " ").title()})
    paths = _load_circuit_paths().get(circuit_id, {})
    pit = _load_pit_stats().get(circuit_id, {})
    return {
        **base,
        "circuit_id": circuit_id,
        "svg_path": paths.get("svg_path", FALLBACK_SVG_PATH),
        "sector_paths": paths.get("sector_paths", []),
        "mini_sectors": paths.get("mini_sectors", []),
        "start_point": paths.get("start_point"),
        "viewbox": paths.get("viewbox", "0 0 340 200"),
        "is_real_geometry": bool(paths.get("svg_path")),
        "first_gp": paths.get("first_gp"),
        "pit_stats": pit or None,
    }


def get_constructor_display(constructor_id: str, fallback: str = "") -> str:
    if constructor_id in CONSTRUCTOR_DISPLAY_MAP:
        return CONSTRUCTOR_DISPLAY_MAP[constructor_id]
    return fallback or constructor_id.replace("_", " ").title()


def get_team_color(constructor_id: str) -> str:
    return TEAM_COLORS.get(constructor_id, "#9CA3B2")


def get_team_lineage(constructor_id: str) -> str:
    return CONSTRUCTOR_LINEAGE_MAP.get(constructor_id, constructor_id)
