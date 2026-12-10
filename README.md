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
- **Readable at arm's length:** the run screen shows the kind of step, a big timer and what to do, with a bar for the workout so far, what's next and how long is left.
  Prefer the countdown circle?
  Pick it in _Settings → Timer_.
- **Fits any routine:** reps, timed work, step-by-step sequences, boxing combos and rest, in as many rounds as you like.
- **Plans your day:** routines show up on the days and times of day you choose.
  The home screen is today only: its first line says how many of today's routines are done, then the one to do next sits as _Up next_, with how often you did it this week; _Not now_ moves on to the next one, and a skipped routine keeps its place with a + to bring it back.
  A workout paused or running on another device shows as a banner above it, with play to carry on here.
  _All routines_ lists every routine, sorted your way, with one tap to put any of them on today (or take it off); press and hold one to move it, or drag it with a mouse.
- **Keeps track:** workouts are logged, with streaks, a history, and a week that shows what is done and what is still to do (and what you did in earlier weeks).
- **Works anywhere:** installable, works offline, and syncs across devices if you sign in.
- **Uses the space:** on a tablet or computer a side bar takes you to Today, This week, History, Routines and Settings (a rail of icons on a smaller tablet or a phone on its side).
  On a wide screen Home shows this week and the last 12 weeks beside today, and the run screen on its side puts the timer beside the step, with the next steps under _Coming up_ below the bar.
  Installed, the app turns with your device.
- **Fits your settings:** light or dark like your phone, or set it in _Settings → Mode_; text follows the text size set in your browser, and flashes and pops stay off when your device is set to reduce motion.
- **Edits at a glance:** the editor plays your routine back without a sound in a small preview, showing the step, its time left and what it says at each moment, as the run screen would.
  Under it, the timeline shows every step as a tile as long as it runs (a short one a little wider, so its time shows), in the routine's colour: tap one to move the preview to it and change it, or drag along the time ruler above it to scrub through the routine, as in a video editor (or Shift and the arrow keys); add a step with the + buttons above it.
  Get ready and the rounds sit in its heading too, and each round is marked above its steps.
  Steps are numbered in the list below; a step shows what you usually change, and the fine-tuning (seconds per count of its own, rest after it, which rounds it runs in, …) waits under _More settings_, which names what you've changed.
  A deleted step comes back with _Undo_.
  Combos, count words and a sequence's moves are chips you tap, or switch to _Type_ to write them as plain text, one combo or move per line.
  A card sums up when it's planned, its sound and logging, and the first lines of your notes (_Show all_ for the rest); _Edit_ opens them.
  _Test_ plays the routine without logging it and brings you back to the editor when you stop.
  On a tablet, a computer or a phone turned sideways the editor fills the screen: the preview large on the left, what you open in a panel on the right, or else the card and the list of steps, and the timeline across the bottom.
- **Screen readers and keyboards:** every button and field says what it is, everything works with only a keyboard, each screen starts reading at its heading, and with the voice coach off a screen reader says each new step.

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
