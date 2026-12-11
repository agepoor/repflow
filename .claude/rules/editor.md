---
paths:
  - 'ui/outline.js'
  - 'ui/editor.js'
  - 'ui/sheets.js'
  - 'ui/preview.js'
  - 'core/preview.js'
  - 'core/timeline.js'
  - 'core/about.js'
  - 'test/e2e/editor.test.js'
---

# The editor

The editor is `ui/outline.js` (#152; the only one since #191, the Focus layout since #151).

- A header: Back, the name with its steps and length, Test and Done.
  Edits autosave, so Back and Done both keep them.
- A silent preview (`ui/preview.js`; what it shows comes from `core/preview.js`): the step at the playhead as the run screen would show it, with play and a clock.
  It never makes a sound.
- The timeline from `core/timeline.js` as tiles, roughly to scale (or exactly, To scale).
  A short part is at least 4rem wide so its time shows and a tap finds it (#240: `layout` in `core/preview.js`); the preview still plays it at its real pace (`rate`).
  It has Get ready, the rounds (their own sheet, `rounds`; with two or more each round is marked above its tiles, `#e2Bands`) and chips to add a step in its heading.
  A tap on a tile moves the preview to its start and opens the part, and never closes it.
  Pressing and dragging on the ruler or the rounds above the tiles scrubs the preview (`tlScrub`, at least 24px tall for WCAG 2.5.8), as Shift and an arrow do from the keyboard.
  The playhead is a head on the ruler with the preview's time and a line through the tiles (`#e2Head`).
  It opens readable (#270: `layout`'s `zoom` 1): fitted to the width however long the routine, and scrolling sideways only when it has too many parts for each to keep its minimum.
  − Fit + under the tiles, at the end of the legend's line (`tlZoom`, one `.seg`: the heading only holds what changes the routine) draw it half or twice as wide, up to 8px a second (`canZoomIn`), keeping the playhead where it was on screen.
  Fit, and − all the way, show the whole routine (#284: `zoomFit`, below 1 when the readable size scrolls): parts get thinner than 4rem, never under 24px (`FLOOR`), so a phone with very many parts still scrolls a little.
  Each routine opens at the readable size, not at Fit; + from Fit goes back to it.
  The zoom box is hidden (`#e2Zoom`) when − and + would both do nothing: a routine that fits and is too short to zoom into.
  Before it, Readable / To scale (#288: `tlScale`, `#e2Scale`, remembered on the device in `S.tlScale`): to scale, `layout` gives no part a minimum, so every second is the same width, the whole routine fits the width at zoom 1 (`zoomFit` is 1) and + still zooms in.
  A part narrower than a tile's padding is a strip (`.tls.tiny`); the timeline's arrows and the step list still reach it.
  The switch is hidden when both would look the same (`scaleDiffers`); switching goes back to zoom 1.
- A Routine settings card (its text from `core/about.js`) and the steps as rows in the routine's colour, only the steps numbered (new steps from `newBlock` in `core/routine.js`).
- A test run stopped returns to the editor (`afterTest`).

It writes the routine through fields that `ui/editor.js` reads (`readHead`, autosave).
Routine settings (`#e2Set`, opened by Edit on the card) holds colour, days, part of day, sound, logging, seconds per count and notes.
Get ready, rounds, rest between rounds and Continue sit in a hidden holder (`#edFields`), set from the outline and its sheets.

A step opens in its own sheet (`#edSheet`, `ui/sheets.js`: one per kind of step, writing through `setB`, so the routine format doesn't change).
Its basics are in view, everything else under one More settings fold whose title, like the line under the name, names what's changed (`changes`).
Its title is the step's number, its name the first field; Delete shows Undo for a few seconds.
Combos, count words and a sequence's moves are plain text with the old syntax (Type, the default) or rows (List; the device remembers a switch to List per kind of list in `S.typeIn`).
A sequence's move that waits for a tap has an optional About how long field (#248): it writes `Move @6 @tap`; empty, the line counts as `TAP_EST`.
A text box writes through `setB` without drawing the sheet again, so typing keeps its place.

From 48em wide (#156; the Focus board since #151) the editor fills the screen and the side bar makes way:

- the preview large on the left;
- on the right a panel with what you open (the same `#edSheet`, opened with `show()` instead of `showModal()`, or Routine settings), or else the settings card and the steps as rows (`#e2Panel`, #245: a row opens its step in the panel and closing it brings focus back to the row; the row at the preview's playhead is marked, `markNow`);
- the timeline across the bottom, framed by lines rather than cards.

The Position line in a step's panel (‹ Move earlier, › Move later) changes the order.
A step's panel starts with its name, a timed step's then with its cue (Name, Cue, Length), and Duplicate and Delete sit at the bottom of every step's panel.

Routines have no icon on screen (#188); the `icon` field stays in the format and sync.

`test/e2e/editor.test.js` covers the editor: it passes tasks 1, 3, 4, 5 and 6 of the editor test (#150) and matches the Focus board (name, settings and notes card, numbered rows in the routine's colour, chips).
Each kind of step's sheet and Routine settings save what they change; a routine the old editor saved opens with its rows and is stored unchanged; it works with only the keyboard.
On a computer and a phone turned sideways it checks the Focus board: a step (opened from the timeline, in the Name, Cue, Length order) and Routine settings in the panel beside the preview, the timeline across the bottom, and with nothing open the settings card and the step rows in the panel, a row opening its step there.
