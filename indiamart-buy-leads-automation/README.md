# IndiaMART Buy Leads Automation Chrome Extension

This Chrome extension scans visible IndiaMART seller Buy Lead cards, matches lead titles against positive and negative keywords, applies optional filters, processes matching leads, and exports lead data to Google Sheets.

## Included Features

- Settings page similar to the supplied reference screenshot.
- Enable/disable automation toggle.
- Start and Stop controls in both settings and popup.
- Positive title keywords: at least one must match.
- Negative title keywords: any match skips the lead.
- Optional filters for state, category, quantity, order value, and GST verified text.
- Auto-scroll to load more leads.
- Configurable scan interval from 10 to 30 seconds.
- Safe delay between actions.
- Duplicate prevention using `chrome.storage.local`.
- Clear debug logs and console messages.
- Google Sheet export through an Apps Script web app.
- Advanced CSS selector overrides for IndiaMART page changes.

## Files

- `manifest.json`: Chrome extension manifest.
- `content.js`: IndiaMART page scanner, matcher, extractor, auto-scroll, and action clicker.
- `background.js`: logging and Google Sheet webhook export.
- `settings.html`, `settings.js`, `styles.css`: settings UI.
- `popup.html`, `popup.js`: quick Start/Stop popup.
- `google-apps-script.gs`: Google Sheet webhook script.

## Google Sheet Setup

1. Create a Google Sheet.
2. Open `Extensions > Apps Script`.
3. Paste the contents of `google-apps-script.gs`.
4. Save the script.
5. Click `Deploy > New deployment`.
6. Select `Web app`.
7. Set `Execute as` to `Me`.
8. Set `Who has access` to the account/access level you prefer. For simplest testing, use `Anyone with the link`.
9. Deploy and copy the Web app URL ending in `/exec`.
10. Paste that URL into the extension settings under `Google Sheet webhook URL`.

The Sheet will receive these columns:

- Lead title
- Buyer requirement/details
- Location
- Time posted
- Quantity
- Order value
- Category
- Matched keyword
- Page URL
- Processed time

## Installation

1. Open Chrome and go to `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select this folder:

   `indiamart-buy-leads-automation`

5. Open the extension settings page.
6. Add positive keywords, optional negative keywords, filters, timing, and Google Sheet webhook URL.
7. Open the IndiaMART seller Buy Leads page.
8. Click `Start` from the settings page or extension popup.

## Testing Checklist

1. Start with `Action after match` set to `Export only`.
2. Add one very specific positive keyword that appears in a visible lead title.
3. Set scan interval to `10`.
4. Open the IndiaMART Buy Leads page and keep it visible.
5. Confirm a matching card gets a green/blue outline.
6. Confirm a row appears in your Google Sheet.
7. Check `Debug Logs` in settings for scan, skip, process, and export messages.
8. Switch `Action after match` to `Click contact/reply button` after export-only testing is successful.

## Advanced Selector Tuning

IndiaMART can change page markup. If the extension does not identify cards or buttons correctly, use the advanced selector fields:

- `Lead card selector`: CSS selector for one complete lead card.
- `Lead title selector`: CSS selector for the bold title inside each card.
- `Contact button selector`: CSS selector for the contact/reply button inside each card.

Leave these empty unless the defaults do not work.

## Safety Notes

Keep scan and click delays conservative. The extension is designed to avoid duplicate processing and rapid repeated clicks, but any automation on a third-party website should be tested gently and used according to the website account rules and applicable terms.
