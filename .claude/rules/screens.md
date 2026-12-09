---
paths:
  - 'index.html'
  - 'styles.css'
  - 'manifest.webmanifest'
  - 'ui/main.js'
  - 'ui/views.js'
  - 'ui/week.js'
  - 'ui/runner.js'
  - 'test/e2e/a11y.test.js'
---

# Screens: wide layouts and the run screen

Wider screens (#193) use em widths, so larger text keeps the phone layout.

- From 48em a side bar (`#side`, before `<main>`) replaces Home's header buttons and the views' Back (`.navback`).
  It holds Today, This week, History, Routines, Settings and New routine, each opening its view through `goTo` in `ui/main.js`, which first saves an open editor; `show()` marks the current one.
  Up to 64em it is a rail of icons.
- From 72em Home gets a second column (`#homeSide`, filled by `homeSide` in `ui/week.js`): this week and History's heatmap, each opening its view.
- The run screen on its side puts the timer beside the step from 48em wide (or under 32em high), and with room shows the next four steps as Coming up (`#coming`, from `stepUI` in `ui/runner.js`) instead of Up next.
- The run screen's timer is a bar (the default, the Focus design: the kind of step over a big number, then a bar with the workout so far, what's next and how long is left: `#kindL`, `#prog`) or the countdown circle.
  It's chosen in Settings → Timer, a device setting (`S.timer`, not synced), shown as `data-timer` on `#run`.
- The installed app isn't locked to portrait (`orientation: any` in `manifest.webmanifest`).

Before changing `ui/runner.js` or the run parts of `ui/sync.js`, read `docs/multi-device.md` (the model of a running workout across devices and windows) and update it with them.
