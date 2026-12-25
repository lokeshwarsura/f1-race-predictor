from __future__ import annotations

import argparse

import uvicorn

from data_pipeline import refresh_all_data
from model import train_and_save_bundle


def main() -> None:
    parser = argparse.ArgumentParser(description="Pitwall AI — F1 Race Predictor CLI")
    parser.add_argument("--refresh-data", action="store_true", help="Fetch fresh 2022–2026 data from Jolpica API")
    parser.add_argument("--train", action="store_true", help="Train and benchmark leak-free ML models")
    parser.add_argument("--serve", action="store_true", help="Start FastAPI server with uvicorn")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    if not (args.refresh_data or args.train or args.serve):
        parser.print_help()
        return

    if args.refresh_data:
        refresh_all_data()
    if args.train:
        train_and_save_bundle()
    if args.serve:
        uvicorn.run("api:app", host=args.host, port=args.port, reload=True)


if __name__ == "__main__":
    main()
