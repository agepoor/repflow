---
paths:
  - '.github/**'
  - 'build.sh'
  - 'sw.js'
  - 'firebase.json'
  - 'package.json'
  - 'scripts/**'
---

# Build, offline cache and deploy

- `build.sh` builds the site (decodes icons and fonts from base64), names the offline cache after the commit, and writes the version and commit into Settings → About.
- `sw.js` is the offline cache; every file the app loads is in its `FILES`.
- `scripts/serve.js` is the local server (`npm run dev`, and `--build` for `test:e2e` and `npm run screenshots`).
  It sends the hosting headers from `firebase.json`; on Windows it runs `build.sh` with Git's bash.
- Hosting settings and headers (security headers including the Content Security Policy, `no-cache` for code so the offline worker gets updates) are in `firebase.json`.

## CI and deploy (`.github/workflows/deploy.yml`)

- It runs `npm run check`, `npm run test:rules` and `npm run test:e2e` on pull requests and on `main`.
- Only when all three pass does it deploy `main`: first the database rules (`npm run deploy:rules`, in the `firebase` job just before Hosting), then GitHub Pages and Firebase Hosting (https://punchpace.app and https://workout-pacer.web.app).
- The domain's DNS is at Namecheap: an A record and a `hosting-site` TXT record for Firebase, next to the email-forwarding records.
- Each pull request deploys to the one Firebase preview channel `preview`, whose link is commented on the PR.
  This needs the `FIREBASE_SERVICE_ACCOUNT_WORKOUT_PACER` secret and is skipped without it, e.g. for Dependabot.
  Pull requests never publish rules; a preview runs against the live rules.
- The preview has one fixed address (`workout-pacer--preview-<hash>.web.app`) and shows the most recently pushed PR.
  That address is allowed once, like the others, in Firebase Auth's Authorized domains, on the browser API key and on the reCAPTCHA key, so sign-in works there.
  The channel expires 30 days (Firebase's maximum) after the last PR deploy; the next PR then gets a new hash, which has to be allowed again in those three places.
- The deploy key (the service account in the secret) has Hosting's roles plus a custom role, _Database rules deployer_, with only `firebase.projects.get`, `firebasedatabase.instances.get` and `firebasedatabase.instances.update` (what `firebase deploy --only database` checks), instead of the broad Realtime Database Admin.
  Whoever can publish rules can also open the database with them, so treat the key as an admin key; it lives only in the repo secret.
- CI uploads the traces of failed browser tests as the `e2e-traces-<attempt>` artifact (#257).

## Dependencies and repo settings

- `.github/dependabot.yml`: weekly update PRs for the dev tools and actions.
  The Firebase SDK version in `cloud.js` and the firebase-tools version in `test:rules` and `deploy:rules` are updated by hand.
- Secret scanning, Dependabot alerts and CodeQL code scanning are on in the repo settings.
