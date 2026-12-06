# Kina Tracker — notes for Codex and Claude

Personal finance app for one person in Bougainville, PNG. Installable web app (PWA): plain HTML, CSS and JavaScript, no build step, no frameworks.

## Files
- `index.html` – page layout and all styles
- `app.js` – all app logic
- `sw.js` – offline cache. **Bump `VERSION` every time any file changes**, or phones keep the old version.
- `manifest.webmanifest`, `icons/` – home-screen install

## Data
- Stored only on the phone, in localStorage key `kinaTracker.v1`.
- Money is stored as whole **toea** (integers, K1 = 100). Never store floats.
- `accounts`: `{id, name, purpose, start, created}`. `start` is the starting balance.
- `tx`: `{id, ts, type: 'exp'|'inc'|'trf', amt, acc, to?, cat, date: 'YYYY-MM-DD', note}`. For a transfer, `acc` is the from-account and `to` the to-account.
- An account's balance = start + income − expenses − transfers out + transfers in.
- If the data format ever changes, migrate old data on load. Never lose the user's records. Backups (JSON) must keep restoring.

## Rules
- Must keep working fully offline.
- Plain, non-technical wording in the UI. Currency is always shown as `K 1,234.50`.
- Escape any user-typed text before putting it into HTML (`esc()` in app.js).
- Test on a phone-sized screen (about 390px wide).
