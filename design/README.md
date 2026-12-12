# Design tokens and rules

PunchPace's colours, spacing, type sizes, radii and animation durations live in one file, [`tokens.json`](tokens.json), in the [W3C Design Tokens format](https://www.designtokens.org/), so the web app and a future native app can read the same values.

## How it fits together

- `tokens.json` has two layers:
  - **primitive**: the palette (`ink`, `paper`, `orange`, …) and nothing else.
    Only the theme uses these.
  - **theme**: what each value is _for_ (`text-muted`, `surface-raised`, `step.rest`, `routine.blue`, `tone.jab`) and the scales (`space`, `fontSize`, `radius`, `duration`, `font`).
    The app only uses these.
- `npm run tokens` writes `tokens.css` (one CSS custom property per theme token).
  Edit `tokens.json`, never `tokens.css`; a test fails if they differ.
- CSS uses them as `var(--…)`: colours by name (`--text-muted`, `--routine-blue`, `--tone-jab`), the scales with a prefix (`--space-3`, `--fs-sm`, `--radius-md`, `--duration-fast`, `--font-display`).
- JS in `ui/` refers to tokens the same way (`var(--routine-blue)`, `toneColor(i)`, `tint(colour, 13)` for a see-through version).
  `core/` has no colours at all.

Colours come in **two modes**.
A colour token's `$value` is its dark value and `$extensions.light` its light one (both point at primitives).
`tokens.css` puts the dark mode on `:root` and the light mode where the phone is set to light (unless the app is set to dark) or the app is set to light (`data-mode` on `<html>`, set by `ui/theme.js` from Settings → Mode).
Every contrast rule below is checked in both modes.

## Rules

Tests in `test/tokens.test.js` check the ones marked ✓.

**Colour**

- ✓ No colour values in `core/`, `ui/` or `styles.css`: use a theme token.
  Exceptions: the `theme-color` meta tag and `manifest.webmanifest` can't use CSS variables, so they repeat `--bg` (checked to match).
- ✓ Text is at least **4.5:1** against what it sits on (WCAG AA), on the page, cards and raised cards.
  That's why there are separate text tokens for coloured text: `--accent-text` and `--danger-text` are a little lighter than the `--accent` and `--danger` fills.
- ✓ Text and icons on a bright fill (the accent, routine colours, step colours) use `--on-accent`.
- ✓ The focus ring (`--focus`) is at least **3:1** against every background.
- Meaning isn't carried by colour alone: done, skipped and errors also have an icon or text.
- A routine's **dot** says which routine it is (its colour), never its state: it is always a filled dot in the routine's colour, wherever a routine is listed.
  Up next's heading has the slash like every section heading, not a dot: its big name says which routine it is.
  State has a mark of its own: done is a ✓ (and a muted name) on Home, in This week and on the Routines page; skipped is a muted name with _Skipped_ in words on Home and the Routines page, and the name struck through in This week; This week also shows added once as a dashed outline.
  On the Routines page, whether a routine is on today is its toggle at the end of the row (+ or ✓), never its dot.
  Up next's progress bars count today's routines; they are bars, not dots.
- Tints of a colour (a timeline tile, a move tag) are made with `color-mix()`, not by adding hex alpha to a colour.
- ✓ Each token is used somewhere; remove tokens that aren't.

**Spacing, type, shape, motion**

- Spacing is on a **4px grid** (`--space-1` = 4px … `--space-16` = 64px).
  `--space-half` (2px) is only for fine alignment, and 1px hairlines are fine.
  Sizes of components (a 44px button) are not spacing and can be any value.
- **Vertical space follows how closely things belong together**: the closer, the smaller the gap.
  Five gaps, each with one meaning:
  - 4px (`--space-1`): parts of one thing: an icon and its text, a field and the hint under it
  - 8px (`--space-2`): a label and its field, a heading and what it heads, items in a list
    (the editor's step list is the exception, 4px: its rows read as one timeline, steps and their rests together)
  - 12px (`--space-3`): fields and controls in one group, rows of a form
  - 20px (`--space-5`): groups within a card or a section
  - 24px (`--space-6`): cards and sections on a screen

  16px is not a vertical gap: between groups and between sections must look different.
  The parent sets the gaps (`gap` on a flex or grid stack), and its children carry no margins of their own, so nothing ends up too close by accident.
  A label sits 8px above its field everywhere (one rule in `styles.css`).
  Two boxes touch only when a line divides them (rows of a list).
  The run screen sizes to the screen's height and is the exception.
  `test/e2e/a11y.test.js` measures every gap on every screen.

- **Settings is sections, each a stack**: sections with the slash heading, 24px (`--space-6`) apart, no cards.
  A section's parts carry no margins of their own (no `m-0`, `mb-*`, `mt-*` on them); the section spaces them `--space-3` (12px) apart and `--space-2` (8px) under its heading.
  A section with more than one topic puts each in a group (`.sgrp`, itself a 12px stack, with its topic as an `.ssub` heading 8px above), which the section sets off with `--space-5` (20px) and no line.
  The line belongs to the sections: each one after the first starts with a `--border` line across, 24px above and below it, its name is in the text colour and its slash in the accent, in Settings and in a routine's Routine settings alike (Home keeps the grey slash, next to the routines' colour dots), so sections read apart from the groups inside them.
  Settings with a switch or a slider are rows divided by lines (`.srows`, `.srow`: the name, a hint under it, the control at the end).
  Sound and voice is one form in Settings and as a routine's own (`sndForm`, `.sndbox`): its switches as rows, then its fields in groups of two (`.sndg`: the voice, counting, how it sounds) 20px apart, side by side only where each field gets 16rem.
  New settings follow this without extra classes; `test/e2e/a11y.test.js` measures every gap.
- Two typefaces: **Inter** (`--font-body`) for text, labels, fields and section headings; **Saira** italic (`--font-display`) only for titles, big numbers and the main button (`button.primary`).
  Both are in the app (`fonts/`), so they work offline.
- Controls (Focus): buttons come in a few kinds (**Buttons**, below); a checkbox in a `.chk` label is drawn as a switch; a choice of two or three (`.seg`) is one outlined track with the chosen option lifted out of it.
- **Buttons** (#255): every text button has one size, weight, padding, radius and icon gap, from the `button` tokens (`--button-*`), set once at the top of `styles.css`.
  No screen sets a button's font, padding or weight of its own, and no button has a `style="…"`.
  A kind changes only its colours:
  - **Quiet**, the default `<button>`: a fill one step up from what it sits on (`--fill`: `--surface` on the page's background, `--surface-raised` on a card, a dialog or a phone's step sheet).
    Test, Export JSON, Duplicate, the add-a-step buttons.
  - **Main**, `.primary`: the accent, in Saira italic.
    One to a screen at most.
    `.lg` makes it the large button for the one big action on a screen (Start under Up next, Next on the Done screen).
  - **Strong**, `.strong`: filled in the text colour, for finishing (Done in the editor and Routine settings).
  - **Ghost**, `.ghost`: text only, muted. Back, New, Not now, Edit, Reset to defaults.
  - **Danger**, `.danger` on Quiet or Ghost: the words in `--danger-text`, for taking something away (Delete, Reset all; `.rm` adds the bin).
  - **Icon**: a 44px square with only an icon and a name for screen readers.
  - Buttons side by side are `--button-row-gap` (8px) apart; only a row of icon-only ghost buttons (Home's header) is tighter, as their padding is the gap you see.
  - Not text buttons, with looks of their own: list rows (a routine, a week's day, a step), choices (`.seg`, the days, parts of the day, colours), the − / + of a number, the run screen's controls (sized to the screen), the side bar's list, All routines, the timeline heading's Get ready and rounds (its details, in its small type, with a quiet fill so they read as tappable) and the timeline's zoom (`.seg`).
    `test/e2e/a11y.test.js` measures every other button against its kind and every row's gaps.
- **The editor's fields** (a step's sheet, Routine settings; #243): one control per kind of value, the same everywhere.
  - Every field has its label above it, in small capitals (`--fs-xs`, 600, spaced, uppercase), with a hint after it in plain muted text.
    A choice from a list is a select under its label, never a label and value on one line.
  - A step's sheet starts with its name, with what the step is in a line under it; then what most steps change; the rest under one More settings fold.
  - A number is − value + (`.nstep`; a length the same, `.durw`): the buttons a quiet fill, the value in a field-edged box, its unit (s, ×) muted after it.
    One field to a row; fields of one group 12px apart (`.flds`).
  - A hint or a check under a field is `.fhint`, 4px under it.
  - A list (combos, count words, moves) is typed as text by default (Type), as rows with List; its label row ends in that switch, its hint under it.
  - A list of rows (combos, count words, a sequence's moves, Moves per combo) sits on the sheet itself, no fill, with a line above, under and between its rows (`.lrows`).
    A row's words are on the left content edge and its one action on the right one (a muted bin, a move's time); + Word, + Combo, + Move is its last row.
    An open row's choices follow it on the sheet like any other control.
    Groups are set apart by space, not lines.
  - A fold (More settings, Moves per combo) is a quiet bar: its name, what's changed or in it, a chevron at the end.
  - Taking something away (Delete, Remove move, No rest) has one look: `.rm danger`, a Quiet button with a bin and `--danger-text`.
    Other quiet actions (Duplicate, Archive, Hear one) are Quiet buttons with an icon (`.shq`).
  - A sheet's × and its title sit on the grid: the × on the content edge, its tap area past it.
    On a wide screen the panel's title lines up with the preview's heading.
- **Every section has its heading** (#284): in the editor the Preview, the Timeline, Routine settings and the Steps each start with their `.sech` heading, on every screen.
  On a phone a heading has its own line; its buttons follow under it.
- **A choice** (`.seg`: Then, Runs in, Counting, Mode, Timer; #282) is a row of options while every label fits an equal column, each with `--space-3` on its sides, so labels are never closer than 12px.
  When one doesn't fit (long labels, a narrow panel, large text) it is a list, one option to a line, the picked one in its box (`fitChoice` in `ui/html.js` measures it).
  `test/e2e/a11y.test.js` checks both.
- **What changes the routine, what changes the view** (#270).
  A heading holds what changes the thing under it (the timeline's Get ready, rounds and the add-a-step buttons), each a button with a fill, one `--button-row-gap` apart and `--space-4` after the heading's name, which sets it apart from them.
  What only changes how it's shown (the timeline's zoom: − Fit +, one box in the same quiet fill) sits under it, at the end of the line with its legend.
  Fit shows the whole routine, letting parts go thinner than their 4rem, down to 24px; the timeline opens at the readable size (#284).
  Readable / To scale sits on the same line, before the zoom and in its look (quiet fill, the chosen one lifted), so the two read as one set of view controls; on a phone they get a line of their own, the switch at the start and the zoom at the end (#288).
  Readable gives every part room for its name and time; To scale draws every second the same width, so short parts become thin strips, still reached from the keyboard and the step list.
  The device remembers it.
  A control that can do nothing isn't shown: no zoom box when the routine fits and is too short to zoom into, no Readable / To scale when both would look the same.
  `test/e2e/a11y.test.js` checks the timeline's heading and where its zoom is.
- **Icons in a row, text on their own.**
  An action inside a list row (Home, the Routines page) is an icon, never a word: × (not now, stop), play, play again, + (put on today), ✓ (on today).
  Each row has the same two places for them at its end: a quiet one, then the row's main action.
  A done or skipped row leaves the first place empty (`.nogo`).
  One icon means one thing everywhere: + puts a routine on today, also on a skipped row.
  An action that stands on its own is a word: Start, Not now, All routines, Back, New, the sort, Archived.
- **A row's details are one fact.**
  On Home a routine's row says only how long it takes, right after the name's room and before its icons, so the lengths line up in one column (#258).
  What else is special about a routine (tap to count, its own count length, not logged, Log only) is in Up next and Routine settings, not on its row.
  A row that can be dragged (the Routines page in Your order) shows a grip in place of its dot while a mouse hovers it, and a cursor that grabs; a touch screen has no hover, so the count above the list says how to move one (#271).
- **One shade means one amount.**
  This week's days and History's squares are shaded by the same rule (`heatLevels` in `core/schedule.js`, #251): darker for more workouts, grey when a day had only Log only ones.
- **One grid.**
  What you see lines up, not the boxes around it: a row's dot, a header's Back and the content start on the left content edge; a row's last icon, New and the sort end on the right one.
  A control's tap area that is larger than what it shows sticks out past the edge by a negative margin of its inset (a row icon: 20px in 44px, so `--space-3`; a header text button: its padding, `.edge-start` / `.edge-end`).
  Gaps you see are spacing tokens: icon to icon in a row, and details to the first icon, are `--space-6`.
- **A fill or a ring has room inside.**
  When something without a box gets one (a row lifted to drag, a row that just moved, a row with keyboard focus), the box keeps `--space-3` from what's inside on each side and `--space-1` above and below; it never touches a dot, a grip, a name or an icon.
  The box grows outward instead of pushing the content in (`.rcard::before` reaches past the row), so nothing moves when it shows, and the slot a dragged row will land in is the same box.
- Type sizes come from the **type scale** (`--fs-xs` 12px … `--fs-3xl` 28px at the default text size; `--fs-4xl`, `--fs-5xl` and `--fs-6xl`, 40, 52 and 72px, are display sizes for one big name, like Up next on Home; a name over 20 characters there takes the step under).
  A display name breaks only between words, in balanced lines, never with one lone character on a line: where its longest word or its two lines don't fit, it gets smaller than its step, only as far as it needs (#273).
  The scale is in `rem`, so text follows the text size set in the browser or on the phone; don't set a font size in `px` (and never on `html`).
  Body text is 16px; 12px is only for captions and small uppercase labels.
  The big run-screen numbers scale with the screen (`clamp()`), and a display name is fitted to its room, so they're the exceptions.
- A **routine's name** is one line ending in "…" wherever routines are listed (Home, the Routines page, This week, History, the run screen's top bar), with the full name as its tooltip; Up next shows it on at most two lines, and only the editor shows it whole.
  New names take at most 40 characters (#220), but a longer one can still arrive from an import or another device, so every screen handles it.
- Layouts hold up at a larger text size: nothing sticks out sideways at 320px wide with the text at 200%.
  Breakpoints (`@media (max-width: …)`) are in `em`, so a narrow layout starts earlier when the text is bigger (35em = 560px at the default size).
  A row of buttons or chips wraps rather than overflowing.
- Radii: `--radius-sm` for tags, `-md` for buttons and inputs, `-lg` for cards and dialogs, `-pill` for chips, `-round` for circles.
- Animations use `--duration-fast` (press feedback), `-base` (movement) or `-slow` (progress).
  Decorative ones (a flash, a zoom, a pop) are switched off under `prefers-reduced-motion: reduce`, in the block after `@keyframes pop` in `styles.css`; a smooth scroll becomes a jump.
- Touch targets are at least **44px** (`--size-target`; `--size-target-lg`, 48px, where there is room, like the run controls).
  Buttons, inputs and selects get this as a minimum height.
  A control that looks smaller (an icon, a colour swatch, the − / + in a field) keeps its look and gets the tap area from an invisible `::after` around it: add it to the list at the top of `styles.css`.
  `test/e2e/a11y.test.js` measures every control on every screen.
- ✓ The edge of a field (input, select, text area) uses `--border-control`, at least **3:1**, because it shows where to type.
  Cards and buttons keep the subtle `--border`.
- Don't dim text with `opacity`: it drops below 4.5:1 without the token test noticing.
  Use `--text-muted` instead; `test/e2e/a11y.test.js` checks the contrast of what's on screen.

**Classes instead of inline styles**

The security policy blocks `style="…"` (#61), so styles are classes: the utilities `.text`, `.text-muted`, `.fs-sm`, `.m-0`, `.mt-3`, `.mb-2`, `.mb-3`, `.span-all`, `.w-auto`, `.tap`, `.dim`, `.link`, `.ell`, `.wrap-any` (at the end of `styles.css`), a routine's colour as `--c` (`.rc-blue`, …) and a move's tone as `--t` (`.tone-jab`, …).
A value worked out in JS (a position on the timeline) is set with `el.style` after the HTML is in the page; its sizes come from the tokens too.

## Voice and copy

The app is read at arm's length in the middle of a workout, so text is short and screens hold one decision at a time.

- **A coach, not a manual.**
  Short, plain, present tense, addressed to _you_: "Pick a pace you can hold for 3 rounds."
  Run-screen calls are imperative and terse: "Go go go", "Last one — finish strong".
- **Say what to do, not the jargon.**
  Step cues describe the movement: "Right knee: lift forward, swing out, down".
- **Sentence case** for buttons, labels and headings ("New routine", "Rest between rounds").
  Uppercase comes from CSS (`text-transform` on section heads, the run screen's phase label, small captions), never typed in caps.
- **Separators:** a spaced middle dot `·` joins facts ("3 rounds · 6:30 · Mon Wed Fri"), `×` counts sets ("Boxing 3 × 3 min", "8 × 12"), an em dash marks an aside ("Burpees — max reps").
- **Times** are `m:ss` in fields and stats (`1:15`) and spelled out in hints ("1 min 15 s", `core/time.js`).
  A time that includes an estimate (a step that waits for a tap, #248) reads as approximate: `~` on rows and tiles (`~2:40`), `≈` in the editor's total, "about" in a sentence ("about 3:53 left").
- **No emoji in the UI.**
  Use the stroke icons; old emoji routine icons are mapped to icons when a routine loads (`core/routine.js`).
- **Help is titled as the user's question** ("What is count length?") and answered in one or two sentences.
- **Errors say what happened and what to do:** "Could not save on this device (storage full or blocked).
  Export a JSON backup in Settings."

## Icons

- One flat stroke set (`IC` in `ui/html.js`, drawn by `svgi()`): 24px grid, stroke width 2, round caps and joins, no fill, `currentColor` so an icon takes its text colour.
  `play`, `pause`, `prev` and `next` use a filled shape.
- 20px by default, 14–18px in chips and compact rows, 22–30px on run controls.
- A routine is known by its colour, not an icon (#188): the twenty sport icons (`activity` … `bounce`, the first entries of `IC`) stay only so stored routines keep their `icon`.
  A new UI icon is drawn the same way: on the 24px grid, strokes only, no colours of its own.
- An icon next to a label sits before it, `--space-2` apart (`.ib`; in a button, `--button-icon-gap`).

## Logo

- The mark is two interlocking italic Ps: the front P and the word in `--logo-word`, the rear P in `--logo-mark`.
  The header wordmark (`#appName`) is at most 214px wide.
- `icon.svg` is the mark on a `#252525` rounded square, for the favicon and other small places.
  The install icons in `icons/` show the same mark.
- The logo takes its colours from `--logo-word` and `--logo-mark`, which have a value for each mode.
  Don't recolour it any other way.
- The brand slash, a 4px bar skewed −16° (`.sech::before`), marks **every section heading** (small caps in Inter) and echoes the italic logo.
  On headings it is grey (`--text-muted`), so it doesn't compete with the routines' colour dots; in Settings and Routine settings it is the accent, so each section's start stands out; on the run screen it takes the step's colour.
  Orange is kept for the main action, progress and the logo.
  Field labels and small groups inside a section (the days of the week) stay plain; on Home each part of the day is a section of its own.
  It is the only ornament.

## Changing a token

1. Edit `tokens.json` (add a primitive if it's a new colour, then point a theme token at it).
2. `npm run tokens`, then `npm run check`: the contrast tests tell you if a colour pair became hard to read.
3. Check the screens it touches on a phone-sized screen.
