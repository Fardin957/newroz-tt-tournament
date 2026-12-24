(function (global) {
  // Use the plain CSV export: the gviz query feed guesses one type per column
  // and can drop score numbers from columns that also contain header text.
  function csvUrl(gid) {
    const id = global.APP_CONFIG.sheetId;
    const cacheBuster = Date.now();
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}&t=${cacheBuster}`;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (char === '"' && next === '"') {
          cell += '"';
          i += 1;
        } else if (char === '"') {
          inQuotes = false;
        } else {
          cell += char;
        }
      } else if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(cell);
        cell = "";
      } else if (char === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (char !== "\r") {
        cell += char;
      }
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }

  function parseSheetDate(value) {
    const text = String(value || "").trim();
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const match = text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!match) return null;
    return `${match[3]}-${match[2]}-${match[1]}`;
  }

  function toSets(value) {
    const text = String(value || "").trim();
    if (!text) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function parseSchedule(rows) {
    const playersA = [];
    const playersB = [];
    const matches = [];
    const finals = [];
    let startDate = null;

    rows.forEach((row) => {
      if ((row[1] || "").trim() && !startDate) {
        const parsed = parseSheetDate(row[1]);
        if (parsed) startDate = parsed;
      }
      const number = String(row[3] || "").trim();
      if (/^[1-8]$/.test(number) && (row[4] || row[5])) {
        if (row[4] && row[4].trim() && !playersA.includes(row[4].trim()) && row[4].trim() !== "Group A players") {
          playersA.push(row[4].trim());
        }
        if (row[5] && row[5].trim() && !playersB.includes(row[5].trim()) && row[5].trim() !== "Group B players") {
          playersB.push(row[5].trim());
        }
      }
    });

    rows.forEach((row) => {
      const id = Number(String(row[0] || "").trim());
      if (!id) return;
      const scheduled = parseSheetDate(row[1]);
      const moved = parseSheetDate(row[9]);
      const date = moved || scheduled;
      const player1 = String(row[4] || "").trim();
      const player2 = String(row[5] || "").trim();
      const sets1 = toSets(row[6]);
      const sets2 = toSets(row[7]);
      if (id <= 172) {
        matches.push({
          id,
          date,
          originalDate: moved ? scheduled : null,
          round: Number(row[2]) || row[2],
          group: String(row[3] || "").trim(),
          player1,
          player2,
          sets1,
          sets2,
          stage: "league"
        });
      } else {
        finals.push({
          id,
          date,
          originalDate: moved ? scheduled : null,
          group: id === 173 ? "A" : "B",
          label: id === 173 ? "Group A final" : "Group B final",
          player1,
          player2,
          sets1,
          sets2,
          stage: "final"
        });
      }
    });

    return { startDate, playersA, playersB, matches, finals };
  }

  async function loadTournament() {
    const fallback = global.TOURNAMENT_FALLBACK;
    try {
      const response = await fetch(csvUrl(global.APP_CONFIG.scheduleGid), { cache: "no-store" });
      if (!response.ok) throw new Error("Sheet request failed");
      const text = await response.text();
      const parsed = parseSchedule(parseCsv(text));
      if (!parsed.matches.length) throw new Error("Sheet had no matches");
      return {
        ...parsed,
        playersA: parsed.playersA.length ? parsed.playersA : fallback.playersA,
        playersB: parsed.playersB.length ? parsed.playersB : fallback.playersB,
        source: "sheet",
        loadedAt: new Date()
      };
    } catch (error) {
      return {
        startDate: "2027-01-03",
        playersA: fallback.playersA,
        playersB: fallback.playersB,
        matches: fallback.matches,
        finals: fallback.finals,
        source: "fallback",
        loadedAt: new Date(),
        error: error.message
      };
    }
  }

  global.TournamentSheet = { loadTournament, parseCsv, parseSchedule };
})(window);
