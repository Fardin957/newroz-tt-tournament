(function () {
  const config = window.APP_CONFIG;
  const engine = window.TournamentEngine;
  const state = {
    tab: "matches",
    dayIndex: 0,
    selectedPlayer: null,
    photoPlayer: null,
    h2hLeft: null,
    h2hRight: null,
    photoStatus: "",
    filters: { group: "All", player: "Everyone", status: "All" },
    data: null,
    tables: null,
    organiserPin: "",
    pendingEditId: null,
    editingMatchId: null,
    calendarMonth: null
  };

  const els = {
    finished: document.getElementById("finishedCount"),
    source: document.getElementById("sourceStatus"),
    photoInput: document.getElementById("photoInput"),
    views: {
      matches: document.getElementById("view-matches"),
      points: document.getElementById("view-points"),
      schedule: document.getElementById("view-schedule"),
      reschedule: document.getElementById("view-reschedule"),
      finals: document.getElementById("view-finals"),
      players: document.getElementById("view-players")
    }
  };

  function avatar(name, size) {
    const meta = engine.playerMeta(name);
    const photo = window.TournamentPhotos.getPhoto(name);
    if (photo) return `<img class="avatar ${size || ""}" src="${photo}" alt="">`;
    return `<span class="avatar ${size || ""}" style="background:${meta.color};color:${meta.text}">${meta.initials}</span>`;
  }

  function isRescheduled(match) {
    return Boolean(match.originalDate && match.originalDate !== match.date);
  }

  function originalDate(match) {
    return match.originalDate || match.date;
  }

  function matchStatus(match) {
    if (engine.matchPlayed(match)) return "Finished";
    if (isRescheduled(match)) return "Rescheduled";
    return "Upcoming";
  }

  function statusPill(status) {
    const kind = status === "Finished" ? "done" : status === "Rescheduled" ? "moved" : "soon";
    return `<span class="pill ${kind}">${status}</span>`;
  }

  function scoreText(match) {
    if (!engine.matchPlayed(match)) return { left: "–", right: "–" };
    return { left: String(match.sets1), right: String(match.sets2) };
  }

  function matchTime(match) {
    const sameDay = state.data.matches.filter((item) => item.date === match.date);
    const slot = sameDay.findIndex((item) => item.id === match.id);
    return config.matchTimes[slot] || "Time to be set";
  }

  function countdownParts() {
    const start = new Date(config.startDateTime).getTime();
    const diff = Math.max(0, start - Date.now());
    const sec = Math.floor(diff / 1000);
    return {
      done: diff === 0,
      days: String(Math.floor(sec / 86400)).padStart(2, "0"),
      hours: String(Math.floor((sec % 86400) / 3600)).padStart(2, "0"),
      mins: String(Math.floor((sec % 3600) / 60)).padStart(2, "0"),
      secs: String(sec % 60).padStart(2, "0")
    };
  }

  function renderCountdown() {
    const box = document.getElementById("countdown");
    if (!box) return;
    const parts = countdownParts();
    if (parts.done) {
      box.innerHTML = `<div class="countdown-live">The league is underway. Check today’s matches below.</div>`;
      return;
    }
    box.innerHTML = `
      <div class="countdown-label">First match starts in</div>
      <div class="countdown-grid">
        <div><strong>${parts.days}</strong><span>days</span></div>
        <div><strong>${parts.hours}</strong><span>hours</span></div>
        <div><strong>${parts.mins}</strong><span>min</span></div>
        <div class="secs"><strong>${parts.secs}</strong><span>sec</span></div>
      </div>
      <div class="countdown-meta">${engine.formatShortDate(state.data.startDate || "2027-01-03")} · ${config.timeZoneLabel}</div>
    `;
  }

  function organiserUnlocked() {
    return state.organiserPin && state.organiserPin === String(config.organiserPin || "");
  }

  function editButton(match) {
    return `<button type="button" class="edit-match" data-id="${match.id}">Edit</button>`;
  }

  function findMatch(id) {
    return [...state.data.matches, ...state.data.finals].find((match) => match.id === Number(id));
  }

  function matchCard(match) {
    const scores = scoreText(match);
    const winner = engine.winnerName(match);
    return `
      <article class="match-card">
        <div class="match-meta">
          <span><strong>${matchTime(match)}</strong> · Match ${match.id}, Group ${match.group}, Round ${match.round}</span>
          <span class="match-actions">
            ${statusPill(matchStatus(match))}
            ${editButton(match)}
          </span>
        </div>
        <div class="table-court">
          <div class="half ${winner === match.player1 ? "won" : ""}">
            ${avatar(match.player1)}
            <div class="sets">${scores.left}</div>
            <div class="pname">${match.player1}</div>
          </div>
          <div class="net"></div>
          <div class="half ${winner === match.player2 ? "won" : ""}">
            ${avatar(match.player2)}
            <div class="sets">${scores.right}</div>
            <div class="pname">${match.player2}</div>
          </div>
        </div>
        <div class="scoreline">${engine.matchPlayed(match) ? `${match.player1} ${match.sets1}–${match.sets2} ${match.player2}` : "All 3 sets will be played. Result will appear here."}</div>
      </article>
    `;
  }

  function localToday() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  }

  function todayPanel() {
    const today = localToday();
    const allMatches = [...state.data.matches, ...state.data.finals];
    const todays = allMatches.filter((match) => match.date === today);
    const nextDate = [...new Set(allMatches.map((match) => match.date))].sort().find((date) => date > today);
    const nextMatches = nextDate ? allMatches.filter((match) => match.date === nextDate) : [];
    const rows = (matches) => matches.map((match) => `
      <div class="today-row">
        <strong>${match.stage === "final" ? match.label : matchTime(match)}</strong>
        <span>${match.player1} vs ${match.player2}</span>
      </div>
    `).join("");
    if (todays.length) {
      return `
        <section class="today-panel">
          <h2>Today’s matches</h2>
          <p>${engine.formatLongDate(today)}</p>
          ${rows(todays)}
        </section>
      `;
    }
    if (!nextMatches.length) {
      return `
        <section class="today-panel">
          <h2>Today’s matches</h2>
          <p>No matches today.</p>
        </section>
      `;
    }
    return `
      <section class="today-panel">
        <h2>Today’s matches</h2>
        <p>No matches today. Next matches: ${engine.formatLongDate(nextDate)}</p>
        ${rows(nextMatches)}
      </section>
    `;
  }

  function renderMatches() {
    const dates = [...new Set(state.data.matches.map(originalDate))].sort();
    if (state.dayIndex >= dates.length) state.dayIndex = 0;
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming = dates.findIndex((date) => date >= todayIso);
    if (!renderMatches.ready) {
      state.dayIndex = upcoming === -1 ? dates.length - 1 : Math.max(0, upcoming);
      renderMatches.ready = true;
    }
    const date = dates[state.dayIndex];
    const dayMatches = state.data.matches.filter((match) => !isRescheduled(match) && match.date === date);
    els.views.matches.innerHTML = `
      ${todayPanel()}
      <div id="countdown" class="countdown"></div>
      <div class="day-nav">
        <button type="button" id="prevDay" ${state.dayIndex === 0 ? "disabled" : ""}>‹</button>
        <div>
          <h2>${engine.formatLongDate(date)}</h2>
          <p>Day ${state.dayIndex + 1} of ${dates.length}</p>
        </div>
        <button type="button" id="nextDay" ${state.dayIndex === dates.length - 1 ? "disabled" : ""}>›</button>
      </div>
      <div class="day-stage">
        <div class="match-grid">${dayMatches.map(matchCard).join("") || "<p class=\"muted\">No matches left on this day. Moved matches are on the Reschedule tab.</p>"}</div>
      </div>
    `;
    renderCountdown();
    document.getElementById("prevDay").onclick = () => {
      state.dayIndex -= 1;
      renderMatches();
    };
    document.getElementById("nextDay").onclick = () => {
      state.dayIndex += 1;
      renderMatches();
    };
  }

  function rankArrow(delta) {
    if (!delta) return "";
    if (delta > 0) return `<span class="up">▲${delta}</span>`;
    return `<span class="down">▼${Math.abs(delta)}</span>`;
  }

  function tableHtml(group, rows, deltas) {
    const finished = state.data.matches.filter((match) => match.group === group && engine.matchPlayed(match)).length;
    const total = state.data.matches.filter((match) => match.group === group).length;
    return `
      <section class="table-card">
        <h3>Group ${group}: ${finished} of ${total} matches finished</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Player</th><th>Played</th><th>Won</th><th>Lost</th><th>Diff</th><th>Points</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((row) => `
                <tr class="${row.rank <= 2 ? "qualify" : ""}">
                  <td>${row.rank} ${rankArrow(deltas[row.name])}</td>
                  <td>
                    <button class="player-link" data-player="${row.name}">
                      ${avatar(row.name, "sm")}
                      <span>
                        <strong>${row.name}</strong>
                        <small>Sets ${row.setsWon}–${row.setsLost}</small>
                      </span>
                    </button>
                  </td>
                  <td>${row.played}</td>
                  <td>${row.won}</td>
                  <td>${row.lost}</td>
                  <td>${row.setDiff}</td>
                  <td><strong>${row.points}</strong></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderPoints() {
    const dates = engine.uniqueDates(state.data.matches.filter(engine.matchPlayed));
    const lastDate = dates[dates.length - 1] || state.data.matches[0].date;
    const previous = engine.previousDayStandings(state.data, config, lastDate);
    const deltas = engine.rankingDelta(state.tables, previous);
    els.views.points.innerHTML = `
      <div class="section-head">
        <h2>Point table</h2>
        <p>The two highlighted players go to the group final. Arrows show places gained or lost since the match day before. Tap a name to see all their matches.</p>
      </div>
      <div class="points-grid">
        ${tableHtml("A", state.tables.A, deltas)}
        ${tableHtml("B", state.tables.B, deltas)}
      </div>
      <div id="playerMatches"></div>
    `;
    els.views.points.querySelectorAll(".player-link").forEach((button) => {
      button.onclick = () => showPlayerMatches(button.dataset.player);
    });
    if (state.selectedPlayer) showPlayerMatches(state.selectedPlayer);
  }

  function showPlayerMatches(name) {
    state.selectedPlayer = name;
    const box = document.getElementById("playerMatches");
    if (!box) return;
    const matches = state.data.matches.filter((match) => match.player1 === name || match.player2 === name);
    box.innerHTML = `
      <section class="table-card">
        <h3>${name} · all league matches</h3>
        <div class="schedule-list">
          ${matches.map((match) => scheduleRow(match)).join("")}
        </div>
      </section>
    `;
  }

  function scheduleRow(match) {
    const played = engine.matchPlayed(match);
    const result = played ? `${match.sets1}–${match.sets2}` : "vs";
    return `
      <div class="schedule-row">
        <span class="code">${match.group}${match.id}</span>
        <span>${match.player1}</span>
        <strong>${result}</strong>
        <span>${match.player2}</span>
        <span class="muted">${played ? "Finished" : (match.originalDate ? "Rescheduled" : matchTime(match))}</span>
      </div>
    `;
  }

  function renderSchedule() {
    const players = ["Everyone", ...state.data.playersA, ...state.data.playersB];
    const filtered = state.data.matches.filter((match) => {
      if (state.filters.group !== "All" && match.group !== state.filters.group) return false;
      if (state.filters.player !== "Everyone" && match.player1 !== state.filters.player && match.player2 !== state.filters.player) return false;
      if (state.filters.status === "Finished" && !engine.matchPlayed(match)) return false;
      if (state.filters.status === "Upcoming" && engine.matchPlayed(match)) return false;
      return true;
    });
    const dates = engine.uniqueDates(filtered);
    els.views.schedule.innerHTML = `
      <div class="section-head">
        <h2>Full schedule</h2>
        <p>${filtered.length} matches</p>
      </div>
      <div class="filters">
        <label>Group
          <select id="filterGroup">
            <option>All</option><option>A</option><option>B</option>
          </select>
        </label>
        <label>Player
          <select id="filterPlayer">${players.map((name) => `<option>${name}</option>`).join("")}</select>
        </label>
        <label>Status
          <select id="filterStatus">
            <option>All</option><option>Upcoming</option><option>Finished</option>
          </select>
        </label>
      </div>
      <div class="schedule-days">
        ${dates.map((date) => `
          <section>
            <h3>${engine.formatLongDate(date)}</h3>
            ${filtered.filter((match) => match.date === date).map(scheduleRow).join("")}
          </section>
        `).join("") || "<p>No matches match these filters.</p>"}
      </div>
    `;
    document.getElementById("filterGroup").value = state.filters.group;
    document.getElementById("filterPlayer").value = state.filters.player;
    document.getElementById("filterStatus").value = state.filters.status;
    document.getElementById("filterGroup").onchange = (event) => {
      state.filters.group = event.target.value;
      renderSchedule();
    };
    document.getElementById("filterPlayer").onchange = (event) => {
      state.filters.player = event.target.value;
      renderSchedule();
    };
    document.getElementById("filterStatus").onchange = (event) => {
      state.filters.status = event.target.value;
      renderSchedule();
    };
  }

  function finalCard(match, remaining) {
    const resolved = engine.resolveFinalPlayers(match, state.tables, remaining === 0);
    const scores = scoreText(resolved);
    const winner = engine.winnerName(resolved);
    return `
      <article class="final-card">
        <div class="match-meta">
          <span>${resolved.label}, ${engine.formatLongDate(resolved.date)}</span>
          <span class="match-actions">
            ${statusPill(matchStatus(resolved))}
            ${editButton(resolved)}
          </span>
        </div>
        <div class="table-court">
          <div class="half ${winner === resolved.player1 ? "won" : ""}">
            ${avatar(resolved.player1)}
            <div class="sets">${scores.left}</div>
            <div class="pname">${resolved.player1}</div>
          </div>
          <div class="net"></div>
          <div class="half ${winner === resolved.player2 ? "won" : ""}">
            ${avatar(resolved.player2)}
            <div class="sets">${scores.right}</div>
            <div class="pname">${resolved.player2}</div>
          </div>
        </div>
        <p class="muted">League matches still to play: ${remaining}</p>
      </article>
    `;
  }

  function renderFinals() {
    const remainA = state.data.matches.filter((match) => match.group === "A" && !engine.matchPlayed(match)).length;
    const remainB = state.data.matches.filter((match) => match.group === "B" && !engine.matchPlayed(match)).length;
    const groupAFinal = state.data.finals.find((match) => match.group === "A");
    const groupBFinal = state.data.finals.find((match) => match.group === "B");
    els.views.finals.innerHTML = `
      <div class="section-head">
        <h2>Group finals</h2>
        <p>1st plays 2nd in each group. The first to win 4 sets wins.</p>
      </div>
      <div class="finals-grid">
        ${isRescheduled(groupAFinal) ? "<p class=\"muted\">The Group A final was moved. See the Reschedule tab.</p>" : finalCard(groupAFinal, remainA)}
        ${isRescheduled(groupBFinal) ? "<p class=\"muted\">The Group B final was moved. See the Reschedule tab.</p>" : finalCard(groupBFinal, remainB)}
      </div>
      <section class="rules">
        <h3>Rules</h3>
        <ul>
          <li>Group A has 8 players and Group B has 6. Everyone plays each player in their group 4 times.</li>
          <li>Each league match plays all 3 sets. A set is played to 11 points. From 10–10, a 2-point lead is needed.</li>
          <li>Valid league scores are 3–0 or 2–1.</li>
          <li>A win gives 3 points and a loss gives 0.</li>
          <li>If points are equal, set difference decides. If that is also equal, the organiser decides.</li>
          <li>There are 4 matches a day, Sunday to Thursday. No matches on Friday or Saturday.</li>
        </ul>
      </section>
    `;
  }

  function playerMatches(name) {
    return state.data.matches.filter((match) => match.player1 === name || match.player2 === name);
  }

  function recentForm(name) {
    return playerMatches(name)
      .filter((match) => engine.matchPlayed(match))
      .slice(-5)
      .map((match) => (engine.winnerName(match) === name ? "W" : "L"));
  }

  function formHtml(name) {
    const form = recentForm(name);
    if (!form.length) return `<small>Form: no results yet</small>`;
    return `<div class="form">${form.map((result) => `<span class="${result === "W" ? "win" : "loss"}">${result}</span>`).join("")}</div>`;
  }

  function headToHeadPanel() {
    const names = [...state.data.playersA, ...state.data.playersB];
    if (state.h2hLeft && !names.includes(state.h2hLeft)) state.h2hLeft = "";
    if (state.h2hRight && !names.includes(state.h2hRight)) state.h2hRight = "";
    const ready = state.h2hLeft && state.h2hRight && state.h2hLeft !== state.h2hRight;
    const meetings = ready ? state.data.matches.filter((match) => {
      const players = [match.player1, match.player2];
      return players.includes(state.h2hLeft) && players.includes(state.h2hRight);
    }) : [];
    const played = meetings.filter((match) => engine.matchPlayed(match));
    const leftWins = played.filter((match) => engine.winnerName(match) === state.h2hLeft).length;
    const rightWins = played.length - leftWins;
    const rows = meetings.map((match) => {
      const playedMatch = engine.matchPlayed(match);
      const score = playedMatch ? `${match.sets1}–${match.sets2}` : "vs";
      const winner = playedMatch ? engine.winnerName(match) : "";
      return `
        <div class="schedule-row">
          <span class="code">${engine.parseIsoDate(match.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
          <span>${match.player1}</span>
          <strong>${score}</strong>
          <span>${match.player2}</span>
          <span class="muted">${winner || "Upcoming"}</span>
        </div>
      `;
    }).join("");
    const options = (selected) => `
      <option value="">-- Select player --</option>
      ${names.map((name) => `<option ${name === selected ? "selected" : ""}>${name}</option>`).join("")}
    `;
    let result = "";
    if (ready) {
      result = `
        <p class="h2h-score"><strong>${state.h2hLeft}</strong> ${leftWins} – ${rightWins} <strong>${state.h2hRight}</strong></p>
        <div class="schedule-list">${rows || "<p class=\"muted\">These players have not been drawn against each other.</p>"}</div>
      `;
    }
    return `
      <section class="h2h-panel">
        <h3>Head-to-head</h3>
        <p>Pick two players to see who won their matches.</p>
        <div class="h2h-controls">
          <select id="h2hLeft" aria-label="First player">${options(state.h2hLeft)}</select>
          <select id="h2hRight" aria-label="Second player">${options(state.h2hRight)}</select>
          ${state.h2hLeft || state.h2hRight ? `<button type="button" id="h2hReset">Reset</button>` : ""}
        </div>
        ${result}
      </section>
    `;
  }

  function playerMatchSummary(name) {
    const matches = playerMatches(name);
    const lastPlayed = [...matches].reverse().find((match) => engine.matchPlayed(match));
    const nextMatch = matches.find((match) => !engine.matchPlayed(match));
    if (lastPlayed) {
      const opponent = lastPlayed.player1 === name ? lastPlayed.player2 : lastPlayed.player1;
      const setsFor = lastPlayed.player1 === name ? lastPlayed.sets1 : lastPlayed.sets2;
      const setsAgainst = lastPlayed.player1 === name ? lastPlayed.sets2 : lastPlayed.sets1;
      return `Last: ${setsFor}–${setsAgainst} vs ${opponent}`;
    }
    if (nextMatch) {
      const opponent = nextMatch.player1 === name ? nextMatch.player2 : nextMatch.player1;
      return `Next: vs ${opponent}`;
    }
    return "No matches";
  }

  function badgeClass(badge) {
    if (badge === "On Fire") return "fire";
    if (badge === "Clean Sweep") return "sweep";
    if (badge === "Giant Killer") return "giant";
    return "";
  }

  function playerCard(name) {
    const group = state.data.playersA.includes(name) ? "A" : "B";
    const row = state.tables[group].find((item) => item.name === name);
    const badges = engine.badgesForPlayer(name, state.data, state.tables, config);
    return `
      <div class="player-tile">
      <button class="player-card ${state.selectedPlayer === name ? "selected" : ""}" data-player="${name}" type="button">
        ${avatar(name, "lg")}
        <div>
          <strong>${name}</strong>
          <small>${row.won} won, ${row.lost} lost</small>
          ${formHtml(name)}
          <small>${playerMatchSummary(name)}</small>
          <div class="badges">${badges.map((badge) => `<span class="${badgeClass(badge)}">${badge}</span>`).join("")}</div>
        </div>
      </button>
      ${window.TournamentPhotos.getPhoto(name) ? `<button class="remove-photo" data-player="${name}" type="button">Remove photo</button>` : ""}
      </div>
    `;
  }

  function photoPanel() {
    const names = [...state.data.playersA, ...state.data.playersB];
    if (state.photoPlayer && !names.includes(state.photoPlayer)) state.photoPlayer = "";
    return `
      <section class="photo-panel">
        <h3>Add a player's photo</h3>
        <p>Pick a name, then choose a photo. To remove one, use the button under that player.</p>
        <div class="photo-controls">
          <select id="photoPlayer" aria-label="Player">
            <option value="">-- Select player --</option>
            ${names.map((name) => `<option ${name === state.photoPlayer ? "selected" : ""}>${name}</option>`).join("")}
          </select>
          <button id="choosePhoto" type="button" ${state.photoPlayer ? "" : "disabled"}>Choose photo</button>
          ${state.photoPlayer ? `<button type="button" id="photoReset">Reset</button>` : ""}
        </div>
        <p id="photoStatus" role="status">${state.photoStatus}</p>
      </section>
    `;
  }

  function bindPhotoPanel() {
    const select = document.getElementById("photoPlayer");
    select.onchange = () => {
      state.photoPlayer = select.value;
      setPhotoStatus("");
      renderPlayers();
    };
    document.getElementById("choosePhoto").onclick = () => {
      if (!state.photoPlayer) return;
      els.photoInput.value = "";
      els.photoInput.click();
    };
    const photoReset = document.getElementById("photoReset");
    if (photoReset) {
      photoReset.onclick = () => {
        state.photoPlayer = null;
        state.photoStatus = "";
        renderPlayers();
      };
    }
    els.views.players.querySelectorAll(".remove-photo").forEach((button) => {
      button.onclick = () => removePhoto(button.dataset.player);
    });
  }

  function renderPlayers() {
    const potw = engine.playerOfTheWeek(state.data, config);
    els.views.players.innerHTML = `
      <div class="section-head">
        <h2>Players</h2>
        <p>Tap a player to see all their matches.</p>
      </div>
      <section class="potw">
        <strong>Player of the week</strong>
        <p>${potw.player ? `${potw.player.name} · ${potw.player.wins} wins` : "The first winner is decided on Thursday, 7 January. Most wins from Sunday to Thursday takes it, then best set difference."}</p>
      </section>
      ${photoPanel()}
      ${headToHeadPanel()}
      <h3>Group A</h3>
      <div class="player-grid">${state.data.playersA.map(playerCard).join("")}</div>
      <h3>Group B</h3>
      <div class="player-grid">${state.data.playersB.map(playerCard).join("")}</div>
      <div id="playersMatches"></div>
      <section class="rules">
        <h3>What the badges mean</h3>
        <ul>
          <li><span class="badge fire">On Fire</span> 3 or more wins in a row. It goes away after a loss.</li>
          <li><span class="badge sweep">Clean Sweep</span> Won a match 3–0.</li>
          <li><span class="badge giant">Giant Killer</span> Beat a player who was higher in the table before that day.</li>
        </ul>
      </section>
    `;
    els.views.players.querySelectorAll(".player-card").forEach((button) => {
      button.onclick = () => {
        state.selectedPlayer = button.dataset.player;
        renderPlayers();
      };
    });
    bindPhotoPanel();
    document.getElementById("h2hLeft").onchange = (event) => {
      state.h2hLeft = event.target.value;
      renderPlayers();
    };
    document.getElementById("h2hRight").onchange = (event) => {
      state.h2hRight = event.target.value;
      renderPlayers();
    };
    const h2hReset = document.getElementById("h2hReset");
    if (h2hReset) {
      h2hReset.onclick = () => {
        state.h2hLeft = null;
        state.h2hRight = null;
        renderPlayers();
      };
    }
    if (state.selectedPlayer) showPlayersMatches(state.selectedPlayer);
  }

  async function removePhoto(name) {
    if (!window.confirm(`Remove the photo of ${name}?`)) return;
    try {
      await window.TournamentPhotos.removePhoto(name);
      state.photoStatus = `Photo removed for ${name}.`;
      render();
    } catch (error) {
      console.warn("Photo removal failed", error);
      setPhotoStatus("The photo could not be removed. Please try again.");
    }
  }

  function setPhotoStatus(message) {
    state.photoStatus = message;
    const box = document.getElementById("photoStatus");
    if (box) box.textContent = message;
  }

  async function uploadPhoto() {
    const file = els.photoInput.files[0];
    const name = state.photoPlayer;
    if (!file || !name) return;
    setPhotoStatus(`Uploading photo for ${name}…`);
    try {
      await window.TournamentPhotos.savePhoto(name, file);
      state.photoStatus = window.TournamentPhotos.isShared()
        ? `Photo saved for ${name}. Everyone can see it.`
        : `Photo saved for ${name} on this device only.`;
      render();
    } catch (error) {
      console.warn("Photo upload failed", error);
      setPhotoStatus("The photo could not be uploaded. Try another image or try again.");
    }
  }

  function showPlayersMatches(name) {
    const box = document.getElementById("playersMatches");
    if (!box) return;
    const matches = playerMatches(name);
    box.innerHTML = `
      <section class="table-card">
        <h3>${name} · all league matches</h3>
        <div class="schedule-list">
          ${matches.map((match) => scheduleRow(match)).join("")}
        </div>
      </section>
    `;
  }

  function rescheduleCard(match) {
    const shown = match.stage === "final"
      ? engine.resolveFinalPlayers(match, state.tables, state.data.matches.every(engine.matchPlayed))
      : match;
    const scores = scoreText(shown);
    const winner = engine.winnerName(shown);
    const title = match.label || `Match ${match.id}, Group ${match.group}, Round ${match.round}`;
    return `
      <article class="match-card">
        <div class="match-meta">
          <span>${title}</span>
          <span class="match-actions">
            ${statusPill("Rescheduled")}
            ${editButton(match)}
          </span>
        </div>
        <div class="table-court">
          <div class="half ${winner === shown.player1 ? "won" : ""}">
            ${avatar(shown.player1)}
            <div class="sets">${scores.left}</div>
            <div class="pname">${shown.player1}</div>
          </div>
          <div class="net"></div>
          <div class="half ${winner === shown.player2 ? "won" : ""}">
            ${avatar(shown.player2)}
            <div class="sets">${scores.right}</div>
            <div class="pname">${shown.player2}</div>
          </div>
        </div>
        <p class="muted">Original date: ${engine.formatLongDate(match.originalDate)}</p>
        <p>New date: ${engine.formatLongDate(match.date)}</p>
      </article>
    `;
  }

  function renderReschedule() {
    const moved = [...state.data.matches, ...state.data.finals].filter(isRescheduled);
    els.views.reschedule.innerHTML = `
      <div class="section-head">
        <h2>Rescheduled matches</h2>
        <p>Matches moved to a new date appear here.</p>
      </div>
      <div class="match-grid">
        ${moved.map(rescheduleCard).join("") || "<p class=\"muted\">No rescheduled matches.</p>"}
      </div>
    `;
  }

  function render() {
    if (!state.data) return;
    state.tables = engine.buildStandings(state.data, config);
    const progress = engine.leagueProgress(state.data.matches);
    els.finished.textContent = `${progress.finished} of ${progress.total} league matches finished`;
    els.source.textContent = state.data.source === "sheet"
      ? `Updated ${state.data.loadedAt.toLocaleTimeString()}`
      : "Showing saved schedule. Latest scores could not be loaded.";
    renderMatches();
    renderPoints();
    renderSchedule();
    renderReschedule();
    renderFinals();
    renderPlayers();
    showTab(state.tab);
    bindMatchEditors();
  }

  function bindMatchEditors() {
    document.querySelectorAll(".edit-match").forEach((button) => {
      button.onclick = () => requestEdit(Number(button.dataset.id));
    });
  }

  function lockOrganiser() {
    state.organiserPin = "";
  }

  function requestEdit(id) {
    lockOrganiser();
    state.pendingEditId = id;
    document.getElementById("pinError").textContent = "";
    document.getElementById("matchPin").value = "";
    document.getElementById("pinOverlay").classList.remove("hidden");
    document.getElementById("matchPin").focus();
  }

  function closePin() {
    state.pendingEditId = null;
    lockOrganiser();
    document.getElementById("pinOverlay").classList.add("hidden");
  }

  function calendarHtml(match) {
    const monthKey = state.calendarMonth || match.date.slice(0, 7);
    const [year, month] = monthKey.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const blanks = Array.from({ length: first.getDay() }, () => "<span></span>");
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return `<button type="button" class="cal-day ${iso === match.date ? "selected" : ""}" data-date="${iso}">${day}</button>`;
    });
    return `
      <div class="calendar">
        <div class="cal-nav">
          <button type="button" id="calPrev" aria-label="Previous month">‹</button>
          <strong>${title}</strong>
          <button type="button" id="calNext" aria-label="Next month">›</button>
        </div>
        <div class="cal-week"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
        <div class="cal-grid">${blanks.join("")}${days.join("")}</div>
      </div>
    `;
  }

  function shiftCalendarMonth(step) {
    const [year, month] = state.calendarMonth.split("-").map(Number);
    const next = new Date(year, month - 1 + step, 1);
    state.calendarMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    openEditor(state.editingMatchId);
  }

  function openEditor(id) {
    if (!organiserUnlocked()) return;
    const match = findMatch(id);
    if (!match) return;
    const shown = match.stage === "final"
      ? engine.resolveFinalPlayers(match, state.tables, state.data.matches.every(engine.matchPlayed))
      : match;
    const moved = Boolean(match.originalDate && match.originalDate !== match.date);
    state.editingMatchId = id;
    if (!state.calendarMonth) state.calendarMonth = match.date.slice(0, 7);
    document.getElementById("editTitle").textContent = shown.stage === "final" ? shown.label : `Match ${shown.id}`;
    document.getElementById("editPlayers").textContent = `${shown.player1} vs ${shown.player2}`;
    document.getElementById("editCurrentDate").textContent = `Current date: ${engine.formatLongDate(match.date)}. Tap a day to reschedule.`;
    document.getElementById("editStatus").textContent = "";
    document.getElementById("editCalendar").innerHTML = calendarHtml(match);
    document.getElementById("restoreEditDate").classList.toggle("hidden", !moved);
    document.getElementById("editOriginalDate").classList.toggle("hidden", !moved);
    document.getElementById("editOriginalDate").textContent = moved ? `Was ${engine.formatLongDate(match.originalDate)}` : "";
    document.getElementById("calPrev").onclick = () => shiftCalendarMonth(-1);
    document.getElementById("calNext").onclick = () => shiftCalendarMonth(1);
    document.getElementById("editCalendar").querySelectorAll(".cal-day").forEach((button) => {
      button.onclick = () => saveEditedDate(button.dataset.date);
    });
    document.getElementById("editOverlay").classList.remove("hidden");
  }

  function closeEditor() {
    state.editingMatchId = null;
    state.calendarMonth = null;
    lockOrganiser();
    document.getElementById("editOverlay").classList.add("hidden");
  }

  async function saveEditedDate(date) {
    if (!organiserUnlocked()) return;
    const id = state.editingMatchId;
    document.getElementById("editStatus").textContent = date ? "Saving new date…" : "Restoring original date…";
    try {
      await window.TournamentReschedule.saveDate(id, date, state.organiserPin);
      closeEditor();
      await refresh();
    } catch (error) {
      document.getElementById("editStatus").textContent = error.message || "The date could not be saved.";
    }
  }

  function showTab(tab) {
    state.tab = tab;
    document.querySelectorAll(".tab").forEach((button) => {
      button.classList.toggle("active", button.dataset.tab === tab);
    });
    Object.keys(els.views).forEach((name) => {
      els.views[name].classList.toggle("hidden", name !== tab);
    });
  }

  async function refresh() {
    if (state.editingMatchId || state.pendingEditId) return;
    const [data] = await Promise.all([
      window.TournamentSheet.loadTournament(),
      window.TournamentPhotos.loadPhotos(),
      window.TournamentReschedule.loadDates(),
      window.TournamentScores.loadScores()
    ]);
    state.data = window.TournamentScores.applyScores(window.TournamentReschedule.applyDates(data));
    render();
  }

  function closeWelcome() {
    const welcome = document.getElementById("welcome");
    if (!welcome || welcome.classList.contains("gone")) return;
    welcome.classList.add("gone");
    window.setTimeout(() => welcome.remove(), 450);
  }

  document.getElementById("enterApp").addEventListener("click", closeWelcome);
  window.setTimeout(closeWelcome, 2800);

  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => showTab(button.dataset.tab));
  });

  els.photoInput.addEventListener("change", uploadPhoto);
  document.getElementById("pinForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const pin = document.getElementById("matchPin").value.trim();
    if (pin !== String(config.organiserPin || "")) {
      document.getElementById("pinError").textContent = "Wrong PIN.";
      return;
    }
    state.organiserPin = pin;
    const id = state.pendingEditId;
    state.pendingEditId = null;
    document.getElementById("pinOverlay").classList.add("hidden");
    if (id) openEditor(id);
  });
  document.getElementById("cancelPin").onclick = closePin;
  document.getElementById("closeEdit").onclick = closeEditor;
  document.getElementById("restoreEditDate").onclick = () => saveEditedDate("");
  document.getElementById("editOverlay").onclick = (event) => {
    if (event.target.id === "editOverlay") closeEditor();
  };
  refresh();
  setInterval(refresh, config.refreshMs);
  setInterval(() => {
    if (state.tab === "matches") renderCountdown();
  }, 1000);
})();
