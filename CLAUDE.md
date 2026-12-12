# PunchPace

Audio-guided routine timer (reps, timed blocks, sequences, boxing combos) for people who do the same routines daily or weekly.
Installable PWA, works offline, optional sign-in to sync.
Open source; the goal is an app that is safe to use and easy to contribute to.

Live: https://punchpace.app (Firebase Hosting); code at https://github.com/punchpace/punchpace.
The old addresses forward to punchpace.app with the device's data (`core/move.js`, `ui/move.js`; `#stay` keeps the old one open): https://workout-pacer.web.app gets every deploy, https://agepoor.github.io/repflow/ (the repo's old home, under the app's old name) is a frozen copy (`.claude/rules/deploy.md`).

Details for one part of the code are in `.claude/rules/`, each loaded when you open a file it covers: `editor.md`, `screens.md` (wide layouts, run screen), `core.md` (modules, types, format), `cloud.md` (sign-in, sync, the Firebase project), `deploy.md` (build, CI, preview), `tests.md` (browser tests, screenshots), `pages.md` (SEO, link previews).
When you change what one of them describes, update it.

## Commands

No bundler: plain ES modules, served as static files.
`package.json` only holds the dev tools (ESLint, Prettier, Vitest, TypeScript for type checks only; Node 22.12+).

```bash
npm ci                                       # install the dev tools
npm run check                                # lint, format check, type check and tests: run before every commit
npm run typecheck                            # type check core/ only (tsc reads the JSDoc types; nothing is compiled)
npm test                                     # tests only (npm run test:watch while working)
npx vitest run test/steps.test.js            # one test file
npm run test:rules                           # database rules tests in the Firebase emulator (needs Java 11+; CI runs them too)
npm run stats                                # usage counts per day from the live database (needs a Firebase login with access to the project)
npm run test:e2e                             # browser test: builds _site, makes and runs a routine at phone size, reloads offline (once: npx playwright install chromium)
npm run screenshots                          # rebuild the README screenshots in docs/screenshots/ (phone, tablet, computer)
npm run format                               # apply Prettier
npm run tokens                               # write tokens.css after changing design/tokens.json
npm run dev                                  # dev server at http://localhost:8000: the repo as is, live reload, no offline cache
node scripts/serve.js --build                # build _site and serve it as deployed, offline worker included (what test:e2e uses)
bash build.sh _site                          # build the site only (decodes icons/fonts from base64)
for f in core/*.js ui/*.js cloud.js sw.js; do node --check "$f"; done   # syntax check
node -e "import('./core/schedule.js').then(m=>console.log(Object.keys(m)))"  # load a core module in Node
```

Agents without a screen: the `run-punchpace` skill (`.claude/skills/run-punchpace/`) starts the app and drives it in headless Chromium at phone size (click, fill, screenshot, offline), and covers running the browser tests in the cloud container.

While working, `npm run dev` shows each change on save (in the Claude desktop app, `.claude/launch.json` opens it in the browser pane).
`_site` is a build output: rebuild it to check offline, never commit it.
`.gitattributes` keeps LF line endings in every checkout, Windows too, so `npm run check` gives the same result locally as in CI.

Prettier formats all code and Markdown (`npm run format`).
Formatting-only commits go in `.git-blame-ignore-revs` so `git blame` skips them; run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once locally.

## Layout

- `index.html`: the page and all views; loads `tokens.css`, `styles.css` (all CSS) and `ui/main.js`.
  `privacy.html`: the privacy policy.
- `core/`: app logic with no DOM or browser APIs, so it runs in Node; type-checked through JSDoc (`tsconfig.json`).
- `ui/`: everything on screen and on the device: views, editor (`outline.js`), run screen (`runner.js`), settings, history, sound and voice, storage, sync.
- `cloud.js`: Firebase Auth and Realtime Database, loaded only after sign-in or opening Settings; access is limited by `database.rules.json`.
- `design/`: the design tokens (`tokens.json`), the script that writes `tokens.css` from them, and the design rules (`design/README.md`).
- `schema/routine.schema.json`: the routine format (JSON Schema), versioned by `cv`; served with the site.
- `docs/multi-device.md`: how a running workout behaves across devices and windows.
  Read it before changing `ui/runner.js` or the run parts of `ui/sync.js`, and update it with them.
- `test/`: Vitest tests for `core/`, one file per module; `test/rules/` for the database rules; `test/e2e/` for the Playwright browser tests (`a11y.test.js` checks every screen against the design and accessibility rules).
  `npm test` skips the last two.
- `sw.js`: offline cache. `build.sh`: build script. `.github/workflows/deploy.yml`: checks every PR, deploys `main`.
- `eslint.config.js`: lint rules per folder; it reads the element ids from `index.html` because `ui/` uses them as globals.

## Rules

- **Pushing to `main` deploys to the live app.**
  Work on a branch and open a PR; don't push to `main` unless asked.
- `core/` only imports from `core/`.
  `ui/` calls into `core/`, never the other way round.
  Pass state into core functions instead of reading globals.
- No inline code or styles: the Content Security Policy blocks `onclick="…"` and other inline handlers, `<script>` blocks and `style="…"` (#61).
  Buttons and fields name an action instead: `data-on="click:startRun"` in `index.html`, `${does('click:startRun', r.id)}` in HTML built in `ui/`; register the action in `ui/main.js` (`plainActs`, or `acts` when it needs the element).
  See `ui/actions.js`.
  Styles come from a class (a routine's colour: `rc(r.color)` gives `.rc-blue`); a value worked out in JS is set with `el.style` after the HTML is in the page.
  `test/csp.test.js` fails on inline handlers and `style="…"`.
- A new external host (a script, an API, a sign-in domain): add it to the policy in both `firebase.json` (header) and the `<meta>` tag in `index.html` (for GitHub Pages); `test/csp.test.js` checks they match.
- New or renamed file the app loads: add it to `FILES` in `sw.js`, or the app breaks offline.
  Don't edit `CACHE`: `build.sh` names it after the commit, so every deploy refreshes the offline cache.
- Never rename storage keys (`rf2_*`) or synced paths (`users/<uid>/v2/…`, `users/<uid>/run`, and the old `users/<uid>/doc`, read once to move an account): it would lose people's data.
- Sync stores one item per routine and workout, and the database rules accept only known keys, types and sizes: a new synced field or path needs a rule and a test in `test/rules/`, or its writes are refused (details in `.claude/rules/cloud.md`).
- Changing the routine data shape: update `schema/routine.schema.json`, add a step to `MIGRATIONS` in `core/routine.js` and bump `CV` (the schema's `cv`), so old routines, exports and other synced devices keep working.
  Ship a format change only after the newer-version guard (`isNewer`) has been live for at least a month.
- No unclaimed names (domains, organizations, handles) in issues, PRs, commits or code: keep them on _Platforms & accounts_ in Notion until they're claimed.
- Use the design tokens, never hard-coded values: colours by role (`--text-muted`, `--surface`, `--accent-text`, `--routine-blue`), spacing on the 4px grid (`--space-3`) with vertical gaps by relationship (4, 8, 12, 20, 24: `design/README.md`), the type scale (`--fs-sm`), `--radius-*`, `--duration-*`.
  Follow the rules in `design/README.md` (contrast, scales, touch targets); `test/tokens.test.js` checks the colour ones.
  There are two modes, light and dark: check a change in both.
- Buttons are one of a few kinds (Quiet, the default; `.primary`, `.strong`, `.ghost`, `.danger`; #255), sized once from `--button-*`: never give a button its own font, padding or weight.
- Every field and control has a name a screen reader can say: a `<label for>` pointing at its field (ids in HTML built in `ui/` come from what they belong to, e.g. `${b.id}-mode`), or `aria-label` where there's no visible label.
  Something you tap is a `<button>`, not a `div` with a click action, so a keyboard reaches it.
- Styles that repeat in the templates use the utility classes at the end of `styles.css`.
- Follow the existing style: Prettier formatting, a short comment at the top of each module saying what it does, comments that explain _why_.
- Markdown has one sentence per line, so two branches editing the same paragraph rarely touch the same line.
- Update `README.md` when a user-facing feature changes.
  Its _What it does_ is one short line per point, saying what it does for you, not which buttons do it: how things work goes in the guides (#85).
  A change to a screen the README shows (home, run, editor, week) also refreshes its screenshots: `npm run screenshots`, then check the new pictures and commit them.
- `CONTRIBUTING.md` is the short version of these rules and commands for contributors: keep it in step when they change.

## UX and copy

- Guidance guides, it doesn't enforce: features like parts of the day and Up next suggest an order; users can ignore them or switch them off in Settings.
- UI text is plain and short.
  Step cues say what to do ("Right knee: lift forward, swing out, down"), not exercise jargon.
- Voice, separators (`·`, `×`), times, icons and the logo: follow `design/README.md`.
- Check changes on a phone-sized screen; it's mostly used on Android as an installed app.

## Workflow

- Work comes from GitHub issues (templates in `.github/ISSUE_TEMPLATE/`; PR template in `.github/pull_request_template.md`).
  Phases are milestones; each issue has one row on the PunchPace board in Notion.
- One issue per session.
  For anything beyond a small fix, plan first and check the plan before coding.
- Changing `core/`: add or update its tests in `test/`, and give new exported functions JSDoc types.
- Before finishing: `npm run check`, build, run it, check the change in the browser (including offline if `sw.js` changed).
  Changed `ui/`, `index.html`, `sw.js` or the security policy: also `npm run test:e2e`, and update it when the flow it follows changes.
- Commit subjects describe what changes for the user, in plain words, e.g. "Up next label back on the home screen, quieter outline for the other routines".
  Reference the issue (`#27`) in the PR.
- Releases: the version lives only in `package.json`; steps in `CONTRIBUTING.md` (_Releases_).
  The routine format's `cv` is a separate version.

## Working in parallel

Several sessions often work at once, each on its own branch.
To keep merge conflicts rare:

- Start from the latest `main`.
  When `main` moves on, merge it into the branch (`git fetch origin main && git merge origin/main`) rather than rebasing a pushed branch, then run the checks again.
- Put new CSS next to the rules for the same component, and new tests in the `describe` for their screen, not at the end of the file: two branches that both append to the end of `styles.css` or `a11y.test.js` conflict.
- Screenshots can't be merged: refresh them as the last step of a PR, and after a conflict regenerate them on the merged code (`npm run screenshots`) instead of picking a side.
- Formatting-only changes across many files get their own PR, merged while no other PRs are open.
