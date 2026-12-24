(function (global) {
  const STORAGE_KEY = "newroz-tt-scores";

  let scores = readLocal();

  function readLocal() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
    } catch (error) {
      console.warn("Could not keep the scores on this device", error);
    }
  }

  function storeUrl() {
    return global.APP_CONFIG.sharedStoreUrl || global.APP_CONFIG.photoUploadUrl || "";
  }

  function isShared() {
    return Boolean(storeUrl());
  }

  function cleanScore(entry) {
    if (!entry) return null;
    const sets1 = entry.sets1 === "" || entry.sets1 == null ? null : Number(entry.sets1);
    const sets2 = entry.sets2 === "" || entry.sets2 == null ? null : Number(entry.sets2);
    if (sets1 == null && sets2 == null) return { sets1: null, sets2: null };
    if (!Number.isFinite(sets1) || !Number.isFinite(sets2)) return null;
    return { sets1, sets2 };
  }

  function getScore(id) {
    return cleanScore(scores[id]);
  }

  async function loadScores() {
    scores = readLocal();
    if (!isShared()) return;
    try {
      const response = await fetch(storeUrl(), { cache: "no-store" });
      const result = await response.json();
      if (!result.scores) return;
      scores = result.scores;
      writeLocal();
    } catch (error) {
      console.warn("Could not load shared scores", error);
    }
  }

  async function saveScore(id, sets1, sets2, pin) {
    const payload = {
      action: "score",
      pin: pin || "",
      matchId: Number(id),
      sets1: sets1 == null ? "" : sets1,
      sets2: sets2 == null ? "" : sets2
    };
    if (isShared()) {
      const response = await fetch(storeUrl(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || "Score change rejected");
    }
    if (sets1 == null && sets2 == null) delete scores[id];
    else scores[id] = { sets1: Number(sets1), sets2: Number(sets2) };
    writeLocal();
  }

  function applyScores(data) {
    const apply = (match) => {
      const score = getScore(match.id);
      if (!score) return match;
      return { ...match, sets1: score.sets1, sets2: score.sets2 };
    };
    return {
      ...data,
      matches: data.matches.map(apply),
      finals: data.finals.map(apply)
    };
  }

  global.TournamentScores = { getScore, loadScores, saveScore, applyScores, isShared };
})(window);
