---
name: run-punchpace
description: Build, run, drive and screenshot PunchPace (the punchpace repo's PWA routine timer, formerly repflow). Use when asked to start the app, click through it, check a ui/ change in a real browser, take a screenshot, test offline, call a core/ function directly, or run its unit and browser tests.
---

PunchPace is a static PWA (plain ES modules, no bundler). An agent runs it by starting the repo's own server and
driving headless Chromium at phone size with `.claude/skills/run-punchpace/driver.mjs`: one command per line on stdin,
from a heredoc or under tmux. All paths are relative to the repo root.

## Setup

Node 22.12+ (the container has 22.23). Nothing to `apt-get`.

```bash
npm ci
```

## Run (agent path)

1. Start a server, wait for it, then drive it. Dev server (repo as is, live reload, no offline worker) on 8000:

```bash
npm run dev > /tmp/punchpace-dev.log 2>&1 &
timeout 30 bash -c 'until curl -sf http://127.0.0.1:8000/ >/dev/null; do sleep 0.5; done'
```

Built site (what deploys: `_site`, offline worker, version in Settings). Needed for `offline`. Use a port other than
4173, which `npm run test:e2e` starts its own server on:

```bash
node scripts/serve.js --build --port 4174 > /tmp/punchpace-built.log 2>&1 &
timeout 90 bash -c 'until curl -sf http://127.0.0.1:4174/ >/dev/null; do sleep 0.5; done'
```

2. Drive it. Make a routine, start it, watch the count go down, stop it:

```bash
node .claude/skills/run-punchpace/driver.mjs <<'EOF'
click button:New routine
fill #eName Agent smoke
click button:Timed
click #edit button:Start
text #big
sleep 2000
text #big
ss run
click button:Stop
view
text #list
errors
EOF
```

With the README's demo routines, against the build, then offline:

```bash
node .claude/skills/run-punchpace/driver.mjs --url http://127.0.0.1:4174/ --demo <<'EOF'
click #weekBtn
ss week
click #week button:Back
offline on
reload
text #list >> text=Morning mobility
offline off
errors
EOF
```

Screenshots land in `/tmp/punchpace-shots/NN-<name>.png` (`--out` to change). Look at them with Read. The process
exits 1 if the page logged any console error, like the e2e tests.

Options: `--url <base>` (default `http://127.0.0.1:8000/`), `--demo` (load `docs/screenshots/demo.json` into
storage on an empty device), `--desktop` (1280×800 instead of Pixel 7), `--device "<Playwright device name>"`.

| command                                                              | what it does                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `click <target>` / `fill <target> <text>` / `wait <target>`          | act on an element                                                               |
| `text [target]`                                                      | print its innerText (default `body`)                                            |
| `view`                                                               | which views have class `on`: `lib` (home), `edit`, `run`, `week`, `hist`, `set` |
| `ss [name]`                                                          | screenshot of the viewport                                                      |
| `press <key>`, `sleep <ms>`, `goto [path]`, `reload`, `size <w> <h>` |                                                                                 |
| `eval <js>`                                                          | run an expression in the page, print it as JSON                                 |
| `offline on\|off`                                                    | waits for the offline worker, then cuts the network (build only)                |
| `reset`                                                              | clear localStorage and caches, reload: a first-time visitor                     |
| `errors`, `help`, `quit`                                             |                                                                                 |

A target is `role:Name` (exact accessible name, e.g. `button:New routine`), `<scope> role:Name` (e.g.
`#edit button:Start`), or any Playwright selector (`#eName`, `#list >> text=Push-ups`). Every command answers `ok` or
`ERR <message>`; lines starting `! ` are console errors and failed requests as they happen.

For step-by-step work, keep one browser open under tmux:

```bash
tmux new-session -d -s pp -x 200 -y 50
tmux send-keys -t pp 'node .claude/skills/run-punchpace/driver.mjs --demo' Enter
timeout 30 bash -c 'until tmux capture-pane -t pp -p | grep -q "^ready"; do sleep 0.2; done'
tmux send-keys -t pp 'click #weekBtn' Enter
tmux send-keys -t pp 'view' Enter
sleep 1; tmux capture-pane -t pp -p | grep -v '^$' | tail -5
tmux send-keys -t pp 'quit' Enter
```

Stop the servers by port (`$!` is only the npm wrapper):

```bash
lsof -ti:8000 -sTCP:LISTEN | xargs -r kill; lsof -ti:4174 -sTCP:LISTEN | xargs -r kill
```

## Direct invocation (core/)

`core/` has no DOM, so its functions run straight in Node:

```bash
node -e "import('./core/time.js').then(m=>console.log(Object.keys(m).join(' ')))"
```

## Test

```bash
npm run check                        # lint, format, type check, 322 unit tests; ~10 s
bash .claude/skills/run-punchpace/pw-shim.sh   # cloud container only, once: see Gotchas
PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers npx playwright test --trace off   # browser tests, 42, ~1.5 min
```

In the cloud container 41 of 42 browser tests pass; _Settings fills in a problem report_ fails on the blocked Firebase
SDK (below), not on the app. `npm run test:rules` (Java + firebase-tools download) wasn't run here.

## Run (human path)

`npm run dev`, open http://localhost:8000 (the Claude desktop app opens it via `.claude/launch.json`). Ctrl-C stops it.

## Gotchas

- **Playwright browser mismatch.** The repo pins `@playwright/test` 1.65, which wants `chromium_headless_shell-1255`;
  the container has only 1243 at `/opt/pw-browsers`, and `playwright install` is blocked. The driver launches
  `/opt/pw-browsers/chromium` directly when it exists. For `npx playwright test`, `pw-shim.sh` symlinks the wanted
  build to it under `/tmp/pw-browsers`; the newer client drives the older Chromium fine. On a normal machine neither is
  needed: `npx playwright install chromium` once.
- **Settings loads the Firebase SDK** from `www.gstatic.com` (`cloud.js`), which the cloud network policy blocks.
  Sometimes the requests fail at once (four `Failed to load resource: net::ERR_FAILED` console errors, driver exits 1),
  sometimes they just hang until the next reload (`! request failed: … (net::ERR_ABORTED)`, not counted as errors).
  Either way it's the container, not the app; sign-in and sync can't be exercised here. Keep Settings out of a flow
  whose exit code you care about. `! request failed: …/__dev/events` on a reload of the dev server is its live-reload
  stream and harmless too.
- **"Voice coach is not working on this device"** toast on the run screen: headless Chromium has no speech voices.
  Harmless; the timer runs.
- **Icon buttons are named by `aria-label`/`title`, not their text.** Home's week, history and settings buttons are
  `#weekBtn`, `#histBtn`, `#setBtn` (`button:This week` also works); the views' back arrows are `button:Back`, except
  Settings' `button:← Back`. `button:Week` matches nothing.
- **Several views have a Start button**, so scope it: `#edit button:Start`. Unscoped, `first()` may hit a hidden one
  and time out after 10 s.
- **`view` says `edit run` while a workout runs**: the run screen opens over the editor.
- **A new device isn't empty**: without `--demo` home shows five starter routines (burpees, boxing…). `--demo` only
  fills an empty device, so `reset` then `reload` to switch.
- **`offline on` against the dev server** does nothing useful: `npm run dev` replaces the offline worker with one that
  steps aside. Use the build.
- **ESLint lints `.claude/`**: `eslint.config.js` gives `.claude/**/*.mjs` Node and browser globals for this driver.

## Troubleshooting

- **`Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1255/...`** from `npx playwright test`: run
  `pw-shim.sh` and set `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers`.
- **`ERR locator.click: Timeout 10000ms exceeded.`**: the target doesn't exist or isn't visible in this view. Check
  `view`, then list the buttons:
  `eval [...document.querySelectorAll('#week button')].map(b=>b.getAttribute('aria-label')||b.textContent.trim())`.
