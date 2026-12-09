/**
 * BajetBajetJe — Google Sheets backend (Google Apps Script web app).
 *
 * Setup (once):
 *  1. Create a Google Sheet. Extensions → Apps Script. Replace Code.gs with this file.
 *  2. Project Settings → Script properties → add TOKEN = a long random secret.
 *  3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
 *  4. Copy the web app URL (ends in /exec). In the app: Settings → Google Sheets → paste URL + TOKEN.
 *
 * Sheets are created on first use, with a header row:
 *   ASB           id | date | type | amount | note
 *   Transactions  id | date | time | category | amount | note | months
 *   Categories    id | name | kind | fixed | slot | auto | autoSince | day
 *   Settings      key | value
 *
 * After pasting a new version: Deploy → Manage deployments → edit → Version: New version.
 *
 * The app sends POST requests with a JSON body: { action, token, ...payload }.
 */

// Columns kept as plain text, so Sheets never turns them into date values (which shift time zone).
var TEXT_COLS = ['date', 'time', 'autoSince'];

var SHEETS = {
  ASB: ['id', 'date', 'type', 'amount', 'note'],
  Transactions: ['id', 'date', 'time', 'category', 'amount', 'note', 'months'],
  Categories: ['id', 'name', 'kind', 'fixed', 'slot', 'auto', 'autoSince', 'day'],
  Settings: ['key', 'value'],
};

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token) return reply({ ok: false, error: 'Set the TOKEN script property first.' });
    if (body.token !== token) return reply({ ok: false, error: 'Wrong token.' });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      return reply({ ok: true, data: run(body) });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doGet() {
  return reply({ ok: true, data: 'BajetBajetJe backend is running. Use POST.' });
}

function run(body) {
  switch (body.action) {
    case 'ping':
      return 'pong';
    case 'getAll':
      return {
        asbLedger: readRows('ASB'),
        transactions: readRows('Transactions'),
        categories: readRows('Categories'),
        settings: readSettings(),
      };
    case 'list':
      return readRows(need(body.sheet));
    case 'append':
      return appendRow(need(body.sheet), body.row);
    case 'update':
      return updateRow(need(body.sheet), body.row);
    case 'remove':
      return removeRow(need(body.sheet), body.id);
    case 'setSettings':
      return writeSettings(body.values || {});
    default:
      throw new Error('Unknown action: ' + body.action);
  }
}

function need(name) {
  if (!SHEETS[name]) throw new Error('Unknown sheet: ' + name);
  return name;
}

function sheet(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Keep dates and times as plain text (YYYY-MM-DD, HH:mm) so they never shift time zone.
    if (name === 'ASB' || name === 'Transactions') sh.getRange('B:B').setNumberFormat('@');
    if (name === 'Transactions') sh.getRange('C:C').setNumberFormat('@');
    if (name === 'Categories') sh.getRange('G:G').setNumberFormat('@');
  } else {
    // An older sheet: add any columns this version needs to the header.
    var header = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    SHEETS[name].forEach(function (h) {
      if (header.indexOf(h) === -1) {
        sh.getRange(1, sh.getLastColumn() + 1).setValue(h).setFontWeight('bold');
        header.push(h);
      }
    });
  }
  return sh;
}

function readRows(name) {
  var sh = sheet(name);
  var range = sh.getDataRange();
  var values = range.getValues();
  // Date and time columns are read as shown, so a cell Sheets did turn into a date still comes back as "2026-12-09" / "13:05".
  var shown = range.getDisplayValues();
  var header = values.shift() || [];
  shown.shift();
  return values
    .map(function (r, row) {
      var o = {};
      header.forEach(function (h, i) {
        o[h] = TEXT_COLS.indexOf(h) !== -1 ? shown[row][i] : r[i];
      });
      return o;
    })
    .filter(function (o) { return header.some(function (h) { return o[h] !== ''; }); });
}

/** Write one row at `index`, with its date and time cells set to text first. */
function writeRow(sh, index, header, row) {
  header.forEach(function (h, i) {
    if (TEXT_COLS.indexOf(h) !== -1) sh.getRange(index, i + 1).setNumberFormat('@');
  });
  sh.getRange(index, 1, 1, header.length).setValues([header.map(function (h) { return row[h] === undefined ? '' : row[h]; })]);
}

function appendRow(name, row) {
  if (!row || !row.id) throw new Error('A row needs an id.');
  var sh = sheet(name);
  var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  writeRow(sh, sh.getLastRow() + 1, header, row);
  return row.id;
}

function updateRow(name, row) {
  if (!row || !row.id) throw new Error('A row needs an id.');
  var sh = sheet(name);
  var header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < ids.length; i++) {
    if (String(ids[i][0]) === String(row.id)) {
      writeRow(sh, i + 1, header, row);
      return row.id;
    }
  }
  return appendRow(name, row);
}

function removeRow(name, id) {
  var sh = sheet(name);
  var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = ids.length - 1; i >= 1; i--) {
    if (String(ids[i][0]) === String(id)) {
      sh.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function readSettings() {
  var out = {};
  readRows('Settings').forEach(function (r) { out[r.key] = r.value; });
  return out;
}

function writeSettings(values) {
  var sh = sheet('Settings');
  var data = sh.getDataRange().getValues();
  var rowOf = {};
  for (var i = 1; i < data.length; i++) rowOf[data[i][0]] = i + 1;
  Object.keys(values).forEach(function (k) {
    if (rowOf[k]) sh.getRange(rowOf[k], 2).setValue(values[k]);
    else {
      sh.appendRow([k, values[k]]);
      rowOf[k] = sh.getLastRow();
    }
  });
  return true;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
