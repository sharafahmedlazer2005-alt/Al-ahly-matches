"""
Al Ahly Fixtures Board
======================
A small full-stack project: Flask + SQLite + plain HTML/CSS/JS.

Start it:
    pip install -r requirements.txt
    python app.py

Then open http://127.0.0.1:5000 in your browser.

All REST endpoints live under /api/ and answer with JSON.
"""

import os
import sqlite3

from flask import Flask, g, jsonify, render_template, request

from seed_data import SAMPLE_FIXTURES

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_PATH = os.path.join(BASE_DIR, "fixtures.db")

app = Flask(__name__)

ALLOWED_VENUES = ("home", "away", "neutral")
ALLOWED_STATUSES = ("upcoming", "played")


# ---------------------------------------------------------------------------
# Database helpers
# ---------------------------------------------------------------------------

def get_db():
    """Return the SQLite connection for the current request."""
    if "db" not in g:
        g.db = sqlite3.connect(DATABASE_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(error=None):
    """Close the connection when the request is finished."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def create_tables():
    """Create the table if needed and fill it with sample rows once."""
    db = sqlite3.connect(DATABASE_PATH)
    db.execute(
        """
        CREATE TABLE IF NOT EXISTS fixtures (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            opponent      TEXT NOT NULL,
            competition   TEXT NOT NULL,
            kickoff       TEXT NOT NULL,
            venue         TEXT NOT NULL,
            status        TEXT NOT NULL DEFAULT 'upcoming',
            goals_for     INTEGER,
            goals_against INTEGER
        )
        """
    )

    count = db.execute("SELECT COUNT(*) FROM fixtures").fetchone()[0]
    if count == 0:
        rows = [
            (
                item["opponent"],
                item["competition"],
                item["kickoff"],
                item["venue"],
                item["status"],
                item.get("goals_for"),
                item.get("goals_against"),
            )
            for item in SAMPLE_FIXTURES
        ]
        db.executemany(
            """
            INSERT INTO fixtures
                (opponent, competition, kickoff, venue, status,
                 goals_for, goals_against)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            rows,
        )
    db.commit()
    db.close()


def row_to_dict(row):
    """Turn one database row into a plain dictionary for JSON."""
    return {
        "id": row["id"],
        "opponent": row["opponent"],
        "competition": row["competition"],
        "kickoff": row["kickoff"],
        "venue": row["venue"],
        "status": row["status"],
        "goals_for": row["goals_for"],
        "goals_against": row["goals_against"],
    }


def parse_fixture(data, partial=False):
    """Check a JSON body and return (clean_values, list_of_errors)."""
    errors = []
    values = {}

    for field in ("opponent", "competition", "kickoff", "venue"):
        if field not in data:
            if not partial:
                errors.append(field + " is required")
            continue
        value = str(data[field]).strip()
        if not value:
            errors.append(field + " cannot be empty")
        else:
            values[field] = value

    if "venue" in values and values["venue"] not in ALLOWED_VENUES:
        errors.append("venue must be one of: home, away, neutral")

    if "status" in data:
        status = str(data["status"]).strip().lower()
        if status not in ALLOWED_STATUSES:
            errors.append("status must be one of: upcoming, played")
        else:
            values["status"] = status

    for field in ("goals_for", "goals_against"):
        if field in data and data[field] is not None:
            try:
                values[field] = int(data[field])
            except (TypeError, ValueError):
                errors.append(field + " must be a whole number")

    return values, errors


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    """Serve the single page of the web app."""
    return render_template("index.html")


@app.route("/api/fixtures", methods=["GET"])
def list_fixtures():
    """Return every fixture, soonest first. Filter with ?status=."""
    sql = "SELECT * FROM fixtures WHERE 1 = 1"
    params = []

    status = request.args.get("status", "")
    if status in ALLOWED_STATUSES:
        sql += " AND status = ?"
        params.append(status)

    competition = request.args.get("competition", "").strip()
    if competition:
        sql += " AND competition = ?"
        params.append(competition)

    sql += " ORDER BY kickoff ASC"
    rows = get_db().execute(sql, params).fetchall()
    return jsonify([row_to_dict(row) for row in rows])


@app.route("/api/fixtures/<int:fixture_id>", methods=["GET"])
def get_fixture(fixture_id):
    """Return one fixture by its id."""
    row = get_db().execute(
        "SELECT * FROM fixtures WHERE id = ?", (fixture_id,)
    ).fetchone()
    if row is None:
        return jsonify({"error": "fixture not found"}), 404
    return jsonify(row_to_dict(row))


@app.route("/api/fixtures", methods=["POST"])
def create_fixture():
    """Add a fixture from a JSON body."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "send a JSON object"}), 400

    values, errors = parse_fixture(data)
    if errors:
        return jsonify({"errors": errors}), 400

    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO fixtures
            (opponent, competition, kickoff, venue, status,
             goals_for, goals_against)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            values["opponent"],
            values["competition"],
            values["kickoff"],
            values["venue"],
            values.get("status", "upcoming"),
            values.get("goals_for"),
            values.get("goals_against"),
        ),
    )
    db.commit()

    row = db.execute(
        "SELECT * FROM fixtures WHERE id = ?", (cursor.lastrowid,)
    ).fetchone()
    return jsonify(row_to_dict(row)), 201


@app.route("/api/fixtures/<int:fixture_id>", methods=["PATCH"])
def update_fixture(fixture_id):
    """Change some fields of one fixture, for example record a score."""
    db = get_db()
    row = db.execute(
        "SELECT * FROM fixtures WHERE id = ?", (fixture_id,)
    ).fetchone()
    if row is None:
        return jsonify({"error": "fixture not found"}), 404

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "send a JSON object"}), 400

    values, errors = parse_fixture(data, partial=True)
    if errors:
        return jsonify({"errors": errors}), 400
    if not values:
        return jsonify({"error": "nothing to update"}), 400

    # Sending both goals also marks the match as played.
    if "goals_for" in values and "goals_against" in values:
        values.setdefault("status", "played")

    assignments = ", ".join(field + " = ?" for field in values)
    params = list(values.values()) + [fixture_id]
    db.execute(
        "UPDATE fixtures SET " + assignments + " WHERE id = ?", params
    )
    db.commit()

    row = db.execute(
        "SELECT * FROM fixtures WHERE id = ?", (fixture_id,)
    ).fetchone()
    return jsonify(row_to_dict(row))


@app.route("/api/fixtures/<int:fixture_id>", methods=["DELETE"])
def delete_fixture(fixture_id):
    """Delete one fixture."""
    db = get_db()
    cursor = db.execute("DELETE FROM fixtures WHERE id = ?", (fixture_id,))
    db.commit()
    if cursor.rowcount == 0:
        return jsonify({"error": "fixture not found"}), 404
    return "", 204


@app.route("/api/stats", methods=["GET"])
def stats():
    """Count wins, draws and losses for the fixtures already played."""
    rows = get_db().execute(
        "SELECT * FROM fixtures WHERE status = 'played'"
    ).fetchall()

    wins = draws = losses = 0
    goals_for = goals_against = 0

    for row in rows:
        scored = row["goals_for"] or 0
        conceded = row["goals_against"] or 0
        goals_for += scored
        goals_against += conceded
        if scored > conceded:
            wins += 1
        elif scored == conceded:
            draws += 1
        else:
            losses += 1

    upcoming = get_db().execute(
        "SELECT COUNT(*) FROM fixtures WHERE status = 'upcoming'"
    ).fetchone()[0]

    return jsonify({
        "played": len(rows),
        "wins": wins,
        "draws": draws,
        "losses": losses,
        "goals_for": goals_for,
        "goals_against": goals_against,
        "upcoming": upcoming,
    })


# Create the database as soon as the app is imported, so the first
# request always finds a ready table.
create_tables()

if __name__ == "__main__":
    app.run(debug=True)
