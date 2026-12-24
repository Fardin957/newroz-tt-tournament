(function (global) {
  const PLAYER_STYLE = {
    "Ruhul Azam": { initials: "RA", color: "#f5c542", text: "#1b1b1b" },
    "Mozammel Haque": { initials: "MH", color: "#8fd3f4", text: "#123044" },
    "Nayon": { initials: "N", color: "#f4b6c2", text: "#4a1d28" },
    "Sohanur Rahman": { initials: "SR", color: "#b7e4c7", text: "#163326" },
    "Fardin": { initials: "F", color: "#f0a36b", text: "#3b1d0c" },
    "Towsif Rakin": { initials: "TR", color: "#f3c1d3", text: "#4a1d2c" },
    "Jamil": { initials: "J", color: "#d4e157", text: "#2b3308" },
    "Sorwar": { initials: "S", color: "#90caf9", text: "#0d2740" },
    "Mobin": { initials: "M", color: "#c8e6c9", text: "#163326" },
    "Munna": { initials: "M", color: "#d1c4e9", text: "#2a1848" },
    "Jewel": { initials: "J", color: "#f8bbd0", text: "#4a1830" },
    "Limon": { initials: "L", color: "#dce775", text: "#2d3308" },
    "Shamim": { initials: "S", color: "#81d4fa", text: "#0d2740" },
    "Rabbi": { initials: "R", color: "#ffe082", text: "#3b2f08" }
  };

  function playerMeta(name) {
    if (name && name.startsWith("Group ")) {
      return {
        initials: name.includes("1st") ? "1st" : "2nd",
        color: "#90a4ae",
        text: "#102027"
      };
    }
    return PLAYER_STYLE[name] || {
      initials: (name || "?").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
      color: "#90a4ae",
      text: "#102027"
    };
  }

  function parseIsoDate(iso) {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function formatLongDate(iso) {
    return parseIsoDate(iso).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function formatShortDate(iso) {
    return parseIsoDate(iso).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function isLeagueScore(sets1, sets2) {
    if (sets1 == null || sets2 == null) return false;
    const total = sets1 + sets2;
    if (sets1 === sets2) return false;
    // Preferred: all 3 sets played (3-0 or 2-1). Also accept 2-0 if the sheet stops early.
    if (total === 3 && Math.max(sets1, sets2) >= 2) return true;
    if (total === 2 && Math.max(sets1, sets2) === 2) return true;
    return false;
  }

  function isFinalScore(sets1, sets2) {
    if (sets1 == null || sets2 == null) return false;
    if (sets1 === sets2) return false;
    const winner = Math.max(sets1, sets2);
    const loser = Math.min(sets1, sets2);
    return winner === 4 && loser >= 0 && loser <= 3;
  }

  function matchPlayed(match) {
    if (match.stage === "final" || match.stage === "grand") {
      return isFinalScore(match.sets1, match.sets2);
    }
    return isLeagueScore(match.sets1, match.sets2);
  }

  function winnerName(match) {
    if (!matchPlayed(match)) return null;
    return match.sets1 > match.sets2 ? match.player1 : match.player2;
  }

  function emptyRow(name, group, seed) {
    return {
      name,
      group,
      seed,
      played: 0,
      won: 0,
      lost: 0,
      setsWon: 0,
      setsLost: 0,
      setDiff: 0,
      points: 0,
      results: []
    };
  }

  function rankRows(rows) {
    return rows.slice().sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.setDiff !== a.setDiff) return b.setDiff - a.setDiff;
      if (b.setsWon !== a.setsWon) return b.setsWon - a.setsWon;
      return a.seed - b.seed;
    }).map((row, index) => ({ ...row, rank: index + 1 }));
  }

  function applyMatch(table, match, config) {
    if (!matchPlayed(match)) return;
    const left = table[match.player1];
    const right = table[match.player2];
    if (!left || !right) return;
    left.played += 1;
    right.played += 1;
    left.setsWon += match.sets1;
    left.setsLost += match.sets2;
    right.setsWon += match.sets2;
    right.setsLost += match.sets1;
    if (match.sets1 > match.sets2) {
      left.won += 1;
      right.lost += 1;
      left.points += config.winPoints;
      right.points += config.lossPoints;
      left.results.push("W");
      right.results.push("L");
    } else {
      right.won += 1;
      left.lost += 1;
      right.points += config.winPoints;
      left.points += config.lossPoints;
      right.results.push("W");
      left.results.push("L");
    }
    left.setDiff = left.setsWon - left.setsLost;
    right.setDiff = right.setsWon - right.setsLost;
  }

  function standingsBeforeDate(players, matches, group, date, config) {
    const table = {};
    players.forEach((name, index) => {
      table[name] = emptyRow(name, group, index);
    });
    matches
      .filter((match) => match.group === group && match.date < date && matchPlayed(match))
      .forEach((match) => applyMatch(table, match, config));
    return rankRows(Object.values(table));
  }

  function currentStreak(results) {
    let streak = 0;
    for (let i = results.length - 1; i >= 0; i -= 1) {
      if (results[i] !== "W") break;
      streak += 1;
    }
    return streak;
  }

  function buildStandings(state, config) {
    const groups = {
      A: state.playersA,
      B: state.playersB
    };
    const tables = {};
    Object.keys(groups).forEach((group) => {
      const table = {};
      groups[group].forEach((name, index) => {
        table[name] = emptyRow(name, group, index);
      });
      state.matches
        .filter((match) => match.group === group)
        .forEach((match) => applyMatch(table, match, config));
      tables[group] = rankRows(Object.values(table));
    });
    return tables;
  }

  function previousDayStandings(state, config, date) {
    return {
      A: standingsBeforeDate(state.playersA, state.matches, "A", date, config),
      B: standingsBeforeDate(state.playersB, state.matches, "B", date, config)
    };
  }

  function rankingDelta(currentTables, previousTables) {
    const delta = {};
    ["A", "B"].forEach((group) => {
      const prevRank = {};
      previousTables[group].forEach((row) => {
        prevRank[row.name] = row.rank;
      });
      currentTables[group].forEach((row) => {
        delta[row.name] = (prevRank[row.name] || row.rank) - row.rank;
      });
    });
    return delta;
  }

  function badgesForPlayer(name, state, tables, config) {
    const badges = [];
    const group = state.playersA.includes(name) ? "A" : "B";
    const row = tables[group].find((item) => item.name === name);
    if (row && currentStreak(row.results) >= 3) badges.push("On Fire");

    const played = state.matches
      .filter((match) => match.group === group && matchPlayed(match) && (match.player1 === name || match.player2 === name))
      .sort((a, b) => a.id - b.id);

    const clean = played.some((match) => {
      const won = winnerName(match) === name;
      const setsFor = match.player1 === name ? match.sets1 : match.sets2;
      const setsAgainst = match.player1 === name ? match.sets2 : match.sets1;
      return won && setsFor === 3 && setsAgainst === 0;
    });
    if (clean) badges.push("Clean Sweep");

    const giant = played.some((match) => {
      if (winnerName(match) !== name) return false;
      const before = standingsBeforeDate(
        group === "A" ? state.playersA : state.playersB,
        state.matches,
        group,
        match.date,
        config
      );
      const opponent = match.player1 === name ? match.player2 : match.player1;
      const myRank = before.find((item) => item.name === name)?.rank || 99;
      const oppRank = before.find((item) => item.name === opponent)?.rank || 99;
      return oppRank < myRank;
    });
    if (giant) badges.push("Giant Killer");
    return badges;
  }

  function weekWindow(matches) {
    const playedDates = [...new Set(matches.filter(matchPlayed).map((match) => match.date))].sort();
    if (!playedDates.length) {
      return { start: "2027-01-03", end: "2027-01-07", decided: false };
    }
    const last = parseIsoDate(playedDates[playedDates.length - 1]);
    const day = last.getDay();
    const thursdayOffset = day <= 4 ? 4 - day : 4 - day + 7;
    const thursday = new Date(last);
    thursday.setDate(last.getDate() + (day === 4 ? 0 : thursdayOffset === 7 ? 0 : thursdayOffset));
    // Use the Thursday of the current Sunday-Thursday block.
    const cursor = parseIsoDate(playedDates[playedDates.length - 1]);
    while (cursor.getDay() !== 4) cursor.setDate(cursor.getDate() + 1);
    const sunday = new Date(cursor);
    sunday.setDate(cursor.getDate() - 4);
    const toIso = (date) => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, "0");
      const d = String(date.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    };
    const end = toIso(cursor);
    const start = toIso(sunday);
    const decided = playedDates[playedDates.length - 1] >= end || new Date() > parseIsoDate(end);
    return { start, end, decided };
  }

  function playerOfTheWeek(state, config) {
    const window = weekWindow(state.matches);
    const stats = {};
    [...state.playersA, ...state.playersB].forEach((name) => {
      stats[name] = { name, wins: 0, setDiff: 0, played: 0 };
    });
    state.matches.forEach((match) => {
      if (!matchPlayed(match)) return;
      if (match.date < window.start || match.date > window.end) return;
      const winner = winnerName(match);
      stats[match.player1].played += 1;
      stats[match.player2].played += 1;
      stats[match.player1].setDiff += match.sets1 - match.sets2;
      stats[match.player2].setDiff += match.sets2 - match.sets1;
      if (winner) stats[winner].wins += 1;
    });
    const ranked = Object.values(stats).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.setDiff - a.setDiff;
    });
    const best = ranked[0];
    return {
      window,
      player: best && best.wins > 0 ? best : null
    };
  }

  function resolveFinalPlayers(finalMatch, tables, leagueComplete) {
    const group = finalMatch.group;
    const placeholder1 = `Group ${group} 1st`;
    const placeholder2 = `Group ${group} 2nd`;
    if (!leagueComplete) {
      return {
        ...finalMatch,
        player1: placeholder1,
        player2: placeholder2
      };
    }
    const first = tables[group][0]?.name || placeholder1;
    const second = tables[group][1]?.name || placeholder2;
    const named1 = finalMatch.player1 && !finalMatch.player1.startsWith("Group ");
    const named2 = finalMatch.player2 && !finalMatch.player2.startsWith("Group ");
    return {
      ...finalMatch,
      player1: named1 ? finalMatch.player1 : first,
      player2: named2 ? finalMatch.player2 : second
    };
  }

  function uniqueDates(matches) {
    return [...new Set(matches.map((match) => match.date))].sort();
  }

  function leagueProgress(matches) {
    const finished = matches.filter(matchPlayed).length;
    return { finished, total: matches.length };
  }

  global.TournamentEngine = {
    playerMeta,
    formatLongDate,
    formatShortDate,
    parseIsoDate,
    matchPlayed,
    winnerName,
    isLeagueScore,
    isFinalScore,
    buildStandings,
    previousDayStandings,
    rankingDelta,
    badgesForPlayer,
    playerOfTheWeek,
    resolveFinalPlayers,
    uniqueDates,
    leagueProgress,
    currentStreak
  };
})(window);
