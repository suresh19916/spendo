// ============================================================
//  SPENDO – Google Apps Script Backend  v3.0
//  Deploy as: Web App → Execute as: Me → Who has access: Anyone
//
//  ALL actions use GET (e.parameter) — reliable cross-origin.
//
//  v3.0 changes (Saving module)
//  ─ New "Saving" sheet for saving transactions
//  ─ addSavingTransaction(): add saving entry
//  ─ getSavingSummary(): total saved, spent from saving, remaining
//  ─ getSavingTransactions(): list saving transactions
//  ─ Salary→Saving overflow: when salary balance exhausted, expense
//    deducted from saving and logged in both sheets
// ============================================================

const SHEET_LOGIN  = "Login";
const SHEET_SAVING = "Saving";
const SHEET_FINANCE = "Finance";   // v4.0 — Finance tab (single storage sheet)
const SHEET_CHIT    = "ChitFunds"; // v4.1 — Finance → Chit Funds
const SHEET_NOTIFY  = "Notifications"; // v4.7 — custom reminders
const SHEET_AUTO    = "AutoExpenses";  // v5.3 — expenses added automatically every month
const SHEET_PUSH    = "PushDevices";   // v5.4 — phones that get app notifications
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ─────────────────────────────────────────────────────────────
//  Cell alignment (v4.3) — every data row in every sheet:
//  numbers and dates centred, text left, empty cells untouched.
// ─────────────────────────────────────────────────────────────
function alignCell(v) {
  if (v === "" || v === null || v === undefined) return "normal";
  return typeof v === "number" || Object.prototype.toString.call(v) === "[object Date]" ? "center" : "left";
}

// Aligns `rows` (already written) starting at sheet row `startRow`
function alignRows(sheet, startRow, rows) {
  if (!rows || !rows.length) return;
  sheet.getRange(startRow, 1, rows.length, rows[0].length)
    .setHorizontalAlignments(rows.map(function(r) { return r.map(alignCell); }));
}

// One-time / repair: re-align the data rows of every sheet (run from the editor).
// Finance and ChitFunds align themselves on every save; Login is left alone.
function alignAllSheets() {
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function(sheet) {
    const name = sheet.getName();
    if (name === SHEET_LOGIN || name === SHEET_FINANCE || name === SHEET_CHIT) return;
    if (name.indexOf("Rent") === 0) return;   // v4.12 — Rentals storage / year sheets format themselves
    const last = sheet.getLastRow(), cols = sheet.getLastColumn();
    if (last < 2 || cols < 1) return;
    alignRows(sheet, 2, sheet.getRange(2, 1, last - 1, cols).getValues());
  });
}

// ─────────────────────────────────────────────────────────────
//  Entry points
// ─────────────────────────────────────────────────────────────

function doGet(e)  { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  const p      = e.parameter || {};
  const action = p.action    || "";

  try {
    if (action === "login") return respond(login(p));

    const auth = validateApiKey(p.apiKey || "");
    if (!auth.valid) return respond({ success: false, error: auth.error });

    switch (action) {
      case "getTransactions":   return respond(getTransactions(p));
      case "addTransaction":    return respond(addTransaction(p));
      case "updateTransaction": return respond(updateTransaction(p));
      case "deleteTransaction": return respond(deleteTransaction(p));
      case "getSummary":        return respond(getSummary(p));
      case "refreshReports":    return respond(refreshReports(p));   // v3.2
      case "refreshAllYears":   return respond(refreshAllYears());   // v3.3
      case "getMasterData":            return respond(getMasterData(p));            // v3.3
      case "migrateLegacyMonthSheets": return respond(migrateLegacyMonthSheets());   // v3.3
      case "cleanupLegacyMonthSheets": return respond(cleanupLegacyMonthSheets());   // v3.4
      case "getAdminReport":          return respond(getAdminReport(p));
      case "getMonthlySummaryReport": return respond(getMonthlySummaryReport(p)); // v2.6
      case "getYearlyReport":         return respond(getYearlyReport(p));         // v5.5
      // v3.0 — Saving module
      case "addSavingTransaction":       return respond(addSavingTransaction(p));
      case "getSavingSummary":             return respond(getSavingSummary(p));
      case "getSavingTransactions":        return respond(getSavingTransactions(p));
      case "getAdminSavingReport":         return respond(getAdminSavingReport(p));
      case "recoverSavingFromSalary":      return respond(recoverSavingFromSalary(p));
      // v4.0 — Finance tab
      case "getFinance":          return respond(getFinance(p));
      case "addFinancePerson":    return respond(saveFinancePerson(p));
      case "updateFinancePerson": return respond(saveFinancePerson(p));
      case "deleteFinancePerson": return respond(deleteFinancePerson(p));
      case "closeFinancePerson":  return respond(closeFinancePerson(p));
      case "saveFinanceMonth":    return respond(saveFinanceMonth(p));
      // v4.1 — Chit Funds
      case "getChits":            return respond(getChits(p));
      case "addChit":             return respond(saveChit(p));
      case "updateChit":          return respond(saveChit(p));
      case "deleteChit":          return respond(deleteChit(p));
      case "saveChitMonth":       return respond(saveChitMonth(p));
      // v4.7 — custom reminders
      case "getNotifications":    return respond(getNotifications(p));
      case "saveNotification":    return respond(saveNotification(p));
      case "deleteNotification":  return respond(deleteNotification(p));
      case "addDefaultNotifications": return respond(addDefaultNotifications(p));   // v4.8
      // v5.4 — app notifications
      case "getPushKey":          return respond(getPushKey());
      case "savePushDevice":      return respond(savePushDevice(p));
      case "deletePushDevice":    return respond(deletePushDevice(p));
      case "testPush":            return respond(testPush(p));
      // v5.3 — monthly auto expenses
      case "getAutoExpenses":     return respond(getAutoExpenses(p));
      case "saveAutoExpense":     return respond(saveAutoExpense(p));
      case "deleteAutoExpense":   return respond(deleteAutoExpense(p));
      // v4.12 — Rentals (House Rent + Water Charges)
      case "getRent":           return respond(getRent(p));
      case "saveHouse":         return respond(saveHouse(p));
      case "deleteHouse":       return respond(deleteHouse(p));
      case "saveRentNote":      return respond(saveRentNote(p));
      case "saveRentPayment":   return respond(saveRentPayment(p));
      case "deleteRentPayment": return respond(deleteRentPayment(p));
      case "saveRentPayTotal":  return respond(saveRentPayTotal(p));
      case "saveWaterBill":     return respond(saveWaterBill(p));
      case "deleteWaterBill":   return respond(deleteWaterBill(p));
      case "closeHouse":        return respond(closeHouse(p));
      default: return respond({ success: false, error: "Unknown action: " + action });
    }
  } catch (err) {
    console.error(action, err && err.stack || err);   // Apps Script > Executions
    return respond({ success: false, error: (err && err.message) || ("Server error in " + action + ": " + err) });
  }
}

function respond(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─────────────────────────────────────────────────────────────
//  Auth
// ─────────────────────────────────────────────────────────────

function login(p) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  let   sheet = ss.getSheetByName(SHEET_LOGIN);
  if (!sheet) sheet = createLoginSheet(ss);

  const data    = sheet.getDataRange().getValues();
  const headers = data[0];

  // Column indices — resolved dynamically so column order in sheet doesn't matter
  const uidIdx    = headers.indexOf("User_ID");
  const nameIdx   = headers.indexOf("Name");
  const pwIdx     = headers.indexOf("Password");
  const keyIdx    = headers.indexOf("API_Key");
  const expIdx    = headers.indexOf("Expire_Date");
  const urlIdx    = headers.indexOf("Script_URL");    // v2.9: optional URL validation column

  if (uidIdx < 0 || pwIdx < 0 || keyIdx < 0 || expIdx < 0) {
    return { success: false, error: "Login sheet columns missing. Re-run setupSpreadsheet()." };
  }

  const userId    = String(p.userId    || "").trim();
  const password  = String(p.password  || "").trim();
  const scriptUrl = String(p.scriptUrl || "").trim();  // v2.9: URL sent by client for validation

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][uidIdx]).trim() !== userId)   continue;
    if (String(data[r][pwIdx]).trim()  !== password) continue;

    // v2.9: validate Script_URL if the column exists and the cell has a value
    if (urlIdx >= 0 && scriptUrl) {
      const sheetUrl = String(data[r][urlIdx] || "").trim();
      if (sheetUrl && sheetUrl !== scriptUrl) {
        return { success: false, error: "Invalid Script URL. Please contact your administrator." };
      }
    }

    // Credentials match — generate key with 30-min expiry
    const apiKey = generateKey();
    const expire = new Date(Date.now() + 30 * 60 * 1000);
    sheet.getRange(r + 1, keyIdx + 1).setValue(apiKey);
    sheet.getRange(r + 1, expIdx + 1).setValue(expire.toISOString());
    addSession(apiKey, expire);

    // Resolve display name: Name column value, fallback to User_ID
    const displayName = (nameIdx >= 0 && String(data[r][nameIdx]).trim())
      ? String(data[r][nameIdx]).trim()
      : userId;

    // isAdmin: true only for the built-in "admin" User_ID
    const isAdmin = (userId.toLowerCase() === "admin");

    return {
      success   : true,
      apiKey    : apiKey,
      expiresAt : expire.toISOString(),
      name      : displayName,
      isAdmin   : isAdmin
    };
  }
  return { success: false, error: "Invalid User ID or Password." };
}

// Every sign-in has its own key until it expires. The Login sheet holds only the
// latest one, so a second phone signing in used to make the first one's key invalid.
function addSession(apiKey, expire) {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).forEach(function(k) {
    if (k.indexOf("SESS_") === 0 && !(+all[k] > Date.now())) props.deleteProperty(k);
  });
  props.setProperty("SESS_" + apiKey, String(expire.getTime()));
}

function validateApiKey(apiKey) {
  if (!apiKey || apiKey === "undefined" || apiKey === "null") {
    return { valid: false, error: "No API key provided." };
  }
  const until = PropertiesService.getScriptProperties().getProperty("SESS_" + String(apiKey).trim());
  if (until) return +until > Date.now() ? { valid: true } : { valid: false, error: "Session expired. Please log in again." };

  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_LOGIN);
  if (!sheet) return { valid: false, error: "Login sheet not found." };

  const data    = sheet.getDataRange().getValues();
  const headers = data[0];
  const keyIdx  = headers.indexOf("API_Key");
  const expIdx  = headers.indexOf("Expire_Date");

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][keyIdx]).trim() !== String(apiKey).trim()) continue;
    const expireStr = data[r][expIdx];
    if (!expireStr) return { valid: false, error: "API key has no expiry date." };
    const expire = new Date(expireStr);
    if (isNaN(expire.getTime())) return { valid: false, error: "API key expiry date is invalid." };
    if (expire > new Date()) return { valid: true };
    return { valid: false, error: "Session expired. Please log in again." };
  }
  return { valid: false, error: "Invalid API key." };
}

function generateKey() {
  return Utilities.getUuid().replace(/-/g, "");
}

// ─────────────────────────────────────────────────────────────
//  Transaction sheets
//
//  Column layout (v2.2)  — 7 columns
//  0: ID  1: Date  2: Name  3: Type  4: Category  5: Amount  6: Description
//
//  v3.3: sheet tabs are year-scoped, e.g. "May26", "Jun26" — built from
//  monthSheetKey(). p.month from the client is always the bare month name
//  ("May"); p.year is optional and defaults to the current year, since the
//  client has no year selector yet. addTransaction always derives both
//  from the transaction's own date, so back-dated entries land correctly.
// ─────────────────────────────────────────────────────────────

function monthSheetKey(month, year) {
  return month + String(year).slice(-2);
}

function resolveYear(p) {
  return (p && p.year) ? parseInt(p.year, 10) : new Date().getFullYear();
}

// v3.5 — physical in-sheet "Over Usage" divider. Transactions run in
// CreatedAt order; once running balance would go negative, the expense
// that tips it is split into a covered portion (stays above the divider,
// uses up the last of the budget) + an excess portion (goes below the
// divider) — so the divider section total always exactly equals the
// month's real overuse deficit, matching Master_<year>. Both halves keep
// the original transaction's ID, so a merge pass reunites them into one
// row again before any lookup-by-ID (update/delete) or future rebuild.
// A later Income transaction pays down the oldest over-usage rows first
// (whole rows only, no further splitting) and those rows move back above
// the divider — the divider itself just naturally ends up further down.
const OVER_USAGE_DIVIDER_TEXT = "---------------- Over Usage Of Expenses ----------------";
const MONTH_SHEET_COLS = 8;

// Collapses rows that share an ID (i.e. a previously split transaction)
// back into one row, summing the Amount column. First-seen row supplies
// all other fields. Input/output are plain row arrays (no header).
function mergeDuplicateIdRows(rows) {
  const byId = {};
  const order = [];
  rows.forEach(function(row) {
    const id = String(row[0]);
    if (byId[id]) {
      byId[id][5] = (parseFloat(byId[id][5]) || 0) + (parseFloat(row[5]) || 0);
    } else {
      byId[id] = row.slice();
      order.push(id);
    }
  });
  return order.map(function(id) { return byId[id]; });
}

// Physically merges any split-transaction row pairs in the sheet back into
// single rows. Call this BEFORE searching the sheet by ID (update/delete),
// since a split transaction's two halves would otherwise look like a
// duplicate/partial match.
// Returns the merged, no-header row data (row 0 == sheet row 2) so callers
// that already need a fresh read (update/delete) can reuse it instead of
// issuing a second getDataRange() round trip.
function mergeSplitRowsInSheet(sheet) {
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const data   = sheet.getRange(2, 1, lastRow - 1, MONTH_SHEET_COLS).getValues();
  const merged = mergeDuplicateIdRows(data.filter(function(row) { return row[0]; }));

  sheet.getRange(2, 1, lastRow - 1, MONTH_SHEET_COLS).clearContent();
  if (merged.length) sheet.getRange(2, 1, merged.length, MONTH_SHEET_COLS).setValues(merged);
  alignRows(sheet, 2, merged);
  return merged;
}

// Stable sort by CreatedAt ascending — true add order, independent of
// whatever position a row currently sits at in the sheet.
function sortByCreatedAt(txRows) {
  return txRows
    .map(function(row, idx) { return { row: row, idx: idx }; })
    .sort(function(a, b) {
      let ta = a.row[7] ? new Date(a.row[7]).getTime() : NaN;
      let tb = b.row[7] ? new Date(b.row[7]).getTime() : NaN;
      if (isNaN(ta)) ta = a.idx;
      if (isNaN(tb)) tb = b.idx;
      return (ta - tb) || (a.idx - b.idx);
    })
    .map(function(x) { return x.row; });
}

// Single source of truth for the "Over Usage Of Expenses" split: walks
// CreatedAt-ordered rows with a running balance and returns { mainList,
// overList }. An expense that tips the balance negative is split into a
// covered portion (mainList) + excess portion (overList); a later Income
// pays back the oldest overList rows first (whole rows only). Used both to
// physically reorder the month sheet (rebuildMonthSheetOrder) and to
// compute the real overuse category breakdown for reports
// (computeMonthTotals) — so the two never disagree on which transactions
// count as overuse.
function partitionOverUsage(txRows) {
  const mainList = [];
  const overList = [];

  txRows.forEach(function(row) {
    const type   = String(row[3]).trim();
    const amount = parseFloat(row[5]) || 0;

    if (type === "Income") {
      let remaining = amount;
      while (overList.length && remaining > 0) {
        const front    = overList[0];
        const frontAmt = parseFloat(front[5]) || 0;
        if (frontAmt > remaining) break; // no splitting a transaction on the repay path
        remaining -= frontAmt;
        overList.shift();
        mainList.push(front);
      }
      mainList.push(row);
    } else {
      const balance = mainList.reduce(function(sum, r) {
        const t = String(r[3]).trim();
        const a = parseFloat(r[5]) || 0;
        return sum + (t === "Income" ? a : -a);
      }, 0);

      if (balance - amount >= 0) {
        mainList.push(row); // fits entirely within budget
      } else if (balance > 0) {
        // Splits exactly at the boundary: covered portion uses the last of
        // the budget, excess portion is the true overuse amount.
        const covered = row.slice(); covered[5] = balance;
        const excess  = row.slice(); excess[5]  = amount - balance;
        mainList.push(covered);
        overList.push(excess);
      } else {
        overList.push(row); // budget already exhausted — entire expense is overuse
      }
    }
  });

  return { mainList: mainList, overList: overList };
}

function rebuildMonthSheetOrder(sheet) {
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return; // header only, nothing to reorder

  const data = sheet.getRange(2, 1, lastRow - 1, MONTH_SHEET_COLS).getValues();
  let txRows = mergeDuplicateIdRows(data.filter(function(row) { return row[0]; })); // drop old divider/blank rows, reunite any split pairs

  if (!txRows.length) {
    sheet.getRange(2, 1, lastRow - 1, MONTH_SHEET_COLS).clearContent();
    return;
  }

  txRows = sortByCreatedAt(txRows);
  const partitioned = partitionOverUsage(txRows);
  const mainList = partitioned.mainList;
  const overList = partitioned.overList;

  let outRows = mainList.slice();
  let dividerRowNum = -1; // 1-based sheet row, set below if a divider is written
  if (overList.length) {
    const divider = new Array(MONTH_SHEET_COLS).fill("");
    divider[2] = OVER_USAGE_DIVIDER_TEXT; // Name column
    dividerRowNum = mainList.length + 2; // +2: header row + 1-based offset
    outRows = outRows.concat([divider], overList);
  }

  // .clear() (not clearContent()) so any stale highlight from a prior
  // rebuild doesn't linger on a row that's no longer the divider.
  sheet.getRange(2, 1, lastRow - 1, MONTH_SHEET_COLS).clear();
  sheet.getRange(2, 1, outRows.length, MONTH_SHEET_COLS).setValues(outRows);
  alignRows(sheet, 2, outRows);
  if (dividerRowNum > 0) {
    sheet.getRange(dividerRowNum, 1, 1, MONTH_SHEET_COLS)
      .setBackground("#f4cccc") // light red — visually flags overuse
      .setFontWeight("bold")
      .setFontColor("#990000");
  }
}

function getMonthSheet(ss, month, create) {
  let sheet = ss.getSheetByName(month);
  if (!sheet && create) {
    sheet = ss.insertSheet(month);
    // v2.6: 8-column header — CreatedAt added at position 8
    sheet.appendRow(["ID", "Date", "Name", "Type", "Category", "Amount", "Description", "CreatedAt"]);
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 110);
    sheet.setColumnWidth(2, 100);
    sheet.setColumnWidth(3, 120);
    sheet.setColumnWidth(4,  80);
    sheet.setColumnWidth(5, 140);
    sheet.setColumnWidth(6,  90);
    sheet.setColumnWidth(7, 200);
    sheet.setColumnWidth(8, 180);
  }
  return sheet;
}

function getTransactions(p) {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  const month    = p.month    || getCurrentMonth();
  const year     = resolveYear(p);
  // userName filter: empty string means "show all" (admin); any other value = filter by name
  const userFilter = String(p.userName || "").trim();
  const sheet    = ss.getSheetByName(monthSheetKey(month, year)); // read-only — viewing a month must never create its sheet
  const data     = sheet ? sheet.getDataRange().getValues() : [];
  const raw      = [];
  for (let r = 1; r < data.length; r++) {
    if (!data[r][0]) continue;
    // v2.3 user filter — col 2 is Name
    if (userFilter && String(data[r][2]).trim() !== userFilter) continue;
    raw.push(data[r]);
  }
  // An expense that crosses the balance is stored as two rows (covered +
  // Over Usage) with the same ID — the UI shows it as one transaction.
  const rows = mergeDuplicateIdRows(raw).map(rowToObj);
  return { success: true, transactions: rows, month: month };
}

// A save that is slow (or whose reply is lost) used to be sent again — by the
// user tapping Save again or by the browser retrying the GET — and each one
// appended a row. The client now sends its own txId (same on every retry of
// one save); a txId already in the month sheet returns the saved row instead
// of appending. The script lock stops two saves interleaving in
// rebuildMonthSheetOrder (read all rows → clear → write back).
function addTransaction(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return addTransactionLocked(p); }
  finally { lock.releaseLock(); }
}

function addTransactionLocked(p) {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  // FIX: parse the incoming date string and store as formatted YYYY-MM-DD.
  // Using Utilities.formatDate prevents GAS from storing a Date object,
  // which would serialise differently in rowToObj and break Today filter.
  var rawDate    = String(p.date || "").trim();
  var dateObj    = rawDate ? new Date(rawDate) : new Date();
  var tz         = Session.getScriptTimeZone();
  var dateStr    = !isNaN(dateObj.getTime())
    ? Utilities.formatDate(dateObj, tz, "yyyy-MM-dd")
    : Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");

  var month      = MONTHS[!isNaN(dateObj.getTime()) ? dateObj.getMonth() : new Date().getMonth()];
  var txYear     = !isNaN(dateObj.getTime()) ? dateObj.getFullYear() : new Date().getFullYear();
  var sheet      = getMonthSheet(ss, monthSheetKey(month, txYear), true);
  var txId       = String(p.txId || "").trim().toLowerCase();
  var id         = /^[0-9a-f]{8}$/.test(txId) ? txId : Utilities.getUuid().substring(0, 8);
  var amount     = parseFloat(p.amount) || 0;

  // Retry of a save that already went through → no second row
  if (txId && sheet.getLastRow() > 1) {
    var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) return { success: true, id: id, month: month, duplicate: true };
    }
  }

  // 8-column row
  sheet.appendRow([
    id,
    dateStr,                     // always "YYYY-MM-DD" string — never a Date object
    p.userName    || "",
    p.type        || "Expense",
    p.category    || "Other",
    amount,
    p.description || "",
    new Date().toISOString()     // CreatedAt — used for 24-hr edit/delete lock
  ]);

  rebuildMonthSheetOrder(sheet); // v3.5 — re-partition around the Over Usage divider
  refreshReportsQuick({ year: txYear, month: month }); // v4.5 — sheets rewritten in background; v3.3 — keep that year's Master/OverExpense in sync; v3.7 — month scopes the recompute to just this month
  return { success: true, id: id, month: month };
}

function updateTransaction(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return updateTransactionLocked(p); }
  finally { lock.releaseLock(); }
}

function updateTransactionLocked(p) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const month = p.month || getCurrentMonth();
  const year  = resolveYear(p);
  const sheetKey = monthSheetKey(month, year);
  const sheet = ss.getSheetByName(sheetKey);
  if (!sheet) return { success: false, error: "Month sheet '" + sheetKey + "' not found." };

  // v3.7 — reuse merge's own read instead of a second getDataRange() call
  const data = mergeSplitRowsInSheet(sheet); // v3.5 — reunite any split transaction halves before searching by ID; no header, row 0 == sheet row 2
  for (let r = 0; r < data.length; r++) {
    if (String(data[r][0]) !== String(p.id)) continue;

    // Preserve existing Name if caller doesn't supply one
    const nameVal = (p.userName && p.userName.trim())
      ? p.userName.trim()
      : String(data[r][2] || "");

    // Preserve existing CreatedAt — never overwrite on edit
    const createdAt = data[r][7] ? String(data[r][7]) : new Date().toISOString();

    // v3.3: track old vs new year — if the edit moves the date across a
    // year boundary, both years' Master/OverExpense need refreshing.
    const oldYear    = rowYear(data[r]);
    const finalDate  = p.date || data[r][1];
    const finalDateObj = finalDate ? new Date(finalDate) : new Date();
    const newYear    = !isNaN(finalDateObj.getTime()) ? finalDateObj.getFullYear() : oldYear;

    // 8-column update
    sheet.getRange(r + 2, 1, 1, 8).setValues([[
      p.id,
      p.date        || data[r][1],
      nameVal,
      p.type        || data[r][3],
      p.category    || data[r][4],
      parseFloat(p.amount) || 0,
      p.description !== undefined ? p.description : data[r][6],
      createdAt
    ]]);
    rebuildMonthSheetOrder(sheet); // v3.5 — re-partition around the Over Usage divider
    refreshReportsQuick({ year: newYear, month: month }); // v4.5 — sheets rewritten in background; v3.3 — keep that year's Master/OverExpense in sync; v3.7 — month scopes the recompute to just this month
    if (oldYear && oldYear !== newYear) refreshReportsQuick({ year: oldYear, month: month });
    return { success: true };
  }
  return { success: false, error: "Transaction ID '" + p.id + "' not found in " + sheetKey + "." };
}

function deleteTransaction(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return deleteTransactionLocked(p); }
  finally { lock.releaseLock(); }
}

function deleteTransactionLocked(p) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const month = p.month || getCurrentMonth();
  const year  = resolveYear(p);
  const sheetKey = monthSheetKey(month, year);
  const sheet = ss.getSheetByName(sheetKey);
  if (!sheet) return { success: false, error: "Month sheet '" + sheetKey + "' not found." };

  // v3.7 — reuse merge's own read instead of a second getDataRange() call
  const data = mergeSplitRowsInSheet(sheet); // v3.5 — reunite any split transaction halves before searching by ID; no header, row 0 == sheet row 2
  for (let r = 0; r < data.length; r++) {
    if (String(data[r][0]) === String(p.id)) {
      const delYear = rowYear(data[r]) || new Date().getFullYear();
      sheet.deleteRow(r + 2);
      rebuildMonthSheetOrder(sheet); // v3.5 — re-partition around the Over Usage divider
      refreshReportsQuick({ year: delYear, month: month }); // v4.5 — sheets rewritten in background; v3.3 — keep that year's Master/OverExpense in sync; v3.7 — month scopes the recompute to just this month
      return { success: true };
    }
  }
  return { success: false, error: "Transaction ID '" + p.id + "' not found." };
}

function getSummary(p) {
  const ss         = SpreadsheetApp.getActiveSpreadsheet();
  const month      = p.month || getCurrentMonth();
  const year       = resolveYear(p);
  const userFilter = String(p.userName || "").trim();

  // ── Current month ───────────────────────────────────────────
  const sheet = ss.getSheetByName(monthSheetKey(month, year)); // read-only — viewing a month must never create its sheet
  const data  = sheet ? sheet.getDataRange().getValues() : [];

  let income = 0, expense = 0;
  const catMap = {};

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    if (userFilter && String(row[2]).trim() !== userFilter) continue;
    const type   = String(row[3]).trim();
    const cat    = String(row[4]).trim();
    const amount = parseFloat(row[5]) || 0;
    if (type === "Income")  income  += amount;
    if (type === "Expense") expense += amount;
    if (type === "Expense") catMap[cat] = (catMap[cat] || 0) + amount;
  }

  // ── Cumulative carried balance (ALL months before current) ──
  // Walk Jan → month-before-current, sum each month's net,
  // skip months with no sheet or no data.
  // Business rule (v3.2): full monthly balance carries forward, including
  // deficits — an overspend month reduces the following month's opening
  // balance instead of being absorbed silently.
  const curIdx           = MONTHS.indexOf(month);
  const monthlyBreakdown = [];   // [{month, balance, carried}] for popup
  let   carriedBalance   = 0;

  for (let i = 0; i < curIdx; i++) {
    const mName  = MONTHS[i];
    const mSheet = ss.getSheetByName(monthSheetKey(mName, year));
    if (!mSheet) continue;

    const mData = mSheet.getDataRange().getValues();
    let mInc = 0, mExp = 0, hasData = false;

    for (let r = 1; r < mData.length; r++) {
      const row = mData[r];
      if (!row[0]) continue;
      if (userFilter && String(row[2]).trim() !== userFilter) continue;
      const type   = String(row[3]).trim();
      const amount = parseFloat(row[5]) || 0;
      if (type === "Income")  { mInc += amount; hasData = true; }
      if (type === "Expense") { mExp += amount; hasData = true; }
    }

    if (hasData) {
      const mBal    = mInc - mExp;
      const carried = mBal; // v3.2: deficit carries too, no clamp
      carriedBalance += carried;
      monthlyBreakdown.push({ month: mName, balance: mBal, carried: carried });
    }
  }

  const currentBalance = income - expense;
  const netBalance     = carriedBalance + currentBalance;

  // ── Budget % (current month only) ──────────────────────────
  const topCategories = Object.entries(catMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(function(e) { return { name: e[0], amount: e[1] }; });

  const budget     = p.budget ? parseFloat(p.budget) : income;
  const budgetUsed = budget > 0
    ? Math.round((expense / budget) * 100)
    : (expense > 0 ? 100 : 0);

  return {
    success          : true,
    month            : month,
    income           : income,
    expense          : expense,
    balance          : currentBalance,
    carriedBalance   : carriedBalance,   // sum of ALL months before current
    monthlyBreakdown : monthlyBreakdown, // array for popup detail view
    netBalance       : netBalance,
    budgetUsed       : budgetUsed,
    topCategories    : topCategories
  };
}

// ─────────────────────────────────────────────────────────────
//  Admin Report  (v2.4)
//  Returns per-user income/expense/balance summary + full
//  transaction list for a given month.  Admin-only by convention
//  (API key is validated above; frontend restricts the button).
// ─────────────────────────────────────────────────────────────

function getAdminReport(p) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const month = p.month || getCurrentMonth();
  const year  = resolveYear(p);
  const sheet = ss.getSheetByName(monthSheetKey(month, year)); // read-only — viewing a month must never create its sheet
  const data  = sheet ? sheet.getDataRange().getValues() : [];

  // Map: name → { income, expense, transactions[] }
  const userMap = {};

  // Reunite split rows (covered + Over Usage halves share an ID) so each
  // transaction is listed once; totals are unchanged by the merge.
  const txRows = mergeDuplicateIdRows(data.slice(1).filter(function(row) { return row[0]; }));
  txRows.forEach(function(row) {
    const name   = String(row[2] || "Unknown").trim();
    const type   = String(row[3]).trim();
    const amount = parseFloat(row[5]) || 0;

    if (!userMap[name]) {
      userMap[name] = { name: name, income: 0, expense: 0, transactions: [] };
    }

    if (type === "Income")  userMap[name].income  += amount;
    if (type === "Expense") userMap[name].expense += amount;

    userMap[name].transactions.push(rowToObj(row));
  });

  // Sort transactions newest-first within each user
  const users = Object.values(userMap).map(function(u) {
    u.balance      = u.income - u.expense;
    u.transactions = u.transactions.sort(function(a, b) {
      return new Date(b.date) - new Date(a.date);
    });
    return u;
  });

  // Sort users alphabetically
  users.sort(function(a, b) { return a.name.localeCompare(b.name); });

  return { success: true, month: month, users: users };
}
// ─────────────────────────────────────────────────────────────
//  Monthly Summary Report  (v2.6 — admin only)
//  Consolidated all-users income, expense, balance + category
//  breakdown for the selected month.
// ─────────────────────────────────────────────────────────────

function getMonthlySummaryReport(p) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const month = p.month || getCurrentMonth();
  const year  = resolveYear(p);
  const sheet = ss.getSheetByName(monthSheetKey(month, year)); // read-only — viewing a month must never create its sheet
  const data  = sheet ? sheet.getDataRange().getValues() : [];

  let income = 0, expense = 0;
  // catUserMap: { catName: { total: num, users: { userName: num } } }
  const catUserMap = {};

  for (let r = 1; r < data.length; r++) {
    const row    = data[r];
    if (!row[0]) continue;
    const type   = String(row[3]).trim();
    const cat    = String(row[4]).trim();
    const amount = parseFloat(row[5]) || 0;
    const name   = String(row[2] || "Unknown").trim();

    if (type === "Income")  income  += amount;
    if (type === "Expense") {
      expense += amount;
      if (!catUserMap[cat]) catUserMap[cat] = { total: 0, users: {} };
      catUserMap[cat].total += amount;
      catUserMap[cat].users[name] = (catUserMap[cat].users[name] || 0) + amount;
    }
  }

  // Build categories array with per-user breakdown sorted by amount desc
  const categories = Object.entries(catUserMap)
    .map(function(entry) {
      const catName = entry[0];
      const data    = entry[1];
      const users   = Object.entries(data.users)
        .map(function(u) { return { name: u[0], amount: u[1] }; })
        .sort(function(a, b) { return b.amount - a.amount; });
      return { name: catName, amount: data.total, users: users };
    })
    .sort(function(a, b) { return b.amount - a.amount; });

  return {
    success    : true,
    month      : month,
    income     : income,
    expense    : expense,
    balance    : income - expense,
    categories : categories   // each item now includes users[] for drill-down
  };
}

// ─────────────────────────────────────────────────────────────
//  Master + OverExpense Reports  (v3.3 — one pair of sheets per year)
//  Auto-refreshed, for the transaction's own year, after every
//  add/update/delete transaction.
// ─────────────────────────────────────────────────────────────

const SHEET_MASTER_PREFIX      = "Master_";
const SHEET_OVEREXPENSE_PREFIX = "OverExpense_";

function masterSheetName(year)      { return SHEET_MASTER_PREFIX + year; }
function overExpenseSheetName(year) { return SHEET_OVEREXPENSE_PREFIX + year; }

// Year a transaction row belongs to, from its Date column (row[1])
function rowYear(row) {
  if (!row[1]) return null;
  if (Object.prototype.toString.call(row[1]) === "[object Date]") return row[1].getFullYear();
  const y = parseInt(String(row[1]).substring(0, 4), 10);
  return isNaN(y) ? null : y;
}

// Income/expense/category totals for one month, one year (reads the
// year-scoped sheet directly, e.g. "May26")
function computeMonthTotals(ss, month, year) {
  const sheet = ss.getSheetByName(monthSheetKey(month, year));
  let income = 0, expense = 0, hasData = false;
  const catMap = {};
  const overCatMap = {};
  if (!sheet) return { income: income, expense: expense, catMap: catMap, overCatMap: overCatMap, hasData: hasData };

  const data = sheet.getDataRange().getValues();
  const txRows = [];
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue; // skips the Over Usage divider row too — it has no id
    if (rowYear(row) !== year) continue; // defensive — sheet is already year-scoped
    hasData = true;
    const type   = String(row[3]).trim();
    const cat    = String(row[4]).trim();
    const amount = parseFloat(row[5]) || 0;
    if (type === "Income")  income += amount;
    if (type === "Expense") {
      expense += amount;
      catMap[cat] = (catMap[cat] || 0) + amount;
    }
    txRows.push(row);
  }

  // Real overuse category breakdown: reunite any split covered/excess
  // halves already sitting in the sheet, then re-run the exact same
  // CreatedAt-ordered partition the sheet's own divider uses, so
  // categoryBreakdown reflects the actual transactions that landed after
  // income ran out — not a proportional slice of every category.
  const overList = partitionOverUsage(sortByCreatedAt(mergeDuplicateIdRows(txRows))).overList;
  overList.forEach(function(row) {
    const cat    = String(row[4]).trim();
    const amount = parseFloat(row[5]) || 0;
    overCatMap[cat] = (overCatMap[cat] || 0) + amount;
  });

  return { income: income, expense: expense, catMap: catMap, overCatMap: overCatMap, hasData: hasData };
}

// Single source of truth for Master/OverExpense/getMasterData — walks
// Jan → uptoIdx (default Dec) of one year and returns per-month figures,
// including the cumulative carry-forward (deficit-inclusive) and cumulative
// overuse (This Month / Previous / Total) so all three consumers stay
// identical. getMasterData passes uptoIdx = the requested month's index so
// it doesn't pay for sheet reads on months after the one being viewed.
function buildYearReport(ss, year, uptoIdx) {
  const lastIdx = (uptoIdx === undefined || uptoIdx === null) ? MONTHS.length - 1 : uptoIdx;
  const rawTotals = [];
  for (let idx = 0; idx <= lastIdx; idx++) rawTotals.push(computeMonthTotals(ss, MONTHS[idx], year));
  return buildYearReportFromRaw(rawTotals, year, uptoIdx);
}

// v3.7 — same math as buildYearReport(), but takes already-fetched per-month
// totals instead of reading every month's sheet itself. Lets refreshReports()
// patch just the one changed month's totals and recompute the cumulative
// carry-forward/overuse chain in memory, instead of re-reading all 12 month
// sheets on every single transaction edit.
function buildYearReportFromRaw(rawTotals, year, uptoIdx) {
  let carried           = 0;
  let cumulativeOveruse = 0;
  const monthly = [];
  const lastIdx = (uptoIdx === undefined || uptoIdx === null) ? MONTHS.length - 1 : uptoIdx;

  for (let idx = 0; idx <= lastIdx; idx++) {
    const month = MONTHS[idx];
    const t       = rawTotals[idx] || { income: 0, expense: 0, catMap: {}, overCatMap: {}, hasData: false };
    const balance = t.income - t.expense;
    const excess  = balance > 0 ? balance : 0;
    const overuse = balance < 0 ? -balance : 0;
    carried += balance; // full carry, negative included

    const previousOveruse = cumulativeOveruse;
    let thisMonthOveruse = 0;
    let categoryBreakdown = [];

    if (overuse > 0) {
      thisMonthOveruse = overuse;
      cumulativeOveruse += overuse;

      // Real overuse categories only — the actual transactions that landed
      // after income ran out (t.overCatMap), not every category scaled down
      // by its share of the month's total spend.
      categoryBreakdown = Object.entries(t.overCatMap || {})
        .map(function(e) { return { name: e[0], amount: e[1] }; })
        .sort(function(a, b) { return b.amount - a.amount; });
    }

    monthly.push({
      month: month, year: year,
      income: t.income, expense: t.expense, balance: balance,
      excess: excess, overuse: overuse, carriedForward: carried,
      thisMonthOveruse: thisMonthOveruse,
      previousOveruse: previousOveruse,
      totalOveruse: cumulativeOveruse,
      categoryBreakdown: categoryBreakdown,
      catMap: t.catMap, // v3.6 — full month category totals, for Summary_<year>
      hasData: t.hasData // v3.7 — no transactions this month; Master_/Summary_ skip rendering it
    });
  }

  return monthly;
}

// Rebuilds Master_<year>: a divider row per month, followed by Income /
// Expense / Balance / Excess / Overuse / CarriedForward / This Month
// Overuse / Previous Overuse / Total Overuse as label:value rows.
// v3.6 — CacheService wrapper around buildYearReport(). Every mutation
// already recomputes the full year via refreshReports(); caching that
// result means getMasterData() (and any other reader) can reuse it
// instead of re-reading every month's sheet from scratch on every call.
function yearReportCacheKey(year) { return "yearReport_v2_" + year; }

function cacheYearReport(year, monthly) {
  try {
    CacheService.getScriptCache().put(yearReportCacheKey(year), JSON.stringify(monthly), 21600); // 6h, the max
  } catch (e) { /* payload too large for cache — callers still work, just uncached */ }
}

function getYearReportCached(ss, year, forceRecompute) {
  if (!forceRecompute) {
    try {
      const cached = CacheService.getScriptCache().get(yearReportCacheKey(year));
      if (cached) return JSON.parse(cached);
    } catch (e) { /* fall through to recompute */ }
  }
  const monthly = buildYearReport(ss, year);
  cacheYearReport(year, monthly);
  return monthly;
}

// v3.7 — per-month raw totals (income/expense/catMap/hasData), cached
// separately from the derived `monthly` report so a single-month edit can
// patch just its own entry instead of re-reading all 12 month sheets.
function rawTotalsCacheKey(year) { return "rawTotals_v2_" + year; }

function cacheRawTotals(year, rawTotals) {
  try {
    CacheService.getScriptCache().put(rawTotalsCacheKey(year), JSON.stringify(rawTotals), 21600); // 6h, the max
  } catch (e) { /* payload too large for cache — callers still work, just uncached */ }
}

function getRawTotalsCached(ss, year) {
  try {
    const cached = CacheService.getScriptCache().get(rawTotalsCacheKey(year));
    if (cached) return JSON.parse(cached);
  } catch (e) { /* fall through to recompute */ }
  const rawTotals = MONTHS.map(function(m) { return computeMonthTotals(ss, m, year); });
  cacheRawTotals(year, rawTotals);
  return rawTotals;
}

function refreshMasterSheet(ss, year, monthly) {
  let sheet = ss.getSheetByName(masterSheetName(year));
  if (!sheet) sheet = ss.insertSheet(masterSheetName(year));
  sheet.clear();
  sheet.appendRow(["Month / Field", "Amount"]);
  sheet.setFrozenRows(1);

  monthly = monthly || getYearReportCached(ss, year, true);
  const rows = [];
  const dividerRows = []; // sheet row numbers (1-based) holding a month divider
  monthly.forEach(function(m) {
    if (!m.hasData) return; // no transactions this month — skip, don't render an empty entry

    dividerRows.push(rows.length + 2); // +2: header row + 1-based offset
    rows.push(["-------- " + m.month + " --------", ""]);
    rows.push(["Income", m.income]);
    rows.push(["Expense", m.expense]);
    rows.push(["Balance", m.balance]);
    rows.push(["Excess", m.excess]);
    rows.push(["Overuse", m.overuse]);
    rows.push(["CarriedForward", m.carriedForward]);
    rows.push(["This Month Overuse", m.thisMonthOveruse]);
    rows.push(["Previous Overuse", m.previousOveruse]);
    rows.push(["Total Overuse", m.totalOveruse]);
    rows.push(["", ""]); // spacer between months
  });
  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  alignRows(sheet, 2, rows);
  highlightDividerRows(sheet, dividerRows, "#c9daf8"); // v3.6 — month divider highlight (light blue)

  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidth(2, 130);
}

// Rebuilds OverExpense_<year>: a divider row per month where expense >
// income. Category amounts shown are the real transactions that landed
// after income ran out (see partitionOverUsage/computeMonthTotals's
// overCatMap) — not the month's full category spend, and not a
// proportional slice of every category.
function refreshOverExpenseSheet(ss, year, monthly) {
  let sheet = ss.getSheetByName(overExpenseSheetName(year));
  if (!sheet) sheet = ss.insertSheet(overExpenseSheetName(year));
  sheet.clear();
  sheet.appendRow(["Month / Category", "Amount"]);
  sheet.setFrozenRows(1);

  monthly = monthly || getYearReportCached(ss, year, true);
  const rows = [];
  const dividerRows = []; // sheet row numbers (1-based) holding a month divider
  monthly.forEach(function(m) {
    if (m.thisMonthOveruse <= 0) return; // month within income — nothing to log

    dividerRows.push(rows.length + 2); // +2: header row + 1-based offset
    rows.push(["-------- " + m.month + " --------", ""]);
    m.categoryBreakdown.forEach(function(c) { rows.push([c.name, c.amount]); });
    rows.push(["This Month Overuse", m.thisMonthOveruse]);
    rows.push(["Previous Overuse", m.previousOveruse]);
    rows.push(["Total Overuse", m.totalOveruse]);
    rows.push(["", ""]); // spacer between months
  });

  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  alignRows(sheet, 2, rows);
  highlightDividerRows(sheet, dividerRows, "#f4cccc"); // v3.6 — month divider highlight (light red, overuse context)
  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidth(2, 130);
}

const SHEET_SUMMARY_PREFIX = "Summary_";
function summarySheetName(year) { return SHEET_SUMMARY_PREFIX + year; }

// Rebuilds Summary_<year>: every month (regardless of overuse), a divider
// row, then Income / Expense totals, then that month's FULL category
// breakdown (not scaled to just the excess portion, unlike OverExpense_).
function refreshSummarySheet(ss, year, monthly) {
  let sheet = ss.getSheetByName(summarySheetName(year));
  if (!sheet) sheet = ss.insertSheet(summarySheetName(year));
  sheet.clear();
  sheet.appendRow(["Month / Category", "Amount"]);
  sheet.setFrozenRows(1);

  monthly = monthly || getYearReportCached(ss, year, true);
  const rows = [];
  const dividerRows = []; // sheet row numbers (1-based) holding a month divider

  monthly.forEach(function(m) {
    if (!m.hasData) return; // no transactions this month — skip, don't render an empty entry

    dividerRows.push(rows.length + 2); // +2: header row + 1-based offset
    rows.push(["-------- " + m.month + " --------", ""]);
    rows.push(["Income", m.income]);
    rows.push(["Expense", m.expense]);

    const catMap = m.catMap || {};
    Object.entries(catMap)
      .sort(function(a, b) { return b[1] - a[1]; })
      .forEach(function(e) { rows.push([e[0], e[1]]); });

    rows.push(["", ""]); // spacer between months
  });

  if (rows.length) sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  alignRows(sheet, 2, rows);
  highlightDividerRows(sheet, dividerRows, "#c9daf8"); // v3.6 — month divider highlight (light blue, same as Master_)
  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidth(2, 130);
}

// v3.6 — bolds + colors the background of given 1-based row numbers across
// columns A:B, used to make divider rows (month headers, Over Usage marker)
// stand out visually in Master/OverExpense/monthly sheets.
function highlightDividerRows(sheet, rowNumbers, bgColor) {
  rowNumbers.forEach(function(rowNum) {
    sheet.getRange(rowNum, 1, 1, 2)
      .setBackground(bgColor)
      .setFontWeight("bold");
  });
}

// Manual trigger action ("refreshReports", optional p.year) + called
// automatically after every transaction mutation, scoped to that
// transaction's own year, so Master_<year>/OverExpense_<year>/Summary_<year>
// stay in sync.
// v3.7 — perf: when p.month is given (every add/update/delete call passes
// it), only that one month's sheet gets re-read; the other 11 months' totals
// come from cache and the cumulative carry-forward/overuse chain is
// recomputed in memory. Cuts a single-transaction edit from 12 month-sheet
// reads down to 1. p.month omitted (maintenance/backfill callers) still does
// the full 12-sheet rebuild.
function refreshReports(p) {
  const ss   = SpreadsheetApp.getActiveSpreadsheet();
  const year = resolveYear(p);
  let rawTotals;

  if (p && p.month) {
    rawTotals = getRawTotalsCached(ss, year);
    const idx = MONTHS.indexOf(p.month);
    if (idx >= 0) rawTotals[idx] = computeMonthTotals(ss, p.month, year); // re-read only the changed month
  } else {
    rawTotals = MONTHS.map(function(m) { return computeMonthTotals(ss, m, year); }); // no month scope given — full recompute
  }
  cacheRawTotals(year, rawTotals); // keep raw-totals cache consistent for the next month-scoped call

  const monthly = buildYearReportFromRaw(rawTotals, year);
  cacheYearReport(year, monthly);
  writeReportSheets(ss, year, monthly);
  return { success: true, year: year };
}

function writeReportSheets(ss, year, monthly) {
  refreshMasterSheet(ss, year, monthly);
  refreshOverExpenseSheet(ss, year, monthly);
  refreshSummarySheet(ss, year, monthly);
}

// v4.5 — used by add/update/delete. Rewriting Master_/OverExpense_/Summary_
// (dozens of sheet writes) was most of a save's time, and the API never reads
// those sheets — only people do. So a save just patches the report caches
// and marks the year dirty; flushReportSheets() (5-min trigger, installed by
// installTriggers()) rewrites the sheets. Until that trigger exists, the
// sheets are still written inline as before.
function refreshReportsQuick(p) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("REPORT_FLUSH") !== "on") return refreshReports(p);

  const ss = SpreadsheetApp.getActiveSpreadsheet(), year = resolveYear(p);
  const rawTotals = getRawTotalsCached(ss, year);
  const idx = MONTHS.indexOf(p.month);
  if (idx >= 0) rawTotals[idx] = computeMonthTotals(ss, p.month, year);
  cacheRawTotals(year, rawTotals);
  cacheYearReport(year, buildYearReportFromRaw(rawTotals, year));

  const dirty = String(props.getProperty("REPORTS_DIRTY") || "").split(",").filter(String);
  if (dirty.indexOf(String(year)) < 0) {
    dirty.push(String(year));
    props.setProperty("REPORTS_DIRTY", dirty.join(","));
  }
  return { success: true, year: year };
}

// 5-minute trigger: full recompute + rewrite of every year marked dirty
function flushReportSheets() {
  const props = PropertiesService.getScriptProperties();
  const years = String(props.getProperty("REPORTS_DIRTY") || "").split(",").filter(String);
  if (!years.length) return;
  props.deleteProperty("REPORTS_DIRTY");
  years.forEach(function(y) { refreshReports({ year: parseInt(y, 10) }); });
}

// v3.3 — available to ALL logged-in users (not admin-gated): returns the
// Master card + OverExpense card data for one month, for the "Master Data"
// report screen. p.month bare name (e.g. "May"), p.year optional (default
// current year). v3.6: reuses the cache refreshReports() already populated
// on the last transaction mutation instead of re-reading every month's
// sheet — a cache miss (e.g. after a script edit clears it) still works,
// just recomputes the full year once and re-caches it.
function getMasterData(p) {
  const ss      = SpreadsheetApp.getActiveSpreadsheet();
  const month   = p.month || getCurrentMonth();
  const year    = resolveYear(p);
  const monthly = getYearReportCached(ss, year, false);
  const entry   = monthly.filter(function(m) { return m.month === month; })[0];
  if (!entry) return { success: false, error: "Month '" + month + "' not found." };
  return Object.assign({ success: true }, entry);
}

// v5.5 — Yearly Spend Analysis: all users' income and expense per month and
// category for p.year. Without p.year: this year, or the latest year with data.
// previous = the year before, limited to the same months, so that a running
// year is not compared with a full one.
function getYearlyReport(p) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), now = new Date().getFullYear(), found = {};
  const keyPattern = new RegExp("^(" + MONTHS.join("|") + ")(\\d{2})$");
  ss.getSheets().forEach(function(sh) {
    const match = keyPattern.exec(sh.getName());
    if (match) found[2000 + parseInt(match[2], 10)] = true;
  });
  found[now] = true;
  const years = Object.keys(found).map(Number).sort(function(a, b) { return b - a; });
  const has = function(t) { return t.income > 0 || t.expense > 0; };

  let year = parseInt(p.year, 10), raw;
  if (year) raw = getRawTotalsCached(ss, year);
  else {
    const past = years.filter(function(y) { return y <= now; });
    for (let i = 0; i < past.length; i++) {
      year = past[i]; raw = getRawTotalsCached(ss, year);
      if (raw.some(has)) break;
    }
    if (!raw.some(has)) { year = now; raw = getRawTotalsCached(ss, now); }
  }

  let last = -1;
  raw.forEach(function(t, i) { if (has(t)) last = i; });
  let previous = null;
  if (last >= 0 && found[year - 1]) {
    const part = getRawTotalsCached(ss, year - 1).slice(0, last + 1);
    const expense = part.reduce(function(s, t) { return s + t.expense; }, 0);
    if (expense > 0) previous = { year: year - 1, expense: expense, upTo: MONTHS[last] };
  }
  return {
    success: true, year: year, years: years, previous: previous,
    months: raw.map(function(t, i) { return { month: MONTHS[i], income: t.income, expense: t.expense, cats: t.catMap || {} }; })
  };
}

// Scans every sheet whose name matches a month-key pattern (e.g. "May26")
// to discover which years already have data, then rebuilds
// Master_<year>/OverExpense_<year> for each one found. Run once from the
// Apps Script editor (or setupSpreadsheet) to backfill reports.
function refreshAllYears() {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const years = {};
  const keyPattern = new RegExp("^(" + MONTHS.join("|") + ")(\\d{2})$");

  ss.getSheets().forEach(function(sh) {
    const match = keyPattern.exec(sh.getName());
    if (!match) return;
    years[2000 + parseInt(match[2], 10)] = true;
  });

  years[new Date().getFullYear()] = true; // always ensure current year exists

  Object.keys(years).forEach(function(year) {
    refreshReports({ year: parseInt(year, 10) }); // no month — full recompute; also refreshes raw-totals cache
  });

  return { success: true, years: Object.keys(years).map(Number) };
}

// v3.5 — retro-apply the Over Usage divider/reorder to month sheets that
// already had transactions before this feature existed. Safe to re-run;
// rebuildMonthSheetOrder() always recomputes from scratch off CreatedAt.
// Run once from the Apps Script editor after deploying v3.5.
function rebuildAllMonthSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const keyPattern = new RegExp("^(" + MONTHS.join("|") + ")(\\d{2})$");
  const done = [];

  ss.getSheets().forEach(function(sh) {
    if (!keyPattern.test(sh.getName())) return;
    rebuildMonthSheetOrder(sh);
    done.push(sh.getName());
  });

  refreshAllYears(); // Master/OverExpense reports depend on the same totals, keep in sync
  return { success: true, rebuilt: done };
}

// v3.3 — one-time, additive-only migration: copies rows from legacy bare
// month sheets ("Jan", "Feb", ... from before year-scoped sheet names) into
// the correct year-keyed sheet ("Jan26", ...), inferring each row's year
// from its own Date column. Legacy sheets are left completely untouched —
// nothing is deleted or renamed — so existing data can never be lost; this
// only makes it visible to the new year-scoped reports. Safe to re-run:
// rows already copied (matched by ID) are skipped.
function migrateLegacyMonthSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const results = [];

  MONTHS.forEach(function(month) {
    const legacy = ss.getSheetByName(month); // bare "Jan" etc.
    if (!legacy) return;

    const data = legacy.getDataRange().getValues();
    let copied = 0;

    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      if (!row[0]) continue;
      const year   = rowYear(row) || new Date().getFullYear();
      const target = getMonthSheet(ss, monthSheetKey(month, year), true);

      const existingRows = Math.max(target.getLastRow() - 1, 0);
      const existingIds  = existingRows
        ? target.getRange(2, 1, existingRows, 1).getValues().map(function(x) { return String(x[0]); })
        : [];
      if (existingIds.indexOf(String(row[0])) !== -1) continue; // already migrated

      target.appendRow(row);
      copied++;
    }

    if (copied > 0) results.push({ legacySheet: month, rowsCopied: copied });
  });

  refreshAllYears();
  return { success: true, migrated: results };
}

// v3.4 — verify-then-delete cleanup for legacy bare month sheets ("Jan",
// "Feb", ...). For each one: every row's ID must be found in its
// year-keyed sheet (e.g. "Jan26") before that legacy sheet is deleted.
// A sheet with even ONE unmatched row is left completely alone — run
// migrateLegacyMonthSheets() again first if that happens. Fully empty
// legacy sheets (header row only) are deleted immediately since there's
// nothing to lose.
function cleanupLegacyMonthSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const report = [];

  MONTHS.forEach(function(month) {
    const legacy = ss.getSheetByName(month); // bare "Jan" etc.
    if (!legacy) return;

    const data = legacy.getDataRange().getValues();
    const targetIdCache = {}; // year -> Set of IDs already present in "Jan26" etc.
    let checked   = 0;
    let allFound  = true;
    let missingId = null;

    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      if (!row[0]) continue;
      checked++;

      const year = rowYear(row) || new Date().getFullYear();
      if (!targetIdCache[year]) {
        const target = ss.getSheetByName(monthSheetKey(month, year));
        const rows   = target ? Math.max(target.getLastRow() - 1, 0) : 0;
        const ids    = rows ? target.getRange(2, 1, rows, 1).getValues().map(function(x) { return String(x[0]); }) : [];
        targetIdCache[year] = ids;
      }

      if (targetIdCache[year].indexOf(String(row[0])) === -1) {
        allFound  = false;
        missingId = String(row[0]);
        break;
      }
    }

    if (checked === 0) {
      ss.deleteSheet(legacy);
      report.push({ sheet: month, action: "deleted", reason: "was empty" });
    } else if (allFound) {
      ss.deleteSheet(legacy);
      report.push({ sheet: month, action: "deleted", reason: "all " + checked + " rows verified in year-keyed sheet(s)" });
    } else {
      report.push({ sheet: month, action: "kept", reason: "row ID " + missingId + " not found in target sheet — run migrateLegacyMonthSheets() first" });
    }
  });

  return { success: true, report: report };
}

function rowToObj(row) {
  // FIX: row[1] from Google Sheets can be a Date object, not a string.
  // Use Utilities.formatDate for reliable YYYY-MM-DD output.
  var dateStr = "";
  if (row[1]) {
    try {
      // If it's already a proper date object, format it
      if (Object.prototype.toString.call(row[1]) === "[object Date]") {
        dateStr = Utilities.formatDate(row[1], Session.getScriptTimeZone(), "yyyy-MM-dd");
      } else {
        // String — strip any time component
        dateStr = String(row[1]).split("T")[0].trim();
        // If it still looks like a JS date toString(), parse and reformat
        if (dateStr.length > 10) {
          var parsed = new Date(row[1]);
          if (!isNaN(parsed.getTime())) {
            dateStr = Utilities.formatDate(parsed, Session.getScriptTimeZone(), "yyyy-MM-dd");
          }
        }
      }
    } catch(e) {
      dateStr = String(row[1]).split("T")[0];
    }
  }

  return {
    id          : String(row[0]),
    date        : dateStr,
    name        : String(row[2] || ""),
    type        : String(row[3]),
    category    : String(row[4]),
    amount      : parseFloat(row[5]) || 0,
    description : String(row[6] || ""),
    createdAt   : row[7] ? String(row[7]) : ""
  };
}

function getCurrentMonth() {
  return MONTHS[new Date().getMonth()];
}

// ─────────────────────────────────────────────────────────────
//  Saving Module  (v3.0)
//
//  Saving Sheet column layout (10 columns):
//  0: ID  1: Date  2: UserName  3: Bank  4: TxType
//  5: Amount  6: Remark  7: AmountDeductedFromSaving
//  8: RemainingSavingBalance  9: CreatedAt
//
//  TxType values:
//    "Saving"   — user deposits into saving
//    "Expense"  — deduction from saving (overflow from salary)
// ─────────────────────────────────────────────────────────────

function getSavingSheet(ss) {
  let sheet = ss.getSheetByName(SHEET_SAVING);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_SAVING);
    sheet.appendRow([
      "ID", "Date", "UserName", "Bank", "TxType",
      "Amount", "Remark", "AmountDeductedFromSaving",
      "RemainingSavingBalance", "CreatedAt", "Category"
    ]);
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1,  110); // ID
    sheet.setColumnWidth(2,  100); // Date
    sheet.setColumnWidth(3,  120); // UserName
    sheet.setColumnWidth(4,  120); // Bank
    sheet.setColumnWidth(5,   90); // TxType
    sheet.setColumnWidth(6,  100); // Amount
    sheet.setColumnWidth(7,  180); // Remark
    sheet.setColumnWidth(8,  200); // AmountDeductedFromSaving
    sheet.setColumnWidth(9,  200); // RemainingSavingBalance
    sheet.setColumnWidth(10, 180); // CreatedAt
    sheet.setColumnWidth(11, 140); // Category
  }
  return sheet;
}

function savingRowToObj(row) {
  var dateStr = "";
  if (row[1]) {
    try {
      if (Object.prototype.toString.call(row[1]) === "[object Date]") {
        dateStr = Utilities.formatDate(row[1], Session.getScriptTimeZone(), "yyyy-MM-dd");
      } else {
        dateStr = String(row[1]).split("T")[0].trim();
        if (dateStr.length > 10) {
          var parsed = new Date(row[1]);
          if (!isNaN(parsed.getTime())) {
            dateStr = Utilities.formatDate(parsed, Session.getScriptTimeZone(), "yyyy-MM-dd");
          }
        }
      }
    } catch(e) { dateStr = String(row[1]).split("T")[0]; }
  }
  return {
    id                      : String(row[0]),
    date                    : dateStr,
    userName                : String(row[2] || ""),
    bank                    : String(row[3] || ""),
    txType                  : String(row[4] || "Saving"),
    amount                  : parseFloat(row[5]) || 0,
    remark                  : String(row[6] || ""),
    amountDeductedFromSaving: parseFloat(row[7]) || 0,
    remainingSavingBalance  : parseFloat(row[8]) || 0,
    createdAt               : row[9] ? String(row[9]) : "",
    category                : String(row[10] || "")
  };
}

// Compute current saving balance for a user from the Saving sheet
// TxType "Recovery" restores saving balance (auto-recovered when salary income arrives)
function computeSavingBalance(ss, userName) {
  const sheet = getSavingSheet(ss);
  const data  = sheet.getDataRange().getValues();
  let total   = 0;
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    const rowUser = String(row[2] || "").trim();
    if (rowUser !== userName) continue;
    const txType = String(row[4] || "").trim();
    const amount = parseFloat(row[5]) || 0;
    const deducted = parseFloat(row[7]) || 0;
    if (txType === "Saving") {
      total += amount;
    } else if (txType === "Expense") {
      total -= deducted;
    } else if (txType === "Recovery") {
      total += amount;   // Salary recovery restores saving balance
    }
  }
  return total;
}

// ─────────────────────────────────────────────────────────────
//  Salary → Saving Recovery  (v3.1 fix)
//
//  When salary income is added after saving was used to cover
//  overflow expenses, this function auto-recovers (restores) the
//  saving deductions up to the new salary income amount.
//
//  Logic:
//    unrecovered = Σ Expense.deducted − Σ Recovery.amount
//    recoveryAmount = min(salaryIncome, unrecovered)
//    → Append a "Recovery" row to the Saving sheet for recoveryAmount
// ─────────────────────────────────────────────────────────────
function recoverSavingFromSalary(p) {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  const sheet    = getSavingSheet(ss);
  const data     = sheet.getDataRange().getValues();
  const userName = String(p.userName || "").trim();
  const salaryIncome = parseFloat(p.amount) || 0;

  if (salaryIncome <= 0) return { success: true, recovered: 0 };

  // Sum all unrecovered saving expenses
  var totalExpenses   = 0;
  var totalRecoveries = 0;
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    if (!row[0]) continue;
    if (String(row[2] || "").trim() !== userName) continue;
    var txType  = String(row[4] || "").trim();
    var deducted = parseFloat(row[7]) || 0;
    var amount   = parseFloat(row[5]) || 0;
    if (txType === "Expense")  totalExpenses   += deducted;
    if (txType === "Recovery") totalRecoveries += amount;
  }

  var unrecovered = Math.max(0, totalExpenses - totalRecoveries);
  if (unrecovered <= 0) return { success: true, recovered: 0 };

  var recoveryAmount = Math.min(salaryIncome, unrecovered);
  if (recoveryAmount <= 0) return { success: true, recovered: 0 };

  var tz      = Session.getScriptTimeZone();
  var dateStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  var id      = Utilities.getUuid().substring(0, 8);

  // Compute new saving balance after recovery
  var prevBalance = computeSavingBalance(ss, userName);
  var newBalance  = prevBalance + recoveryAmount;

  // Append Recovery row (same 11-column layout as other saving rows)
  const savingRow = [
    id,
    dateStr,
    userName,
    "—",                                      // Bank — not applicable
    "Recovery",                               // TxType
    recoveryAmount,                           // Amount (restored to saving)
    "Auto-recovered from salary income",      // Remark
    0,                                        // AmountDeductedFromSaving (none — this is a credit)
    newBalance,                               // RemainingSavingBalance
    new Date().toISOString(),                 // CreatedAt
    "Salary"                                  // Category
  ];
  sheet.appendRow(savingRow);
  alignRows(sheet, sheet.getLastRow(), [savingRow]);

  return {
    success           : true,
    recovered         : recoveryAmount,
    unrecoveredBefore : unrecovered,
    newSavingBalance  : newBalance
  };
}

// Add a saving deposit or record an expense deducted from saving
function addSavingTransaction(p) {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  const sheet    = getSavingSheet(ss);
  const userName = String(p.userName || "").trim();

  var rawDate  = String(p.date || "").trim();
  var dateObj  = rawDate ? new Date(rawDate) : new Date();
  var tz       = Session.getScriptTimeZone();
  var dateStr  = !isNaN(dateObj.getTime())
    ? Utilities.formatDate(dateObj, tz, "yyyy-MM-dd")
    : Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");

  var id       = Utilities.getUuid().substring(0, 8);
  var amount   = parseFloat(p.amount) || 0;
  var txType   = String(p.txType || "Saving").trim(); // "Saving" or "Expense"
  var bank     = String(p.bank   || "").trim();
  var remark   = String(p.remark || "").trim();
  var category = String(p.category || "").trim();

  // Compute balance before this transaction
  var prevBalance = computeSavingBalance(ss, userName);
  var deducted    = 0;
  var newBalance  = prevBalance;

  if (txType === "Saving") {
    newBalance = prevBalance + amount;
    deducted   = 0;
  } else if (txType === "Expense") {
    deducted   = amount;
    newBalance = prevBalance - amount;
  }

  const savingRow = [
    id,
    dateStr,
    userName,
    bank,
    txType,
    amount,
    remark,
    deducted,
    newBalance,
    new Date().toISOString(),
    category
  ];
  sheet.appendRow(savingRow);
  alignRows(sheet, sheet.getLastRow(), [savingRow]);

  return { success: true, id: id, remainingSavingBalance: newBalance };
}

function getSavingSummary(p) {
  const ss          = SpreadsheetApp.getActiveSpreadsheet();
  const sheet       = getSavingSheet(ss);
  const data        = sheet.getDataRange().getValues();
  const userName    = String(p.userName || "").trim();
  const filterMonth = p.month ? String(p.month).trim() : null; // e.g. "May"
  const filterMonthIdx = filterMonth ? MONTHS.indexOf(filterMonth) : -1;

  var totalSaving   = 0;  // deposits in selected month only (Saving type)
  var totalSpent    = 0;  // gross deductions in selected month only
  var totalRecovery = 0;  // recoveries in selected month only
  var cumSaving     = 0;  // all-time Saving deposits up to and including selected month
  var cumSpent      = 0;  // all-time gross deductions
  var cumRecovery   = 0;  // all-time recoveries (tracked separately — NOT added to cumSaving)
  const catMap      = {}; // category → total expense deducted (month-only)

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    const rowUser = String(row[2] || "").trim();
    if (userName && rowUser !== userName) continue;

    // Parse date to determine which month this row belongs to
    var dateStr = "";
    if (row[1]) {
      try {
        if (Object.prototype.toString.call(row[1]) === "[object Date]") {
          dateStr = Utilities.formatDate(row[1], Session.getScriptTimeZone(), "yyyy-MM-dd");
        } else {
          dateStr = String(row[1]).split("T")[0].trim();
        }
      } catch(e) { dateStr = String(row[1]).split("T")[0]; }
    }
    const txDate     = dateStr ? new Date(dateStr) : null;
    const txMonthIdx = (txDate && !isNaN(txDate.getTime())) ? txDate.getMonth() : -1;

    const txType   = String(row[4] || "").trim();
    const amount   = parseFloat(row[5]) || 0;
    const deducted = parseFloat(row[7]) || 0;
    const category = String(row[10] || "Other").trim() || "Other";

    // Cumulative balance: count all rows up to and including filterMonth
    // Recovery is tracked separately — NOT added to cumSaving to avoid inflating Total Saved
    const inOrBefore = (filterMonthIdx < 0) || (txMonthIdx >= 0 && txMonthIdx <= filterMonthIdx);
    if (inOrBefore) {
      if (txType === "Saving")        cumSaving   += amount;
      else if (txType === "Expense")  cumSpent    += deducted;
      else if (txType === "Recovery") cumRecovery += amount;  // reduces effective deduction; NOT added to savings
    }

    // Month-specific totals: only rows in the exact selected month
    const inMonth = (filterMonthIdx < 0) || (txMonthIdx === filterMonthIdx);
    if (inMonth) {
      if (txType === "Saving") {
        totalSaving += amount;
      } else if (txType === "Expense") {
        totalSpent  += deducted;
        catMap[category] = (catMap[category] || 0) + deducted;
      } else if (txType === "Recovery") {
        totalRecovery += amount;  // month-specific recovery tracked separately
      }
    }
  }

  // Adjust category breakdown to reflect only UNRECOVERED amounts.
  // Recovery rows are not category-specific, so we apply a proportional
  // scale-down across all categories:
  //   scaleFactor = netMonthDeducted / grossMonthDeducted
  // If everything is recovered, all categories collapse to 0 and are hidden.
  var netMonthDeducted = Math.max(0, totalSpent - totalRecovery);
  var adjustedCatMap   = {};
  if (totalSpent > 0) {
    var scaleFactor = netMonthDeducted / totalSpent;
    Object.keys(catMap).forEach(function(cat) {
      var adjusted = Math.round(catMap[cat] * scaleFactor);
      if (adjusted > 0) adjustedCatMap[cat] = adjusted;
    });
  }

  // Build category breakdown array sorted by amount desc (net amounts only)
  const categoryBreakdown = Object.entries(adjustedCatMap)
    .map(function(e) { return { name: e[0], amount: e[1] }; })
    .sort(function(a, b) { return b.amount - a.amount; });

  // Net deducted = gross deductions − recoveries; remaining = savings − net deducted
  var netCumSpent = Math.max(0, cumSpent - cumRecovery);
  var remaining   = cumSaving - netCumSpent;

  return {
    success               : true,
    month                 : filterMonth,
    totalSavingAmount     : totalSaving,
    amountSpentFromSaving : Math.max(0, totalSpent - totalRecovery),  // net deducted this month
    recoveryAmount        : totalRecovery,   // month-specific recovery (shown separately on dashboard)
    remainingSavingBalance: remaining,
    categoryBreakdown     : categoryBreakdown
  };
}

function getAdminSavingReport(p) {
  const ss          = SpreadsheetApp.getActiveSpreadsheet();
  const sheet       = getSavingSheet(ss);
  const data        = sheet.getDataRange().getValues();
  const filterMonth = p.month ? String(p.month).trim() : null;
  const filterMonthIdx = filterMonth ? MONTHS.indexOf(filterMonth) : -1;

  // Map: userName → { totalSaving, totalSpent, remainingBalance, transactions[] }
  const userMap = {};
  const allTxs  = [];

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    const obj  = savingRowToObj(row);
    const name = obj.userName || "Unknown";

    // Month filter
    if (filterMonthIdx >= 0) {
      const txDate = obj.date ? new Date(obj.date) : null;
      if (!txDate || isNaN(txDate.getTime()) || txDate.getMonth() !== filterMonthIdx) continue;
    }

    if (!userMap[name]) {
      userMap[name] = { name: name, totalSaving: 0, totalSpent: 0, totalRecovery: 0, remainingBalance: 0, transactions: [] };
    }

    if (obj.txType === "Saving") {
      userMap[name].totalSaving += obj.amount;
    } else if (obj.txType === "Expense") {
      userMap[name].totalSpent += obj.amountDeductedFromSaving;
    } else if (obj.txType === "Recovery") {
      // Recovery reduces effective deduction — tracked separately, NOT added to totalSaving
      userMap[name].totalRecovery += obj.amount;
    }
    userMap[name].transactions.push(obj);
    allTxs.push(obj);
  }

  const users = Object.values(userMap).map(function(u) {
    u.remainingBalance = u.totalSaving - u.totalSpent + (u.totalRecovery || 0);
    u.transactions = u.transactions.sort(function(a, b) {
      return new Date(b.date) - new Date(a.date);
    });
    return u;
  });
  users.sort(function(a, b) { return a.name.localeCompare(b.name); });
  allTxs.sort(function(a, b) { return new Date(b.date) - new Date(a.date); });

  return { success: true, users: users, transactions: allTxs };
}

function getSavingTransactions(p) {
  const ss          = SpreadsheetApp.getActiveSpreadsheet();
  const sheet       = getSavingSheet(ss);
  const data        = sheet.getDataRange().getValues();
  const userName    = String(p.userName || "").trim();
  const filterMonth = p.month ? String(p.month).trim() : null;
  const filterMonthIdx = filterMonth ? MONTHS.indexOf(filterMonth) : -1;
  const rows        = [];

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    const rowUser = String(row[2] || "").trim();
    if (userName && rowUser !== userName) continue;

    // Month filter
    if (filterMonthIdx >= 0) {
      var dateStr = "";
      if (row[1]) {
        try {
          if (Object.prototype.toString.call(row[1]) === "[object Date]") {
            dateStr = Utilities.formatDate(row[1], Session.getScriptTimeZone(), "yyyy-MM-dd");
          } else {
            dateStr = String(row[1]).split("T")[0].trim();
          }
        } catch(e) { dateStr = String(row[1]).split("T")[0]; }
      }
      const txDate = dateStr ? new Date(dateStr) : null;
      if (!txDate || isNaN(txDate.getTime()) || txDate.getMonth() !== filterMonthIdx) continue;
    }

    rows.push(savingRowToObj(row));
  }

  // Newest first
  rows.sort(function(a, b) { return new Date(b.date) - new Date(a.date); });
  return { success: true, transactions: rows, month: filterMonth };
}

// ─────────────────────────────────────────────────────────────
//  Auto Maintenance  (v3.5 — time-driven trigger, 1st of every month)
//
//  Every 1st of month: ensures current year's Master_<year>/OverExpense_
//  <year>/Summary_<year> exist (so year-start = Jan 1 = also
//  month-start, one trigger covers both), then deletes any month-key
//  sheet ("Jan26" etc.) that has zero transaction rows. v3.8 — no longer
//  pre-creates the current month's own sheet; a month sheet is only ever
//  created by addTransaction() when a real transaction lands in it.
//
//  Run installTriggers() once from the Apps Script editor to activate.
// ─────────────────────────────────────────────────────────────

function monthlyAutoMaintenance() {
  const now   = new Date();
  const year  = now.getFullYear();

  refreshReports({ year: year });    // ensure this year's Master/OverExpense/Summary exist
  cleanupEmptyMonthSheets(null);     // no month sheet is pre-created any more — nothing to skip
}

// Deletes any month-key sheet (e.g. "Jan26") with zero transaction rows.
// skipKey is never touched, even if it's brand new and thus empty.
function cleanupEmptyMonthSheets(skipKey) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const keyPattern = new RegExp("^(" + MONTHS.join("|") + ")(\\d{2})$");

  ss.getSheets().forEach(function(sh) {
    const name = sh.getName();
    if (name === skipKey) return;
    if (!keyPattern.test(name)) return;

    const lastRow = sh.getLastRow();
    if (lastRow < 2) { ss.deleteSheet(sh); return; }

    const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    const hasTx = ids.some(function(r) { return r[0]; });
    if (!hasTx) ss.deleteSheet(sh);
  });
}

// v3.7 — installable onChange trigger: catches manual row deletions made
// directly in the Sheets UI (deleteTransaction() already syncs API-driven
// deletes; onEdit does NOT fire on row delete, onChange does via
// e.changeType === "REMOVE_ROW"). Refreshes Master_<year>/OverExpense_<year>/
// Summary_<year> for whichever year the active month sheet belongs to.
function onChangeSyncReports(e) {
  if (!e || e.changeType !== "REMOVE_ROW") return;

  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  const match = new RegExp("^(" + MONTHS.join("|") + ")(\\d{2})$").exec(sheet.getName());
  if (!match) return; // deletion wasn't on a month sheet — nothing to sync

  refreshReports({ year: 2000 + parseInt(match[2], 10) });
}

// One-time installer — run manually from the Apps Script editor.
function installTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function(t) {
    const fn = t.getHandlerFunction();
    if (fn === "monthlyAutoMaintenance" || fn === "onChangeSyncReports" || fn === "flushReportSheets") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("flushReportSheets")   // v4.5 — background report-sheet rewrite
    .timeBased()
    .everyMinutes(5)
    .create();
  PropertiesService.getScriptProperties().setProperty("REPORT_FLUSH", "on");
  ScriptApp.newTrigger("monthlyAutoMaintenance")
    .timeBased()
    .onMonthDay(1)
    .atHour(0)
    .create();
  ScriptApp.newTrigger("onChangeSyncReports")
    .forSpreadsheet(ss)
    .onChange()
    .create();
}

// ─────────────────────────────────────────────────────────────
//  One-time setup  (run from Apps Script editor)
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
//  Finance tab  (v4.0) — money given at a monthly ROI
//
//  The "Finance" sheet is the only storage. One block per person:
//    Title    : Name                       | H: ID  I: UserName  J: Closed date
//    Details  : Hand Loan Date | date | Principal Amount | amt | Rate Of Interest % | roi
//    Summary  : Monthly Interest | x | Pending Interest | x | Pending Months | x
//    Header   : Month | Interest Amount | Received Interest | Collected Interest
//               | Pending Interest Amount | Transaction Mode | Remarks | H: (month key)
//    Months   : one row per month                      | H: yyyy-MM
//    (blank row between blocks)
//  Columns H:J are hidden. Blocks written before v4.3 have no Collected
//  Interest column (metadata in G:H); the parser reads both and the next
//  write upgrades them. The sheet is parsed on every request and fully
//  rewritten after every change; Summary/Pending cells are recomputed.
//
//  Interest per month = Principal × ROI / 100 (editable per month). The
//  first month falls due one month after the hand loan date. A "No" month
//  adds its interest to Pending, which carries forward. A "Yes" month
//  collects everything pending plus that month, so Pending resets to 0.
//  The next not-yet-due month is listed (upcoming) so it can be updated
//  early; it adds to Pending only once its due date has passed.
//
//  Close Account (v4.11) stamps the close date in J. A closed loan keeps
//  its block in the sheet, stops listing months due after that date, and
//  is left out of the app lists and reminders.
// ─────────────────────────────────────────────────────────────

const FIN_COLS = 10;  // A–G visible, H–J hidden metadata

function finDate(v) {
  const tz = Session.getScriptTimeZone();
  if (Object.prototype.toString.call(v) === "[object Date]") return Utilities.formatDate(v, tz, "yyyy-MM-dd");
  const s = String(v || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : Utilities.formatDate(d, tz, "yyyy-MM-dd");
}

// yyyy-MM cell may come back from Sheets as a Date
function finMonthKey(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM");
  return String(v || "").trim();
}

// Same day-of-month k months later, clamped (31 Jan + 1 → 28/29 Feb)
function finAddMonths(isoDate, k) {
  const p = isoDate.split("-").map(Number);
  const last = new Date(p[0], p[1] - 1 + k + 1, 0).getDate();
  return new Date(p[0], p[1] - 1 + k, Math.min(p[2], last));
}

function finSheetObj(ss) {
  return ss.getSheetByName(SHEET_FINANCE) || ss.insertSheet(SHEET_FINANCE);
}

// Parse the Finance sheet → { persons: [...], months: { "id|yyyy-MM": {...} } }
function parseFinance(ss) {
  const data    = finSheetObj(ss).getDataRange().getValues();
  const persons = [], months = {};
  let cur = null, inTable = false;

  for (let r = 0; r < data.length; r++) {
    const row = data[r];
    const a   = String(row[0] || "").trim();
    const next = data[r + 1] ? String(data[r + 1][0] || "").trim() : "";

    if (a && next === "Hand Loan Date") {             // title row
      const d = data[r + 1];
      // o = 1 when the block has the Collected Interest column (v4.3+)
      const o = data[r + 3] && String(data[r + 3][3] || "").trim() === "Collected Interest" ? 1 : 0;
      cur = {
        o       : o,
        id      : String(row[6 + o] || "").trim() || Utilities.getUuid().substring(0, 8),
        userName: String(row[7 + o] || "").trim(),
        name    : a,
        date    : finDate(d[1]),
        amount  : parseFloat(d[3]) || 0,
        roi     : parseFloat(d[5]) || 0,
        closed  : row[8 + o] ? finDate(row[8 + o]) : ""
      };
      persons.push(cur);
      inTable = false;
      r++;                                            // skip details row
      continue;
    }
    if (!cur) continue;
    if (a === "Month") { inTable = true; continue; }
    if (!a) { inTable = false; continue; }
    if (!inTable) continue;

    const o   = cur.o;
    const key = finMonthKey(row[6 + o]);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const interest = row[1] === "" || row[1] === null ? null : (parseFloat(row[1]) || 0);
    months[cur.id + "|" + key] = {
      // "Yes (with Oct 2026)" marks a month paid with a later one — not a Yes of its own
      received   : /^yes/i.test(String(row[2] || "").trim()) && !/^yes \(with /i.test(String(row[2]).trim()) ? "Yes" : "No",
      interest   : interest,
      transaction: String(row[4 + o] || ""),
      remarks    : String(row[5 + o] || "")
    };
  }
  return { persons: persons, months: months };
}

// "2026-09","2026-10" → "Sep & Oct"; months across years get the year: "Dec 25 & Jan 26"
function finMonthList(keys) {
  const N = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const multiYear = keys[0].substring(0, 4) !== keys[keys.length - 1].substring(0, 4);
  const names = keys.map(function(k) {
    return N[parseInt(k.substring(5), 10) - 1] + (multiYear ? " " + k.substring(2, 4) : "");
  });
  return names.length > 1 ? names.slice(0, -1).join(", ") + " & " + names[names.length - 1] : names[0];
}

// Builds month rows, pending carry-forward and counts for each person
function computeFinance(model) {
  const tz    = Session.getScriptTimeZone();
  const today = new Date(Utilities.formatDate(new Date(), tz, "yyyy-MM-dd") + "T00:00:00");

  model.persons.forEach(function(pr) {
    pr.interest = Math.round(pr.amount * pr.roi) / 100;
    pr.rows = [];
    pr.nextDue = "";
    let pending = 0;
    const closedOn = pr.closed ? new Date(pr.closed + "T00:00:00") : null;
    for (let k = 1; /^\d{4}-\d{2}-\d{2}$/.test(pr.date) && k <= 600; k++) {
      const due      = finAddMonths(pr.date, k);
      if (closedOn && due > closedOn) break;        // closed: nothing falls due after
      const upcoming = due > today;
      if (upcoming) pr.nextDue = Utilities.formatDate(due, tz, "yyyy-MM-dd");
      const key = Utilities.formatDate(due, tz, "yyyy-MM");
      const m   = model.months[pr.id + "|" + key] || { received: "No", transaction: "", remarks: "", interest: null };
      const interest = m.interest === null ? pr.interest : m.interest;
      const label = Utilities.formatDate(due, tz, "MMM yyyy");
      let collected = 0, paidFor = null;
      if (m.received === "Yes") {
        collected = pending + interest; pending = 0;
        // Earlier unpaid months collected together with this one: show them
        // as received (pending 0) and list them all on this month (v4.12)
        const covered = [];
        for (let j = pr.rows.length - 1; j >= 0 && pr.rows[j].received !== "Yes" && !pr.rows[j].coveredBy; j--) covered.unshift(pr.rows[j]);
        if (covered.length) {
          covered.forEach(function(c) { c.coveredBy = label; c.pending = 0; });
          paidFor = finMonthList(covered.map(function(c) { return c.month; }).concat(key));
        }
      }
      else if (!upcoming) pending += interest;
      pr.rows.push({ month: key, label: label,
                     dueDate: Utilities.formatDate(due, tz, "yyyy-MM-dd"), interest: interest,
                     received: m.received, collected: collected, pending: pending, upcoming: upcoming,
                     coveredBy: "", paidFor: paidFor,
                     transaction: m.transaction, remarks: m.remarks });
      if (upcoming) break;
    }
    pr.pending = pending;
    // Unpaid due months since the last "Yes" (a Yes clears everything before it)
    pr.pendingMonths = 0;
    pr.rows.forEach(function(r) {
      if (r.received === "Yes") pr.pendingMonths = 0;
      else if (!r.upcoming) pr.pendingMonths++;
    });
  });
  return model.persons;
}

// Month (data) rows: numbers centred, text left-aligned; other rows untouched.
// Returns one alignment per cell so a single setHorizontalAlignments() call does it.
function dataAlignments(out, dataRows, visibleCols) {
  return out.map(function(row, i) {
    return row.map(function(v, c) {
      return dataRows[i] && c < visibleCols ? alignCell(v) : "normal";
    });
  });
}

function writeFinance(ss, model) {
  const sheet   = finSheetObj(ss);
  const persons = computeFinance(model);
  const out = [], titles = [], infos = [], heads = [], data = {};
  const pad = function(a) { while (a.length < FIN_COLS) a.push(""); return a; };

  persons.forEach(function(pr) {
    titles.push(out.length + 1);
    out.push(pad([pr.name, "", "", "", "", "", "", pr.id, pr.userName, pr.closed || ""]));
    infos.push(out.length + 1);
    out.push(pad(["Hand Loan Date", pr.date, "Principal Amount", pr.amount, "Rate Of Interest %", pr.roi]));
    infos.push(out.length + 1);
    out.push(pad(["Monthly Interest", pr.interest, "Pending Interest", pr.pending,
                  "Pending Months", pr.pendingMonths ? pr.pendingMonths : "No due"]));
    heads.push(out.length + 1);
    out.push(pad(["Month", "Interest Amount", "Received Interest", "Collected Interest", "Pending Interest Amount",
                  "Transaction Mode", "Remarks"]));
    pr.rows.forEach(function(r) {
      data[out.length] = true;
      out.push(pad([r.label, r.interest,
        r.received === "Yes" ? (r.paidFor ? "Yes (" + r.paidFor + ")" : "Yes")
          : r.coveredBy ? "Yes (with " + r.coveredBy + ")" : r.upcoming ? "Due " + r.dueDate : "No",
        r.received === "Yes" ? r.collected : "",
        r.upcoming && r.received !== "Yes" ? "" : r.pending, r.transaction, r.remarks, r.month]));
    });
    out.push(pad([]));
  });

  sheet.getDataRange().breakApart();   // merges from earlier versions
  sheet.clear();
  if (!out.length) return persons;

  // Month labels / keys must stay text — Sheets would turn "Oct 2026" into a date
  sheet.getRange(1, 1, out.length, 1).setNumberFormat("@");
  sheet.getRange(1, 8, out.length, 3).setNumberFormat("@");
  sheet.getRange(1, 1, out.length, FIN_COLS).setValues(out);

  // Batched formatting — a few calls total instead of several per person
  const rows = function(list) { return list.map(function(r) { return "A" + r + ":G" + r; }); };
  if (titles.length) sheet.getRangeList(rows(titles)).setFontWeight("bold").setFontSize(12)
    .setBackground("#1e7d55").setFontColor("#ffffff");
  if (infos.length) {
    sheet.getRangeList(rows(infos)).setBackground("#eef7f2");
    sheet.getRangeList([].concat.apply([], infos.map(function(r) { return ["A" + r, "C" + r, "E" + r]; })))
      .setFontWeight("bold");
  }
  if (heads.length) sheet.getRangeList(rows(heads)).setFontWeight("bold").setBackground("#d9d9d9");
  sheet.getRange(1, 1, out.length, FIN_COLS).setHorizontalAlignments(dataAlignments(out, data, 7));

  // Layout only needs setting once
  // First run, a pre-v4.3 sheet where G was the hidden ID column, or a
  // pre-v4.11 sheet without the hidden Closed column J
  if (!sheet.isColumnHiddenByUser(8) || sheet.isColumnHiddenByUser(7) || !sheet.isColumnHiddenByUser(10)) {
    sheet.showColumns(7);
    [130, 130, 140, 140, 170, 140, 220].forEach(function(w, i) { sheet.setColumnWidth(i + 1, w); });
    sheet.hideColumns(8, 3);
  }
  return persons;
}

// Read-modify-write under a script lock so two saves can't interleave.
// Returns the updated list (filtered by p.listUser) so the client needs
// no second getFinance round trip after a save.
function withFinance(p, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const model = parseFinance(ss);
    const res   = fn(model);
    if (res.success) {
      const listUser = String(p.listUser || "").trim();
      res.persons = writeFinance(ss, model)
        .filter(function(pr) { return !pr.closed && (!listUser || pr.userName === listUser); });
      queueReminderSync();
    }
    return res;
  } finally {
    lock.releaseLock();
  }
}

function getFinance(p) {
  const userFilter = String(p.userName || "").trim();
  const persons = computeFinance(parseFinance(SpreadsheetApp.getActiveSpreadsheet()))
    .filter(function(pr) { return !pr.closed && (!userFilter || pr.userName === userFilter); });
  return { success: true, persons: persons };
}

function saveFinancePerson(p) {
  const name   = String(p.name || "").trim();
  const date   = finDate(p.date);
  const amount = parseFloat(p.amount) || 0;
  const roi    = parseFloat(p.roi) || 0;
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date) || amount <= 0) {
    return { success: false, error: "Person name, hand loan date and principal amount are required." };
  }
  return withFinance(p, function(model) {
    let id = String(p.id || "");
    if (id) {
      const pr = model.persons.find(function(x) { return x.id === id; });
      if (!pr) return { success: false, error: "Person not found." };
      // Months still on the old default amount follow the new principal/ROI
      const oldDefault = Math.round(pr.amount * pr.roi) / 100;
      Object.keys(model.months).forEach(function(k) {
        if (k.indexOf(id + "|") === 0 && model.months[k].interest === oldDefault) model.months[k].interest = null;
      });
      pr.name = name; pr.date = date; pr.amount = amount; pr.roi = roi;
    } else {
      id = Utilities.getUuid().substring(0, 8);
      model.persons.push({ id: id, userName: String(p.userName || "").trim(), name: name, date: date, amount: amount, roi: roi });
    }
    return { success: true, id: id };
  });
}

function deleteFinancePerson(p) {
  const id = String(p.id || "");
  return withFinance(p, function(model) {
    const before = model.persons.length;
    model.persons = model.persons.filter(function(x) { return x.id !== id; });
    if (model.persons.length === before) return { success: false, error: "Person not found." };
    return { success: true };
  });
}

// Close Account: hides the loan from the app; its sheet block stays as is
function closeFinancePerson(p) {
  const id = String(p.id || "");
  return withFinance(p, function(model) {
    const pr = model.persons.find(function(x) { return x.id === id; });
    if (!pr) return { success: false, error: "Person not found." };
    pr.closed = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
    return { success: true };
  });
}

function saveFinanceMonth(p) {
  const id    = String(p.personId || "");
  const month = String(p.month || "").trim();
  if (!id || !/^\d{4}-\d{2}$/.test(month)) return { success: false, error: "Person and month are required." };
  return withFinance(p, function(model) {
    if (!model.persons.some(function(x) { return x.id === id; })) return { success: false, error: "Person not found." };
    model.months[id + "|" + month] = {
      received   : p.received === "Yes" ? "Yes" : "No",
      interest   : p.interest === undefined || p.interest === "" ? null : (parseFloat(p.interest) || 0),
      transaction: String(p.transaction || "").trim(),
      remarks    : String(p.remarks || "").trim()
    };
    return { success: true };
  });
}

// ─────────────────────────────────────────────────────────────
//  Chit Funds  (v4.1)
//
//  The "ChitFunds" sheet is the only storage. One block per chit:
//    Title    : Name                                   | K: ID  L: UserName
//    Details  : Chitty Amount | amt | Start Date | date | Members | n
//    Summary  : Commission | comm | Monthly Due | amt/n | Remain Chits | x
//           or  Monthly Amount | inst | Holding Saving | x | Remain Chits | x
//               (the A label tells the chit type: "commission" | "saving")
//    Header   : Month | Date | Bid Amount | Comm Owner | By Hand
//               | Payable Amount | Remain Chits        | K: (month no.)
//           or  Month | Date | Bid Amount | By Hand | Payable Amount
//               | Bid Interest | Holding Saving | Remain Chits
//               | Interest On | Interest %
//    Months   : one row per month                      | K: 1..n
//               a 2nd chit gets its own row under it   | K: "k.2"
//    (blank row between blocks)
//  Columns K:L are hidden. Parsed on every request, fully rewritten on save.
//
//  Month k falls on start date + (k − 1) months. Entered per month: Bid
//  Amount, and for saving chits optionally Bid Interest and a 2nd Bid.
//  Commission type:
//    Comm Owner     = commission from the chit form (same every month)
//    By Hand        = Chitty Amount − Bid Amount
//    Payable Amount = (Chitty Amount − Bid Amount + Comm) / Members
//    Remain Chits   = Members − k
//  Saving type (no commission, everyone pays in full):
//    By Hand        = Chitty Amount − Bid Amount
//    Payable Amount = Monthly Amount from the chit form
//    Bid Interest   = Interest On × Interest % / 100 (Interest On defaults
//                     to the Holding carried from last month)
//    Holding Saving = last Holding + Bid Interest + Bid
//    2nd chit row (same month): By Hand = Chitty Amount − 2nd Bid, paid
//    out of Holding Saving; Remain Chits drops by one more, so the chit
//    can finish before Members months. Holding may go negative; if it is
//    still negative after the last month, that shortfall ÷ Members is added
//    to the last month's Payable Amount and Holding ends at 0.
//
//  (v4.11) A chit closes on its own once its last month's date has passed:
//  it stays in the sheet but is left out of the app lists and reminders.
// ─────────────────────────────────────────────────────────────

const CHIT_COLS = 12;   // A–J visible, K–L hidden metadata

function chitSheetObj(ss) {
  return ss.getSheetByName(SHEET_CHIT) || ss.insertSheet(SHEET_CHIT);
}

// Parse the ChitFunds sheet → { chits, bids, bids2, interest: {base, pct} } (maps keyed "id|k")
function parseChits(ss) {
  const data  = chitSheetObj(ss).getDataRange().getValues();
  const chits = [], bids = {}, bids2 = {}, interest = {};
  let cur = null, inTable = false;
  const blank = function(x) { return x === "" || x === null; };

  for (let r = 0; r < data.length; r++) {
    const row  = data[r];
    const a    = String(row[0] || "").trim();
    const next = data[r + 1] ? String(data[r + 1][0] || "").trim() : "";

    if (a && next === "Chitty Amount") {              // title row
      const d = data[r + 1], c = data[r + 2] || [];
      cur = {
        id        : String(row[10] || "").trim() || Utilities.getUuid().substring(0, 8),
        userName  : String(row[11] || "").trim(),
        name      : a,
        amount    : parseFloat(d[1]) || 0,
        date      : finDate(d[3]),
        members   : parseInt(d[5], 10) || 0,
        type      : String(c[0] || "").trim() === "Monthly Amount" ? "saving" : "commission",
        commission: 0,
        installment: 0
      };
      if (cur.type === "saving") cur.installment = parseFloat(c[1]) || 0;
      else cur.commission = parseFloat(c[1]) || 0;
      chits.push(cur);
      inTable = false;
      r += 2;                                         // skip details + summary
      continue;
    }
    if (!cur) continue;
    if (a === "Month") { inTable = true; continue; }
    if (!a) { inTable = false; continue; }
    if (!inTable) continue;

    const mk = String(row[10] || "").trim();
    const k  = parseInt(mk, 10);
    if (!k || blank(row[2])) continue;
    const key = cur.id + "|" + k;
    if (/\.2$/.test(mk)) { if (cur.type === "saving") bids2[key] = parseFloat(row[2]) || 0; continue; }
    bids[key] = parseFloat(row[2]) || 0;
    if (cur.type === "saving" && !blank(row[8]) && !blank(row[9]))
      interest[key] = { base: parseFloat(row[8]) || 0, pct: parseFloat(row[9]) || 0 };
  }
  return { chits: chits, bids: bids, bids2: bids2, interest: interest };
}

function computeChits(model) {
  const tz  = Session.getScriptTimeZone();
  const today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const r2  = function(n) { return Math.round(n * 100) / 100; };
  const get = function(o, k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null; };
  model.chits.forEach(function(ch) {
    const n = ch.members, saving = ch.type === "saving";
    ch.monthlyDue = n ? r2(ch.amount / n) : 0;
    ch.rows = [];
    ch.paid = 0;
    ch.holding = 0;
    ch.interest = 0;
    let remain = n, done = 0;
    for (let k = 1; /^\d{4}-\d{2}-\d{2}$/.test(ch.date) && remain > 0 && k <= 600; k++) {
      const due  = finAddMonths(ch.date, k - 1);
      const key  = ch.id + "|" + k;
      const bid  = get(model.bids, key);
      const bid2 = saving && bid !== null ? get(model.bids2, key) : null;
      const ib   = saving && bid !== null ? get(model.interest, key) : null;
      const int  = ib ? r2(ib.base * ib.pct / 100) : null;
      remain = Math.max(0, remain - 1);
      const date  = Utilities.formatDate(due, tz, "yyyy-MM-dd");
      const label = Utilities.formatDate(due, tz, "dd MMM yyyy");
      const row = { month: k, second: false, date: date, label: label,
                    bid: bid, comm: ch.commission, byHand: null, payable: null,
                    carried: ch.holding, interest: int, intBase: ib ? ib.base : null, intPct: ib ? ib.pct : null,
                    holding: null, bid2: bid2, remain: remain };
      if (bid !== null) {
        row.byHand  = r2(ch.amount - bid);
        row.payable = saving ? ch.installment : r2((ch.amount - bid + ch.commission) / n);
        if (saving) {
          ch.holding  = r2(ch.holding + (int || 0) + bid);
          ch.interest = r2(ch.interest + (int || 0));
          row.holding = ch.holding;
        }
        ch.paid += row.payable;
        done++;
      }
      ch.rows.push(row);
      if (bid2 !== null) {                            // 2nd chit, paid from Holding
        remain = Math.max(0, remain - 1);
        ch.holding = r2(ch.holding - (ch.amount - bid2));
        ch.rows.push({ month: k, second: true, date: date, label: label,
                       bid: bid2, comm: 0, byHand: r2(ch.amount - bid2), payable: null,
                       carried: null, interest: null, holding: ch.holding, bid2: null, remain: remain });
        done++;
      }
    }
    // Shortfall left once every chit is taken → recovered in the last Payable
    ch.shortfall = 0;
    const last = ch.rows.filter(function(r) { return !r.second; }).pop();
    if (saving && done >= n && ch.holding < 0 && last && last.payable !== null) {
      ch.shortfall = -ch.holding;
      last.shortfall = ch.shortfall;
      last.payable = r2(last.payable + ch.shortfall / n);
      ch.paid += ch.shortfall / n;
      ch.holding = 0;
      ch.rows[ch.rows.length - 1].holding = 0;
    }
    ch.paid   = r2(ch.paid);
    ch.remain = Math.max(0, n - done);
    // Every month listed (Remain Chits hit 0) and the last one is past
    const end = ch.rows[ch.rows.length - 1];
    ch.closed = !!end && end.remain === 0 && end.date < today;
  });
  return model.chits;
}

function writeChits(ss, model) {
  const sheet = chitSheetObj(ss);
  const chits = computeChits(model);
  const out = [], titles = [], infos = [], heads = [], data = {};
  const pad = function(a) { while (a.length < CHIT_COLS) a.push(""); return a; };
  const v   = function(x) { return x === null ? "" : x; };

  chits.forEach(function(ch) {
    titles.push(out.length + 1);
    out.push(pad([ch.name, "", "", "", "", "", "", "", "", "", ch.id, ch.userName]));
    infos.push(out.length + 1);
    out.push(pad(["Chitty Amount", ch.amount, "Start Date", ch.date, "Members", ch.members]));
    infos.push(out.length + 1);
    const saving = ch.type === "saving";
    out.push(pad(saving
      ? ["Monthly Amount", ch.installment, "Holding Saving", ch.holding, "Remain Chits", ch.remain]
      : ["Commission", ch.commission, "Monthly Due", ch.monthlyDue, "Remain Chits", ch.remain]));
    heads.push(out.length + 1);
    out.push(pad(saving
      ? ["Month", "Date", "Bid Amount", "By Hand", "Payable Amount", "Bid Interest", "Holding Saving",
         "Remain Chits", "Interest On", "Interest %"]
      : ["Month", "Date", "Bid Amount", "Comm Owner", "By Hand", "Payable Amount", "Remain Chits"]));
    ch.rows.forEach(function(r) {
      data[out.length] = true;
      out.push(pad(saving
        ? [r.second ? r.month + " (2nd)" : r.month, r.label, v(r.bid), v(r.byHand), v(r.payable),
           v(r.interest), v(r.holding), r.remain, r.second ? "" : v(r.intBase), r.second ? "" : v(r.intPct),
           r.second ? r.month + ".2" : r.month]
        : [r.month, r.label, v(r.bid), r.comm, v(r.byHand), v(r.payable), r.remain, "", "", "", r.month]));
    });
    out.push(pad([]));
  });

  sheet.clear();
  if (!out.length) return chits;

  // Date labels / keys stay text — Sheets would reparse "05 Oct 2026"
  sheet.getRange(1, 2, out.length, 1).setNumberFormat("@");
  sheet.getRange(1, 11, out.length, 2).setNumberFormat("@");
  sheet.getRange(1, 1, out.length, CHIT_COLS).setValues(out);

  const rows = function(list) { return list.map(function(r) { return "A" + r + ":J" + r; }); };
  if (titles.length) sheet.getRangeList(rows(titles)).setFontWeight("bold").setFontSize(12)
    .setBackground("#1e7d55").setFontColor("#ffffff");
  if (infos.length) {
    sheet.getRangeList(rows(infos)).setBackground("#eef7f2");
    sheet.getRangeList([].concat.apply([], infos.map(function(r) { return ["A" + r, "C" + r, "E" + r]; })))
      .setFontWeight("bold");
  }
  if (heads.length) sheet.getRangeList(rows(heads)).setFontWeight("bold").setBackground("#d9d9d9");
  sheet.getRange(1, 1, out.length, CHIT_COLS).setHorizontalAlignments(dataAlignments(out, data, 10));

  if (!sheet.isColumnHiddenByUser(11)) {
    [90, 110, 110, 110, 120, 110, 120, 100, 110, 90].forEach(function(w, i) { sheet.setColumnWidth(i + 1, w); });
    sheet.hideColumns(11, 2);
  }
  return chits;
}

// Same lock + return-the-list pattern as withFinance
function withChits(p, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const model = parseChits(ss);
    const res   = fn(model);
    if (res.success) {
      const listUser = String(p.listUser || "").trim();
      res.chits = writeChits(ss, model)
        .filter(function(ch) { return !ch.closed && (!listUser || ch.userName === listUser); });
      queueReminderSync();
    }
    return res;
  } finally {
    lock.releaseLock();
  }
}

function getChits(p) {
  const userFilter = String(p.userName || "").trim();
  const chits = computeChits(parseChits(SpreadsheetApp.getActiveSpreadsheet()))
    .filter(function(ch) { return !ch.closed && (!userFilter || ch.userName === userFilter); });
  return { success: true, chits: chits };
}

function saveChit(p) {
  const amount     = parseFloat(p.amount) || 0;
  const date       = finDate(p.date);
  const members    = parseInt(p.members, 10) || 0;
  const type       = p.type === "saving" ? "saving" : "commission";
  const commission = type === "saving" ? 0 : (parseFloat(p.commission) || 0);
  const installment = type === "saving" ? (parseFloat(p.installment) || 0) : 0;
  const name       = String(p.name || "").trim() || ("Chit " + amount);
  if (amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || members < 1 || commission < 0) {
    return { success: false, error: "Chitty amount, date and members are required." };
  }
  if (type === "saving" && installment <= 0) return { success: false, error: "Monthly amount is required." };
  return withChits(p, function(model) {
    let id = String(p.id || "");
    if (id) {
      const ch = model.chits.find(function(x) { return x.id === id; });
      if (!ch) return { success: false, error: "Chit not found." };
      ch.name = name; ch.amount = amount; ch.date = date; ch.members = members;
      ch.type = type; ch.commission = commission; ch.installment = installment;
    } else {
      id = Utilities.getUuid().substring(0, 8);
      model.chits.push({ id: id, userName: String(p.userName || "").trim(), name: name,
                         amount: amount, date: date, members: members, type: type,
                         commission: commission, installment: installment });
    }
    return { success: true, id: id };
  });
}

function deleteChit(p) {
  const id = String(p.id || "");
  return withChits(p, function(model) {
    const before = model.chits.length;
    model.chits = model.chits.filter(function(x) { return x.id !== id; });
    if (model.chits.length === before) return { success: false, error: "Chit not found." };
    return { success: true };
  });
}

// Empty bid clears that month (with its interest and 2nd bid). Saving
// chits may also record Bid Interest and a 2nd Bid; empty = none. A 2nd
// chit may take Holding below 0 (recovered in the last month's Payable).
function saveChitMonth(p) {
  const id = String(p.chitId || "");
  const k  = parseInt(p.month, 10);
  if (!id || !k) return { success: false, error: "Chit and month are required." };
  const num = function(x) { const t = String(x === undefined ? "" : x).trim(); return t === "" ? null : parseFloat(t); };
  return withChits(p, function(model) {
    const ch = model.chits.find(function(x) { return x.id === id; });
    if (!ch) return { success: false, error: "Chit not found." };
    if (k > ch.members) return { success: false, error: "Month is beyond the member count." };
    const key = id + "|" + k;
    const bid = num(p.bid), bid2 = num(p.bid2), base = num(p.intBase), pct = num(p.intPct);
    delete model.bids[key]; delete model.bids2[key]; delete model.interest[key];
    if (bid === null) return { success: true };
    const inRange = function(b) { return !isNaN(b) && b >= 0 && b <= ch.amount; };
    if (!inRange(bid)) return { success: false, error: "Bid must be between 0 and the chitty amount." };
    model.bids[key] = bid;
    if (ch.type === "saving") {
      if (bid2 !== null) {
        if (!inRange(bid2)) return { success: false, error: "2nd bid must be between 0 and the chitty amount." };
        model.bids2[key] = bid2;
      }
      if (base !== null || pct !== null) {
        if (base === null || pct === null || isNaN(base) || isNaN(pct) || base < 0 || pct < 0) {
          return { success: false, error: "Enter interest amount and percentage." };
        }
        if (base && pct) model.interest[key] = { base: base, pct: pct };
      }
    }
    return { success: true };
  });
}

// ─────────────────────────────────────────────────────────────
//  Rentals  (v4.12) — House Rent + Water Charges (Rentals tab)
//
//  Like ChitFunds, the sheets are the only storage: one "Rentals <year>"
//  sheet per year, a block per house with months in that year:
//    Title   : 1*1  Yogendra                         | I: "house"  J: house JSON
//    Info    : Occupied Date | date | Deposit Amount | amt | Rent Monthly | amt
//    Info    : Paint Charge | 1 month rent (amt) | Water / Litre | ₹0.15
//              (closed: … | Closed On | date | Final Return Deposit | amt)
//    Header  : Month | Rent Monthly | Rent Received | Water Amount | Water Received
//              | Pending Rent/Water Amount | Transaction Mode | Remarks
//    Months  : one row per month                    | I: yyyy-MM  J: {p: payments, b: reading}
//    Total   : sums of the month rows
//    (blank row between blocks)
//  A closed house (Close Account) moves to the "Closed Rentals" sheet — one
//  block with all its months — and leaves the year sheets and the app; the
//  new tenant's house takes its place in "Rentals <year>". Till then the
//  house no. stays in the app as "Vacant" (＋ New Tenant prefills it).
//  Sheets are made only for years that have started — a later-year month
//  (advance payment) is kept in the current year's sheet.
//  Columns I:J are hidden and hold every detail (several part payments a
//  month, meter readings, IDs), so A–H are the readable view: parsed from I:J
//  on every request and fully rewritten on save — hand edits in A–H are
//  overwritten; deleting rows (or clearing cell A) deletes that house /
//  month. A house spanning years has a block in each year's sheet; a
//  house with no month yet sits in its start year with no month rows.
//
//  A house lists every month from Start (month of its first due date) till
//  now; once closed, till the close month. A month's rent is the Expected
//  saved with its first payment, else the house's current rent. Water is one
//  bill per meter reading: Usage = Present − Previous, Amount = round(Usage ×
//  Rate). Close Account: Final Return Deposit = Deposit − close month's unpaid
//  rent − unpaid water − Paint (one month's rent) − Other; the close month's
//  unpaid rent and each unpaid water bill are saved as "Deposit" payments. The deposit can come in parts (kind
//  "deposit" payments); Deposit here = the part received.
// ─────────────────────────────────────────────────────────────

const RENT_YEAR_PREFIX  = "Rentals ";
const RENT_CLOSED_SHEET = "Closed Rentals";
const RENT_YEAR_COLS   = 10;   // A–H visible, I–J hidden data
const RENT_MODES       = ["Cash", "UPI", "Bank Transfer", "Cheque", "Deposit", "Other"];

function rentNum(v) { const n = parseFloat(v); return isNaN(n) ? 0 : n; }
function rentId() { return Utilities.getUuid().substring(0, 8); }
function rentNow() { return remToday().slice(0, 7); }
function rentYmAdd(ym, n) {
  const p = ym.split("-").map(Number), t = p[0] * 12 + (p[1] - 1) + n;
  return Math.floor(t / 12) + "-" + ("0" + (t % 12 + 1)).slice(-2);
}
function rentYmLabel(ym) { return MONTHS[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4); }

function rentYearSheets(ss) {
  return ss.getSheets().filter(function(sh) {
    return /^\d{4}$/.test(sh.getName().slice(RENT_YEAR_PREFIX.length)) && sh.getName().indexOf(RENT_YEAR_PREFIX) === 0;
  }).sort(function(a, b) { return a.getName().localeCompare(b.getName()); });
}

// Every sheet holding rentals: the year sheets, then Closed Rentals
function rentDataSheets(ss) {
  const closed = ss.getSheetByName(RENT_CLOSED_SHEET);
  return rentYearSheets(ss).concat(closed ? [closed] : []);
}

// Year sheets (hidden I:J) → { houses, payments, bills }
function rentModel(ss) {
  const houses = {}, payments = {}, bills = {};
  rentDataSheets(ss).forEach(function(sh) {
    let cur = null;
    sh.getDataRange().getValues().forEach(function(row) {
      const key = finMonthKey(row[8]), json = String(row[9] || "");
      // A row whose visible cell A was cleared in the sheet counts as deleted
      // (a cleared title drops the whole house block)
      const shown = String(row[0] === null || row[0] === undefined ? "" : row[0]).trim() !== "";
      if (key === "house" && !shown) { cur = null; return; }
      if (!json || !shown) return;
      let o;
      try { o = JSON.parse(json); } catch (e) { return; }
      if (key === "house") {
        cur = o.id;
        houses[o.id] = o;   // a later year's copy wins
      } else if (cur && /^\d{4}-\d{2}$/.test(key)) {
        (o.p || []).forEach(function(x) { x.houseId = cur; x.month = key; payments[x.id] = x; });
        if (o.b) { o.b.houseId = cur; o.b.month = key; bills[o.b.id] = o.b; }
      }
    });
  });
  const vals = function(map) { return Object.keys(map).map(function(k) { return map[k]; }); };
  return {
    houses: vals(houses).map(function(h) {
      return { id: h.id, userName: h.userName || "", name: h.name || "", tenant: h.tenant || "", phone: h.phone || "", rent: rentNum(h.rent),
        deposit: rentNum(h.deposit), occupied: h.occupied || "", dueDay: parseInt(h.dueDay, 10) || 1, start: h.start || "",
        firstRent: rentNum(h.firstRent),   // > 0: pro-rata rent of the first due month (occupied → first due date)
        active: h.active === "No" ? "No" : "Yes", note: h.note || "", closed: h.closed || null, depTracked: !!h.depTracked,
        rentHistory: Array.isArray(h.rentHistory) ? h.rentHistory : [],
        createdAt: h.createdAt || "" };
    }),
    payments: vals(payments).map(function(x) {
      return { id: x.id, houseId: x.houseId, kind: x.kind === "water" ? "water" : x.kind === "deposit" ? "deposit" : "rent", month: x.month,
        amount: rentNum(x.amount), paidOn: x.paidOn || "", mode: x.mode || "", remarks: x.remarks || "",
        expected: rentNum(x.expected), closeAdj: !!x.closeAdj, collectedBy: String(x.collectedBy || ""),
        adjust: rentNum(x.adjust) };   // balance written off with this payment — settles, not received
    }),
    bills: vals(bills).map(function(b) {
      return { id: b.id, houseId: b.houseId, month: b.month, prev: rentNum(b.prev), present: rentNum(b.present),
        usage: rentNum(b.usage), rate: rentNum(b.rate), amount: rentNum(b.amount) };
    })
  };
}

// The app's view: houses of listUser (all for admin) + their payments / readings
// Closed houses are left out; only their last meter reading is sent (meters),
// so a new tenant's first reading continues from it.
function rentResult(m, listUser) {
  const user = String(listUser || "").trim();
  const mine = m.houses.filter(function(h) { return !user || h.userName === user; });
  const houses = mine.filter(function(h) { return !h.closed; });
  const meters = [];
  mine.filter(function(h) { return h.closed; }).forEach(function(h) {
    const last = m.bills.filter(function(b) { return b.houseId === h.id; })
      .sort(function(a, b) { return b.month.localeCompare(a.month); })[0];
    if (last) meters.push({ name: h.name, tenant: h.tenant, month: last.month, present: last.present });
  });
  // Vacant: a closed house's number with no open house of that number yet —
  // kept in the list so the next tenant moves into the same house no.
  const openNames = {}, vacant = {};
  houses.forEach(function(h) { openNames[h.name.trim().toLowerCase()] = true; });
  mine.filter(function(h) { return h.closed && h.rent > 0; }).forEach(function(h) {
    const key = h.name.trim().toLowerCase(), on = String(h.closed.date || "");
    if (!key || openNames[key] || (vacant[key] && vacant[key].closedOn >= on)) return;
    vacant[key] = { name: h.name, tenant: h.tenant, rent: rentAt(h, rentNow()), dueDay: h.dueDay, closedOn: on,
                    refund: Number(h.closed.refund) || 0 };   // > 0 returned to tenant, < 0 collected from tenant
  });
  // Amount collected from a tenant on close (refund < 0) — counted as rent
  // received in the close month only (kept apart from vacant: a new tenant
  // in the same house no. must not drop it)
  const collected = mine.filter(function(h) { return h.closed && (Number(h.closed.refund) || 0) < 0; }).map(function(h) {
    return { name: h.name, tenant: h.tenant, closedOn: String(h.closed.date || ""), amount: -Number(h.closed.refund) };
  });
  const ids = {};
  houses.forEach(function(h) { ids[h.id] = true; });
  const strip = function(h) { const o = {}; Object.keys(h).forEach(function(k) { if (k !== "createdAt") o[k] = h[k]; }); return o; };
  return {
    houses: houses.map(strip),
    payments: m.payments.filter(function(x) { return ids[x.houseId]; }),
    bills: m.bills.filter(function(b) { return ids[b.houseId]; }),
    meters: meters,
    vacant: Object.keys(vacant).map(function(k) { return vacant[k]; }),
    collected: collected
  };
}

// Read-modify-write under the script lock; on success the storage and the
// year sheets are rewritten and the caller gets the fresh lists back.
function withRent(p, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), m = rentModel(ss);
    const res = fn(m);
    if (!res.success) return res;
    writeRentYearSheets(ss, m);
    const out = rentResult(m, p.listUser);
    res.houses = out.houses; res.payments = out.payments; res.bills = out.bills; res.meters = out.meters; res.vacant = out.vacant; res.collected = out.collected;
    return res;
  } finally {
    lock.releaseLock();
  }
}

function getRent(p) {
  const out = rentResult(rentModel(SpreadsheetApp.getActiveSpreadsheet()), p.listUser);
  return { success: true, houses: out.houses, payments: out.payments, bills: out.bills, meters: out.meters, vacant: out.vacant, collected: out.collected };
}

function saveHouse(p) {
  const h = {
    name: String(p.name || "").trim(), tenant: String(p.tenant || "").trim(),
    rent: rentNum(p.rent), deposit: rentNum(p.deposit), occupied: p.occupied ? finDate(p.occupied) : "",
    phone: String(p.phone || "").replace(/[^\d+]/g, ""),
    dueDay: parseInt(p.dueDay, 10) || 0, start: String(p.start || "").trim(), note: String(p.note || "").trim(),
    firstRent: Math.round(rentNum(p.firstRent))   // 0 = first month at full rent
  };
  if (!h.name) return { success: false, error: "Enter house no." };
  if (h.rent < 0 || h.deposit < 0 || h.firstRent < 0) return { success: false, error: "Amounts can't be negative." };
  if (h.dueDay < 1 || h.dueDay > 31) return { success: false, error: "Due date must be 1 to 31." };
  if (!/^\d{4}-\d{2}$/.test(h.start)) return { success: false, error: "Select due date." };
  const id = String(p.id || "");
  return withRent(p, function(m) {
    const key = h.name.toLowerCase();
    const busy = h.rent > 0 && m.houses.filter(function(x) {
      return x.id !== id && !x.closed && x.rent > 0 && x.name.trim().toLowerCase() === key;
    })[0];
    if (busy) return { success: false, error: busy.name + " is still with " + (busy.tenant || "a tenant") + " — close that account first." };
    if (id) {
      const cur = m.houses.filter(function(x) { return x.id === id; })[0];
      if (!cur) return { success: false, error: "House not found." };
      if (cur.closed) return { success: false, error: "A closed house can't be edited." };
      // Rent changed: new rent from p.rentFrom (default this month) on; earlier
      // months keep the old rent
      // (no rentFrom = rent not changed: keep the stored rent / history)
      const from = /^\d{4}-\d{2}$/.test(p.rentFrom || "") ? p.rentFrom : "";
      if (from && h.rent !== rentAt(cur, from)) {
        const hist = (cur.rentHistory && cur.rentHistory.length ? cur.rentHistory : [{ from: cur.start || from, rent: cur.rent }])
          .filter(function(x) { return x.from < from; });
        hist.push({ from: from, rent: h.rent, note: String(p.rentNote || "").trim() });
        cur.rentHistory = hist;
        h.rent = hist.slice().sort(function(a, b) { return a.from.localeCompare(b.from); })[hist.length - 1].rent;   // latest
      } else {
        h.rent = cur.rent;
      }
      Object.keys(h).forEach(function(k) { cur[k] = h[k]; });
      return { success: true, id: id };
    }
    // depTracked: the deposit is paid in parts (deposit payments); older houses
    // without it count the whole deposit as received
    const nh = Object.assign({ id: rentId(), userName: String(p.userName || "").trim(), active: "Yes", closed: null,
      depTracked: true, createdAt: new Date().toISOString() }, h);
    m.houses.push(nh);
    // deposit given at the start: one or more parts { date, amount }
    let parts = [];
    try { parts = JSON.parse(p.depositParts || "[]"); } catch (e) { parts = []; }
    let left = h.deposit;
    (Array.isArray(parts) ? parts : []).forEach(function(x) {
      const amt = Math.min(rentNum(x.amount), left);
      if (amt <= 0) return;
      left -= amt;
      const on = /^\d{4}-\d{2}-\d{2}$/.test(x.date || "") ? x.date : (h.occupied || remToday());
      // an old tenant's deposit (given before rent is counted) sits in the first rent month's row
      const mon = on.slice(0, 7) < h.start ? h.start : on.slice(0, 7);
      m.payments.push({ id: rentId(), houseId: nh.id, kind: "deposit", month: mon, amount: amt, paidOn: on,
        mode: "Cash", remarks: "Deposit", expected: h.deposit, closeAdj: false });
    });
    return { success: true, id: nh.id };
  });
}

// Add / change the remark of one rent period (rentHistory entry "from") —
// also for rents saved before remarks existed
function saveRentNote(p) {
  const id = String(p.id || ""), from = String(p.from || "").trim(), note = String(p.note || "").trim();
  return withRent(p, function(m) {
    const h = m.houses.filter(function(x) { return x.id === id; })[0];
    if (!h) return { success: false, error: "House not found." };
    if (h.closed) return { success: false, error: "A closed house can't be edited." };
    if (!h.rentHistory || !h.rentHistory.length) h.rentHistory = [{ from: h.start, rent: h.rent }];
    const e = h.rentHistory.filter(function(x) { return x.from === from; })[0];
    if (!e) return { success: false, error: "Rent period not found." };
    e.note = note;
    return { success: true };
  });
}

function deleteHouse(p) {
  const id = String(p.id || "");
  return withRent(p, function(m) {
    if (!m.houses.some(function(x) { return x.id === id; })) return { success: false, error: "House not found." };
    m.houses   = m.houses.filter(function(x) { return x.id !== id; });
    m.payments = m.payments.filter(function(x) { return x.houseId !== id; });
    m.bills    = m.bills.filter(function(x) { return x.houseId !== id; });
    return { success: true };
  });
}

function saveRentPayment(p) {
  const x = {
    houseId: String(p.houseId || ""), kind: p.kind === "water" ? "water" : p.kind === "deposit" ? "deposit" : "rent", month: String(p.month || "").trim(),
    amount: rentNum(p.amount), paidOn: p.paidOn ? finDate(p.paidOn) : "", mode: RENT_MODES.indexOf(p.mode) >= 0 ? p.mode : "Other",
    remarks: String(p.remarks || "").trim(), expected: rentNum(p.expected),
    collectedBy: String(p.collectedBy || "").trim().slice(0, 40)   // who took the money (v4.13)
  };
  if (!/^\d{4}-\d{2}$/.test(x.month)) return { success: false, error: "Month is required." };
  if (x.amount <= 0) return { success: false, error: "Enter amount received." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.paidOn)) return { success: false, error: "Select paid on date." };
  const id = String(p.id || "");
  return withRent(p, function(m) {
    const h = m.houses.filter(function(y) { return y.id === x.houseId; })[0];
    if (!h) return { success: false, error: "House not found." };
    // No more than the month's balance (this payment's old amount freed up when editing)
    // (deposit: one balance for the house, whatever the month)
    const others = m.payments.filter(function(y) {
      return y.houseId === h.id && y.kind === x.kind && (x.kind === "deposit" || y.month === x.month) && y.id !== id;
    });
    const bill = m.bills.filter(function(b) { return b.houseId === h.id && b.month === x.month; })[0];
    const owed = x.kind === "deposit" ? h.deposit
      : x.kind === "water" ? (bill ? bill.amount : 0)
      : (others.length && others[0].expected ? others[0].expected : x.expected || rentOfMonth(h, x.month));
    const left = owed - others.reduce(function(t, y) { return t + y.amount + (y.adjust || 0); }, 0);
    if (x.amount > left + 0.001) return { success: false, error: "Amount is more than the balance ₹" + Math.max(0, left) + "." };
    // Rent / water partial + "Adjust": the rest of the month is written off (not received)
    x.adjust = (x.kind === "water" || x.kind === "rent") && String(p.adjust) === "1" ? Math.max(0, Math.round((left - x.amount) * 100) / 100) : 0;
    if (!x.expected) x.expected = owed;
    // deposit paid before rent is counted → kept in the first rent month's row
    if (x.kind === "deposit" && h.start && x.month < h.start) x.month = h.start;
    if (id) {
      if (h.closed) return { success: false, error: "A closed house's payments can't be edited." };
      const cur = m.payments.filter(function(y) { return y.id === id; })[0];
      if (!cur) return { success: false, error: "Payment not found." };
      Object.keys(x).forEach(function(k) { cur[k] = x[k]; });
      return { success: true, id: id };
    }
    const np = Object.assign({ id: rentId(), closeAdj: false }, x);
    m.payments.push(np);
    return { success: true, id: np.id };
  });
}

// Dashboard "Total Due": one amount received for a house, split over its
// unpaid rent / water months. items = [{ kind, month, amount, expected }]
// (the client's split, oldest month first); each is checked against its
// balance and saved as its own payment, all or none.
function saveRentPayTotal(p) {
  let items = [];
  try { items = JSON.parse(p.items || "[]"); } catch (e) { return { success: false, error: "Bad payment data." }; }
  const paidOn = p.paidOn ? finDate(p.paidOn) : "", mode = RENT_MODES.indexOf(p.mode) >= 0 ? p.mode : "Other";
  const remarks = String(p.remarks || "").trim(), houseId = String(p.houseId || "");
  const collectedBy = String(p.collectedBy || "").trim().slice(0, 40);
  if (!Array.isArray(items) || !items.length) return { success: false, error: "Nothing to pay." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { success: false, error: "Select paid on date." };
  return withRent(p, function(m) {
    const h = m.houses.filter(function(y) { return y.id === houseId; })[0];
    if (!h) return { success: false, error: "House not found." };
    if (h.closed) return { success: false, error: "A closed house can't take payments." };
    const add = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i], kind = it.kind === "water" ? "water" : "rent", month = String(it.month || "").trim(), amount = rentNum(it.amount);
      if (!/^\d{4}-\d{2}$/.test(month)) return { success: false, error: "Month is required." };
      if (amount <= 0) continue;
      const pays = m.payments.filter(function(y) { return y.houseId === h.id && y.kind === kind && y.month === month; });
      const bill = m.bills.filter(function(b) { return b.houseId === h.id && b.month === month; })[0];
      const owed = kind === "water" ? (bill ? bill.amount : 0)
        : (pays.length && pays[0].expected ? pays[0].expected : rentNum(it.expected) || rentOfMonth(h, month));
      const left = owed - pays.reduce(function(t, y) { return t + y.amount + (y.adjust || 0); }, 0);
      if (amount > left + 0.001) {
        return { success: false, error: (kind === "water" ? "Water" : "Rent") + " " + rentYmLabel(month) + ": amount is more than the balance ₹" + Math.max(0, left) + "." };
      }
      add.push({ id: rentId(), houseId: h.id, kind: kind, month: month, amount: amount, paidOn: paidOn, mode: mode,
        remarks: remarks, expected: owed, closeAdj: false, collectedBy: collectedBy });
    }
    if (!add.length) return { success: false, error: "Enter amount received." };
    add.forEach(function(x) { m.payments.push(x); });
    return { success: true, count: add.length };
  });
}

function deleteRentPayment(p) {
  const id = String(p.id || "");
  return withRent(p, function(m) {
    const x = m.payments.filter(function(y) { return y.id === id; })[0];
    if (!x) return { success: false, error: "Payment not found." };
    const h = m.houses.filter(function(y) { return y.id === x.houseId; })[0];
    if (h && h.closed) return { success: false, error: "A closed house's payments can't be deleted." };
    m.payments = m.payments.filter(function(y) { return y.id !== id; });
    return { success: true };
  });
}

// Add / edit one meter reading; an empty houseId creates a water-only house
function saveWaterBill(p) {
  const month = String(p.month || "").trim(), prev = rentNum(p.prev), present = rentNum(p.present);
  const rate = rentNum(p.rate) || 0.15, usage = present - prev;
  if (!/^\d{4}-\d{2}$/.test(month)) return { success: false, error: "Select month." };
  if (usage < 0) return { success: false, error: "Present reading is less than previous." };
  const b = { month: month, prev: prev, present: present, usage: usage, rate: rate, amount: Math.floor(Math.round(usage * rate * 100) / 100) };
  const id = String(p.id || "");
  return withRent(p, function(m) {
    let houseId = String(p.houseId || "");
    if (!houseId) {
      const name = String(p.name || "").trim();
      if (!name) return { success: false, error: "Enter house no." };
      houseId = rentId();
      m.houses.push({ id: houseId, userName: String(p.userName || "").trim(), name: name, tenant: String(p.tenant || "").trim(),
        phone: String(p.phone || "").replace(/[^\d+]/g, ""), rent: 0, deposit: 0, occupied: "", dueDay: 1, start: month, active: "Yes", note: "", closed: null,
        createdAt: new Date().toISOString() });
    }
    const h = m.houses.filter(function(x) { return x.id === houseId; })[0];
    if (!h) return { success: false, error: "House not found." };
    if (h.closed) return { success: false, error: "A closed house can't take new readings." };
    if (m.bills.some(function(x) { return x.houseId === houseId && x.month === month && x.id !== id; })) {
      return { success: false, error: "Reading for " + rentYmLabel(month) + " already added — edit it." };
    }
    b.houseId = houseId;
    if (!id) { b.id = rentId(); m.bills.push(b); return { success: true, id: b.id }; }
    const cur = m.bills.filter(function(x) { return x.id === id; })[0];
    if (!cur) return { success: false, error: "Reading not found." };
    if (cur.month !== month && m.payments.some(function(x) { return x.houseId === houseId && x.kind === "water" && x.month === cur.month; })) {
      return { success: false, error: "This month has payments — can't move it to another month." };
    }
    Object.keys(b).forEach(function(k) { cur[k] = b[k]; });
    return { success: true, id: id };
  });
}

function deleteWaterBill(p) {
  const id = String(p.id || "");
  return withRent(p, function(m) {
    const b = m.bills.filter(function(x) { return x.id === id; })[0];
    if (!b) return { success: false, error: "Reading not found." };
    const h = m.houses.filter(function(x) { return x.id === b.houseId; })[0];
    if (h && h.closed) return { success: false, error: "A closed house's readings can't be deleted." };
    if (m.payments.some(function(x) { return x.houseId === b.houseId && x.kind === "water" && x.month === b.month; })) {
      return { success: false, error: "Delete this month's payments first." };
    }
    m.bills = m.bills.filter(function(x) { return x.id !== id; });
    return { success: true };
  });
}

// Close Account — the settlement is recomputed here, not taken from the client
function closeHouse(p) {
  const id = String(p.id || "");
  let sent = {};
  try { sent = JSON.parse(p.closed || "{}"); } catch (e) { return { success: false, error: "Bad close data." }; }
  const date = finDate(sent.date || remToday());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { success: false, error: "Select close date." };
  const other = rentNum(sent.other);
  if (other < 0) return { success: false, error: "Charges can't be negative." };
  return withRent(p, function(m) {
    const h = m.houses.filter(function(x) { return x.id === id; })[0];
    if (!h) return { success: false, error: "House not found." };
    if (h.closed) return { success: false, error: "Already closed." };
    const ym = date.slice(0, 7);
    const row = rentHouseMonths(h, m.payments).filter(function(r) { return r.month === ym; })[0];
    const monthDue = row ? row.balance : 0, paint = rentAt(h, ym);
    const received = rentDepositReceived(m, h);
    // every unpaid water bill is also taken from the deposit
    const waterDues = rentWaterDues(m, h);
    const waterDue = waterDues.reduce(function(t, w) { return t + w.balance; }, 0);
    const refund = received - monthDue - waterDue - paint - other;
    if (monthDue > 0) {
      m.payments.push({ id: rentId(), houseId: h.id, kind: "rent", month: ym, amount: monthDue, paidOn: date,
        mode: "Deposit", remarks: "Adjusted from deposit", expected: row.rent, closeAdj: true });
    }
    waterDues.forEach(function(w) {
      m.payments.push({ id: rentId(), houseId: h.id, kind: "water", month: w.month, amount: w.balance, paidOn: date,
        mode: "Deposit", remarks: "Adjusted from deposit", expected: w.amount, closeAdj: true });
    });
    h.active = "No";
    h.closed = { date: date, deposit: received, monthDue: monthDue, waterDue: waterDue, paint: paint, other: other,
      refund: refund, note: String(sent.note || "").trim() };
    return { success: true };
  });
}

// Rent of month ym: a rent change applies from its month on (rentHistory
// [{from: "yyyy-MM", rent}]); a house without history has one rent throughout
function rentAt(h, ym) {
  const hist = (h.rentHistory || []).slice().sort(function(a, b) { return a.from.localeCompare(b.from); });
  if (!hist.length) return h.rent;
  let r = hist[0].rent;
  hist.forEach(function(x) { if (x.from <= ym) r = x.rent; });
  return r;
}

// Rent owed for month ym: the first due month can be pro-rata (firstRent —
// occupied date → first due date), every other month the full rentAt
function rentOfMonth(h, ym) {
  return h.firstRent > 0 && ym === h.start ? h.firstRent : rentAt(h, ym);
}

// Unpaid water bills of a house: [{ month, amount, balance }]
function rentWaterDues(m, h) {
  return m.bills.filter(function(b) { return b.houseId === h.id; }).map(function(b) {
    const paid = m.payments.filter(function(x) { return x.houseId === h.id && x.kind === "water" && x.month === b.month; })
      .reduce(function(t, x) { return t + x.amount + (x.adjust || 0); }, 0);
    return { month: b.month, amount: b.amount, balance: Math.max(0, b.amount - paid) };
  }).filter(function(w) { return w.balance > 0; });
}

// Deposit received so far (houses from before part-deposits: the full deposit)
function rentDepositReceived(m, h) {
  if (!h.depTracked) return h.deposit;
  return m.payments.filter(function(x) { return x.houseId === h.id && x.kind === "deposit"; })
    .reduce(function(t, x) { return t + x.amount; }, 0);
}

// Rent months of a house (oldest first) — same rules as the app
function rentHouseMonths(h, payments) {
  const pays = payments.filter(function(x) { return x.houseId === h.id && x.kind === "rent"; });
  const lastPay = pays.reduce(function(a, x) { return x.month > a ? x.month : a; }, "");
  const firstPay = pays.reduce(function(a, x) { return !a || x.month < a ? x.month : a; }, "");
  const now = rentNow(), start = firstPay && (!h.start || firstPay < h.start) ? firstPay : (h.start || now);
  const stop = h.closed ? String(h.closed.date).slice(0, 7) : (lastPay || start);
  const end = h.active === "No" ? (lastPay > stop ? lastPay : stop) : (lastPay > now ? lastPay : now);
  const rows = [];
  for (let ym = start; ym <= end; ym = rentYmAdd(ym, 1)) {
    const mp = pays.filter(function(x) { return x.month === ym; })
      .sort(function(a, b) { return String(a.paidOn).localeCompare(String(b.paidOn)); });
    const rent = mp.length && mp[0].expected ? mp[0].expected : rentOfMonth(h, ym);
    if (!rent && !mp.length) continue;
    const paid = mp.reduce(function(t, x) { return t + x.amount; }, 0);
    const adj = mp.reduce(function(t, x) { return t + (x.adjust || 0); }, 0);
    rows.push({ month: ym, rent: rent, paid: paid, balance: Math.max(0, rent - paid - adj), pays: mp });
  }
  return rows;
}

// "Rentals <year>": a block per open house with months in that year;
// "Closed Rentals": a block per closed house with all its months (the
// storage — see the Rentals header). Hidden I:J carry the house JSON / month data.
function writeRentYearSheets(ss, m) {
  const years = {};   // year → [rows]
  const closedOut = [];
  const fmtD = function(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d.slice(8) + " " + MONTHS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : ""; };
  const uniq = function(list) { return list.filter(function(v, i) { return v && list.indexOf(v) === i; }); };

  m.houses.slice().sort(function(a, b) {
    // closed: latest close first; open: by house no.
    return a.closed && b.closed ? String(b.closed.date).localeCompare(String(a.closed.date)) : (a.name + a.tenant).localeCompare(b.name + b.tenant);
  }).forEach(function(h) {
    const rentRows = rentHouseMonths(h, m.payments), byMonth = {};
    rentRows.forEach(function(r) { (byMonth[r.month] = byMonth[r.month] || {}).rent = r; });
    m.bills.filter(function(b) { return b.houseId === h.id; }).forEach(function(b) {
      const wp = m.payments.filter(function(x) { return x.houseId === h.id && x.kind === "water" && x.month === b.month; });
      (byMonth[b.month] = byMonth[b.month] || {}).water = { bill: b, paid: wp.reduce(function(t, x) { return t + x.amount; }, 0),
        adj: wp.reduce(function(t, x) { return t + (x.adjust || 0); }, 0), pays: wp };
    });
    m.payments.filter(function(x) { return x.houseId === h.id && x.kind === "deposit"; }).forEach(function(x) {
      const e = byMonth[x.month] = byMonth[x.month] || {};
      (e.dep = e.dep || []).push(x);
    });
    const months = Object.keys(byMonth).sort();
    // No sheet for a year that hasn't started: a month in a later year (advance
    // payment / reading) is kept in this year's sheet
    const thisYear = remToday().slice(0, 4);
    const sheetYear = function(ym) { const y = ym.slice(0, 4); return y > thisYear ? thisYear : y; };
    const yearList = h.closed ? ["closed"] : uniq(months.map(sheetYear));
    // no month yet (first due date ahead): keep the house in this year (or its start year if earlier)
    if (!yearList.length) yearList.push(sheetYear(String(h.start || h.createdAt || remToday())));
    const houseJson = JSON.stringify({ id: h.id, userName: h.userName, name: h.name, tenant: h.tenant, phone: h.phone || "", rent: h.rent,
      deposit: h.deposit, occupied: h.occupied, dueDay: h.dueDay, start: h.start, firstRent: h.firstRent || 0, active: h.active, note: h.note,
      closed: h.closed || null, depTracked: !!h.depTracked, rentHistory: h.rentHistory || [], createdAt: h.createdAt });
    const strip = function(o, drop) { const c = {}; Object.keys(o).forEach(function(k) { if (drop.indexOf(k) < 0) c[k] = o[k]; }); return c; };
    yearList.forEach(function(y) {
      const out = y === "closed" ? closedOut : (years[y] = years[y] || []);
      out.push({ kind: "title", v: [h.name + (h.tenant ? "  " + h.tenant : "") + (h.closed ? "  (Closed)" : "")], key: "house", data: houseJson });
      out.push({ kind: "info", v: ["Occupied Date", fmtD(h.occupied), "Deposit Amount", h.deposit, "Rent Monthly", rentAt(h, y === "closed" ? rentNow() : y + "-12"),
        "Deposit Received", rentDepositReceived(m, h)] });
      out.push({ kind: "info", v: h.closed
        ? ["Paint Charge", h.closed.paint, "Water / Litre", "₹" + (m.bills.filter(function(b) { return b.houseId === h.id; }).map(function(b) { return b.rate; })[0] || 0.15),
           "Closed On", fmtD(h.closed.date),
           h.closed.refund >= 0 ? "Final Return Deposit" : "Collect from Tenant", Math.abs(h.closed.refund)]
        : ["Paint Charge", "1 month rent (" + rentAt(h, rentNow()) + ")", "Water / Litre", "₹0.15"] });
      out.push({ kind: "head", v: ["Month", "Rent Monthly", "Rent Received", "Water Amount", "Water Received",
        "Pending Rent/Water Amount", "Transaction Mode", "Remarks"] });
      const t = [0, 0, 0, 0, 0];
      months.filter(function(ym) { return y === "closed" || sheetYear(ym) === y; }).forEach(function(ym) {
        const r = byMonth[ym].rent, w = byMonth[ym].water, dep = byMonth[ym].dep || [];
        const pays = (r ? r.pays : []).concat(w ? w.pays : [], dep);
        const pending = (r ? r.balance : 0) + (w ? Math.max(0, w.bill.amount - w.paid - w.adj) : 0);
        const remarks = (w ? [w.bill.usage + " L (" + w.bill.prev + " → " + w.bill.present + ")"] : [])
          .concat((h.rentHistory || []).filter(function(x) { return x.from === ym && x.note; })
            .map(function(x) { return "Rent " + x.rent + ": " + x.note; }))
          .concat(dep.map(function(x) { return "Deposit " + x.amount + " received"; }))
          .concat(pays.map(function(x) { return x.kind === "deposit" ? "" : x.remarks; }))
          .concat(pays.map(function(x) { return x.adjust ? (x.kind === "water" ? "Water " : "Rent ") + x.adjust + " adjusted" : ""; }));
        const row = [rentYmLabel(ym), r ? r.rent : "", r ? r.paid : "", w ? w.bill.amount : "", w ? w.paid : "",
          pending, uniq(pays.map(function(x) { return x.mode; })).join(", "), uniq(remarks).join("; ")];
        [1, 2, 3, 4, 5].forEach(function(c, i) { t[i] += rentNum(row[c]); });
        out.push({ kind: "data", v: row, key: ym, data: JSON.stringify({
          p: pays.map(function(x) { return strip(x, ["houseId", "month"]); }),
          b: w ? strip(w.bill, ["houseId", "month"]) : null }) });
      });
      out.push({ kind: "total", v: ["Total", t[0], t[1], t[2], t[3], t[4], "", ""] });
      out.push({ kind: "blank", v: [] });
    });
  });

  const keep = {};
  Object.keys(years).forEach(function(y) {
    keep[RENT_YEAR_PREFIX + y] = true;
    writeRentSheet(ss, RENT_YEAR_PREFIX + y, years[y]);
  });
  if (closedOut.length) writeRentSheet(ss, RENT_CLOSED_SHEET, closedOut);
  else if (ss.getSheetByName(RENT_CLOSED_SHEET)) ss.getSheetByName(RENT_CLOSED_SHEET).clear();
  // a year with no open house left is emptied, not deleted
  rentYearSheets(ss).forEach(function(sh) { if (!keep[sh.getName()]) sh.clear(); });
}

function writeRentSheet(ss, name, blocks) {
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  const vals = blocks.map(function(b) {
    const a = b.v.slice();
    while (a.length < 8) a.push("");
    a.push(b.key || "", b.data || "");
    return a;
  });
  sheet.clear();
  const all = sheet.getRange(1, 1, vals.length, RENT_YEAR_COLS);
  // Month labels and the info rows' dates stay text ("Nov 2026", "31 Jul 2026");
  // amount cells keep the number format so sums work in the sheet
  const textCells = ["A1:A" + vals.length, "I1:J" + vals.length];
  blocks.forEach(function(b, i) { if (b.kind === "info") textCells.push("B" + (i + 1), "F" + (i + 1)); });
  sheet.getRangeList(textCells).setNumberFormat("@");
  all.setValues(vals);
  const at = function(kind) { const l = []; blocks.forEach(function(b, i) { if (b.kind === kind) l.push("A" + (i + 1) + ":H" + (i + 1)); }); return l; };
  const t = at("title"), inf = at("info"), hd = at("head"), tot = at("total");
  if (t.length) sheet.getRangeList(t).setFontWeight("bold").setFontSize(12).setBackground("#1e7d55").setFontColor("#ffffff");
  if (inf.length) sheet.getRangeList(inf).setBackground("#eef7f2");
  if (hd.length) sheet.getRangeList(hd).setFontWeight("bold").setBackground("#d9d9d9");
  if (tot.length) sheet.getRangeList(tot).setFontWeight("bold").setBackground("#f3f3f3");
  const data = {};
  blocks.forEach(function(b, i) { if (b.kind === "data" || b.kind === "total") data[i] = true; });
  all.setHorizontalAlignments(dataAlignments(vals, data, 8));
  if (!sheet.isColumnHiddenByUser(9)) {
    [110, 110, 110, 110, 120, 170, 130, 220].forEach(function(w, i) { sheet.setColumnWidth(i + 1, w); });
    sheet.hideColumns(9, 2);
  }
}

// ─────────────────────────────────────────────────────────────
//  Calendar reminders  (v4.4, v4.8, v4.10)
//
//  v4.10 — events go to the script owner's normal (default) Google Calendar,
//  the one every phone with that account shows and notifies for. (Before,
//  a separate "Money Book Reminders" calendar was used; its events are
//  removed by the first sync — see remMigrateOldCalendar.) Every event we
//  own carries the tag mb=<key>, so a sync can update/remove its own events
//  and never touches anything else in the calendar.
//
//  11 minutes before each reminder time a one-off trigger (remindersLeadSync)
//  re-syncs: the event is created if missing and its amount is brought up to
//  date, so it fires exactly at its time with the latest numbers.
//
//  v4.8 — every reminder is set in the app's Reminders tab ("Notifications"
//  sheet); nothing is built in any more. Each reminder has a type:
//    text        : its title, at its date / time / repeat
//    today_spend : "<title> ₹370"     — today's expenses
//    month_spend : "<title> ₹30,000"  — this month's expenses so far
//    last_month  : "<title> ₹30,000"  — last month's total expenses
//    loan        : "Yog ₹6,000 interest due" on every hand loan due date at
//                  its time (popup a day before too), "… interest received"
//                  (no alert), "… ₹12,000 interest pending" today
//    chit        : "Office chit ₹5,000 due" on every chit date at its time
//                  (popup a day before too)
//  Amounts are those of the reminder's user. Every alert is a Google
//  Calendar popup (phone notification) at the event time — no email (v4.9).
//  Spend amounts on today's events are also refreshed every 30 minutes
//  (refreshReminderAmounts).
//
//  Optional Script Property: REMINDER_USER (only that user's reminders reach
//  the calendar; empty = everyone).
//  Run setupReminders() once from the editor to authorise and install
//  (again after v4.10 — calendar and triggers changed).
//  testNotifications() books a test event 3 minutes ahead.
// ─────────────────────────────────────────────────────────────

const REM_DAYS     = 92;   // how far ahead loan / chit due events are kept
const REM_LEAD_MS  = 11 * 60 * 1000;   // re-sync this long before each reminder time

function remProps() { return PropertiesService.getScriptProperties(); }

function remCalendar() { return CalendarApp.getDefaultCalendar(); }

// setupReminders has run (CAL_ID = set by the pre-v4.10 setup)
function remReady() {
  const props = remProps();
  return props.getProperty("REM_READY") === "on" || !!props.getProperty("CAL_ID");
}

// Once: deletes our tagged events from the old separate calendar (CAL_ID),
// so nothing alerts twice now that events live in the default calendar.
// The old calendar itself is left alone — remove it in Calendar settings.
function remMigrateOldCalendar() {
  const props = remProps(), id = props.getProperty("CAL_ID");
  if (!id) return;
  const old = CalendarApp.getCalendarById(id);
  if (old && old.getId() !== remCalendar().getId()) {
    const today = remToday();
    old.getEvents(remAt(today, 0), remAt(remAddDays(today, REM_DAYS + 2), 0)).forEach(function(e) {
      if (e.getTag("mb")) e.deleteEvent();
    });
  }
  props.deleteProperty("CAL_ID");
  props.setProperty("REM_READY", "on");
}

function remClearTrigger(handler) {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === handler) ScriptApp.deleteTrigger(t);
  });
}

// One trigger, 11 min before the next reminder time in the next 2 days
// (only alerting events; times closer than a minute away are skipped)
function remScheduleLead(desired) {
  remClearTrigger("remindersLeadSync");
  const now = Date.now();
  let next = null;
  desired.forEach(function(d) {
    if (!d.popups.length) return;
    const at = d.start.getTime() - REM_LEAD_MS;
    if (at > now + 60000 && at <= now + 2 * 864e5 && (next === null || at < next)) next = at;
  });
  if (next !== null) ScriptApp.newTrigger("remindersLeadSync").timeBased().at(new Date(next)).create();
}

function remindersLeadSync() {
  remClearTrigger("remindersLeadSync");
  syncReminders();   // books the trigger for the reminder after this one
}

// ₹1,23,456 — Indian digit grouping
function inr(n) {
  const v = Math.round(Math.abs(parseFloat(n) || 0)).toString();
  const head = v.slice(0, -3), tail = v.slice(-3);
  return (n < 0 ? "-₹" : "₹") + (head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," : "") + tail;
}

function remAt(isoDate, h, m) {
  const p = isoDate.split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2], h, m || 0);
}

function remToday() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"); }

function remAddDays(iso, n) {
  const d = remAt(iso, 12); d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
}

function remUserOk(userName) {
  const only = String(remProps().getProperty("REMINDER_USER") || "").trim();
  return !only || String(userName || "").trim() === only;
}

// Total Expense amount in one month sheet; isoDay limits it to a single day,
// user to one person's entries (empty = everyone)
function remSpent(ss, monthIdx, year, isoDay, user) {
  user = String(user || "").trim();
  const sheet = ss.getSheetByName(monthSheetKey(MONTHS[monthIdx], year));
  const data  = sheet ? sheet.getDataRange().getValues() : [];
  let spent = 0;
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0] || String(row[3]).trim() !== "Expense") continue;
    if (user && String(row[2]).trim() !== user) continue;
    if (isoDay && finDate(row[1]) !== isoDay) continue;
    spent += parseFloat(row[5]) || 0;
  }
  return spent;
}

const NOTIFY_SPEND_TYPES = ["today_spend", "month_spend", "last_month"];

// Event title for occurrence d of n. Spend amounts only on today's occurrence
// (a future amount isn't known yet), so later days show just the title.
function remTitle(ss, n, d, today) {
  if (NOTIFY_SPEND_TYPES.indexOf(n.type) < 0 || d !== today) return n.title;
  const m = parseInt(today.slice(5, 7), 10) - 1, y = parseInt(today.slice(0, 4), 10);
  let amt;
  if (n.type === "today_spend") amt = remSpent(ss, m, y, today, n.userName);
  else if (n.type === "month_spend") amt = remSpent(ss, m, y, null, n.userName);
  else amt = remSpent(ss, (m + 11) % 12, m ? y : y - 1, null, n.userName);
  return n.title + " " + inr(amt);
}

// What the calendar should contain from today on. For app notifications
// (pushDay = the day to start from) it covers every user, not only REMINDER_USER.
function remDesiredEvents(ss, pushDay) {
  const today = pushDay || remToday(), end = remAddDays(today, REM_DAYS), nEnd = remAddDays(today, NOTIFY_DAYS);
  const inWin = function(d) { return d >= today && d <= end; };
  const out = [];
  let user = "";   // whose reminder is being expanded
  const ev = function(key, title, iso, h, m, popups, desc) {
    out.push({ key: key, title: title, start: remAt(iso, h, m), end: remAt(iso, h, m + 15),
               desc: desc || "", popups: popups, user: user });
  };
  let persons = null, chits = null;   // parsed only when a loan / chit reminder needs them

  parseNotifications(ss).forEach(function(n) {
    if (n.active !== "Yes" || (!pushDay && !remUserOk(n.userName))) return;
    user = n.userName;
    const t = n.time.split(":").map(Number), key = "cn|" + n.id + "|";
    const mine = function(x) { return !n.userName || x.userName === n.userName; };
    // Popups: at the time + "Notify Before" (default 1 hour), plus a day before for dues
    const pops = function(dayBefore) {
      const p = [0];
      if (n.before > 0) p.push(n.before);
      if (dayBefore && p.indexOf(1440) < 0) p.push(1440);
      return p;
    };

    if (n.type === "loan") {
      persons = persons || computeFinance(parseFinance(ss));
      persons.filter(function(pr) { return !pr.closed && mine(pr); }).forEach(function(pr) {
        pr.rows.forEach(function(r) {
          if (!inWin(r.dueDate)) return;
          if (r.coveredBy) ev(key + pr.id + "|" + r.month, pr.name + " interest received with " + r.coveredBy,
                              r.dueDate, t[0], t[1], []);
          else if (r.received === "Yes") ev(key + pr.id + "|" + r.month, pr.name + " " + inr(r.collected) + " interest received",
                                       r.dueDate, t[0], t[1], []);
          else ev(key + pr.id + "|" + r.month, pr.name + " " + inr(r.interest) + " interest due",
                  r.dueDate, t[0], t[1], pops(true));
        });
        if (pr.pending > 0) ev(key + "pend|" + pr.id + "|" + today, pr.name + " " + inr(pr.pending) + " interest pending",
                               today, t[0], t[1], pops(false));
      });
    } else if (n.type === "chit") {
      chits = chits || computeChits(parseChits(ss));
      chits.filter(function(ch) { return !ch.closed && mine(ch); }).forEach(function(ch) {
        const due = ch.type === "saving" ? ch.installment : ch.monthlyDue;
        ch.rows.forEach(function(r) {
          if (r.second || !inWin(r.date)) return;
          // Payable once the month's bid is known, otherwise the regular monthly amount
          const amt = r.payable !== null && r.payable !== undefined ? r.payable : due;
          ev(key + ch.id + "|" + r.month, ch.name + " " + inr(amt) + " due", r.date, t[0], t[1], pops(true));
        });
      });
    } else {
      notifyDates(n, today, nEnd).forEach(function(d) {
        ev(key + d, remTitle(ss, n, d, today), d, t[0], t[1], pops(false), n.note);
      });
    }
  });
  return out;
}

// Creates / updates / removes our tagged events so the calendar matches
// remDesiredEvents. An existing event is updated in place (same event id), not
// deleted + recreated: phones schedule the popup when they sync the event.
function syncReminders() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return false;
  try {
    remMigrateOldCalendar();
    const ss = SpreadsheetApp.getActiveSpreadsheet(), cal = remCalendar();
    const today = remToday();
    const from = remAt(today, 0), to = remAt(remAddDays(today, REM_DAYS + 1), 0);
    const desired = remDesiredEvents(ss);
    const have = {};
    cal.getEvents(from, to).forEach(function(e) {
      const k = e.getTag("mb");
      if (!k) return;
      if (have[k]) e.deleteEvent(); else have[k] = e;   // drop duplicates
    });
    desired.forEach(function(d) {
      let e = have[d.key];
      delete have[d.key];
      if (e && e.getTitle() === d.title && e.getStartTime().getTime() === d.start.getTime() &&
          e.getDescription() === d.desc && sameList(e.getPopupReminders(), d.popups) &&
          !e.getEmailReminders().length) return;   // v4.9 — phone popups only, no email
      if (e) { e.setTitle(d.title); e.setTime(d.start, d.end); e.setDescription(d.desc); }
      else { e = cal.createEvent(d.title, d.start, d.end, { description: d.desc }); e.setTag("mb", d.key); }
      e.removeAllReminders();
      d.popups.forEach(function(m) { e.addPopupReminder(m); });
    });
    // Reminder deleted / switched off / changed, loan or chit removed, and
    // pre-v4.8 built-in events (loan|, chit|, sum|)
    Object.keys(have).forEach(function(k) { have[k].deleteEvent(); });
    remScheduleLead(desired);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function sameList(a, b) {
  a = a.slice().sort(); b = b.slice().sort();
  return a.length === b.length && a.every(function(v, i) { return v === b[i]; });
}

// Called after every Finance / Chit / Reminder save: runs the sync a minute
// later in the background so the save itself stays fast. No-op until
// setupReminders ran.
function queueReminderSync() {
  try {
    if (!remReady()) return;
    const queued = ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === "syncRemindersSoon"; });
    if (!queued) ScriptApp.newTrigger("syncRemindersSoon").timeBased().after(60 * 1000).create();
  } catch (e) { /* reminders must never break a save */ }
}

function syncRemindersSoon() {
  remClearTrigger("syncRemindersSoon");
  syncReminders();
}

// Every 30 min: marks fired one-time reminders completed, and puts the latest
// spend amount on today's spend events, so the alert shows what was spent up
// to ~30 minutes before it fires
function refreshReminderAmounts() {
  completeNotifications();
  if (!remReady()) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet(), today = remToday();
  const want = {};
  parseNotifications(ss).forEach(function(n) {
    if (n.active !== "Yes" || !remUserOk(n.userName) || NOTIFY_SPEND_TYPES.indexOf(n.type) < 0) return;
    if (notifyDates(n, today, today).length) want["cn|" + n.id + "|" + today] = remTitle(ss, n, today, today);
  });
  if (!Object.keys(want).length) return;
  remCalendar().getEvents(remAt(today, 0), remAt(remAddDays(today, 1), 0)).forEach(function(e) {
    const title = want[e.getTag("mb")];
    if (title && e.getTitle() !== title) e.setTitle(title);
  });
}

// Pre-v4.8 trigger name — kept so an old trigger doesn't fail before setupReminders is re-run
function dailyExpenseSummary() { refreshReminderAmounts(); }

// 6 AM daily job: rolls the calendar forward (today's spend titles, loan
// pending, new due dates)
function morningReminders() { syncReminders(); }

// One-time setup — run from the Apps Script editor (asks Calendar permission)
function setupReminders() {
  const cal = remCalendar();
  ScriptApp.getProjectTriggers().forEach(function(t) {
    const fn = t.getHandlerFunction();
    if (fn === "syncReminders" || fn === "morningReminders" || fn === "dailyExpenseSummary" ||
        fn === "syncRemindersSoon" || fn === "refreshReminderAmounts" ||
        fn === "sendDuePushes") {   // last one: removed v4.9 phone push
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger("morningReminders").timeBased().everyDays(1).atHour(6).create();
  ScriptApp.newTrigger("refreshReminderAmounts").timeBased().everyMinutes(30).create();
  remProps().setProperty("REM_READY", "on");
  syncReminders();   // also books the 11-min-before trigger
  Logger.log("Reminders ready in calendar: " + cal.getName() + " (" + cal.getId() + "), time zone " +
             Session.getScriptTimeZone());
}

// Run from the editor to check reminders: a calendar event 3 minutes
// from now with a phone popup when it starts.
// No popup on the phone → that phone's Google Calendar app isn't signed in
// to the script owner's account, or its notifications are off.
function testNotifications() {
  const cal = remCalendar(), start = new Date(Date.now() + 3 * 60 * 1000);
  const e = cal.createEvent("Spendo test reminder", start, new Date(start.getTime() + 5 * 60 * 1000));
  e.removeAllReminders();
  e.addPopupReminder(0);
  Logger.log("Test event at " + start + " in " + cal.getName() + " (owner " + Session.getEffectiveUser().getEmail() +
             "), script time zone " + Session.getScriptTimeZone() + ". Triggers: " +
             ScriptApp.getProjectTriggers().map(function(t) { return t.getHandlerFunction(); }).join(", "));
}

// ─────────────────────────────────────────────────────────────
//  Reminders tab  (v4.7, v4.8 types)
//
//  "Notifications" sheet, one row per reminder:
//    ID | UserName | Title | Date | Time | Repeat | Active | Note | CreatedAt | Type | Completed On
//    | Notify Before (min)  — extra popup that many minutes early (0 / 10 / 30 / 60 / 120 / 1440,
//      empty = 60), on top of the popup at the time
//  Date yyyy-MM-dd = first occurrence, Time HH:mm, Repeat none / daily /
//  weekly / monthly / yearly (monthly on the 31st falls on the month's last
//  day). Type: see the Calendar reminders header (empty = text). Loan / chit
//  reminders ignore Date and Repeat — they follow the due dates.
//  syncReminders() books occurrences NOTIFY_DAYS ahead; a save re-syncs
//  about a minute later. A one-time reminder whose time has passed gets
//  "Completed On" filled in (completeNotifications, every 30 min) and is no
//  longer listed in the app; the row stays in the sheet.
// ─────────────────────────────────────────────────────────────

const NOTIFY_HEAD    = ["ID", "UserName", "Title", "Date", "Time", "Repeat", "Active", "Note", "CreatedAt", "Type", "Completed On",
                        "Notify Before (min)"];
const NOTIFY_BEFORE  = [0, 10, 30, 60, 120, 1440];   // extra Calendar popup this many minutes early
const NOTIFY_BEFORE_DEFAULT = 60;

function notifyBefore(v) {
  if (v === "" || v === null || v === undefined) return NOTIFY_BEFORE_DEFAULT;
  const m = parseInt(v, 10);
  return NOTIFY_BEFORE.indexOf(m) >= 0 ? m : NOTIFY_BEFORE_DEFAULT;
}
const NOTIFY_REPEATS = ["none", "daily", "weekly", "monthly", "yearly"];
const NOTIFY_TYPES   = ["text", "today_spend", "month_spend", "last_month", "loan", "chit"];
const NOTIFY_DAYS    = 31;

function notifySheet(ss) {
  let sheet = ss.getSheetByName(SHEET_NOTIFY);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NOTIFY);
    sheet.appendRow(NOTIFY_HEAD);
    sheet.getRange(1, 1, 1, NOTIFY_HEAD.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Time cell may come back from Sheets as a Date (if typed in by hand)
function notifyTime(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") return Utilities.formatDate(v, Session.getScriptTimeZone(), "HH:mm");
  const m = String(v || "").trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : "";
}

function parseNotifications(ss) {
  const sheet = ss.getSheetByName(SHEET_NOTIFY);
  const data  = sheet ? sheet.getDataRange().getValues() : [];
  const out = [];
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    if (!row[0]) continue;
    const repeat = String(row[5] || "").trim().toLowerCase(), type = String(row[9] || "").trim().toLowerCase();
    out.push({
      id: String(row[0]), userName: String(row[1] || "").trim(), title: String(row[2] || ""),
      date: finDate(row[3]), time: notifyTime(row[4]) || "09:00",
      repeat: NOTIFY_REPEATS.indexOf(repeat) >= 0 ? repeat : "none",
      active: String(row[6] || "").trim() === "No" ? "No" : "Yes",
      note: String(row[7] || ""), createdAt: String(row[8] || ""),
      type: NOTIFY_TYPES.indexOf(type) >= 0 ? type : "text",
      completedAt: Object.prototype.toString.call(row[10]) === "[object Date]"
        ? Utilities.formatDate(row[10], Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm") : String(row[10] || "").trim(),
      before: notifyBefore(row[11])
    });
  }
  return out;
}

function writeNotifications(ss, list) {
  const sheet = notifySheet(ss);
  sheet.getRange(1, 1, 1, NOTIFY_HEAD.length).setValues([NOTIFY_HEAD]);   // older sheets lack Type / Completed On
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, NOTIFY_HEAD.length).clearContent();
  if (!list.length) return;
  const rows = list.map(function(n) {
    return [n.id, n.userName, n.title, n.date, n.time, n.repeat, n.active, n.note, n.createdAt, n.type, n.completedAt || "", String(n.before)];
  });
  const range = sheet.getRange(2, 1, rows.length, NOTIFY_HEAD.length);
  range.setNumberFormat("@");   // keep Date / Time as typed text, never auto-converted
  range.setValues(rows);
  alignRows(sheet, 2, rows);
}

function isoOf(d) {
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

// Occurrence dates of n between from and to (yyyy-MM-dd, inclusive)
function notifyDates(n, from, to) {
  const step = { daily: [0, 1], weekly: [0, 7], monthly: [1, 0], yearly: [12, 0] }[n.repeat];
  if (!step) return n.date >= from && n.date <= to ? [n.date] : [];
  const p = n.date.split("-").map(Number), f = from.split("-").map(Number);
  // Jump close to `from` instead of walking from the first date
  let k = step[1]
    ? Math.floor((Date.UTC(f[0], f[1] - 1, f[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 864e5 / step[1])
    : Math.floor(((f[0] - p[0]) * 12 + f[1] - p[1]) / step[0]) - 1;
  const out = [];
  for (k = Math.max(0, k); ; k++) {
    const iso = isoOf(step[1] ? new Date(p[0], p[1] - 1, p[2] + k * step[1]) : finAddMonths(n.date, k * step[0]));
    if (iso > to) break;
    if (iso >= from) out.push(iso);
  }
  return out;
}

// Next time n fires ("yyyy-MM-dd HH:mm"), or "" when it never will again /
// it follows due dates (loan, chit)
function notifyNext(n) {
  if (n.active !== "Yes" || n.type === "loan" || n.type === "chit") return "";
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
  const today = now.slice(0, 10);
  const next = notifyDates(n, today, remAddDays(today, 400)).map(function(d) { return d + " " + n.time; })
    .filter(function(s) { return s > now; })[0];
  return next || "";
}

function remNow() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm"); }

// A one-time reminder (not loan / chit) is complete once its time has passed
function notifyFinished(n, now) {
  return n.repeat === "none" && n.type !== "loan" && n.type !== "chit" && n.date + " " + n.time <= now;
}

// Every 30 min (from refreshReminderAmounts): fills in "Completed On" for
// one-time reminders that have fired. Rows are kept, only hidden in the app.
function completeNotifications() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), list = parseNotifications(ss), now = remNow();
    let changed = false;
    list.forEach(function(n) {
      if (n.completedAt || n.active !== "Yes" || !notifyFinished(n, now)) return;
      n.completedAt = now;
      changed = true;
    });
    if (changed) writeNotifications(ss, list);
  } finally {
    lock.releaseLock();
  }
}

// What the app lists: the user's reminders, minus completed ones (also those
// that just fired and aren't marked yet)
function notifyList(ss, userName) {
  const user = String(userName || "").trim(), now = remNow();
  return parseNotifications(ss)
    .filter(function(n) { return !user || n.userName === user; })
    .filter(function(n) { return !n.completedAt && !(n.active === "Yes" && notifyFinished(n, now)); })
    .map(function(n) { n.next = notifyNext(n); return n; })
    .sort(function(a, b) {   // upcoming first (soonest on top), then due-date ones, then finished / off
      const rank = function(n) { return n.next ? 0 : n.active === "Yes" && (n.type === "loan" || n.type === "chit") ? 1 : 2; };
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return (a.next || a.time) < (b.next || b.time) ? -1 : 1;
    });
}

// calendarOwner: the Google account whose calendar (and phone) gets the alerts
function getNotifications(p) {
  let owner = "";
  try { owner = Session.getEffectiveUser().getEmail(); } catch (e) { /* not authorised yet */ }
  return { success: true, notifications: notifyList(SpreadsheetApp.getActiveSpreadsheet(), p.userName),
           calendarOwner: owner };
}

function withNotifications(p, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let res;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), list = parseNotifications(ss);
    res = fn(list);
    if (res.success) {
      writeNotifications(ss, res.list || list);
      delete res.list;
      res.notifications = notifyList(ss, p.listUser);
    }
  } finally {
    lock.releaseLock();
  }
  // Book the calendar right away, so even a reminder a minute ahead reaches
  // the phone in time; if that can't run now, the queued sync does it
  if (res.success) {
    let synced = false;
    try { synced = remReady() && syncReminders(); } catch (e) { /* reminders must never break a save */ }
    if (!synced) queueReminderSync();
  }
  return res;
}

function newNotification(n, userName) {
  n.id = Utilities.getUuid().substring(0, 8);
  n.userName = String(userName || "").trim();
  n.createdAt = new Date().toISOString();
  return n;
}

// Add (no p.id) or update one reminder
function saveNotification(p) {
  const n = {
    title: String(p.title || "").trim(), date: String(p.date || "").trim(), time: notifyTime(p.time),
    repeat: String(p.repeat || "none").trim().toLowerCase(), active: p.active === "No" ? "No" : "Yes",
    note: String(p.note || "").trim(), type: String(p.type || "text").trim().toLowerCase(),
    before: notifyBefore(p.before)
  };
  if (NOTIFY_TYPES.indexOf(n.type) < 0) return { success: false, error: "Unknown type: " + n.type };
  if (n.type === "loan" || n.type === "chit") {   // follow the due dates
    n.repeat = "none";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date)) n.date = remToday();
  }
  if (!n.title) return { success: false, error: "Enter a title." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return { success: false, error: "Enter a valid date." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.time)) return { success: false, error: "Enter a valid time." };
  if (NOTIFY_REPEATS.indexOf(n.repeat) < 0) return { success: false, error: "Unknown repeat: " + n.repeat };
  const id = String(p.id || "");
  return withNotifications(p, function(list) {
    if (id) {
      const cur = list.filter(function(x) { return x.id === id; })[0];
      if (!cur) return { success: false, error: "Reminder not found." };
      Object.keys(n).forEach(function(k) { cur[k] = n[k]; });
      cur.completedAt = "";   // edited → counts again (e.g. moved to a later date)
      return { success: true, id: id };
    }
    list.push(newNotification(n, p.userName));
    return { success: true, id: n.id };
  });
}

function deleteNotification(p) {
  const id = String(p.id || "");
  return withNotifications(p, function(list) {
    const left = list.filter(function(x) { return x.id !== id; });
    if (left.length === list.length) return { success: false, error: "Reminder not found." };
    return { success: true, list: left };
  });
}

// The pre-v4.8 built-in reminders, added for p.userName as editable ones.
// Skips any type the user already has.
function addDefaultNotifications(p) {
  const user = String(p.userName || "").trim(), y = remToday().slice(0, 4);
  const defs = [
    { type: "today_spend", title: "Today spent",                       date: y + "-01-01", time: "21:00", repeat: "daily" },
    { type: "text",        title: "Update today's expenses in Spendo", date: y + "-01-01", time: "21:00", repeat: "daily" },
    { type: "month_spend", title: "This month total expenses",         date: y + "-01-31", time: "21:00", repeat: "monthly" },
    { type: "last_month",  title: "Last month total expenses",         date: y + "-01-01", time: "09:00", repeat: "monthly" },
    { type: "loan",        title: "Hand loan dues",                    date: remToday(),   time: "09:00", repeat: "none" },
    { type: "chit",        title: "Chit fund dues",                    date: remToday(),   time: "09:00", repeat: "none" }
  ];
  return withNotifications(p, function(list) {
    const has = {};
    list.forEach(function(n) { if (n.userName === user) has[n.type === "text" ? n.title : n.type] = true; });
    defs.forEach(function(d) {
      if (has[d.type === "text" ? d.title : d.type]) return;
      d.active = "Yes"; d.note = ""; d.before = NOTIFY_BEFORE_DEFAULT;
      list.push(newNotification(d, user));
    });
    return { success: true };
  });
}

// ─────────────────────────────────────────────────────────────
//  Auto expenses  (v5.3) — e.g. a loan EMI, added every month by itself
//
//  "AutoExpenses" sheet, one row per rule:
//    ID | UserName | Category | Amount | Description | Start Date | Until Month
//    | Last Added Month | CreatedAt
//  Expenses are always added on the 1st: Start Date is the 1st of the first
//  month (any other day is moved to the 1st); Until Month yyyy-MM is
//  included. Each due month gets a normal expense in its month sheet. "Last
//  Added Month" moves forward with every entry, so an entry the user deletes
//  is not added again.
//  Runs daily (autoExpensesDaily, trigger installed by the first save) and
//  whenever the app opens.
// ─────────────────────────────────────────────────────────────

const AUTO_HEAD   = ["ID", "UserName", "Category", "Amount", "Description", "Start Date", "Until Month", "Last Added Month", "CreatedAt"];
const AUTO_RUN_MS = 40 * 1000;   // stop adding after this long; the next run continues

function parseAutoExpenses(ss) {
  const sheet = ss.getSheetByName(SHEET_AUTO);
  const data  = sheet ? sheet.getDataRange().getValues() : [];
  return data.slice(1).filter(function(r) { return r[0]; }).map(function(r) {
    return {
      id: String(r[0]), userName: String(r[1] || "").trim(), category: String(r[2] || "Other"),
      amount: parseFloat(r[3]) || 0, description: String(r[4] || ""), start: finDate(r[5]).slice(0, 7) + "-01",
      until: finMonthKey(r[6]), lastMonth: finMonthKey(r[7]), createdAt: String(r[8] || "")
    };
  });
}

function writeAutoExpenses(ss, list) {
  let sheet = ss.getSheetByName(SHEET_AUTO);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_AUTO);
    sheet.appendRow(AUTO_HEAD);
    sheet.getRange(1, 1, 1, AUTO_HEAD.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, AUTO_HEAD.length).clearContent();
  if (!list.length) return;
  const rows = list.map(function(a) {
    return [a.id, a.userName, a.category, String(a.amount), a.description, a.start, a.until, a.lastMonth, a.createdAt];
  });
  const range = sheet.getRange(2, 1, rows.length, AUTO_HEAD.length);
  range.setNumberFormat("@");   // keep IDs, dates and months as typed text
  range.setValues(rows);
  alignRows(sheet, 2, rows);
}

// Dates (yyyy-MM-dd) of rule a that are due by `today` and not added yet
function autoDueDates(a, today) {
  const out = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.start) || !/^\d{4}-\d{2}$/.test(a.until)) return out;
  for (let k = 0; ; k++) {
    const iso = isoOf(finAddMonths(a.start, k)), ym = iso.slice(0, 7);
    if (iso > today || ym > a.until) return out;
    if (ym > a.lastMonth) out.push(iso);
  }
}

// Same id for the same rule and month, so a run that was cut off after the
// expense was stored cannot store it twice (see addTransactionLocked)
function autoTxId(a, ym) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, a.id + "|" + ym).slice(0, 4)
    .map(function(b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}

// Adds everything due. Call with the script lock held. Returns the number
// added; the rules used are appended to `log` when given.
function runAutoExpensesLocked(ss, log) {
  const list = parseAutoExpenses(ss), today = remToday(), began = Date.now();
  let added = 0;
  for (let i = 0; i < list.length; i++) {
    const a = list[i], due = autoDueDates(a, today);
    for (let j = 0; j < due.length; j++) {
      if (Date.now() - began > AUTO_RUN_MS) return added;
      const date = due[j], month = MONTHS[+date.slice(5, 7) - 1];
      const before = getSummary({ month: month, year: date.slice(0, 4), userName: a.userName }).netBalance;
      const desc = a.description || "Auto added";
      const res = addTransactionLocked({
        txId: autoTxId(a, date.slice(0, 7)), date: date, userName: a.userName, type: "Expense",
        category: a.category, amount: a.amount, description: desc
      });
      a.lastMonth = date.slice(0, 7);
      writeAutoExpenses(ss, list);
      if (res.duplicate) continue;
      added++;
      if (log) log.push(a);
      // Part not covered by the balance comes out of Saving, as for an
      // expense added by hand (saveTransaction in index.html)
      const overflow = Math.max(0, a.amount - Math.max(0, before));
      if (overflow > 0) {
        addSavingTransaction({ bank: "—", amount: overflow, remark: desc + " [SAL_TX:" + res.id + "]", txType: "Expense",
                               category: a.category, userName: a.userName, date: date });
      }
    }
  }
  return added;
}

// Daily trigger
function autoExpensesDaily() {
  const lock = LockService.getScriptLock();
  lock.waitLock(60000);
  const log = [];
  try { runAutoExpensesLocked(SpreadsheetApp.getActiveSpreadsheet(), log); }
  finally { lock.releaseLock(); }
  // This runs at night: pushDue sends the notification in the morning
  if (log.length) {
    remProps().setProperty("PUSH_AUTO", JSON.stringify(log.map(function(a) { return [a.userName, a.category, a.amount]; })));
  }
}

// false = trigger could not be installed (not authorised); expenses are then
// added only when the app is opened
function ensureAutoTrigger() {
  try {
    const has = ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === "autoExpensesDaily"; });
    if (!has) ScriptApp.newTrigger("autoExpensesDaily").timeBased().everyDays(1).atHour(1).create();
    return true;
  } catch (e) { return false; }
}

function autoList(ss, userName) {
  const user = String(userName || "").trim();
  return parseAutoExpenses(ss).filter(function(a) { return !user || a.userName === user; });
}

// The user's rules; adds what is due first
function getAutoExpenses(p) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), today = remToday();
  let added = 0;
  if (parseAutoExpenses(ss).some(function(a) { return autoDueDates(a, today).length; })) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(20000)) {
      try { added = runAutoExpensesLocked(ss); }
      finally { lock.releaseLock(); }
    }
  }
  return { success: true, autoExpenses: autoList(ss, p.listUser), added: added };
}

// Add or update a rule. The app picks the id, so a repeated save of the same
// form updates the rule instead of creating a second one.
function saveAutoExpense(p) {
  const id = String(p.id || "").trim().toLowerCase(), amount = parseFloat(p.amount) || 0;
  const start = String(p.start || "").trim(), until = String(p.until || "").trim();
  if (!/^[0-9a-f]{8}$/.test(id)) return { success: false, error: "Invalid id." };
  if (!p.category || amount <= 0) return { success: false, error: "Enter a category and a valid amount." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { success: false, error: "Enter a valid start date." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(until)) return { success: false, error: "Choose the last month." };
  if (until < start.slice(0, 7)) return { success: false, error: "Last month is before the start date." };

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), list = parseAutoExpenses(ss);
    let a = list.filter(function(x) { return x.id === id; })[0];
    if (!a) {
      a = { id: id, userName: String(p.userName || "").trim(), lastMonth: "", createdAt: new Date().toISOString() };
      list.push(a);
    }
    a.category = String(p.category); a.amount = amount; a.description = String(p.description || "").trim();
    a.start = start.slice(0, 7) + "-01"; a.until = until;
    writeAutoExpenses(ss, list);
    const daily = ensureAutoTrigger();
    const added = runAutoExpensesLocked(ss);
    return { success: true, id: id, added: added, daily: daily, autoExpenses: autoList(ss, p.listUser) };
  } finally {
    lock.releaseLock();
  }
}

// Stops a rule; expenses it already added stay
function deleteAutoExpense(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), list = parseAutoExpenses(ss);
    const left = list.filter(function(a) { return a.id !== String(p.id || ""); });
    if (left.length === list.length) return { success: false, error: "Auto expense not found." };
    writeAutoExpenses(ss, left);
    return { success: true, autoExpenses: autoList(ss, p.listUser) };
  } finally {
    lock.releaseLock();
  }
}

// ─────────────────────────────────────────────────────────────
//  App notifications  (v5.4) — standard Web Push, no outside account needed
//
//  "PushDevices" sheet, one row per phone / browser that tapped "Turn on":
//    Endpoint | P256dh | Auth | UserName | CreatedAt
//  pushDue() runs every 5 minutes and sends, to the phones of the user:
//    - reminders (all types, incl. loan / chit dues) at their time and at
//      their "Notify Before" time
//    - auto expenses added last night (from 8 AM)
//    - budget alert when this month's spend passes 90% and 100% of income
//  Message encryption is RFC 8291 (aes128gcm), sender signature RFC 8292
//  (VAPID). Apps Script has no P-256 / AES, so both are implemented below.
//  The signing key is made once and kept in Script Properties (PUSH_KEY);
//  deleting it means every phone has to turn notifications on again.
//
//  Run setupPush() once from the editor to authorise and install.
// ─────────────────────────────────────────────────────────────

const PUSH_HEAD  = ["Endpoint", "P256dh", "Auth", "UserName", "CreatedAt"];
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i;
const PUSH_LATE_MS = 30 * 60 * 1000;   // after a longer pause, older alerts are dropped

function setupPush() {
  pushKey();
  const ok = ensurePushTrigger();
  UrlFetchApp.getRequest("https://fcm.googleapis.com/");   // asks for the "connect to external service" permission
  Logger.log(ok ? "App notifications ready. Turn them on in the app: Reminders tab." : "Could not install the 5-minute trigger.");
}

function ensurePushTrigger() {
  try {
    const has = ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === "pushDue"; });
    if (!has) ScriptApp.newTrigger("pushDue").timeBased().everyMinutes(5).create();
    return true;
  } catch (e) { return false; }
}

// ── Devices
function parsePushDevices(ss) {
  const sheet = ss.getSheetByName(SHEET_PUSH);
  return (sheet ? sheet.getDataRange().getValues() : []).slice(1).filter(function(r) { return r[0]; }).map(function(r) {
    return { endpoint: String(r[0]), p256dh: String(r[1]), auth: String(r[2]), userName: String(r[3] || "").trim(), createdAt: String(r[4] || "") };
  });
}

// fn(list) returns the new list; runs under the script lock
function changePushDevices(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), list = fn(parsePushDevices(ss));
    let sheet = ss.getSheetByName(SHEET_PUSH);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_PUSH);
      sheet.appendRow(PUSH_HEAD);
      sheet.setFrozenRows(1);
    }
    const last = sheet.getLastRow();
    if (last > 1) sheet.getRange(2, 1, last - 1, PUSH_HEAD.length).clearContent();
    if (!list.length) return;
    const range = sheet.getRange(2, 1, list.length, PUSH_HEAD.length);
    range.setNumberFormat("@");
    range.setValues(list.map(function(d) { return [d.endpoint, d.p256dh, d.auth, d.userName, d.createdAt]; }));
  } finally {
    lock.releaseLock();
  }
}

function getPushKey() { return { success: true, key: pushKey().pub }; }

function savePushDevice(p) {
  const d = { endpoint: String(p.endpoint || ""), p256dh: String(p.p256dh || ""), auth: String(p.auth || ""),
              userName: String(p.userName || "").trim(), createdAt: new Date().toISOString() };
  if (!PUSH_HOSTS.test(d.endpoint)) return { success: false, error: "This browser's notification service is not supported." };
  if (pushUnb64(d.p256dh).length !== 65 || pushUnb64(d.auth).length !== 16) return { success: false, error: "Invalid notification keys." };
  if (/^https:\/\/[a-z0-9.-]+$/i.test(p.site || "")) remProps().setProperty("PUSH_SITE", p.site);
  if (/^https:\/\/[a-z0-9.-]+\/[\w.\/-]*$/i.test(p.app || "")) remProps().setProperty("PUSH_APP", p.app);
  const same = parsePushDevices(SpreadsheetApp.getActiveSpreadsheet()).some(function(x) {
    return x.endpoint === d.endpoint && x.p256dh === d.p256dh && x.auth === d.auth && x.userName === d.userName;
  });
  if (!same) {
    changePushDevices(function(list) {
      return list.filter(function(x) { return x.endpoint !== d.endpoint; }).concat([d]);
    });
  }
  return { success: true, auto: ensurePushTrigger() };
}

function deletePushDevice(p) {
  changePushDevices(function(list) { return list.filter(function(x) { return x.endpoint !== p.endpoint; }); });
  return { success: true };
}

function testPush(p) {
  const d = parsePushDevices(SpreadsheetApp.getActiveSpreadsheet()).filter(function(x) { return x.endpoint === p.endpoint; })[0];
  if (!d) return { success: false, error: "This phone is not registered. Turn notifications on again." };
  const code = pushSend(d, { title: "Money Book", body: "Notifications are working ✓", tag: "test" }, {});
  return code >= 200 && code < 300 ? { success: true } : { success: false, error: "Notification service refused it (" + code + ")." };
}

// ── What to send
// messages: [{ user ("" = everyone), title, body, tag }]
function pushMessages(devices, messages) {
  const gone = {}, jwts = {};
  messages.forEach(function(m) {
    devices.forEach(function(d) {
      if (gone[d.endpoint] || (m.user && d.userName !== m.user)) return;
      try {
        const code = pushSend(d, { title: m.title, body: m.body, tag: m.tag }, jwts);
        if (code === 404 || code === 410) gone[d.endpoint] = true;   // app removed or notifications switched off
        else if (code >= 300) console.warn("push refused: " + code);
      } catch (e) { console.warn("push failed: " + e.message); }
    });
  });
  if (Object.keys(gone).length) {
    changePushDevices(function(list) { return list.filter(function(d) { return !gone[d.endpoint]; }); });
  }
}

// Every 5 minutes
function pushDue() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), props = remProps(), now = Date.now();
  const last = Math.max(parseInt(props.getProperty("PUSH_LAST"), 10) || now, now - PUSH_LATE_MS);
  props.setProperty("PUSH_LAST", String(now));   // first, so a failed run never repeats alerts
  const devices = parsePushDevices(ss);
  if (!devices.length) return;
  pushMessages(devices, pushReminders(ss, last, now).concat(pushAutoAdded(props), pushBudget(ss, devices, props)));
}

// Reminder alerts that fall after `last` and up to `now`
function pushReminders(ss, last, now) {
  const tz = Session.getScriptTimeZone(), out = [];
  // Starting from the day of `last` keeps alerts just before midnight
  remDesiredEvents(ss, Utilities.formatDate(new Date(last), tz, "yyyy-MM-dd")).forEach(function(e) {
    e.popups.forEach(function(min) {
      const at = e.start.getTime() - min * 60000;
      if (at <= last || at > now) return;
      const when = (min >= 1440 ? "Tomorrow " : min ? "Today " : "") + Utilities.formatDate(e.start, tz, "h:mm a");
      out.push({ user: e.user, title: e.title, body: (e.desc ? e.desc + "\n" : "") + when, tag: e.key });
    });
  });
  return out;
}

function pushAutoAdded(props) {
  const raw = props.getProperty("PUSH_AUTO");
  if (!raw || parseInt(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "HH"), 10) < 8) return [];
  props.deleteProperty("PUSH_AUTO");
  const byUser = {};
  JSON.parse(raw).forEach(function(a) { (byUser[a[0]] = byUser[a[0]] || []).push(a[1] + " " + inr(a[2])); });
  return Object.keys(byUser).map(function(u) {
    const l = byUser[u];
    return { user: u, title: l.length > 1 ? l.length + " auto expenses added" : "Auto expense added", body: l.join(", "), tag: "auto" };
  });
}

// Once per month for 90% and once for 100%. PUSH_BUDGET = { user: "yyyy-MM|level" }
function pushBudget(ss, devices, props) {
  const ym = remToday().slice(0, 7), out = [];
  const sheet = ss.getSheetByName(monthSheetKey(MONTHS[+ym.slice(5) - 1], +ym.slice(0, 4)));
  if (!sheet) return out;
  const sum = {};
  sheet.getDataRange().getValues().slice(1).forEach(function(r) {
    if (!r[0]) return;
    const u = String(r[2]).trim(), s = sum[u] = sum[u] || { Income: 0, Expense: 0 };
    s[String(r[3]).trim()] += parseFloat(r[5]) || 0;
  });
  const told = JSON.parse(props.getProperty("PUSH_BUDGET") || "{}"), seen = {};
  devices.forEach(function(d) {
    const u = d.userName, s = sum[u];
    if (!u || seen[u] || !s || !(s.Income > 0)) return;
    seen[u] = true;
    const pct = Math.round(s.Expense / s.Income * 100), level = pct >= 100 ? 100 : pct >= 90 ? 90 : 0;
    const before = String(told[u] || "").split("|");
    if (level <= (before[0] === ym ? +before[1] : 0)) return;
    told[u] = ym + "|" + level;
    out.push({ user: u, title: "Budget " + pct + "% used", body: inr(s.Expense) + " spent of " + inr(s.Income) + " this month", tag: "budget" });
  });
  if (out.length) props.setProperty("PUSH_BUDGET", JSON.stringify(told));
  return out;
}

// Declarative Web Push (iOS 18.4+): the phone itself shows "notification", even when
// the app's service worker does not run. Other browsers hand the same JSON to sw.js.
function pushBody(message) {
  const app = remProps().getProperty("PUSH_APP"), m = { title: message.title, body: message.body, tag: message.tag };
  if (app) {
    m.web_push = 8030;   // fixed marker from the standard
    m.notification = { title: message.title, body: message.body || "", navigate: app, silent: false };
    if (message.tag) m.notification.tag = message.tag;
  }
  return JSON.stringify(m);
}

// ── Sending one message. Returns the HTTP status.
function pushSend(device, message, jwts) {
  const key = pushKey(), origin = device.endpoint.match(/^https:\/\/[^\/]+/)[0];
  if (!jwts[origin]) jwts[origin] = pushJwt(origin, key);
  return UrlFetchApp.fetch(device.endpoint, {
    method: "post", contentType: "application/octet-stream", muteHttpExceptions: true,
    headers: { "Content-Encoding": "aes128gcm", TTL: "86400", Urgency: "high",
               Authorization: "vapid t=" + jwts[origin] + ", k=" + key.pub },
    payload: pushSigned(pushEncrypt(pushBody(message), pushUnb64(device.p256dh), pushUnb64(device.auth)))
  }).getResponseCode();
}

function pushKey() {
  const props = remProps();
  let d = props.getProperty("PUSH_KEY");
  if (!d) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      d = props.getProperty("PUSH_KEY");
      if (!d) { d = pushB64(pushNumBytes(ecRandom())); props.setProperty("PUSH_KEY", d); }
    } finally { lock.releaseLock(); }
  }
  const num = pushBytesNum(pushUnb64(d));
  return { d: num, pub: pushB64(ecPublic(num)) };
}

function pushJwt(audience, key) {
  const part = function(o) { return pushB64(pushUtf8(JSON.stringify(o))); };
  const text = part({ typ: "JWT", alg: "ES256" }) + "." + part({
    aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: remProps().getProperty("PUSH_SITE") || "https://example.com"
  });
  return text + "." + pushB64(ecSign(pushSha(pushUtf8(text)), key.d));
}

// RFC 8291. eph / salt are given only by tests.
function pushEncrypt(text, theirPub, auth, eph, salt) {
  eph = eph || ecRandom();
  salt = salt || pushRandom().slice(0, 16);
  const pub = ecPublic(eph), shared = pushNumBytes(ecMul(eph, ecParse(theirPub))[0]);
  const hkdf = function(slt, ikm, info, n) { return pushHmac(pushHmac(slt, ikm), info.concat([1])).slice(0, n); };
  const ikm = hkdf(auth, shared, pushUtf8("WebPush: info").concat([0], theirPub, pub), 32);
  const key = hkdf(salt, ikm, pushUtf8("Content-Encoding: aes128gcm").concat([0]), 16);
  const iv  = hkdf(salt, ikm, pushUtf8("Content-Encoding: nonce").concat([0]), 12);
  return salt.concat([0, 0, 16, 0, 65], pub, aesGcm(key, iv, pushUtf8(text).concat([2])));
}

// ── Bytes (0..255 arrays; Apps Script itself uses -128..127)
function pushSigned(a)   { return a.map(function(b) { return b > 127 ? b - 256 : b; }); }
function pushUnsigned(a) { return Array.from(a, function(b) { return b & 255; }); }
function pushUtf8(s)     { return pushUnsigned(Utilities.newBlob(s).getBytes()); }
function pushSha(a)      { return pushUnsigned(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pushSigned(a))); }
function pushHmac(k, a)  { return pushUnsigned(Utilities.computeHmacSha256Signature(pushSigned(a), pushSigned(k))); }
function pushB64(a)      { return Utilities.base64EncodeWebSafe(pushSigned(a)).replace(/=+$/, ""); }
function pushUnb64(s) {
  s = String(s).replace(/=+$/, "");
  try { return pushUnsigned(Utilities.base64DecodeWebSafe(s + "===".slice(0, (4 - s.length % 4) % 4))); } catch (e) { return []; }
}
function pushRandom()    { return pushSha(pushUtf8(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid())); }   // 32 bytes
function pushBytesNum(a) { return BigInt("0x" + a.map(function(b) { return ("0" + b.toString(16)).slice(-2); }).join("")); }
function pushNumBytes(n) {
  return ("0".repeat(64) + n.toString(16)).slice(-64).match(/../g).map(function(h) { return parseInt(h, 16); });
}

// ── P-256. Points are [x, y]; the multiplication works in Jacobian [X, Y, Z]
const EC_0 = BigInt(0), EC_1 = BigInt(1), EC_2 = BigInt(2), EC_3 = BigInt(3), EC_4 = BigInt(4), EC_8 = BigInt(8);
const EC_P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const EC_N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const EC_B = BigInt("0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b");
const EC_G = [BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"),
              BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")];

function ecMod(a, m) { const r = a % m; return r < EC_0 ? r + m : r; }
function ecInv(a, m) {
  let r0 = m, r1 = ecMod(a, m), t0 = EC_0, t1 = EC_1;
  while (r1 > EC_0) {
    const q = r0 / r1;
    let t = r0 - q * r1; r0 = r1; r1 = t;
    t = t0 - q * t1; t0 = t1; t1 = t;
  }
  return ecMod(t0, m);
}

function ecDouble(p) {
  if (!p) return null;
  const P = EC_P, X = p[0], Y = p[1], Z = p[2];
  const d = Z * Z % P, g = Y * Y % P, b = X * g % P, a = EC_3 * ecMod((X - d) * (X + d), P) % P;
  const x = ecMod(a * a - EC_8 * b, P);
  return [x, ecMod(a * (EC_4 * b - x) - EC_8 * g * g, P), ecMod(EC_2 * Y * Z, P)];
}

// p Jacobian + q affine
function ecAdd(p, q) {
  if (!p) return [q[0], q[1], EC_1];
  const P = EC_P, zz = p[2] * p[2] % P;
  const h = ecMod(q[0] * zz - p[0], P), r = ecMod(q[1] * zz % P * p[2] - p[1], P);
  if (h === EC_0) return r === EC_0 ? ecDouble(p) : null;
  const hh = h * h % P, hhh = hh * h % P, v = p[0] * hh % P;
  const x = ecMod(r * r - hhh - EC_2 * v, P);
  return [x, ecMod(r * (v - x) - p[1] * hhh, P), p[2] * h % P];
}

function ecMul(k, q) {
  let p = null;
  k.toString(2).split("").forEach(function(bit) {
    p = ecDouble(p);
    if (bit === "1") p = ecAdd(p, q);
  });
  const i = ecInv(p[2], EC_P), ii = i * i % EC_P;
  return [p[0] * ii % EC_P, p[1] * ii % EC_P * i % EC_P];
}

function ecRandom() { return pushBytesNum(pushRandom()) % (EC_N - EC_1) + EC_1; }
function ecPublic(d) { const q = ecMul(d, EC_G); return [4].concat(pushNumBytes(q[0]), pushNumBytes(q[1])); }
function ecParse(a) {
  const x = pushBytesNum(a.slice(1, 33)), y = pushBytesNum(a.slice(33, 65));
  if (a.length !== 65 || a[0] !== 4 || ecMod(y * y - (x * x * x - EC_3 * x + EC_B), EC_P) !== EC_0) throw new Error("Bad device key");
  return [x, y];
}
function ecSign(hash, d) {
  const z = pushBytesNum(hash);
  for (;;) {
    const k = ecRandom(), r = ecMul(k, EC_G)[0] % EC_N, s = ecMod(ecInv(k, EC_N) * (z + r * d), EC_N);
    if (r !== EC_0 && s !== EC_0) return pushNumBytes(r).concat(pushNumBytes(s));
  }
}

// ── AES-128-GCM → ciphertext + 16-byte tag
function aesXtime(a) { return ((a << 1) ^ (a & 128 ? 27 : 0)) & 255; }

function aesSbox() {
  const box = [99];
  for (let p = 1, q = 1, i = 0; i < 255; i++) {
    p = p ^ aesXtime(p);                                        // p × 3
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255;            // q ÷ 3
    if (q & 128) q ^= 9;
    const rot = function(n) { return ((q << n) | (q >> (8 - n))) & 255; };
    box[p] = q ^ rot(1) ^ rot(2) ^ rot(3) ^ rot(4) ^ 99;
  }
  return box;
}

function aesCipher(key) {
  const box = aesSbox(), w = key.slice();
  for (let i = 16, rc = 1; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) { t = [box[t[1]] ^ rc, box[t[2]], box[t[3]], box[t[0]]]; rc = aesXtime(rc); }
    for (let j = 0; j < 4; j++) w.push(w[i - 16 + j] ^ t[j]);
  }
  return function(block) {
    let s = block.map(function(b, i) { return b ^ w[i]; });
    for (let r = 1; r <= 10; r++) {
      const t = s.map(function(_, i) { return box[s[(i + 4 * (i % 4)) % 16]]; });   // SubBytes + ShiftRows
      s = t.map(function(b, i) {
        const c = i - i % 4, n = t[c + (i + 1) % 4];
        const mixed = r === 10 ? b : b ^ t[c] ^ t[c + 1] ^ t[c + 2] ^ t[c + 3] ^ aesXtime(b ^ n);
        return mixed ^ w[16 * r + i];
      });
    }
    return s;
  };
}

function aesGcm(key, iv, data) {
  const enc = aesCipher(key), R = BigInt("0xe1000000000000000000000000000000"), TOP = BigInt(127);
  const num = pushBytesNum, h = num(enc(new Array(16).fill(0)));
  const mul = function(x) {
    let z = EC_0, v = h;
    for (let i = TOP; i >= EC_0; i -= EC_1) {
      if ((x >> i) & EC_1) z ^= v;
      v = v & EC_1 ? (v >> EC_1) ^ R : v >> EC_1;
    }
    return z;
  };
  const ctr = function(n) { return enc(iv.concat([n >> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255])); };
  const out = [];
  let y = EC_0;
  for (let i = 0; i < data.length; i += 16) {
    const ks = ctr(2 + i / 16), c = data.slice(i, i + 16).map(function(b, j) { return b ^ ks[j]; });
    c.forEach(function(b) { out.push(b); });
    y = mul(y ^ num(c.concat(new Array(16 - c.length).fill(0))));
  }
  y = mul(y ^ BigInt(data.length * 8));   // no additional data, so only the data length
  const tag = pushNumBytes(y).slice(16), mask = ctr(1);
  return out.concat(tag.map(function(b, i) { return b ^ mask[i]; }));
}

function createLoginSheet(ss) {
  const sheet = ss.insertSheet(SHEET_LOGIN);
  // v2.9: header includes Script_URL for URL-based login validation
  sheet.appendRow(["User_ID", "Name", "Password", "API_Key", "Expire_Date", "Script_URL"]);
  sheet.appendRow(["admin", "Admin", "admin123", "", "", ""]);   // ← change after deploy
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(1, 120); // User_ID
  sheet.setColumnWidth(2, 140); // Name
  sheet.setColumnWidth(3, 120); // Password
  sheet.setColumnWidth(4, 280); // API_Key
  sheet.setColumnWidth(5, 200); // Expire_Date
  sheet.setColumnWidth(6, 320); // Script_URL
  return sheet;
}

function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEET_LOGIN))  createLoginSheet(ss);
  if (!ss.getSheetByName(SHEET_SAVING)) getSavingSheet(ss);
  finSheetObj(ss);   // v4.0 — Finance tab
  chitSheetObj(ss);  // v4.1 — Chit Funds
  var curYear = new Date().getFullYear();
  MONTHS.forEach(function(m) { getMonthSheet(ss, monthSheetKey(m, curYear), true); });
  refreshAllYears(); // v3.3 — builds Master_<year>/OverExpense_<year> for every year found
  alignAllSheets();  // v4.3 — numbers centred, text left in existing data
  SpreadsheetApp.getUi().alert(
    "✅ Spendo v3.0 setup complete!\n\n" +
    "Login sheet columns: User_ID | Name | Password | API_Key | Expire_Date | Script_URL\n" +
    "Saving sheet: ID | Date | UserName | Bank | TxType | Amount | Remark | AmountDeductedFromSaving | RemainingSavingBalance | CreatedAt\n\n" +
    "The Script_URL column is optional — fill it with your deployed web app URL\n" +
    "to restrict logins to only that specific deployment.\n\n" +
    "Default credentials:\n  User ID  : admin\n  Password : admin123\n\n" +
    "Change passwords before sharing.\n" +
    "Admin (User_ID = admin) can see all users' transactions."
  );
}