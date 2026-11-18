// Google Apps Script: stores the cheer-page usage log in this spreadsheet.
// Deploy as a Web app (Execute as: Me, Who has access: Anyone) and paste the /exec URL into config.js.
var SHEET = 'Log';
var EVENTS = 'Events';
var FEEDBACK = 'Feedback';
var PASSWORD = 'eunu1234'; // change it here if you like; the site sends the password you type at the dot

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(SHEET);
  if (!s) {
    s = ss.insertSheet(SHEET);
    s.appendRow(['time', 'name', 'birth', 'metric', 'result', 'device']);
    s.getRange('A:F').setNumberFormat('@');
    s.setFrozenRows(1);
  }
  return s;
}
function events_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(EVENTS);
  if (!s) {
    s = ss.insertSheet(EVENTS);
    s.appendRow(['time', 'event', 'detail', 'name', 'device']);
    s.getRange('A:E').setNumberFormat('@');
    s.setFrozenRows(1);
  }
  return s;
}
function feedback_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(FEEDBACK);
  if (!s) {
    s = ss.insertSheet(FEEDBACK);
    s.appendRow(['time', 'feedback', 'name', 'device']);
    s.getRange('A:D').setNumberFormat('@');
    s.setFrozenRows(1);
  }
  return s;
}
function clean_(v, n) {
  v = String(v == null ? '' : v).slice(0, n);
  return /^[=+\-@]/.test(v) ? "'" + v : v; // keep spreadsheet formulas out
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var lock = LockService.getScriptLock(); lock.waitLock(10000);
    if (d.kind === 'feedback') {
      feedback_().appendRow([clean_(d.t || new Date().toISOString(), 40), clean_(d.message, 1000), clean_(d.name, 40), clean_(d.device, 20)]);
      lock.releaseLock();
      return out_({ ok: true });
    }
    if (d.kind === 'event') {
      events_().appendRow([clean_(d.t || new Date().toISOString(), 40), clean_(d.event, 40), clean_(d.detail, 80), clean_(d.name, 40), clean_(d.device, 20)]);
      lock.releaseLock();
      return out_({ ok: true });
    }
    sheet_().appendRow([clean_(d.t || new Date().toISOString(), 40), clean_(d.name, 40), clean_(d.birth, 20), clean_(d.metric, 80), clean_(d.pct, 20), clean_(d.device, 20)]);
    lock.releaseLock();
    return out_({ ok: true });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
}

function doGet(e) {
  if (!e.parameter || e.parameter.p !== PASSWORD) return out_({ ok: false, error: 'unauthorized' });
  var v = sheet_().getDataRange().getValues().slice(1);
  var ev = events_().getDataRange().getValues().slice(1);
  return out_({
    ok: true,
    rows: v.map(function (r) { return { t: r[0], name: r[1], birth: r[2], metric: r[3], pct: r[4], device: r[5] }; }),
    feedback: feedback_().getDataRange().getValues().slice(1).map(function (r) { return { t: r[0], message: r[1], name: r[2], device: r[3] }; }),
    events: ev.map(function (r) { return { t: r[0], event: r[1], detail: r[2], name: r[3], device: r[4] }; })
  });
}
