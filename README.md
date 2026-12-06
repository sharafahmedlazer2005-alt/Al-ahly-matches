# Al Ahly Fixtures Board

A small full-stack web app I built to practise a complete project:
a Python backend, a database, a REST API and a web page that uses it.

The app keeps a list of Al Ahly matches: opponent, competition, kickoff
time, home or away, and the score once the match is played. You can add
fixtures, record results, delete fixtures and see a small summary
(played, wins, draws, losses, goals).

## What it is built with

- **Flask** (Python) for the web server and the REST API
- **SQLite** for storage: one small file, no server to install
- **HTML, CSS and plain JavaScript** for the page (no framework)
- **fetch()** in the browser to call the API and redraw the page

## How to run it

You need Python 3.9 or newer.

```bash
# 1. Go into the project folder
cd ahly-matches

# 2. Install the one dependency
pip install -r requirements.txt

# 3. Start the app
python app.py
```

Then open **http://127.0.0.1:5000** in your browser.

The first start creates `fixtures.db` and fills it with sample fixtures.
That file is ignored by git, so every fresh clone starts with the same
sample data.

Note: the sample fixtures are demo data, not official club fixtures.
Edit `seed_data.py` to change them, or add fixtures from the page.

## REST API

Every endpoint returns JSON.

### Endpoints

- `GET /api/fixtures` - every fixture, soonest first.
  Optional filters: `?status=upcoming`, `?status=played`,
  `?competition=Egypt Cup`.
- `GET /api/fixtures/<id>` - one fixture.
- `POST /api/fixtures` - add a fixture from a JSON body.
- `PATCH /api/fixtures/<id>` - update some fields, for example a score.
- `DELETE /api/fixtures/<id>` - delete a fixture.
- `GET /api/stats` - wins, draws, losses, goals and upcoming count.

### Example: add a fixture

```bash
curl -X POST http://127.0.0.1:5000/api/fixtures \
  -H "Content-Type: application/json" \
  -d '{"opponent":"Zamalek","competition":"Egyptian Premier League",
       "kickoff":"2027-02-14T19:00:00","venue":"home"}'
```

### Example: record a result

```bash
curl -X PATCH http://127.0.0.1:5000/api/fixtures/8 \
  -H "Content-Type: application/json" \
  -d '{"goals_for":2,"goals_against":1}'
```

Sending both goals also marks the fixture as played.

### Errors

Bad input comes back as a 400 with a list of problems, for example:

```json
{"errors": ["venue must be one of: home, away, neutral"]}
```

## Project structure

```
ahly-fixtures/
├── app.py                  Flask app: routes, API, database code
├── seed_data.py            Sample fixtures for the first start
├── requirements.txt        Dependencies
├── .gitignore              Files git should not track
├── templates/
│   └── index.html          The page
└── static/
    ├── style.css           Styles
    └── app.js              Browser logic: fetch calls, rendering
```

There is also one optional file, `optional_live_source.py`. You do not
need it to run the project. It shows how the same app could pull real
fixtures from a public football API instead of using sample data.

## What this project demonstrates

- A Python web server with routes and JSON responses
- A REST API with all four operations: create, read, update, delete
- Input validation and clear error responses
- A SQLite database with a table, a query with a filter, and a simple
  aggregate query for the summary numbers
- A front end written in plain JavaScript that calls the API with
  `fetch()` and updates the page without reloading
- A readable project layout and a README that explains how to run it
