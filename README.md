# Hisaab: split, settle, start fresh

**Live app:** https://hisaab-barabar-one.vercel.app/


A free, private expense-splitting web app. No accounts, no server, no API keys.
Everything lives in your browser. Each month ends with a settle-up and a clean wipe.

## Run it
- Easiest: double-click `start.bat` (Windows) or run `./start.sh` (Mac/Linux). Needs Python 3. It serves the folder at http://localhost:8080.
- Or host the folder as-is on any static host (Netlify drop, GitHub Pages, Cloudflare Pages, any web server).
- Opening `index.html` directly (file://) works for everything except receipt scanning, which needs http(s).
- On a phone, open the hosted URL and use "Add to Home Screen" to install it as an app.

## What it does
- Groups, members, expenses with equal / exact / percent / shares / itemised splits (tax and tip shared proportionally), multiple payers, categories, notes, comments, receipt photos.
- Multi-currency with a stored exchange rate per expense (optional live rate lookup).
- Smart settle-up: fewest payments (or pairwise view), partial payments, cash payments.
- UPI: "Pay via UPI" opens your UPI app with payee and amount pre-filled (INR groups). QR fallback. The receiver confirms receipt, so nothing is marked paid on trust.
- Monthly cycle: when everything is settled, wipe the month in one tap. Unsettled balances can be carried over or forgiven. Optional 7-day undo.
- Insights, CSV export, printable report, dark mode, offline use (PWA).
- Receipt scanning (OCR) runs locally in your browser with bundled Tesseract. Nothing is uploaded.
- Share a group with a link or code (a snapshot). Importing merges by id and latest edit.

## Privacy and security
- No API keys exist anywhere in the code. The only network calls are optional exchange-rate lookups (api.frankfurter.dev, open.er-api.com), which send no personal data.
- Strict Content-Security-Policy, no inline scripts or styles, all user text escaped, imports sanitised, CSV export guards against formula injection.
- UPI links are only built from validated UPI IDs and amounts, and open only on the user's tap.

## Honest limits
- Data is per device. There is no live multi-device sync; use share links or the backup export to move data.
- A wipe deletes the month from this device. Other people's copies are separate until they import the wipe.
- OCR is best on clear, printed receipts. Always review scanned items.
- UPI cannot confirm payment automatically; the receiver taps "Got it".
- "Hisaab" is a placeholder name; change it in `index.html`, `manifest.webmanifest`, and `js/app.js`.

## Tests
`node tests/core.test.js` runs the core logic tests.
