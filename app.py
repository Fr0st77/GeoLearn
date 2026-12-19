from __future__ import annotations

import json
import os
import secrets
import sqlite3
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, abort, jsonify, redirect, render_template, request, url_for
from flask_socketio import SocketIO, emit, join_room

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
        db.execute("""
            CREATE TABLE IF NOT EXISTS games (
                code TEXT PRIMARY KEY,
                region TEXT NOT NULL,
                rounds INTEGER NOT NULL,
                locations_json TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Add game type to existing databases
        columns = {
            row["name"]
            for row in db.execute(
                "PRAGMA table_info(games)"
            ).fetchall()
        }

        if "game_type" not in columns:
            db.execute("""
                ALTER TABLE games
                ADD COLUMN game_type TEXT NOT NULL DEFAULT 'standard'
            """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS game_players (
                player_id TEXT PRIMARY KEY,
                game_code TEXT NOT NULL,
                display_name TEXT NOT NULL,
                is_host INTEGER NOT NULL DEFAULT 0,
                role TEXT NOT NULL CHECK (
                    role IN ('player', 'spectator')
                ),
                score INTEGER NOT NULL DEFAULT 0,
                connected INTEGER NOT NULL DEFAULT 0,
                joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (game_code)
                    REFERENCES games(code)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_game_players_game_code
            ON game_players(game_code)
        """)


def make_code(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(length))

# Multiplayer connection test
@socketio.on("client_ping")
def get_room_players(code: str) -> list[dict]:
    with get_db() as db:
        rows = db.execute(
            """
            SELECT player_id, display_name, is_host, role, score, connected
            FROM game_players
            WHERE game_code = ?
            ORDER BY is_host DESC, joined_at ASC
            """,
            (code,)
        ).fetchall()

    return [dict(row) for row in rows]


@socketio.on("create_game_room")
def handle_create_game_room(data):
    payload = data if isinstance(data, dict) else {}

    player_name = str(payload.get("player_name", "")).strip()[:24]
    region = payload.get("region", "world")
    game_type = payload.get("game_type", "standard")
    host_role = payload.get("host_role", "player")

    try:
        rounds = int(payload.get("rounds", 5))
    except (TypeError, ValueError):
        emit("room_error", {"message": "Invalid number of rounds."})
        return

    if not player_name:
        emit("room_error", {"message": "Enter your name."})
        return

    if region not in REGIONS:
        emit("room_error", {"message": "Unknown region."})
        return

    if game_type not in ("standard", "classroom"):
        emit("room_error", {"message": "Unknown game type."})
        return

    if host_role not in ("player", "spectator"):
        emit("room_error", {"message": "Invalid host role."})
        return

    pool = (
        LOCATIONS
        if region == "world"
        else [location for location in LOCATIONS
              if location["region_key"] == region]
    )

    if not pool:
        emit("room_error", {"message": "No locations available."})
        return

    rounds = max(1, min(rounds, len(pool)))
    chosen = secrets.SystemRandom().sample(pool, rounds)

    code = make_code()
    player_id = request.sid

    with get_db() as db:
        while db.execute(
            "SELECT 1 FROM games WHERE code = ?", (code,)
        ).fetchone():
            code = make_code()

        db.execute(
            """
            INSERT INTO games
            (code, region, rounds, locations_json, game_type)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                code,
                region,
                rounds,
                json.dumps(chosen, ensure_ascii=False),
                game_type
            )
        )

        db.execute(
            """
            INSERT INTO game_players
            (player_id, game_code, display_name, is_host, role, score, connected)
            VALUES (?, ?, ?, 1, ?, 0, 1)
            """,
            (player_id, code, player_name, host_role)
        )

    join_room(code)

    players = get_room_players(code)

    emit("room_created", {
        "code": code,
        "game_type": game_type,
        "region": REGIONS[region],
        "rounds": rounds,
        "host_role": host_role,
        "players": players
    }, to=request.sid)

    emit("room_updated", {
        "players": players
    }, to=code)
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
