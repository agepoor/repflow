---
paths:
  - 'cloud.js'
  - 'database.rules.json'
  - 'firebase.json'
  - 'privacy.html'
  - 'core/merge.js'
  - 'ui/sync.js'
  - 'ui/storage.js'
  - 'test/rules/**'
---

# Sign-in, sync and the Firebase project

`cloud.js` loads Firebase Auth and the Realtime Database, only after sign-in or opening Settings.
The config in it is public; access is limited by `database.rules.json`.

## Sign-in and App Check

- Sign-in runs through `punchpace.app` (`authDomain`, the security policy's `frame-src`) from every address the app runs on.
  Each address must be in Firebase Auth's Authorized domains and allowed on the API key.
- The Google and GitHub OAuth apps redirect to `https://punchpace.app/__/auth/handler`.
- App Check (`APP_CHECK`: a reCAPTCHA site key, public) proves requests come from the app's own pages.
  It and the database start only once someone is signed in, so signed-out visitors never load reCAPTCHA (the privacy policy says so).
  reCAPTCHA needs `https://www.google.com` in the policy's `script-src`, `frame-src` and `connect-src`.
- Firebase Auth loads Google's sign-in script from `https://apis.google.com` (`script-src`), and that script sometimes calls back there, so it is in `connect-src` too: blocked, it is a console error that fails the browser tests (#286).
- Testing locally against the real database: set `APP_CHECK_DEBUG` and add the printed token in Firebase → App Check.
- The browser API key only allows the Identity Toolkit, Token Service and Firebase App Check APIs, from the app's own addresses.

## Sync

- Sync stores one item per routine and workout (`users/<uid>/v2/routines/<id>`, `…/history/<id>`, plus `order`, `parts`, `since`), each with `m`, when it was written.
- A device asks only for items written since it last looked (`rf2_synced`), so a change to sync should keep downloads to what changed.
  `database.rules.json` indexes `m`.
- Which version wins lives in `core/merge.js` (`merge`, `newer`; for the running workout `runWins`).
  `setRun` in `cloud.js` writes the running workout in a transaction that only replaces a version the device knew about, and the database rules refuse a write to the same workout whose `u` isn't higher.
- The database rules check the shape and size of every write (only known keys, types, size limits).
  A new synced field or path, including in `users/<uid>/run`, needs a rule and a test in `test/rules/`, or its writes are refused.
  `test/e2e/fake-cloud.js` doesn't check the rules, so a new or changed run field needs a rules test too.
- Changing the rules: update `test/rules/` and run `npm run test:rules` (the emulator, project `demo-punchpace`, `firebase.json`, `vitest.rules.config.js`).
  CI publishes the rules just before the app on Firebase Hosting, so both can change in one PR.
  A rule that refuses something the app used to write also refuses devices still on the older version until they update (#55).
  Don't publish rules in the console: the next merge overwrites them.

## Usage counts

- `ui/stats.js` counts events from `core/stats.js` in `rf2_stats` and sends them to `stats/<day>/<event>` in one PATCH with server increments, on opening the app and when it's hidden.
  Only `punchpace.app` sends (not previews, tests or local runs); Settings → About → Share usage counts (`S.stats`) turns it off.
- The rules let anyone, signed in or not, add 1 to 50 to a known event on a date, and nobody read: `npm run stats` reads with the Firebase CLI as a project member.
  A new event needs its name in `EVENTS`, a rule, and a line in `privacy.html`.
- The counts are sent by REST without App Check, so this only works while App Check isn't enforced on the Realtime Database.

## The project

- It's on the Blaze plan: a budget in Google Cloud Billing (Budgets and caps) emails the billing admin at €5, €20 and €50 a month.
- The Realtime Database is backed up daily to the bucket `workout-pacer-default-rtdb-backups` (Belgium).
  A lifecycle rule deletes backups after 30 days, soft delete keeps them 7 more, and `privacy.html` says so: change it with them.
- Restoring: download a backup from Realtime Database → Backups and import it into a new, empty database instance to check it.
  Import over the live database only to recover from a fault, and only after taking a manual backup first.
- `privacy.html` is the privacy policy, a static page without scripts.
  Update it (and its date) when what's stored or who processes it changes.
