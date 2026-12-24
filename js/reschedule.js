(function (global) {
  const STORAGE_KEY = "newroz-tt-dates";
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

  let dates = readLocal();

  function readLocal() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dates));
    } catch (error) {
      console.warn("Could not keep the new dates on this device", error);
    }
  }

  function storeUrl() {
    return global.APP_CONFIG.sharedStoreUrl || global.APP_CONFIG.photoUploadUrl || "";
  }

  function isShared() {
    return Boolean(storeUrl());
  }

  function getDate(id) {
    const date = dates[id];
    return DATE_PATTERN.test(date || "") ? date : null;
  }

  async function loadDates() {
    if (!isShared()) return;
    try {
      const response = await fetch(storeUrl(), { cache: "no-store" });
      const result = await response.json();
      if (!result.dates) return;
      dates = result.dates;
      writeLocal();
    } catch (error) {
      console.warn("Could not load shared match dates", error);
    }
  }

  // An empty date puts the match back on its original day.
  async function saveDate(id, date, pin) {
    if (date && !DATE_PATTERN.test(date)) throw new Error("Invalid date");
    if (isShared()) {
      const response = await fetch(storeUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "date", pin: pin || "", matchId: id, date: date || "" })
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || "Date change rejected");
    }
    if (date) dates[id] = date;
    else delete dates[id];
    writeLocal();
  }

  function applyDates(data) {
    const move = (match) => {
      const date = getDate(match.id);
      if (!date) return match;
      return { ...match, originalDate: match.originalDate || match.date, date };
    };
    return {
      ...data,
      matches: data.matches.map(move),
      finals: data.finals.map(move)
    };
  }

  global.TournamentReschedule = { getDate, loadDates, saveDate, applyDates, isShared };
})(window);
