"""Command line: python -m pitwall {serve,train,refresh}"""
import argparse


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m pitwall")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="run the API")
    serve.add_argument("--port", type=int, default=8000)
    serve.add_argument("--reload", action="store_true")
    commands.add_parser("train", help="retrain the model and rewrite models/ranking_model.json")
    commands.add_parser("refresh", help="download the latest results, qualifying and pit stops")
    args = parser.parse_args()

    if args.command == "serve":
        import uvicorn

        uvicorn.run("pitwall.app:app", host="127.0.0.1", port=args.port, reload=args.reload)
    elif args.command == "train":
        from .model.train import train

        for row in train()["comparison"]:
            print(f"{row['name']:24s} log loss {row['log_loss']:.3f}  winner {row['winner_hits']}/{row['races']}  top 3 {row['top3_hits']}/{row['races']}")
    else:
        from .ingest import assets, jolpica

        jolpica.refresh_all_data()
        assets.refresh()


if __name__ == "__main__":
    main()
