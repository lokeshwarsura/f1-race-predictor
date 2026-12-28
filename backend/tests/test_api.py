import pytest
from fastapi.testclient import TestClient

from pitwall.app import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def post(client, url, **body):
    return client.post(url, json=body)


def test_menus(client):
    body = client.get("/api/bootstrap").json()
    assert body["season"] == 2026
    assert len(body["races"]) == 23
    assert client.get("/api/health").json()["status"] == "ok"


def test_race_forecast_is_coherent(client):
    body = post(client, "/api/forecast", round=23).json()
    assert sum(d["win"] for d in body["drivers"]) == pytest.approx(1, abs=0.01)
    assert all(d["win"] <= d["podium"] <= d["points"] for d in body["drivers"])
    assert {d["actual_finish"] for d in body["drivers"]} == set(range(1, len(body["drivers"]) + 1))


def test_moving_to_pole_helps(client):
    base = post(client, "/api/forecast", round=23).json()
    grid = base["official_grid"]
    driver = grid[7]
    moved = post(client, "/api/forecast", round=23, grid=[driver] + [d for d in grid if d != driver]).json()

    def win(body):
        return next(d["win"] for d in body["drivers"] if d["driver_id"] == driver)

    assert win(moved) > win(base)
    assert moved["grid_changed"] and all(d["actual_finish"] is None for d in moved["drivers"])


def test_what_if_circuit_and_conditions(client):
    dry = post(client, "/api/forecast", circuit_id="monaco").json()
    wet = post(client, "/api/forecast", circuit_id="monaco", conditions="wet").json()
    assert wet["drivers"][0]["win"] < dry["drivers"][0]["win"]


@pytest.mark.parametrize(
    "body, status",
    [({}, 422), ({"round": 99}, 404), ({"circuit_id": "nowhere"}, 404), ({"round": 1, "grid": ["antonelli"]}, 422), ({"round": 1, "conditions": "snow"}, 422)],
)
def test_bad_forecast_requests(client, body, status):
    assert post(client, "/api/forecast", **body).status_code == status


def test_season_tables(client):
    body = client.get("/api/seasons/2026").json()
    assert body["drivers"][0]["code"] == "ANT"
    assert len(body["drivers"][0]["race_points"]) == len(body["races"]) == 23
    assert client.get("/api/seasons/2026/races/1").json()["results"][0]["position"] == 1
    assert client.get("/api/seasons/2026/races/99").status_code == 404
    assert client.get("/api/seasons/1999").status_code == 422


def test_strategy(client):
    plans = client.get("/api/strategy/yas_marina").json()["plans"]
    assert plans[0]["delta_s"] == 0
    assert all(sum(s["laps"] for s in p["stints"]) == 58 for p in plans)

    good = post(client, "/api/strategy/race", round=23, driver_id="antonelli", stints=plans[0]["stints"], safety_car="none").json()
    bad_plan = [{"compound": "SOFT", "laps": 45}, {"compound": "HARD", "laps": 13}]
    bad = post(client, "/api/strategy/race", round=23, driver_id="antonelli", stints=bad_plan, safety_car="none").json()
    assert good["focus"]["average_finish"] < bad["focus"]["average_finish"]
    assert len(good["frames"]) == 58
    assert sum(good["focus"]["distribution"]) == pytest.approx(1, abs=0.01)

    one_compound = [{"compound": "SOFT", "laps": 29}] * 2
    assert post(client, "/api/strategy/race", round=23, driver_id="antonelli", stints=one_compound).status_code == 422
    assert client.get("/api/strategy/nowhere").status_code == 404


def test_telemetry_is_real_or_absent(client):
    body = client.get("/api/telemetry/monza", params={"a": "antonelli", "b": "norris"}).json()
    first, second = body["drivers"]
    assert len(body["gap_s"]) == len(first["speed"]) == len(second["speed"])
    assert body["gap_s"][-1] == pytest.approx(second["lap_time_s"] - first["lap_time_s"], abs=0.005)
    assert client.get("/api/telemetry/..%2F..", params={"a": "x", "b": "y"}).status_code == 404
    assert client.get("/api/telemetry/monza", params={"a": "antonelli", "b": "antonelli"}).status_code == 404


def test_model_report(client):
    body = client.get("/api/model").json()
    assert body["test"]["races"] == len(body["races"]) == 23
    assert sum(body["weights"].values()) == pytest.approx(1, abs=0.01)
