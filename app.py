from __future__ import annotations

import json
import os
import secrets
import sqlite3
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, abort, jsonify, redirect, render_template, request, url_for
from flask_socketio import SocketIO, emit

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY", "dev-only-change-this")
socketio = SocketIO(app, async_mode="threading")
app.config["GOOGLE_MAPS_API_KEY"] = os.getenv("GOOGLE_MAPS_API_KEY", "")
DB_PATH = BASE_DIR / "geolearn.sqlite3"
LOCATIONS_PATH = BASE_DIR / "data" / "locations.json"

with LOCATIONS_PATH.open("r", encoding="utf-8") as file:
    LOCATIONS = json.load(file)

REGIONS = {
    "world": "Celý svět",
    "europe": "Evropa",
    "asia": "Asie",
    "africa": "Afrika",
    "north_america": "Severní Amerika",
    "south_america": "Jižní Amerika",
    "oceania": "Austrálie a Oceánie",
}


def get_db() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with get_db() as db:
        db.execute(
            """CREATE TABLE IF NOT EXISTS games (
                code TEXT PRIMARY KEY,
                region TEXT NOT NULL,
                rounds INTEGER NOT NULL,
                locations_json TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )"""
        )


def make_code(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))

# Multiplayer connection test
@socketio.on("client_ping")
def handle_client_ping(data):
    emit("server_pong", {
        "message": "Socket.IO connection works!",
        "received": data
    })


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/solo")
def solo_game():
    rounds = min(5, len(LOCATIONS))
    chosen = secrets.SystemRandom().sample(LOCATIONS, rounds)
    return render_template(
        "game.html",
        code="SAMOSTATNĚ",
        player="Hráč",
        locations=chosen,
        maps_api_key=app.config["GOOGLE_MAPS_API_KEY"],
        solo=True,
    )


@app.get("/teacher")
def teacher():
    return render_template("teacher.html", regions=REGIONS)


@app.post("/api/games")
def create_game():
    payload = request.get_json(silent=True) or {}
    region = payload.get("region", "world")
    try:
        rounds = int(payload.get("rounds", 5))
    except (TypeError, ValueError):
        return jsonify(error="Neplatný počet kol."), 400

    if region not in REGIONS:
        return jsonify(error="Neznámá oblast."), 400

    pool = LOCATIONS if region == "world" else [p for p in LOCATIONS if p["region_key"] == region]
    if not pool:
        return jsonify(error="Pro tuto oblast zatím nejsou připravené lokality."), 400

    rounds = max(1, min(rounds, len(pool)))
    chosen = secrets.SystemRandom().sample(pool, rounds)

    code = make_code()
    with get_db() as db:
        while db.execute("SELECT 1 FROM games WHERE code = ?", (code,)).fetchone():
            code = make_code()
        db.execute(
            "INSERT INTO games (code, region, rounds, locations_json) VALUES (?, ?, ?, ?)",
            (code, region, rounds, json.dumps(chosen, ensure_ascii=False)),
        )

    return jsonify(code=code, region=REGIONS[region], rounds=rounds)


@app.post("/join")
def join_game():
    code = (request.form.get("code") or "").strip().upper()
    player = (request.form.get("player") or "").strip()[:24]
    if not code or not player:
        return render_template("index.html", join_error="Vyplň kód hry i své jméno.")

    with get_db() as db:
        exists = db.execute("SELECT 1 FROM games WHERE code = ?", (code,)).fetchone()

    if not exists:
        return render_template("index.html", join_error="Takový kód hry neexistuje. Zkontroluj ho a zkus to znovu.")

    return redirect(url_for("game", code=code, player=player))


@app.get("/game/<code>/<player>")
def game(code: str, player: str):
    with get_db() as db:
        row = db.execute("SELECT * FROM games WHERE code = ?", (code.upper(),)).fetchone()

    if not row:
        abort(404)

    locations = json.loads(row["locations_json"])
    return render_template(
        "game.html",
        code=row["code"],
        player=player,
        locations=locations,
        maps_api_key=app.config["GOOGLE_MAPS_API_KEY"],
        solo=False,
    )


@app.errorhandler(404)
def not_found(_error):
    return render_template("404.html"), 404


if __name__ == "__main__":
    init_db()
    socketio.run(app, host="127.0.0.1", port=5000, debug=True)
