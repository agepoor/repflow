# PunchPace

_Think once. Move without thinking._

PunchPace talks you through the routines you repeat every day or week, from a morning stretch to a boxing session, so you can keep your eyes off the screen and just move.

<p>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png"><img src="docs/screenshots/home.png" width="200" alt="Home screen: how many of today's routines are done on top, then Up next with Start and how often it was done this week; below it the rest of today, grouped by morning, midday and evening"></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/run-dark.jpg"><img src="docs/screenshots/run.jpg" width="200" alt="Run screen during a boxing round: Work over a large 2:54, the combo 1-2-3 under it, then a bar with what's next and 10:54 left, and a wide Pause button"></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/editor-dark.png"><img src="docs/screenshots/editor.png" width="200" alt="Editor: the routine's name, a silent preview of the step at the playhead, the timeline as tiles drawn to scale (short ones a little wider, so they can be read), and the routine settings"></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/week-dark.png"><img src="docs/screenshots/week.png" width="200" alt="Week view: today open with its routines, the other days with a dot per routine, filled when done"></picture>
</p>
<p>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/tablet-run-dark.jpg"><img src="docs/screenshots/tablet-run.jpg" width="400" alt="On a tablet on its side: the run screen during a boxing round, a large 2:54 beside the combo 1-2-3, with a bar and the next four steps under Coming up"></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/computer-home-dark.png"><img src="docs/screenshots/computer-home.png" width="400" alt="On a computer: Home with a side bar for Today, This week, History, Routines and Settings; today's routines in the middle; this week and the last 12 weeks on the right"></picture>
</p>

## Try it

Open **https://punchpace.app** in any modern browser, on a phone, tablet or computer.
You can install it like an app, and it works offline from then on:

- **Android:** in Chrome, ⋮ → _Install app_.
- **iPhone and iPad:** in Safari, the share button → _Add to Home Screen_.
- **Computer:** in Chrome or Edge, the install button in the address bar.

You don't need an account.
Without one, everything stays on your device.
Sign in with Google or GitHub only if you want your routines and workouts on more than one device.

## What it does

- **Guides you by voice:** it counts, times and calls out each step, so you never have to look.
- **Fits any routine:** reps, timed work, step-by-step sequences, boxing combos and rest, in as many rounds as you like.
- **Plans your day:** routines show up on the days and times of day you choose, with the next one ready to start.
- **Keeps track:** a history, streaks, and a week that shows what's done and what's left.
- **Easy to edit:** a timeline of your routine with a silent preview, so you see how it runs before you start.
- **Works anywhere:** on a phone, tablet or computer, installable, offline, and synced across devices if you sign in.
- **For everyone:** light and dark, follows your text size and reduce motion, works with a keyboard and a screen reader.

## Feedback

Something not working, or an idea?
[Open an issue](https://github.com/punchpace/punchpace/issues/new/choose) and pick _Something's wrong_ or _I have an idea_.
All you need is a GitHub account.

In the app, **Settings → About → Email a report**, **Open a GitHub issue** or **Copy report** fills in the version, your browser and recent errors for you.
You see the report before it's sent; it never includes your routines.

## Contribute

Want to fix something or add a feature?
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to run the app locally, how a change gets in, and the rules that keep it safe and working offline.
In short: you need git, bash and Python 3 to run it (no bundler, plain JavaScript modules), and Node 22.12+ for the checks.

Every push to `main` deploys to the live app, so all changes go through a pull request.

## Security

Found a security problem?
Please report it privately, not in a public issue: see [SECURITY.md](SECURITY.md).

## Privacy

Without an account, your routines and workouts stay on your device.
With one, they sync through Firebase (database in Belgium).
There are no ads and no tracking.
The app counts how often it is opened and its main features are used, as totals per day with nothing about you or your routines; Settings → About turns that off.
[privacy.html](privacy.html), also linked in the app's Settings, says what's stored, where, and how to delete it.

## Licence

The code is licensed under the [Apache License 2.0](LICENSE): use, change and share it, also in closed or commercial apps, as long as you keep the licence and copyright notices and mark the files you changed.
Contributions are accepted under the same licence.
The licence gives no right to use the PunchPace name or logo as your own (section 6).

The type is [Inter](https://github.com/rsms/inter) for text and [Saira](https://github.com/Omnibus-Type/Saira) for titles and numbers, both under the SIL Open Font License 1.1 (`fonts/OFL-Inter.txt`, `fonts/OFL-Saira.txt`).
