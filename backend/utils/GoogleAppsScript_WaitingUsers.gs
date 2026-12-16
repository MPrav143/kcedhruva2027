/**
 * ============================================================================
 * KALAM 2026 - DEDICATED WAITING USERS GOOGLE APPS SCRIPT
 * ============================================================================
 * 
 * Direct Frontend -> Google Apps Script -> Google Sheet ("waiting users" tab)
 * 
 * SPREADSHEET HEADERS:
 * Timestamp | Full Name | Department | Roll Number | Email ID | Phone Number | College Name | College City | Pass Name | Pass ID
 * 
 * INSTRUCTIONS TO DEPLOY:
 * 1. Open your dedicated Google Sheet (e.g. Waiting Users Sheet)
 * 2. In the Google Sheets menu, click: Extensions > Apps Script
 * 3. Delete any code in Code.gs and paste ALL of this script.
 * 4. Click the blue 'Deploy' button (top-right) > 'New deployment'.
 * 5. Click the Gear icon next to 'Select type' and choose 'Web app'.
 * 6. Set Description: "KALAM 2026 Waiting Users Form Handler"
 * 7. Set 'Execute as': "Me" (your Google account)
 * 8. Set 'Who has access': "Anyone" (CRITICAL for frontend access without Google login)
 * 9. Click 'Deploy', authorize permissions if prompted.
 * 10. COPY the Web App URL (ends with /exec).
 * 11. Add/update the URL in the Admin Portal under "Manage Google Sheets"
 *     or set VITE_WAITING_USERS_SCRIPT_URL in your frontend .env
 * ============================================================================
 */

var SHEET_TAB_NAME = "waiting users";
var EXPECTED_HEADERS = [
  "Timestamp",
  "Full Name",
  "Department",
  "Roll Number",
  "Email ID",
  "Phone Number",
  "College Name",
  "College City",
  "Pass Name",
  "Pass ID"
];

/**
 * Sanitize formula injection characters (=, +, -, @)
 */
function sanitizeCell(val) {
  if (val === null || val === undefined) return "";
  var str = String(val).trim();
  if (/^[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

/**
 * Get or create the "waiting users" sheet tab with formatted headers
 */
function getOrCreateWaitingSheet(spreadsheet) {
  var ss = spreadsheet || SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_TAB_NAME);
  
  if (!sheet) {
    var allSheets = ss.getSheets();
    for (var i = 0; i < allSheets.length; i++) {
      var name = allSheets[i].getName().trim().toLowerCase();
      if (name === "waiting users" || name === "waiting_users" || name === "waitingusers") {
        sheet = allSheets[i];
        break;
      }
    }
  }
  
  var colWidths = [160, 180, 150, 130, 220, 140, 200, 150, 160, 130];
  
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_TAB_NAME);
    sheet.appendRow(EXPECTED_HEADERS);
    var hRange = sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length);
    hRange.setFontWeight("bold");
    hRange.setBackground("#4338CA");
    hRange.setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
    for (var w = 0; w < colWidths.length; w++) {
      sheet.setColumnWidth(w + 1, colWidths[w]);
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(EXPECTED_HEADERS);
    var hRange2 = sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length);
    hRange2.setFontWeight("bold");
    hRange2.setBackground("#4338CA");
    hRange2.setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
    for (var w2 = 0; w2 < colWidths.length; w2++) {
      sheet.setColumnWidth(w2 + 1, colWidths[w2]);
    }
  }
  
  return sheet;
}

/**
 * Core handler to process and append a waiting-user submission
 */
function processSubmission(data) {
  // 1. Validation in memory (before acquiring lock)
  var fullName = sanitizeCell(data.fullName || data["Full Name"] || "");
  var department = sanitizeCell(data.department || data["Department"] || "");
  var rollNumber = sanitizeCell(data.rollNumber || data["Roll Number"] || "");
  var email = sanitizeCell(data.email || data["Email ID"] || data["Email"] || "").toLowerCase();
  var phone = sanitizeCell(data.phone || data["Phone Number"] || "");
  var collegeName = sanitizeCell(data.collegeName || data["College Name"] || "");
  var collegeCity = sanitizeCell(data.collegeCity || data["College City"] || "");
  var passName = sanitizeCell(data.passName || data["Pass Name"] || "");
  var passId = sanitizeCell(data.passId || data["Pass ID"] || "");
  
  if (!fullName) throw new Error("Full Name is required.");
  if (!department) throw new Error("Department is required.");
  if (!rollNumber) throw new Error("Roll Number is required.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Valid Email ID is required.");
  if (!phone || phone.replace(/[\s+-]/g, "").length < 10) throw new Error("Valid Phone Number (at least 10 digits) is required.");
  if (!collegeName) throw new Error("College Name is required.");
  if (!collegeCity) throw new Error("College City is required.");
  
  // 2. Open spreadsheet efficiently (avoid slow openById if container-bound)
  var ss = null;
  var activeSs = null;
  try {
    activeSs = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {}

  if (activeSs && (!data.targetSpreadsheetId || activeSs.getId() === data.targetSpreadsheetId)) {
    ss = activeSs;
  } else if (data.targetSpreadsheetId) {
    try {
      ss = SpreadsheetApp.openById(data.targetSpreadsheetId);
    } catch (e) {
      ss = activeSs;
    }
  } else {
    ss = activeSs;
  }
  
  if (!ss) {
    throw new Error("Could not access Google Spreadsheet. Make sure this script is attached to the Google Sheet or has openById access.");
  }
  
  // 3. Acquire minimal lock only for duplicate check & appendRow
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  
  try {
    var sheet = getOrCreateWaitingSheet(ss);
    
    // Check for recent duplicate (same email & passId in the last 50 rows)
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      var checkRows = Math.min(50, lastRow - 1);
      var startRow = Math.max(2, lastRow - checkRows + 1);
      var dataValues = sheet.getRange(startRow, 1, checkRows, EXPECTED_HEADERS.length).getValues();
      
      for (var r = 0; r < dataValues.length; r++) {
        var existingEmail = String(dataValues[r][4] || "").toLowerCase().trim();
        var existingPassId = String(dataValues[r][9] || "").trim();
        var existingPassName = String(dataValues[r][8] || "").trim();
        
        if (existingEmail === email && (existingPassId === passId || existingPassName === passName)) {
          return {
            status: "success",
            message: "You have already registered your interest for this pass. We will notify you when registration opens!",
            isDuplicate: true,
            spreadsheetTitle: ss.getName(),
            sheetName: sheet.getName()
          };
        }
      }
    }
    
    // Auto timestamp (Asia/Kolkata formatted)
    var timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    
    var newRow = [
      timestamp,
      fullName,
      department,
      rollNumber,
      email,
      phone,
      collegeName,
      collegeCity,
      passName,
      passId
    ];
    
    sheet.appendRow(newRow);
    SpreadsheetApp.flush();
    
    return {
      status: "success",
      message: "Your interest has been registered successfully. We will notify you when registration opens!",
      timestamp: timestamp,
      spreadsheetTitle: ss.getName(),
      sheetName: sheet.getName(),
      rowNumber: sheet.getLastRow()
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Handle POST requests (CORS Simple Request from frontend)
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = {};
    
    try {
      data = JSON.parse(raw);
    } catch (parseErr) {
      if (e && e.parameter) {
        data = e.parameter;
      } else {
        data = {};
      }
    }
    
    // Action 1: Health Check / Test
    if (data.action === "test" || data.action === "test_waiting_sheet") {
      var activeSs = SpreadsheetApp.getActiveSpreadsheet();
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        message: "Waiting Users Google Apps Script is active and connected!",
        spreadsheetTitle: activeSs ? activeSs.getName() : "Unknown",
        sheetName: SHEET_TAB_NAME
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    var result = processSubmission(data);
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.message || err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Handle GET requests (Test health, fallback GET submissions, JSONP)
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var callback = params.callback;
    
    // If submission fields are provided via GET, process it
    if (params.fullName || params.email || params.action === "append_waiting_user") {
      var result = processSubmission(params);
      var output = JSON.stringify(result);
      if (callback) {
        return ContentService.createTextOutput(callback + "(" + output + ")")
          .setMimeType(ContentService.MimeType.JAVASCRIPT);
      }
      return ContentService.createTextOutput(output)
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // Otherwise return online health status
    var activeSs = SpreadsheetApp.getActiveSpreadsheet();
    var health = {
      status: "online",
      service: "KALAM 2026 - Waiting Users Handler",
      spreadsheetTitle: activeSs ? activeSs.getName() : "None",
      targetTab: SHEET_TAB_NAME,
      time: new Date().toISOString()
    };
    
    var healthOutput = JSON.stringify(health);
    if (callback) {
      return ContentService.createTextOutput(callback + "(" + healthOutput + ")")
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService.createTextOutput(healthOutput)
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (err) {
    var errObj = {
      status: "error",
      message: err.message || err.toString()
    };
    var errOutput = JSON.stringify(errObj);
    if (e && e.parameter && e.parameter.callback) {
      return ContentService.createTextOutput(e.parameter.callback + "(" + errOutput + ")")
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService.createTextOutput(errOutput)
      .setMimeType(ContentService.MimeType.JSON);
  }
}
