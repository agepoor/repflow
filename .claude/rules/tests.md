---
paths:
  - 'test/e2e/**'
  - 'playwright*.js'
  - 'docs/screenshots/**'
---

# Browser tests and screenshots

## How the browser tests work

- `test/e2e/` is the Playwright browser test (`playwright.config.js`).
  It builds and serves `_site` on port 4173, then at phone size makes a routine, starts it, stops it and reloads offline, and fails on any console error (CSP violations included).
  `npm test` skips it.
- A test waits on state (a class, a stored value, `history.state`), never a fixed time, and there are no retries.
- Test runs are silent on purpose, so they can run in the background.
  Chromium starts with `--mute-audio` (beeps), and the app speaks at volume 0 when `navigator.webdriver` is set (`QUIET` in `ui/sound.js`), because speech goes through the system's voice engine, which no browser mute reaches.
- `devices.test.js` runs one workout on two devices (browser contexts) without Firebase, and in two windows of one browser (pages of one context, signed out, #79).
  It serves `test/e2e/fake-cloud.js` in place of `cloud.js`, which shares the running workout between them.
  The stand-in doesn't check the database rules, so a new or changed run field also needs a rules test.
  It covers the cases of `docs/multi-device.md` that behave as described.

## What `a11y.test.js` checks

It opens every screen and fails on:

- a control with a tap area under 44px, or any WCAG A/AA problem axe-core finds (contrast under 4.5:1, a field or control without a name; axe-core is injected with the security policy bypassed for that test only);
- anything sticking out sideways at 320px wide with the text at 200%, and run screen parts that overlap on a short screen with the text at 200%;
- anything on the run screen that moves or changes size while a step runs (new combos of very different lengths, counts with cue words; recorded every frame, so an effect that moves things fails too), or a combo or cue that doesn't fit its room;
- a home card's name or details running under its buttons;
- a vertical gap on any screen (the run screen aside) that isn't one of the spacing rule's five, or a label not 8px above its field;
- a Settings section whose parts aren't spaced by its one rule (`design/README.md`);
- a text button that differs from its kind (size, weight, padding, radius, height, fill), or a row of buttons not `--button-row-gap` apart;
- a flash or pop under reduce motion.

With workouts in storage it opens a day of the week and a workout in History by keyboard and checks both screens again.
It checks that Home's rows show only their length, lined up (#258), that Up next's name breaks only between words in at most two lines from 320px to a computer, with the text at 100% and 200% (#273), that This week's days have the colours of their squares in the 12 weeks (#251), and that on a computer a routine on the Routines page moves with a mouse drag, without a hold (#271).
It makes a routine, puts it on today and moves it on the Routines page (Alt+arrow), starts and stops it with only the keyboard (focus moves to each view's heading and back to where you left home), and checks the run screen announces each step (`#runSay`) when the voice coach is off.
At tablet and computer sizes it checks the run screen on its side (no overlaps, Coming up), Home's second column from 72em (and none at 1024px), and the side bar: each view opens from it and is marked current, it makes way for the editor (Back keeps the routine), a phone has none, and a phone on its side gets the rail.

`editor.test.js` is described in `.claude/rules/editor.md`.

## Screenshots

`docs/screenshots/take.js` makes the README screenshots (`npm run screenshots`, its own `playwright.screenshots.config.js`).
It builds the site, loads the demo routines (`demo.json`, an export) and a made-up history straight into storage, pins the date, time and random combo order so a picture only changes when its screen does, and stops on a console error.
It takes a phone (home, run, editor, week), a tablet on its side (run) and a computer (home), each in light and in dark mode (`name-dark`).
The README shows the one that matches its reader's mode (a `<picture>` per screenshot).
