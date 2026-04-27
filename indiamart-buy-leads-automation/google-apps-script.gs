const SHEET_NAME = "Leads";

function doPost(e) {
  const sheet = getLeadSheet_();
  const payload = JSON.parse(e.postData.contents || "{}");

  sheet.appendRow([
    payload.title || "",
    payload.details || "",
    payload.location || "",
    payload.timePosted || "",
    payload.quantity || "",
    payload.orderValue || "",
    payload.category || "",
    payload.matchedKeyword || "",
    payload.pageUrl || "",
    payload.processedTime || ""
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function getLeadSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      "Lead title",
      "Buyer requirement/details",
      "Location",
      "Time posted",
      "Quantity",
      "Order value",
      "Category",
      "Matched keyword",
      "Page URL",
      "Processed time"
    ]);
  }

  return sheet;
}
