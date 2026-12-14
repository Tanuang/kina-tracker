# Kina Tracker — notes for Codex and Claude

Personal finance app for one person in Bougainville, PNG. Installable web app (PWA): plain HTML, CSS and JavaScript, no build step, no frameworks.

## Files
- `index.html` – page layout and all styles
- Screens: home (account tiles, Tools tiles), account page, category page, currency exchange (`fx`), calculator (`calc`), Accounts, History, Settings. The phone's back button goes back one screen at a time and only closes the app from home.
- `app.js` – all app logic
- `sw.js` – offline cache. **Bump `VERSION` every time any file changes**, or phones keep the old version.
- `manifest.webmanifest`, `icons/` – home-screen install

## Data
- Stored only on the phone, in localStorage key `kinaTracker.v1`.
- Money is stored as whole **toea** (integers, K1 = 100). Never store floats.
- `accounts`: `{id, name, purpose, start, cur, created}`. `start` is the starting balance in the account's own currency. `cur` is an ISO code (missing means `PGK`). An account's currency can't change once it has records.
- `tx`: `{id, ts, type: 'exp'|'inc'|'trf', amt, amt2?, acc, to?, cat, date: 'YYYY-MM-DD', note}`. Amounts are in the account's currency. For a transfer, `acc` is the from-account and `to` the to-account; `amt2` is the amount received when the two accounts use different currencies.
- `fx`: `{perKina: {AUD: 0.3359, ...}, manual: {AUD: 2.95}, updated, source}`. `perKina` is units of that currency per 1 Kina (as the rate services return it). `manual` is the user's own rate as Kina per 1 unit and wins over the online rate.
- Exchange rates come from open.er-api.com, falling back to cdn.jsdelivr.net/npm/@fawazahmed0/currency-api. They refresh whenever the phone is online and the saved rates are over 10 minutes old; offline, the last saved rates are used. The service worker must not cache these requests.
- An account's balance = start + income − expenses − transfers out + transfers in (`amt2` for cross-currency transfers in).
- Totals across accounts are shown in Kina, converting foreign accounts at the current rate.
- If the data format ever changes, migrate old data on load. Never lose the user's records. Backups (JSON) must keep restoring.

## Rules
- Must keep working fully offline.
- Plain, non-technical wording in the UI. Currency is always shown as `K 1,234.50`.
- Escape any user-typed text before putting it into HTML (`esc()` in app.js).
- Test on a phone-sized screen (about 390px wide).
