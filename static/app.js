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
