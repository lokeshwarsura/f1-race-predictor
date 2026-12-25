# Pitwall Analytics — F1 Race Predictor & Telemetry Platform

A production-grade Formula 1 race prediction, Monte Carlo strategy simulation, official telemetry, and championship analytics platform powered by **real 2022–2026 motorsport data**.

## Data Sources & Realism
- **Race Results, Standings, Qualifying & Pit Stops (2022–2026)**: Jolpica-Ergast API (`115 Grands Prix`, `2,344 race entries`, `Q1/Q2/Q3` qualifying gaps to pole, and 2026 empirical pit-stop windows / lane time loss).
- **Official Car Telemetry & Session Weather**: OpenF1 API (`speed`, `throttle`, `brake`, `n_gear`, `rpm`, sector splits, track/air temperature, humidity, wind, pressure) with local disk caching (`backend/cache/openf1/`) and a clearly labeled calibrated fallback for uncached sessions.
- **Authentic GPS Circuit Geometry**: Real-world track outlines, sector splits, start/finish markers, and 12-segment track dominance maps projected from `bacinger/f1-circuits` GeoJSON (including Madrid `es-2026`, Sepang, Yas Marina, Monaco, Monza, Silverstone, Spa, Suzuka, Las Vegas, etc.).

## Architecture & Engineering Highlights

### ML Pipeline & Backend (`backend/`)
- **Zero data leakage (`model.py` v2.1)**: Strictly pre-race feature engineering (**32 features**): grid position, teammate grid delta, **qualifying gap to pole (s)**, **qualifying delta vs teammate (s)**, Q3 indicator, Bayesian-smoothed driver/team rates, rolling last-5 form, pre-race standings rank, momentum, circuit history, and overtaking index.
- **Rigor & Benchmarks**: Compares `Logistic Regression`, `Random Forest`, `HistGradientBoosting`, and `XGBoost` against a **Grid-Only Logistic Regression baseline**, reporting **ROC-AUC**, **Log Loss**, **Brier Score**, **Brier Skill Score**, **Top-1 / Top-3 Winner Hit Rate**, **ROC curves**, **Reliability / Calibration curve**, and **2026 Expected vs Actual Points** residual analysis.
- **Interactive Strategy Engine (`predictor.py`)**: Vectorized Monte Carlo simulation (500–5,000 runs) paired with a synchronized lap-by-lap replay using empirical circuit pit loss and pit windows. Issuing `PUSH`, `CONSERVE`, `BALANCED`, or `BOX` commands with compound choice dynamically recomputes the remaining race laps live.
- **DevOps Ready**: Multi-stage Dockerfiles (`backend/Dockerfile`, `f1-react-dashboard/Dockerfile`), `nginx.conf`, `docker-compose.yml`, `.env.example`, and GitHub Actions CI (`.github/workflows/ci.yml`).

### Frontend Dashboard (`f1-react-dashboard/`)
- **6 Code-Split Views (`React.lazy` + `Suspense`)** with hash routing (`#overview`, `#predictor`, `#simulator`, `#telemetry`, `#standings`, `#models`), `ErrorBoundary`, CSV export buttons, and responsive dark telemetry design:
  1. **Overview**: 2026 champion summary, KPI metrics, normalized win forecast, constructor breakdown, and clickable 2026 backtest chips.
  2. **Race Predictor**: Interactive grid reordering with real GPS circuit + Sector 1/2/3 map, pole win rate, DNF rate, recent circuit winners (2022–2026), explainable factor impact bars, and out-of-sample 2026 backtests.
  3. **Strategy Simulator**: Monte Carlo outcomes, finish distribution histogram, real-time pit-wall strategy overrides (`PUSH` / `CONSERVE` / `BOX`), gap-to-leader evolution trace, tire stint timeline, animated track map, and CSV export.
  4. **Telemetry & Sectors**: Official OpenF1 speed, throttle/brake, delta, gear, sector splits, real session weather strip, and 12-segment **Mini-Sector Track Dominance Map**.
  5. **Standings & H2H**: 2022–2026 Drivers' & Constructors' tables, cumulative points progression, Head-to-Head radar, and CSV export.
  6. **Model Lab**: Benchmark table vs naive baseline, ROC curves, probability calibration curve, feature importances, 2026 Expected vs Actual points table, grid conversion curve, and leakage audit.

## Quick Start

### Local Development
```bash
# Backend
cd backend
pip install -r requirements.txt
python main.py --serve

# Frontend (new terminal)
cd f1-react-dashboard
npm install
npm run dev
```
Open `http://127.0.0.1:5173` (API docs at `http://127.0.0.1:8000/docs`).

### Refreshing Data & Retraining Models
```bash
python backend/main.py --refresh-data
python backend/scripts/fetch_real_assets.py   # Real GPS paths, qualifying gaps, pit stats & OpenF1 cache
python backend/main.py --train
```

### Docker Compose
```bash
docker compose up --build
```
Serves the dashboard on `http://localhost:8080` and FastAPI backend on `http://localhost:8000`.

### Tests & Linting
```bash
python backend/tests/test_api.py
cd f1-react-dashboard && npm run lint && npm run build
```
