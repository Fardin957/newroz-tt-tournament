(function () {
  const config = window.APP_CONFIG;
  const engine = window.TournamentEngine;
  const UNLOCK_KEY = "newroz-tt-admin";
  const state = {
    pin: "",
    tab: "league",
    dayIndex: 0,
    dayReady: false,
    data: null,
    tables: null,
    status: ""
  };

  const els = {
    lock: document.getElementById("adminLock"),
    app: document.getElementById("adminApp"),
    pinForm: document.getElementById("adminPinForm"),
    pinInput: document.getElementById("adminPin"),
    pinError: document.getElementById("adminPinError"),
    shareStatus: document.getElementById("adminShareStatus"),
    status: document.getElementById("adminStatus"),
    league: document.getElementById("adminLeague"),
    finals: document.getElementById("adminFinals"),
    leagueList: document.getElementById("adminLeagueList"),
    finalList: document.getElementById("adminFinalList"),
    dayTitle: document.getElementById("adminDayTitle"),
    dayMeta: document.getElementById("adminDayMeta"),
    prevDay: document.getElementById("adminPrevDay"),
    nextDay: document.getElementById("adminNextDay")
  };

  function leagueDays() {
    return engine.uniqueDates(state.data.matches);
  }

  function defaultDayIndex(days) {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const upcoming = days.findIndex((date) => date >= iso);
    return upcoming === -1 ? Math.max(0, days.length - 1) : upcoming;
  }

  function matchTime(match) {
    const sameDay = state.data.matches.filter((item) => item.date === match.date);
    const slot = sameDay.findIndex((item) => item.id === match.id);
    return config.matchTimes[slot] || "Time to be set";
  }

  function scoreButtons(match) {
    if (match.stage === "final") {
      return [
        [4, 0], [4, 1], [4, 2], [4, 3],
        [0, 4], [1, 4], [2, 4], [3, 4]
      ];
    }
    return [[3, 0], [2, 1], [0, 3], [1, 2]];
  }

  function canScoreFinal(match) {
    return match.player1 && match.player2 && !match.player1.startsWith("Group ") && !match.player2.startsWith("Group ");
  }

  function adminCard(match) {
    const played = engine.matchPlayed(match);
    const score = played ? `${match.sets1}–${match.sets2}` : "No score yet";
    const blocked = match.stage === "final" && !canScoreFinal(match);
    const original = match.originalDate || match.date;
    return `
      <article class="admin-match" data-match="${match.id}">
        <div class="match-meta">
          <span><strong>${match.stage === "final" ? match.label : matchTime(match)}</strong> · Match ${match.id}${match.group ? `, Group ${match.group}` : ""}</span>
          <span class="pill ${played ? "done" : "soon"}">${played ? "Finished" : "Upcoming"}</span>
        </div>
        <p class="admin-players"><strong>${match.player1}</strong> vs <strong>${match.player2}</strong></p>
        <p class="admin-score">${score}</p>
        ${blocked ? `<p class="muted">Finish every league match before scoring this final.</p>` : `
          <div class="admin-score-buttons">
            ${scoreButtons(match).map(([sets1, sets2]) => `
              <button type="button" class="save-score ${played && match.sets1 === sets1 && match.sets2 === sets2 ? "active" : ""}" data-id="${match.id}" data-sets1="${sets1}" data-sets2="${sets2}">
                ${sets1}–${sets2}
              </button>
            `).join("")}
            <button type="button" class="clear-score" data-id="${match.id}" ${played ? "" : "disabled"}>Clear score</button>
          </div>
        `}
        <div class="admin-date">
          <label>
            Match date
            <input type="date" class="admin-date-input" data-id="${match.id}" value="${match.date}">
          </label>
          <button type="button" class="save-date" data-id="${match.id}">Save date</button>
          <button type="button" class="restore-date" data-id="${match.id}" ${match.originalDate ? "" : "disabled"}>Restore ${original === match.date ? "original date" : original}</button>
        </div>
      </article>
    `;
  }

  function renderLeague() {
    const days = leagueDays();
    if (state.dayIndex >= days.length) state.dayIndex = Math.max(0, days.length - 1);
    const date = days[state.dayIndex];
    const matches = state.data.matches.filter((match) => match.date === date);
    els.dayTitle.textContent = engine.formatLongDate(date);
    els.dayMeta.textContent = `Day ${state.dayIndex + 1} of ${days.length}`;
    els.prevDay.disabled = state.dayIndex === 0;
    els.nextDay.disabled = state.dayIndex >= days.length - 1;
    els.leagueList.innerHTML = matches.map(adminCard).join("");
    bindCards(els.leagueList);
  }

  function renderFinals() {
    const leagueComplete = state.data.matches.every(engine.matchPlayed);
    const finals = state.data.finals.map((match) => engine.resolveFinalPlayers(match, state.tables, leagueComplete));
    els.finalList.innerHTML = finals.map(adminCard).join("");
    bindCards(els.finalList);
  }

  function render() {
    if (!state.data) return;
    state.tables = engine.buildStandings(state.data, config);
    els.shareStatus.textContent = window.TournamentScores.isShared()
      ? "Scores save for every player."
      : "Scores save on this phone only until the shared store URL is added.";
    els.status.textContent = state.status;
    els.league.classList.toggle("hidden", state.tab !== "league");
    els.finals.classList.toggle("hidden", state.tab !== "finals");
    document.querySelectorAll("[data-admin-tab]").forEach((button) => {
      button.classList.toggle("active", button.dataset.adminTab === state.tab);
    });
    renderLeague();
    renderFinals();
  }

  function bindCards(root) {
    root.querySelectorAll(".save-score").forEach((button) => {
      button.onclick = () => changeScore(Number(button.dataset.id), Number(button.dataset.sets1), Number(button.dataset.sets2));
    });
    root.querySelectorAll(".clear-score").forEach((button) => {
      button.onclick = () => changeScore(Number(button.dataset.id), null, null);
    });
    root.querySelectorAll(".save-date").forEach((button) => {
      button.onclick = () => {
        const input = root.querySelector(`.admin-date-input[data-id="${button.dataset.id}"]`);
        changeDate(Number(button.dataset.id), input.value);
      };
    });
    root.querySelectorAll(".restore-date").forEach((button) => {
      button.onclick = () => changeDate(Number(button.dataset.id), "");
    });
  }

  async function changeScore(id, sets1, sets2) {
    state.status = sets1 == null ? "Clearing score…" : "Saving score…";
    render();
    try {
      await window.TournamentScores.saveScore(id, sets1, sets2, state.pin);
      state.status = sets1 == null ? "Score cleared." : `Score saved: ${sets1}–${sets2}.`;
      await refresh();
    } catch (error) {
      state.status = error.message || "The score could not be saved.";
      render();
    }
  }

  async function changeDate(id, date) {
    state.status = date ? "Saving new date…" : "Restoring original date…";
    render();
    try {
      await window.TournamentReschedule.saveDate(id, date, state.pin);
      state.status = date ? "Match date saved." : "Original date restored.";
      await refresh();
    } catch (error) {
      state.status = error.message || "The date could not be saved.";
      render();
    }
  }

  async function refresh() {
    const data = await window.TournamentSheet.loadTournament();
    await Promise.all([
      window.TournamentReschedule.loadDates(),
      window.TournamentScores.loadScores()
    ]);
    state.data = window.TournamentScores.applyScores(window.TournamentReschedule.applyDates(data));
    if (!state.dayReady) {
      state.dayIndex = defaultDayIndex(leagueDays());
      state.dayReady = true;
    }
    render();
  }

  function unlock(pin) {
    if (pin !== String(config.organiserPin || "")) {
      els.pinError.textContent = "Wrong PIN.";
      return;
    }
    state.pin = pin;
    sessionStorage.setItem(UNLOCK_KEY, pin);
    els.pinError.textContent = "";
    els.lock.classList.add("hidden");
    els.app.classList.remove("hidden");
    refresh();
  }

  function lock() {
    state.pin = "";
    sessionStorage.removeItem(UNLOCK_KEY);
    els.app.classList.add("hidden");
    els.lock.classList.remove("hidden");
    els.pinInput.value = "";
  }

  els.pinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    unlock(els.pinInput.value.trim());
  });
  document.getElementById("adminLockAgain").onclick = lock;
  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    button.onclick = () => {
      state.tab = button.dataset.adminTab;
      render();
    };
  });
  els.prevDay.onclick = () => {
    state.dayIndex -= 1;
    render();
  };
  els.nextDay.onclick = () => {
    state.dayIndex += 1;
    render();
  };

  const savedPin = sessionStorage.getItem(UNLOCK_KEY);
  if (savedPin && savedPin === String(config.organiserPin || "")) unlock(savedPin);
  else sessionStorage.removeItem(UNLOCK_KEY);
})();
