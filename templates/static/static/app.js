// All the browser logic for the fixtures board.
// It talks to the Flask app through the /api/ endpoints.

const rowsEl = document.getElementById("fixture-rows");
const statsEl = document.getElementById("stats");
const filterEl = document.getElementById("filter");
const formEl = document.getElementById("add-form");
const formMessage = document.getElementById("form-message");
const emptyMessage = document.getElementById("empty-message");

let currentFilter = "";


// --- Small helpers -------------------------------------------------------

// Fetch a URL and return the JSON. Throws an Error on a bad status.
async function api(path, options) {
  const response = await fetch(path, options);

  if (response.status === 204) {
    return null; // deleted, no body
  }

  const data = await response.json();

  if (!response.ok) {
    const problems = data.errors || [data.error || "Request failed"];
    throw new Error(problems.join(", "));
  }

  return data;
}

// "2026-12-13T19:00:00" -> "13 Dec 2026, 19:00"
function formatKickoff(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function resultText(fixture) {
  if (fixture.status !== "played") {
    return "upcoming";
  }
  return fixture.goals_for + " - " + fixture.goals_against;
}

function makeCell(text) {
  const cell = document.createElement("td");
  cell.textContent = text;
  return cell;
}


// --- Drawing the page ----------------------------------------------------

function renderStats(stats) {
  const cards = [
    ["Played", stats.played],
    ["Wins", stats.wins],
    ["Draws", stats.draws],
    ["Losses", stats.losses],
    ["Goals", stats.goals_for + " : " + stats.goals_against],
    ["Upcoming", stats.upcoming],
  ];

  statsEl.innerHTML = "";

  cards.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "stat";

    const valueEl = document.createElement("div");
    valueEl.className = "value";
    valueEl.textContent = value;

    const labelEl = document.createElement("div");
    labelEl.className = "label";
    labelEl.textContent = label;

    card.append(valueEl, labelEl);
    statsEl.appendChild(card);
  });
}

function renderFixtures(fixtures) {
  rowsEl.innerHTML = "";
  emptyMessage.hidden = fixtures.length > 0;

  fixtures.forEach((fixture) => {
    const row = document.createElement("tr");

    row.appendChild(makeCell(formatKickoff(fixture.kickoff)));
    row.appendChild(makeCell(fixture.opponent));
    row.appendChild(makeCell(fixture.competition));
    row.appendChild(makeCell(fixture.venue));
    row.appendChild(makeCell(resultText(fixture)));

    const actions = document.createElement("td");
    actions.className = "actions";

    const resultButton = document.createElement("button");
    resultButton.className = "ghost";
    resultButton.textContent = "Score";
    resultButton.addEventListener("click", () => recordResult(fixture));
    actions.appendChild(resultButton);

    const deleteButton = document.createElement("button");
    deleteButton.className = "ghost";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => removeFixture(fixture));
    actions.appendChild(deleteButton);

    row.appendChild(actions);
    rowsEl.appendChild(row);
  });
}


// --- Talking to the API --------------------------------------------------

async function loadBoard() {
  try {
    const query = currentFilter ? "?status=" + currentFilter : "";
    const fixtures = await api("/api/fixtures" + query);
    const stats = await api("/api/stats");
    renderFixtures(fixtures);
    renderStats(stats);
  } catch (error) {
    showMessage("Could not load fixtures: " + error.message, true);
  }
}

async function recordResult(fixture) {
  const answer = window.prompt(
    "Score for Ahly vs " + fixture.opponent + " (for example 2-1)",
    ""
  );
  if (answer === null) {
    return; // Cancel pressed
  }

  const match = answer.match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);
  if (!match) {
    showMessage("Write the score like 2-1.", true);
    return;
  }

  try {
    await api("/api/fixtures/" + fixture.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goals_for: Number(match[1]),
        goals_against: Number(match[2]),
      }),
    });
    showMessage("Score saved for " + fixture.opponent + ".", false);
    loadBoard();
  } catch (error) {
    showMessage("Could not save the score: " + error.message, true);
  }
}

async function removeFixture(fixture) {
  const question = "Delete the fixture with " + fixture.opponent + "?";
  const sure = window.confirm(question);
  if (!sure) {
    return;
  }

  try {
    await api("/api/fixtures/" + fixture.id, { method: "DELETE" });
    showMessage("Fixture deleted.", false);
    loadBoard();
  } catch (error) {
    showMessage("Could not delete: " + error.message, true);
  }
}

function showMessage(text, isError) {
  formMessage.textContent = text;
  formMessage.classList.toggle("error", Boolean(isError));
}


// --- Events --------------------------------------------------------------

filterEl.addEventListener("change", () => {
  currentFilter = filterEl.value;
  loadBoard();
});

formEl.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(formEl);
  const payload = {
    opponent: formData.get("opponent"),
    competition: formData.get("competition"),
    kickoff: formData.get("kickoff"),
    venue: formData.get("venue"),
  };

  try {
    await api("/api/fixtures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    formEl.reset();
    showMessage("Fixture added.", false);
    loadBoard();
  } catch (error) {
    showMessage("Could not add the fixture: " + error.message, true);
  }
});


// Start the page.
loadBoard();

==============================================================================
FILE: ahly-fixtures/optional_live_source.py
Optional extra: pull real fixtures from a free football API.
==============================================================================

"""
Optional: load real fixtures from a public football API.

You do NOT need this file to run the project. The app works from the
sample data in seed_data.py. This script is here to show how the same
app could use a live source instead.

How to use it:
1. Make a free account at https://www.football-data.org/client/register
   and copy your API token.
2. Find the team id for Al Ahly:
       curl -H "X-Auth-Token: YOUR_TOKEN" \
            "https://api.football-data.org/v4/teams?name=Ahly"
3. Run the script with the token and the id:
       FOOTBALL_DATA_TOKEN=your_token python optional_live_source.py 1234

If anything fails (no internet, wrong id, free tier limits), the script
prints a message and stops. The main app keeps working from the
database either way.
"""

import json
import os
import sqlite3
import sys
import urllib.error
import urllib.request

from app import DATABASE_PATH, create_tables

API_URL = "https://api.football-data.org/v4/teams/{team_id}/matches"


def fetch_matches(team_id, token):
    """Ask the API for the team's scheduled matches."""
    url = API_URL.format(team_id=team_id) + "?status=SCHEDULED"
    request = urllib.request.Request(url, headers={"X-Auth-Token": token})
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.load(response)


def save_matches(matches):
    """Insert the matches that are not in the database yet."""
    db = sqlite3.connect(DATABASE_PATH)
    added = 0

    for match in matches:
        home = match.get("homeTeam") or {}
        away = match.get("awayTeam") or {}
        opponent = away.get("name") or home.get("name") or "Unknown"
        kickoff = (match.get("utcDate") or "")[:19]
        competition = (match.get("competition") or {}).get("name", "Unknown")

        already = db.execute(
            "SELECT id FROM fixtures WHERE opponent = ? AND kickoff = ?",
            (opponent, kickoff),
        ).fetchone()
        if already:
            continue

        db.execute(
            """
            INSERT INTO fixtures
                (opponent, competition, kickoff, venue, status)
            VALUES (?, ?, ?, ?, 'upcoming')
            """,
            (opponent, competition, kickoff, "home"),
        )
        added += 1

    db.commit()
    db.close()
    return added


def main():
    token = os.environ.get("FOOTBALL_DATA_TOKEN")
    if not token:
        print("Set FOOTBALL_DATA_TOKEN first. See the notes at the top.")
        return 1

    if len(sys.argv) < 2:
        print("Usage: FOOTBALL_DATA_TOKEN=... python "
              "optional_live_source.py TEAM_ID")
        return 1

    create_tables()
    try:
        data = fetch_matches(sys.argv[1], token)
    except urllib.error.HTTPError as error:
        print("The API said no: HTTP", error.code)
        print("Check the team id, the token and the free tier limits.")
        return 1
    except (urllib.error.URLError, TimeoutError) as error:
        print("Could not reach the API:", error)
        print("The app still works from the sample data.")
        return 1

    added = save_matches(data.get("matches", []))
    print("Added", added, "fixtures. Start the app to see them.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
