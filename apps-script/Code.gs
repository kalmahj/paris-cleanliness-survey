/**
 * ============================================================================
 * Urban Cleanliness Perception — Paris
 * Google Apps Script Web App Endpoint (bound to your Google Sheet)
 *
 * Setup:
 * 1. Create a new Google Sheet.
 * 2. Go to Extensions -> Apps Script.
 * 3. Delete any existing code, paste this entire file, and click Save.
 * 4. Click Deploy -> New deployment -> Select type: Web app.
 * 5. Set:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Click Deploy, authorize access, and copy the Web App URL ending in /exec.
 * 7. Paste that /exec URL into config/survey.config.js -> GOOGLE_SHEETS_WEB_APP_URL.
 *
 * Tabs created automatically on first submission:
 *   - responses       (strictly anonymous main answers)
 *   - perception_iris (one row per selected IRIS polygon, linked by response_id)
 *   - interview_optin (email ONLY when provided, linked only by response_id)
 * ============================================================================
 */

var RESPONSE_HEADERS = [
  "response_id",
  "submitted_at",
  "language",
  "overall_dirtiness",
  "cleanest_arrondissements",
  "cleanest_arr_reasons",
  "cleanest_arr_note",
  "dirtiest_arrondissements",
  "dirtiest_arr_reasons",
  "dirtiest_arr_note",
  "has_other_clean_iris",
  "has_other_dirty_iris",
  "postal_code",
  "age_bracket",
  "csp",
  "gender",
  "interview_optin"
];

var IRIS_HEADERS = [
  "response_id",
  "submitted_at",
  "polarity",
  "scope",
  "arrondissement",
  "code_insee",
  "code_iris",
  "nom_iris",
  "reasons",
  "note"
];

var INTERVIEW_HEADERS = [
  "response_id",
  "submitted_at",
  "email",
  "language"
];

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabStatus = null;
  if (ss) {
    tabStatus = {
      responses: Boolean(ss.getSheetByName("responses")),
      perception_iris: Boolean(ss.getSheetByName("perception_iris")),
      interview_optin: Boolean(ss.getSheetByName("interview_optin"))
    };
  }
  return jsonResponse({
    ok: true,
    service: "Urban Cleanliness Perception — Paris",
    message: "Endpoint is active. Use POST to submit survey responses.",
    spreadsheet_bound: Boolean(ss),
    expected_tabs_present: tabStatus
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;

  try {
    lock.waitLock(10000);
    lockAcquired = true;

    if (!e || !e.postData || !e.postData.contents) {
      console.error("doPost: Empty request body");
      return jsonResponse({ ok: false, error: "Empty request body" });
    }

    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      var unboundMsg = "Script is not bound to a Google Sheet (getActiveSpreadsheet() returned null). Recreate it via Extensions -> Apps Script inside your spreadsheet.";
      console.error("doPost:", unboundMsg);
      return jsonResponse({ ok: false, error: unboundMsg });
    }

    var written = { responses: 0, perception_iris: 0, interview_optin: 0 };

    // 1. Anonymous main responses tab
    if (payload.response) {
      var respSheet = getOrCreateSheet(ss, "responses", RESPONSE_HEADERS);
      appendObjectRow(respSheet, RESPONSE_HEADERS, payload.response);
      written.responses = 1;
    }

    // 2. IRIS neighbourhood perception tab (one row per selected IRIS)
    if (Array.isArray(payload.iris) && payload.iris.length > 0) {
      var irisSheet = getOrCreateSheet(ss, "perception_iris", IRIS_HEADERS);
      var rows = payload.iris.map(function (item) {
        return IRIS_HEADERS.map(function (key) {
          return sanitizeCell(item[key]);
        });
      });
      irisSheet.getRange(irisSheet.getLastRow() + 1, 1, rows.length, IRIS_HEADERS.length).setValues(rows);
      written.perception_iris = rows.length;
    }

    // 3. Separate optional interview email tab (ONLY written if an email was provided)
    if (payload.interview && payload.interview.email && String(payload.interview.email).trim() !== "") {
      var intSheet = getOrCreateSheet(ss, "interview_optin", INTERVIEW_HEADERS);
      appendObjectRow(intSheet, INTERVIEW_HEADERS, payload.interview);
      written.interview_optin = 1;
    }

    SpreadsheetApp.flush();

    return jsonResponse({
      ok: true,
      response_id: payload.response_id || "",
      written: written
    });
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    console.error("doPost error:", msg, err && err.stack ? err.stack : "");
    return jsonResponse({
      ok: false,
      error: msg
    });
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

function getOrCreateSheet(spreadsheet, name, headers) {
  var sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    var allSheets = spreadsheet.getSheets();
    for (var i = 0; i < allSheets.length; i++) {
      if (allSheets[i].getName().trim().toLowerCase() === name.toLowerCase()) {
        throw new Error("Tab name mismatch: found '" + allSheets[i].getName() + "', expected exact '" + name + "'.");
      }
    }
    sheet = spreadsheet.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else {
    var existing = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(function (h) {
      return String(h).trim();
    });
    var mismatches = [];
    for (var j = 0; j < headers.length; j++) {
      if (existing[j] !== headers[j]) {
        mismatches.push("col " + (j + 1) + ": got '" + existing[j] + "', expected '" + headers[j] + "'");
      }
    }
    if (mismatches.length > 0) {
      throw new Error("Header mismatch in tab '" + name + "' — " + mismatches.slice(0, 5).join("; "));
    }
  }
  return sheet;
}

function appendObjectRow(sheet, headers, obj) {
  var row = headers.map(function (key) {
    return sanitizeCell(obj[key]);
  });
  sheet.appendRow(row);
}

/**
 * Prevents accidental spreadsheet formula execution from free-text inputs.
 */
function sanitizeCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  var str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
