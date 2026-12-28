# Pitwall

Formula 1 race forecasts, tyre strategy, qualifying telemetry and season tables, built on 2022–2026 results. FastAPI backend, React frontend.

| Page | What it does |
|---|---|
| **Forecast** | Win, podium, top-10 and finishing position for any 2026 race as it looked before the start. Move drivers on the grid, or forecast today's form at any circuit. |
| **Strategy** | Quickest one- and two-stop plans, then your plan simulated 300 times with a lap-by-lap replay. |
| **Telemetry** | Two drivers' fastest qualifying laps: speed, gap, throttle, gear, brake and who was quicker where. Recorded OpenF1 data only. |
| **Season** | Drivers, teams and race results for 2022–2026. |
| **Model** | How accurate the forecasts have been, against the previous model and a grid-only baseline. |

## Run it

Backend (Python 3.12 or newer):

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS / Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m pitwall serve --reload
```

Frontend (Node 22), in a second terminal:

```bash
cd f1-react-dashboard
npm install
npm run dev
```

Open http://127.0.0.1:5173. API docs are at http://127.0.0.1:8000/docs.

Or with Docker: `docker compose up --build`, then open http://localhost:8080.

## The model

Each driver gets one strength score from grid slot, qualifying gap to pole, recent driver and team form, results against teammates and circuit record. A Plackett-Luce ranking model turns those scores into finishing orders, so every probability on screen comes from the same simulation and they cannot contradict each other.

All scores are walk-forward: each race is predicted by a model fitted only on earlier races. Settings were tuned on 2024–25.

| 2024–2026, 71 races | Log loss (lower is better) | Winner picked | Winner in top 3 |
|---|---|---|---|
| This model | 1.280 | 42 | 64 |
| Previous model (v2.2) | 1.264 | 38 | 67 |
| Grid position only | 1.402 | 42 | 63 |

On 2026 alone, the one season not used for tuning, the previous model was better (log loss 0.975 against 1.186, winner picked 17 times against 15). This model is preferred for consistency and simplicity, not because it is more accurate.

Tyre wear, overtaking difficulty and the wet-weather adjustment are hand-set estimates and are labelled as such in the app.

## Code layout

```
backend/
  pitwall/
    app.py          routes
    forecast.py     race forecasts
    strategy.py     tyre plans and race simulation
    telemetry.py    OpenF1 qualifying laps
    season.py       championship tables
    store.py        loads the data files
    catalog.py      teams and circuits
    model/          features, ranking model, training
    ingest/         downloads results, qualifying, pit stops
  data/             committed CSV and JSON
  tests/
f1-react-dashboard/src/
  pages/            one file per page
  components/       charts, track map, shared pieces
models/ranking_model.json   the trained model, readable JSON
```

## Common tasks

Run from `backend/`:

```bash
python -m pitwall refresh   # download the latest results
python -m pitwall train     # retrain and rescore
python -m pytest            # tests, including a data-leakage check
python -m ruff check .
```

Frontend checks: `npm run lint && npm run build`.

## Data

Results, qualifying and standings from [Jolpica-Ergast](https://api.jolpi.ca), telemetry from [OpenF1](https://openf1.org), circuit outlines from [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits). This is an unofficial project, not affiliated with Formula 1.
