// Saves player photos and rescheduled match dates in the tournament sheet.
// Setup: see README.md, "Shared player photos and new match dates".

var PHOTO_TAB = "Photos";
var DATE_TAB = "New dates";
var MAX_CHARS = 45000;
var PHOTO_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
var DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function doGet() {
  var photos = {};
  photoSheet().getDataRange().getValues().forEach(function (row) {
    if (row[0] && row[1]) photos[row[0]] = row[1];
  });
  var dates = {};
  dateSheet().getDataRange().getValues().forEach(function (row) {
    var date = formatDate(row[1]);
    if (row[0] && date) dates[row[0]] = date;
  });
  return reply({ photos: photos, dates: dates });
}

function doPost(event) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(event.postData.contents);
    if (body.matchId) return saveDate(body);
    return savePhoto(body);
  } finally {
    lock.releaseLock();
  }
}

function savePhoto(body) {
  var name = String(body.name || "");
  var photo = String(body.photo || "");
  if (playerNames().indexOf(name) === -1) return reply({ ok: false, error: "Unknown player" });
  if (photo && (photo.length > MAX_CHARS || !PHOTO_PATTERN.test(photo))) return reply({ ok: false, error: "Invalid photo" });

  var sheet = photoSheet();
  var names = sheet.getDataRange().getValues().map(function (row) { return row[0]; });
  var index = names.indexOf(name);
  if (!photo) {
    if (index !== -1) sheet.deleteRow(index + 1);
    return reply({ ok: true });
  }
  var rowNumber = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  sheet.getRange(rowNumber, 1, 1, 2).setValues([[name, photo]]);
  return reply({ ok: true });
}

function saveDate(body) {
  var id = Number(body.matchId);
  var date = String(body.date || "");
  if (!(id >= 1 && id <= 174)) return reply({ ok: false, error: "Unknown match" });
  if (date && !DATE_PATTERN.test(date)) return reply({ ok: false, error: "Invalid date" });

  var sheet = dateSheet();
  var ids = sheet.getDataRange().getValues().map(function (row) { return Number(row[0]); });
  var index = ids.indexOf(id);
  if (!date) {
    if (index !== -1) sheet.deleteRow(index + 1);
    return reply({ ok: true });
  }
  var rowNumber = index === -1 ? sheet.getLastRow() + 1 : index + 1;
  sheet.getRange(rowNumber, 1, 1, 2).setValues([[id, date]]);
  return reply({ ok: true });
}

// Sheets may turn a typed date into a real date; the app needs YYYY-MM-DD text.
function formatDate(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  var text = String(value || "");
  return DATE_PATTERN.test(text) ? text : "";
}

function playerNames() {
  var cells = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Schedule").getRange("E5:F12").getValues();
  return cells.reduce(function (all, row) { return all.concat(row); }, []).filter(String);
}

function photoSheet() {
  return namedSheet(PHOTO_TAB);
}

function dateSheet() {
  return namedSheet(DATE_TAB);
}

function namedSheet(name) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  return book.getSheetByName(name) || book.insertSheet(name, book.getNumSheets());
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
