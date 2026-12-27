// Saves organiser scores, player photos and rescheduled match dates.
// Setup: see README.md.

var PHOTO_TAB = "Photos";
var DATE_TAB = "New dates";
var SCORE_TAB = "Scores";
var MAX_CHARS = 45000;
var PHOTO_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
var TOKEN_PATTERN = /^[A-Za-z0-9-]{16,80}$/;
var DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
// Keep this the same as organiserPin in js/config.js.
var ORGANISER_PIN = "123456789";

function doGet() {
  var photos = {};
  photoSheet().getDataRange().getValues().forEach(function (row) {
    var name = String(row[0] || "").trim();
    var photo = String(row[1] || "").replace(/\s+/g, "");
    if (name && name !== "Player" && photo) photos[name] = photo;
  });
  var dates = {};
  dateSheet().getDataRange().getValues().forEach(function (row) {
    var date = formatDate(row[1]);
    if (row[0] && date) dates[row[0]] = date;
  });
  var scores = {};
  scoreSheet().getDataRange().getValues().forEach(function (row) {
    if (!row[0] || row[0] === "Match") return;
    scores[row[0]] = {
      sets1: row[1] === "" || row[1] == null ? null : Number(row[1]),
      sets2: row[2] === "" || row[2] == null ? null : Number(row[2])
    };
  });
  return reply({ photos: photos, dates: dates, scores: scores });
}

function doPost(event) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(event.postData.contents);
    if (body.action === "score") return saveScore(body);
    if (body.action === "date" || body.matchId) return saveDate(body);
    return savePhoto(body);
  } finally {
    lock.releaseLock();
  }
}

function saveScore(body) {
  if (!pinOk(body)) return reply({ ok: false, error: "Wrong PIN" });
  var id = Number(body.matchId);
  if (!(id >= 1 && id <= 174)) return reply({ ok: false, error: "Unknown match" });

  var clear = body.sets1 === "" || body.sets1 == null || body.sets2 === "" || body.sets2 == null;
  var sets1 = clear ? "" : Number(body.sets1);
  var sets2 = clear ? "" : Number(body.sets2);
  if (!clear && !validScore(id, sets1, sets2)) return reply({ ok: false, error: "Invalid score" });

  var rowNumber = scheduleRow(id);
  if (!rowNumber) return reply({ ok: false, error: "Match row not found" });
  SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Schedule").getRange(rowNumber, 7, 1, 2).setValues([[sets1, sets2]]);

  var sheet = scoreSheet();
  ensureHeader(sheet, ["Match", "Sets 1", "Sets 2"]);
  var ids = sheet.getDataRange().getValues().map(function (row) { return Number(row[0]); });
  var index = ids.indexOf(id);
  if (clear) {
    if (index > 0) sheet.deleteRow(index + 1);
    return reply({ ok: true });
  }
  var target = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  if (index === 0) target = sheet.getLastRow() + 1;
  sheet.getRange(target, 1, 1, 3).setValues([[id, sets1, sets2]]);
  return reply({ ok: true });
}

function hashToken(token) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token || ""), Utilities.Charset.UTF_8);
  return raw.map(function (byte) {
    var value = (byte < 0 ? byte + 256 : byte).toString(16);
    return value.length === 1 ? "0" + value : value;
  }).join("");
}

function savePhoto(body) {
  var name = String(body.name || "").trim();
  var photo = String(body.photo || "").replace(/\s+/g, "");
  var token = String(body.token || "").trim();
  if (playerNames().indexOf(name) === -1) return reply({ ok: false, error: "Unknown player" });
  if (photo && (photo.length > MAX_CHARS || !PHOTO_PATTERN.test(photo))) return reply({ ok: false, error: "Invalid photo" });
  if (!TOKEN_PATTERN.test(token)) return reply({ ok: false, error: "Only the phone that uploaded this photo can change it" });

  var sheet = photoSheet();
  ensureHeader(sheet, ["Player", "Photo", "Key"]);
  var rows = sheet.getDataRange().getValues();
  var names = rows.map(function (row) { return String(row[0] || "").trim(); });
  var index = names.indexOf(name);
  var storedKey = index === -1 ? "" : String(rows[index][2] || "").trim();
  if (index !== -1 && names[index] !== "Player" && storedKey !== hashToken(token)) {
    return reply({ ok: false, error: photo ? "Only the phone that uploaded this photo can change it" : "Only the phone that uploaded this photo can remove it" });
  }
  if (!photo) {
    if (index !== -1 && names[index] !== "Player") sheet.deleteRow(index + 1);
    return reply({ ok: true });
  }
  var rowNumber = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  var range = sheet.getRange(rowNumber, 1, 1, 3);
  range.setNumberFormat("@");
  range.setValues([[name, photo, hashToken(token)]]);
  return reply({ ok: true });
}

function saveDate(body) {
  if (!pinOk(body)) return reply({ ok: false, error: "Wrong PIN" });
  var id = Number(body.matchId);
  var date = String(body.date || "");
  if (!(id >= 1 && id <= 174)) return reply({ ok: false, error: "Unknown match" });
  if (date && !DATE_PATTERN.test(date)) return reply({ ok: false, error: "Invalid date" });

  var rowNumber = scheduleRow(id);
  if (rowNumber) {
    SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Schedule").getRange(rowNumber, 10).setValue(date);
  }

  var sheet = dateSheet();
  var ids = sheet.getDataRange().getValues().map(function (row) { return Number(row[0]); });
  var index = ids.indexOf(id);
  if (!date) {
    if (index !== -1) sheet.deleteRow(index + 1);
    return reply({ ok: true });
  }
  var target = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  sheet.getRange(target, 1, 1, 2).setValues([[id, date]]);
  return reply({ ok: true });
}

function validScore(id, sets1, sets2) {
  if (!isFinite(sets1) || !isFinite(sets2) || sets1 === sets2) return false;
  if (id >= 173) {
    var winner = Math.max(sets1, sets2);
    var loser = Math.min(sets1, sets2);
    return winner === 4 && loser >= 0 && loser <= 3;
  }
  var total = sets1 + sets2;
  return (total === 3 && Math.max(sets1, sets2) >= 2) || (total === 2 && Math.max(sets1, sets2) === 2);
}

function pinOk(body) {
  return String(body.pin || "") === ORGANISER_PIN;
}

function scheduleRow(id) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Schedule");
  var values = sheet.getRange("A:A").getValues();
  for (var i = 0; i < values.length; i += 1) {
    if (Number(values[i][0]) === id) return i + 1;
  }
  return 0;
}

function formatDate(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  var text = String(value || "");
  return DATE_PATTERN.test(text) ? text : "";
}

function playerNames() {
  var cells = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Schedule").getRange("E5:F12").getValues();
  return cells.reduce(function (all, row) { return all.concat(row); }, [])
    .map(function (name) { return String(name || "").trim(); })
    .filter(String);
}

function photoSheet() {
  return namedSheet(PHOTO_TAB);
}

function dateSheet() {
  return namedSheet(DATE_TAB);
}

function scoreSheet() {
  return namedSheet(SCORE_TAB);
}

function namedSheet(name) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  return book.getSheetByName(name) || book.insertSheet(name, book.getNumSheets());
}

function ensureHeader(sheet, headers) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
