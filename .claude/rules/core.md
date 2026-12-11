---
paths:
  - 'core/**'
  - 'test/*.test.js'
  - 'schema/**'
  - 'types/**'
  - 'tsconfig.json'
---

# core/: modules and types

What each module holds:

- `routine.js`: the routine model and migrations (`MIGRATIONS`, `CV`), `newBlock`.
- `schedule.js`: days, parts of the day, up next, the week view's days (`weekDays`) and streaks.
- `steps.js`: the step list, boxing moves (stable ids) and combo tones.
- `engine.js`: the timer engine.
- `voice.js`: voice timing.
- `merge.js`: sync merge and the items the account stores.
- `move.js`: moving data from the old addresses.
- `time.js`: durations and dates.
- `timeline.js`: the editor's timeline, a routine as the parts it runs, each with its block.
- `preview.js`: what the editor's preview shows, and the timeline's `layout`.
- `about.js`: what the editor's settings and notes card says.
- `windows.js`: what another open window's storage change means, and which window of this device plays a running workout (`playsHere`, `restoreAs`, `isCopy`, `runWhere`; #79, `docs/multi-device.md`).
  Anything that clears this device's data writes `WIPE_KEY` so the other windows reload.
  A sync's answer is merged into what's stored now, read again first if another window wrote meanwhile (`staleData` in `ui/storage.js`, #260).
- `stats.js`: usage counts (#129): the events that can be counted, the queue, the write that adds them, and `npm run stats`'s table.
  Only event names and the day are ever sent; `database.rules.json` accepts exactly `EVENTS` (`test/stats.test.js` checks).
- `report.js`: problem reports from Settings → About: the text and the email and issue links; never routines or account details.
  `ui/errors.js` keeps the last errors in memory for it.

## Types

`npm run typecheck` checks `core/` with `tsconfig.json`; `ui/` isn't checked.
The files stay plain JS: types are JSDoc comments (`/** @param {Routine} r */`), and TypeScript only checks them, it never builds anything.
The data shapes are typedefs next to their code: `Routine`, `Block`, `Sound` in `core/routine.js` (keep them in step with `schema/routine.schema.json`), `Step` in `core/steps.js`, `Doc`, `Item`, `Workout` in `core/merge.js`.
It isn't strict (no null checks, parameters without a type are allowed), so it can tighten as types are added.
Only the ES library is loaded, plus `types/web.d.ts` for the few Web APIs that Node has too: using the DOM in `core/` fails the check.

## Tests

One test file per module (`test/<module>.test.js`).
Tests run in the `Europe/Amsterdam` time zone (`vitest.config.js`) because dates are local time.
`test/schema.test.js` checks that routines, and the demo routines in `docs/screenshots/demo.json`, are valid.

## The routine format

A device on an older version leaves a routine with a higher `cv` exactly as it is (`isNewer`: `norm` and `canon` pass it through; it opens read-only and can't be started, archived or skipped; #155).
That's why a format change ships only after the guard has been live for at least a month.
Sync merges across devices (`core/merge.js`), so new fields need a sensible merge.
