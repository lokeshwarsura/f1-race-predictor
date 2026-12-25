from __future__ import annotations

import json
import logging
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from config import DATA_DIR, METADATA_JSON, PIT_STATS_JSON, QUALIFYING_CSV, RESULTS_CSV

logger = logging.getLogger("pitwall.db")

DB_PATH = DATA_DIR / "pitwall.sqlite"
OPENF1_RACE_SNAPSHOT = DATA_DIR / "openf1_2026_race_snapshot.json"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_and_sync_db(force: bool = False) -> Path:
    """Create SQLite schema and sync real CSV/JSON datasets with source & timestamp metadata."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS dataset_sources (
                dataset_key TEXT PRIMARY KEY,
                source_name TEXT NOT NULL,
                row_count INTEGER NOT NULL,
                updated_at TEXT NOT NULL,
                notes TEXT
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS race_results (
                season INTEGER NOT NULL,
                round INTEGER NOT NULL,
                race_name TEXT,
                date TEXT,
                circuit_id TEXT,
                circuit_name TEXT,
                locality TEXT,
                country TEXT,
                driver_id TEXT NOT NULL,
                driver_code TEXT,
                driver_number TEXT,
                driver_name TEXT,
                nationality TEXT,
                constructor_id TEXT,
                team_lineage TEXT,
                team_name TEXT,
                grid INTEGER,
                position INTEGER,
                position_text TEXT,
                points REAL,
                laps INTEGER,
                status TEXT,
                is_finished INTEGER,
                is_dnf INTEGER,
                is_winner INTEGER,
                is_podium INTEGER,
                is_points INTEGER,
                fastest_lap_rank INTEGER,
                fastest_lap_time TEXT,
                PRIMARY KEY (season, round, driver_id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS qualifying_results (
                season INTEGER NOT NULL,
                round INTEGER NOT NULL,
                driver_id TEXT NOT NULL,
                constructor_id TEXT,
                quali_position INTEGER,
                q1_s REAL,
                q2_s REAL,
                q3_s REAL,
                best_quali_s REAL,
                quali_gap_to_pole_s REAL,
                made_q2 INTEGER,
                made_q3 INTEGER,
                PRIMARY KEY (season, round, driver_id)
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS circuit_pit_stats (
                circuit_id TEXT PRIMARY KEY,
                season INTEGER,
                round INTEGER,
                total_stops INTEGER,
                avg_stops_per_driver REAL,
                median_pit_lap_1 INTEGER,
                pit_window_start INTEGER,
                pit_window_end INTEGER,
                median_pit_loss_s REAL
            )
            """
        )
        cur.execute("CREATE INDEX IF NOT EXISTS idx_results_season_drv ON race_results(season, driver_id)")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_results_season_cons ON race_results(season, constructor_id)")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_results_circuit ON race_results(circuit_id)")

        existing_cnt = cur.execute("SELECT COUNT(*) FROM race_results").fetchone()[0]
        now_iso = datetime.now(timezone.utc).isoformat()

        if (force or existing_cnt == 0) and RESULTS_CSV.exists():
            df_r = pd.read_csv(RESULTS_CSV)
            df_r.to_sql("race_results", conn, if_exists="replace", index=False)
            meta_updated = now_iso
            if METADATA_JSON.exists():
                meta_updated = json.loads(METADATA_JSON.read_text(encoding="utf-8")).get("updated_at", now_iso)
            cur.execute(
                "INSERT OR REPLACE INTO dataset_sources VALUES (?, ?, ?, ?, ?)",
                ("race_results", "Jolpica-Ergast F1 API", int(len(df_r)), meta_updated, "2022–2026 official race results"),
            )
            logger.info("Synced %d rows into SQLite race_results", len(df_r))

        q_cnt = cur.execute("SELECT COUNT(*) FROM qualifying_results").fetchone()[0]
        if (force or q_cnt == 0) and QUALIFYING_CSV.exists():
            df_q = pd.read_csv(QUALIFYING_CSV)
            df_q.to_sql("qualifying_results", conn, if_exists="replace", index=False)
            cur.execute(
                "INSERT OR REPLACE INTO dataset_sources VALUES (?, ?, ?, ?, ?)",
                ("qualifying_results", "Jolpica-Ergast F1 API", int(len(df_q)), now_iso, "2022–2026 Q1/Q2/Q3 times & gap to pole"),
            )
            logger.info("Synced %d rows into SQLite qualifying_results", len(df_q))

        p_cnt = cur.execute("SELECT COUNT(*) FROM circuit_pit_stats").fetchone()[0]
        if (force or p_cnt == 0) and PIT_STATS_JSON.exists():
            pit_map = json.loads(PIT_STATS_JSON.read_text(encoding="utf-8"))
            rows = [
                (
                    cid,
                    v.get("season"),
                    v.get("round"),
                    v.get("total_stops"),
                    v.get("avg_stops_per_driver"),
                    v.get("median_pit_lap_1"),
                    v.get("pit_window_start"),
                    v.get("pit_window_end"),
                    v.get("median_pit_loss_s"),
                )
                for cid, v in pit_map.items()
            ]
            cur.executemany("INSERT OR REPLACE INTO circuit_pit_stats VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", rows)
            cur.execute(
                "INSERT OR REPLACE INTO dataset_sources VALUES (?, ?, ?, ?, ?)",
                ("circuit_pit_stats", "Jolpica-Ergast 2026 PitStops API", len(rows), now_iso, "Empirical pit windows & lane loss"),
            )

        if OPENF1_RACE_SNAPSHOT.exists():
            snap = json.loads(OPENF1_RACE_SNAPSHOT.read_text(encoding="utf-8"))
            cur.execute(
                "INSERT OR REPLACE INTO dataset_sources VALUES (?, ?, ?, ?, ?)",
                (
                    "openf1_2026_race",
                    snap.get("source", "OpenF1 API"),
                    len(snap.get("stints", [])) + len(snap.get("pit_stops", [])) + len(snap.get("weather", [])),
                    snap.get("fetched_at", now_iso),
                    f"Historical session snapshot: 2026 {snap.get('session', {}).get('circuit_short_name', 'Race')}",
                ),
            )
        conn.commit()
    return DB_PATH


def get_dataset_sources() -> list[dict[str, Any]]:
    init_and_sync_db()
    with get_connection() as conn:
        rows = conn.execute("SELECT dataset_key, source_name, row_count, updated_at, notes FROM dataset_sources ORDER BY dataset_key").fetchall()
        return [dict(r) for r in rows]
