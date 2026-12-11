/* Browser test: the editor (#152, the only one since #191). It opens on the outline under a timeline, and the tasks
   from the editor prototype's test (#150) work: make a routine from nothing (1), change the rest after a step (3), set
   a step to round 1 only (4), the routine's settings (5), move a step up and remove one (6). A step's sheet keeps its
   basics in view and the rest under More settings, and its lists can be typed as plain text. A routine saved by the old
   editor opens with its rows and stays as it was, and the screen works with only the keyboard. */
import { test, expect } from '@playwright/test';

// opens a routine in the editor from the Routines page, where every routine is (#207)
async function openRoutine(page, name) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#rlist button.info', { hasText: name }).click();
}

// puts a routine on today from the Routines page (+), then starts it from Home
async function startToday(page, name) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  const tog = page.getByRole('button', { name: 'Today: ' + name });
  if ((await tog.getAttribute('aria-pressed')) !== 'true') await tog.click();
  await page.locator('#routines').getByRole('button', { name: 'Back' }).click();
  await page
    .getByRole('button', { name: 'Start ' + name })
    .first()
    .click();
}

// New routine is on the Routines page (#207): opened from Home's All routines, unless it is open already
async function newRoutine(page) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#routines').getByRole('button', { name: 'New routine' }).click();
}

const edit = (page) => page.locator('#edit');
const sheet = (page) => page.locator('#edSheet');
// opens the open step's More settings, where everything but its basics is
const more = (page) => sheet(page).locator('details.more > summary').click();
/* closes the open step with Esc and waits until the editor has taken it in. The browser puts focus back on the opener
   as the sheet closes, but the editor's own close handler runs a moment later (the dialog's close event): it draws the
   rows again and focuses the opener again, taking focus from anything focused in between. It empties the sheet first */
async function escSheet(page) {
  await page.keyboard.press('Escape');
  await expect(sheet(page)).not.toBeVisible();
  await expect(sheet(page)).toBeEmpty();
}

// the routine as stored on this device
const stored = (page, name) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem('rf2_routines')).find((r) => r.name === name), name);
// adds a step of a kind with its chip under the timeline, and closes the sheet it opens
const ADD = (page) => page.getByRole('group', { name: 'Add a step' });
async function addStep(page, chip) {
  await ADD(page).getByRole('button', { name: chip, exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  await sheet(page).locator('.shhead .shclose').click();
  await expect(sheet(page)).not.toBeVisible();
  // focus is back on the chip once the sheet has closed
  await expect(ADD(page).getByRole('button', { name: chip, exact: true })).toBeFocused();
}

// k rounds more, in the Rounds sheet opened from the timeline's heading; closes it again unless asked to keep it open
async function moreRounds(page, k, keep = false) {
  await page.locator('.tlhl .tlq', { has: page.locator('#e2RndT') }).click();
  for (let i = 0; i < k; i++) await sheet(page).getByRole('button', { name: 'One round more' }).click();
  if (!keep) await sheet(page).locator('.shhead .shclose').click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
});

test('one editor: no switch in Settings, the outline opens', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Try the new editor' })).toHaveCount(0);
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();
  await newRoutine(page);
  await expect(page.locator('#e2List')).toBeVisible();
  await expect(page.locator('#blocks')).toHaveCount(0);
});

// a routine as the old editor saved it (with the defaults it filled in): an icon, three rounds, a step with a rest after it in round 1 only, a step in
// the last round only and a Rest block
const OLD = {
  id: 'old',
  name: 'Old one',
  icon: 'glove',
  color: 'green',
  cv: 3,
  rounds: 3,
  rest: 45,
  prep: 10,
  sec: 1,
  notes: 'Keep it',
  days: [1, 3],
  blocks: [
    {
      id: 'r',
      type: 'reps',
      name: 'Squats',
      reps: 5,
      counts: 2,
      mode: 'guided',
      repPause: 0,
      cues: '',
      display: 'both',
      restAfter: 15,
      firstOnly: true,
      lastOnly: false,
    },
    { id: 't', type: 'timed', name: 'Plank', work: 40, cue: '', restAfter: 0, lastOnly: true },
    { id: 'z', type: 'rest', name: 'Rest', work: 30, restAfter: 0, lastOnly: false },
  ],
};
test('a routine from the old editor opens with its rows and is stored unchanged', async ({ page }) => {
  await page.evaluate((r) => localStorage.setItem('rf2_routines', JSON.stringify([r])), OLD);
  await page.reload();
  await openRoutine(page, 'Old one');
  const keys = await page
    .locator('#e2List [data-k]')
    .evaluateAll((L) => L.map((e) => e.dataset.k).filter((k) => /^(prep|b:|a:|round)/.test(k)));
  expect(keys).toEqual(['b:r', 'a:r', 'b:t', 'b:z']); // Get ready and the rounds: in the timeline's heading
  await page.locator('#edit').getByTitle('Back').click();
  const r = await stored(page, 'Old one');
  const { upd, ...rest } = r;
  expect(rest).toEqual(OLD);
});

// a new name stops at 40 characters, with the count from 30 on; a longer one stored before is kept whole (#220)
test('a new name takes at most 40 characters and shows its count near the limit', async ({ page }) => {
  await newRoutine(page);
  const name = page.locator('#e2Name'),
    count = page.locator('#e2Count');
  await name.fill('');
  await page.keyboard.type('Shadow boxing');
  await expect(count).toBeHidden();
  await page.keyboard.type(' with a jump rope warm-up and a long cool-down');
  await expect(name).toHaveValue('Shadow boxing with a jump rope warm-up a');
  await expect(count).toBeVisible();
  await expect(count).toHaveText('40 / 40');
  await expect(name).toHaveAttribute('aria-describedby', 'e2Count');
});
test('a longer name stored before opens whole and is stored unchanged', async ({ page }) => {
  const long = 'Morning mobility with shoulder circles, hip openers, deep squats and a long cool-down walk';
  await page.evaluate((r) => localStorage.setItem('rf2_routines', JSON.stringify([r])), { ...OLD, name: long });
  await page.reload();
  await openRoutine(page, 'Morning mobility');
  await expect(page.locator('#e2Name')).toHaveValue(long);
  await expect(page.locator('#e2Count')).toHaveText('90 / 40');
  // another change saves the routine; the name stays as it was
  await moreRounds(page, 1);
  await edit(page).getByRole('button', { name: 'Done', exact: true }).click();
  const r = await stored(page, long);
  expect(r.rounds).toBe(4);
});

test('editor as the Focus board: header, preview, timeline, settings card, numbered steps, chips', async ({ page }) => {
  await newRoutine(page);
  await expect(page.locator('label[for="e2Name"]')).toHaveText('Routine name');
  // a new routine's name is a placeholder until you name it (#151 review, point 12)
  await expect(page.locator('#e2Name')).toHaveValue('');
  await expect(page.locator('#e2Name')).toHaveAttribute('placeholder', 'Name this routine');
  await page.locator('#e2Name').fill('Morning mobility');
  // the header: Back, Test and Done; a routine starts from Home
  for (const name of ['Back', 'Test', 'Done'])
    await expect(edit(page).getByRole('button', { name, exact: true })).toBeVisible();
  await expect(edit(page).getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
  const card = page.locator('#e2About');
  // one name for one thing: the card is Routine settings, as what Edit opens (#151 review, point 9)
  await expect(card.getByRole('heading', { name: 'Routine settings' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Edit routine settings' })).toBeVisible();
  await expect(card).toContainText('Any day');
  await expect(card).toContainText('Get ready 0:10 · sound from Settings · logged, counts for streaks');
  await expect(edit(page).getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(page.locator('#pvName')).toHaveText('Get ready');
  await addStep(page, 'Timed');
  await expect(edit(page).getByRole('heading', { name: 'Timeline' })).toBeVisible();
  await expect(page.locator('#e2Shape')).toHaveText('1 step');
  // only the steps are numbered (#151 review, point 5)
  const rows = page.locator('#e2List .olrow');
  // Get ready and the rounds in the timeline's heading, not as rows (on a phone too)
  await expect(page.locator('.tlhl .tlq').first()).toHaveText(/Get ready\s*0:10/);
  await expect(page.locator('#e2RndT')).toHaveText('1 round');
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toHaveText(/^1\s*Work\s*0:30/);
  // a work step's bar is the routine's colour
  const bar = (row) => row.locator('.olbar').evaluate((e) => getComputedStyle(e).backgroundColor);
  const dot = await page.locator('#e2About .dot').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bar(rows.nth(0))).toBe(dot);
  await edit(page).getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
  expect((await stored(page, 'Morning mobility')).blocks).toHaveLength(1);
});

test('rounds, rest between rounds and what comes after still save', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Rounds');
  await addStep(page, 'Timed');
  // the rest between rounds is in the Rounds sheet
  await moreRounds(page, 2, true);
  await sheet(page).getByLabel('Rest between rounds', { exact: true }).fill('0:45');
  await sheet(page).getByRole('radio', { name: 'Wait for a tap' }).click();
  await sheet(page).locator('.shhead .shclose').click();
  // closing takes the sheet's step off the history (issue 182), a moment later: a reload before then is cut off
  await expect.poll(() => page.evaluate(() => !(history.state && history.state.sheet))).toBe(true);
  await page.reload();
  const r = await stored(page, 'Rounds');
  expect(r).toMatchObject({ rounds: 3, rest: 45, hold: 'rounds' });
});

test('task 1: a new routine with a timed and a reps step, 3 rounds, that runs', async ({ page }) => {
  await newRoutine(page);
  await expect(page.locator('#edNew')).toBeVisible();
  await page.locator('#e2Name').fill('Task one');
  await addStep(page, 'Timed');
  await addStep(page, 'Reps');
  await moreRounds(page, 2);
  await expect(page.locator('#e2RndT')).toHaveText('3 rounds');
  // Get ready 0:10, then 3 × (Work 0:30 + Reps 10 × 2 at 1 s), rest between rounds 1:00 twice: a plain new Reps step
  // doesn't make the routine minutes longer (#151 review, point 7)
  await expect(page.locator('#e2Tot')).toHaveText('≈ 4:40');
  await expect(page.locator('#e2List .olcard .olrow')).toHaveCount(2);
  await edit(page).getByRole('button', { name: 'Done', exact: true }).click();
  await startToday(page, 'Task one');
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  const r = await stored(page, 'Task one');
  expect(r.rounds).toBe(3);
  expect(r.blocks.map((b) => b.type)).toEqual(['timed', 'reps']);
  expect(r.blocks[1]).toMatchObject({ name: 'Reps', reps: 10, counts: 2 });
});

test('task 3: change the rest after a step from 0:15 to 0:30', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Task three');
  await addStep(page, 'Timed');
  await addStep(page, 'Timed');
  await page.locator('#e2List .olcard .olrow').first().click();
  // Rest after is under More settings, whose title names it once it's set
  await more(page);
  await sheet(page).getByLabel('Rest after', { exact: true }).fill('0:15');
  await expect(sheet(page).locator('details.more > summary')).toContainText('rest after 0:15');
  await sheet(page).locator('.shhead .shclose').click();
  const chip = page.locator('#e2List .olr').first();
  await expect(chip).toHaveText(/Rest.*0:15/);
  const before = await page.locator('#e2Tot').textContent();
  await chip.click();
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Rest after Work');
  // the same name as in the step's sheet (#151 review, point 9)
  await sheet(page).getByLabel('Rest after', { exact: true }).fill('0:30');
  await sheet(page).locator('.shhead .shclose').click();
  await expect(chip).toHaveText(/Rest.*0:30/);
  await expect(page.locator('#e2Tot')).not.toHaveText(before);
  await expect(chip).toBeFocused();
});

test('task 6: move a step up, and delete one, with a moment to undo it', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Task six');
  await addStep(page, 'Timed');
  await addStep(page, 'Sequence');
  await addStep(page, 'Boxing');
  const names = () => page.locator('#e2List .olcard .olrow b').allTextContents();
  expect(await names()).toEqual(['Work', 'Sequence', 'Shadow boxing']);
  await page.locator('#e2List .olrow', { hasText: 'Shadow boxing' }).click();
  // the sheet's title is the step's number, and follows it as it moves (#151 review, point 3)
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Step 3');
  await expect(sheet(page).getByRole('button', { name: 'Move later' })).toBeDisabled();
  await sheet(page).getByRole('button', { name: 'Move earlier' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Move earlier' })).toBeFocused();
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Step 2');
  await sheet(page).getByRole('button', { name: 'Move earlier' }).click();
  // first, Move earlier is off and focus goes to Move later
  await expect(sheet(page).getByRole('button', { name: 'Move earlier' })).toBeDisabled();
  await expect(sheet(page).getByRole('button', { name: 'Move later' })).toBeFocused();
  await sheet(page).getByRole('button', { name: 'Move later' }).click();
  await sheet(page).locator('.shhead .shclose').click();
  expect(await names()).toEqual(['Work', 'Shadow boxing', 'Sequence']);
  await page.locator('#e2List .olrow', { hasText: 'Work' }).click();
  await sheet(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(sheet(page)).not.toBeVisible();
  expect(await names()).toEqual(['Shadow boxing', 'Sequence']);
  // Undo, with focus on it, brings it back where it was (#151 review, point 2)
  const undo = page.locator('#e2Undo');
  await expect(undo).toContainText('Step deleted');
  await expect(undo.getByRole('button', { name: 'Undo' })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await names()).toEqual(['Work', 'Shadow boxing', 'Sequence']);
  await expect(undo).toBeHidden();
  await expect(page.locator('#e2List .olrow', { hasText: 'Work' })).toBeFocused();
  await page.locator('#e2List .olrow', { hasText: 'Sequence' }).click();
  await sheet(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await edit(page).getByRole('button', { name: 'Done', exact: true }).click();
  expect((await stored(page, 'Task six')).blocks.map((b) => b.name)).toEqual(['Work', 'Shadow boxing']);
});

test('keyboard only: the timeline names each part, a step opens and closes, focus comes back', async ({ page }) => {
  await newRoutine(page);
  await addStep(page, 'Timed');
  await page.locator('#e2Name').focus();
  const tl = page.locator('#e2Tl');
  for (let i = 0; i < 20 && !(await tl.evaluate((e) => e === document.activeElement)); i++)
    await page.keyboard.press('Tab');
  await expect(tl).toBeFocused();
  await page.keyboard.press('Home');
  await expect(tl).toHaveAttribute('aria-valuetext', 'Get ready · 0:00–0:10');
  await page.keyboard.press('ArrowRight');
  await expect(tl).toHaveAttribute('aria-valuetext', 'Work · 0:10–0:40');
  await expect(page.locator('#e2Cap')).toHaveText('Work · 0:10–0:40');
  await expect(page.locator('#e2List .olrow', { hasText: 'Work' })).toHaveClass(/\blit\b/);
  // Esc unpicks it, and the line under the timeline says what to do again
  await page.keyboard.press('Escape');
  await expect(page.locator('#e2Cap')).toHaveText('Tap a part of the timeline to open it.');
  await expect(page.locator('#e2List .olrow', { hasText: 'Work' })).not.toHaveClass(/\blit\b/);
  // Enter opens the highlighted part's step; Esc closes it, with focus on its row (from nothing picked, the first
  // arrow goes to Get ready, the second to Work)
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const row = page.locator('#e2List .olrow', { hasText: 'Work' });
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('.shname')).toHaveValue('Work');
  await escSheet(page);
  await expect(row).toBeFocused();
  // and the row itself opens it too
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  // focus on its title (no phone keyboard yet); Tab goes on to its × and then its name
  await expect(sheet(page).locator('#edSheetT')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sheet(page).locator('.shclose')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sheet(page).locator('.shname')).toBeFocused();
  await escSheet(page);
  await expect(row).toBeFocused();
});

test('task 4: make the warm-up run in round 1 only', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Task four');
  await addStep(page, 'Sequence');
  await addStep(page, 'Timed');
  await moreRounds(page, 1);
  await page.locator('#e2List .olrow', { hasText: 'Sequence' }).click();
  await sheet(page).getByLabel('Name', { exact: true }).fill('Warm-up');
  await more(page);
  await sheet(page).getByRole('radio', { name: 'Round 1' }).click();
  await expect(sheet(page).getByRole('radio', { name: 'Round 1' })).toBeFocused();
  await expect(sheet(page).locator('#shSum')).toContainText('round 1 only');
  await sheet(page).locator('.shhead .shclose').click();
  await expect(page.locator('#e2List .olrow', { hasText: 'Warm-up' })).toContainText('round 1 only');
  // focus is back on the row once the sheet has closed (the dialog's close event comes a moment after Done)
  await expect(page.locator('#e2List .olrow', { hasText: 'Warm-up' })).toBeFocused();
  // the timeline shows it once: round 1 has the warm-up, round 2 doesn't
  await page.locator('#e2Tl').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#e2Cap')).toContainText('Round 2 · Work');
  await page.locator('#edit').getByTitle('Back').click();
  const r = await stored(page, 'Task four');
  expect(r.blocks[0]).toMatchObject({ name: 'Warm-up', firstOnly: true });
});

test('each kind of step saves what its sheet changes, in the routine format as before', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Every sheet');
  const open = (chip) => ADD(page).getByRole('button', { name: chip, exact: true }).click();
  const done = () => sheet(page).locator('.shhead .shclose').click();

  await open('Reps');
  await sheet(page).getByLabel('Reps', { exact: true }).fill('8');
  await sheet(page).getByRole('radio', { name: 'Tap to count' }).click();
  // a list opens to type in; List shows it as rows, and the device remembers that for its kind of list. + adds a row,
  // Enter the next one
  await expect(sheet(page).getByRole('radio', { name: 'Type' })).toBeChecked();
  await sheet(page).getByRole('radio', { name: 'List' }).click();
  await sheet(page).getByRole('button', { name: 'Add word' }).click();
  await page.keyboard.type('down');
  await page.keyboard.press('Enter');
  await page.keyboard.type('up');
  await page.keyboard.press('Tab');
  await more(page);
  await sheet(page).getByLabel('Show').selectOption('cue');
  await sheet(page).getByLabel('Breather between reps', { exact: true }).fill('1.5');
  await done();

  await open('Timed');
  await sheet(page).getByLabel('Length', { exact: true }).fill('0:45');
  await sheet(page).getByLabel('Said at the start').fill('Elbows under shoulders');
  await more(page);
  await sheet(page).getByRole('radio', { name: 'Last round' }).click();
  await done();

  await open('Sequence');
  await sheet(page).getByRole('radio', { name: 'List' }).click();
  await sheet(page).getByLabel('Move 2', { exact: true }).fill('Arm circles');
  await sheet(page)
    .getByRole('button', { name: /Time for move 3/ })
    .click();
  await sheet(page).getByRole('radio', { name: 'Wait for a tap' }).click();
  // a wait for a tap takes an optional estimate, written before @tap (issue 248)
  await sheet(page)
    .getByRole('textbox', { name: /About how long/ })
    .fill('6');
  await expect(sheet(page).locator('#shSum')).toContainText('about');
  await sheet(page).getByRole('button', { name: 'Add move' }).click();
  await page.keyboard.type('Jumping jacks');
  await done();

  await open('Boxing');
  await sheet(page).getByRole('radio', { name: 'List' }).click();
  await sheet(page).getByLabel('Combo 1', { exact: true }).fill('1-6-3-2');
  await sheet(page)
    .locator('.lrow')
    .filter({ has: page.locator('input[value="2-3-2"]') })
    .getByRole('button')
    .click();
  await sheet(page).getByLabel('Order').selectOption('sequence');
  await more(page);
  await sheet(page).getByLabel('Calls').selectOption('tones');
  await sheet(page).getByLabel('Say each call', { exact: true }).fill('2');
  await done();

  await page.locator('#edit').getByTitle('Back').click();
  const [reps, timed, seq, box] = (await stored(page, 'Every sheet')).blocks;
  expect(reps).toMatchObject({ reps: 8, mode: 'tap', cues: 'down, up', display: 'cue', repPause: 1.5 });
  expect(timed).toMatchObject({ work: 45, cue: 'Elbows under shoulders', lastOnly: true });
  expect(seq.steps).toBe('Ready @tap\nArm circles\nStep two @6 @tap\nHold @10\nJumping jacks');
  expect(box).toMatchObject({ combos: '1-6-3-2\n1-2-3\n1-1-2', order: 'sequence', vfit: 'tones', repeat: 2 });
});

test('lists typed as plain text: combos, count words and moves, stored as before; the device remembers Type', async ({
  page,
}) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Typed');
  const open = (chip) => ADD(page).getByRole('button', { name: chip, exact: true }).click();
  const done = () => sheet(page).locator('.shhead .shclose').click();

  await open('Boxing');
  await sheet(page).getByRole('radiogroup', { name: 'Combos: edit as' }).getByRole('radio', { name: 'Type' }).click();
  const combos = sheet(page).getByRole('textbox', { name: /^Combos/ });
  await expect(combos).toHaveValue(/\S/);
  await combos.fill('1-2\n1-1-2\nJab_Cross hook');
  // typing doesn't draw the sheet again: the caret stays where it is, the count follows
  await combos.press('End');
  await combos.pressSequentially('-2');
  await expect(combos).toBeFocused();
  await expect(sheet(page).locator('.shrow .lbl2').first()).toContainText('· 3');
  // a count length of its own is under More settings, and named on the fold and under the name once set
  await more(page);
  await sheet(page)
    .getByRole('spinbutton', { name: /Seconds per count/ })
    .fill('0.8');
  await expect(sheet(page).locator('details.more > summary')).toContainText('own count 0.8 s');
  await expect(sheet(page).locator('#shSum')).toContainText('own count 0.8 s');
  await done();

  await open('Reps');
  await sheet(page)
    .getByRole('radiogroup', { name: 'Count words: edit as' })
    .getByRole('radio', { name: 'Type' })
    .click();
  await sheet(page)
    .getByRole('textbox', { name: /^Count words/ })
    .fill('Lift, swing, down');
  await done();

  await open('Sequence');
  await sheet(page).getByRole('radiogroup', { name: 'Moves: edit as' }).getByRole('radio', { name: 'Type' }).click();
  await sheet(page)
    .getByRole('textbox', { name: /^Moves/ })
    .fill('Ready @tap\nArm circles\nHold @1:30\nOops @x');
  await expect(sheet(page).locator('.cuecount')).toContainText('Not understood: “@x”');
  await done();

  await page.locator('#edit').getByTitle('Back').click();
  const [box, reps, seq] = (await stored(page, 'Typed')).blocks;
  expect(box).toMatchObject({ combos: '1-2\n1-1-2\nJab_Cross hook-2', tempo: 0.8 });
  expect(reps.cues).toBe('Lift, swing, down');
  expect(seq.steps).toBe('Ready @tap\nArm circles\nHold @1:30\nOops @x');

  // after a reload, a new boxing step's combos open as text again; List brings the rows back
  await page.reload();
  await openRoutine(page, 'Typed');
  await page.locator('#e2List .olcard .olrow').first().click();
  await expect(sheet(page).getByRole('textbox', { name: /^Combos/ })).toBeVisible();
  await sheet(page).getByRole('radio', { name: 'List' }).click();
  await expect(sheet(page).locator('.lrow input[value="Jab_Cross hook-2"]')).toBeVisible();
});

test('task 5: days, part of day, colour, sound, tracking and notes are in Routine settings, and saved', async ({
  page,
}) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Task five');
  await addStep(page, 'Timed');
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  const more = page.locator('#e2Set');
  // the days and colours have names a screen reader can say (#151 review, point 11)
  await more.getByRole('button', { name: 'Monday' }).click();
  await more.getByRole('button', { name: 'Thursday' }).click();
  await more.getByRole('button', { name: 'Evening' }).click();
  await more.getByRole('radio', { name: 'Blue' }).click();
  await more.getByLabel('Logging').selectOption('log');
  await more.getByLabel('Notes').fill('Hands up');
  await more.getByLabel('Sound and voice').selectOption('own');
  await expect(page.locator('#eSndBox')).toBeVisible();
  await more.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('#edit').getByTitle('Back').click();
  const r = await stored(page, 'Task five');
  expect(r).toMatchObject({ days: [1, 4], when: 'pm', color: 'blue', streak: false, notes: 'Hands up' });
  expect(r.snd).toBeTruthy();
});

test('routine settings: no icon, every setting, Done goes back to the editor', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Settings');
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  const set = page.locator('#e2Set');
  await expect(set.getByRole('heading', { name: 'Routine settings' })).toBeFocused();
  for (const name of ['Colour', 'When', 'Sound and voice', 'Logging and timing', 'Notes'])
    await expect(set.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Icon' })).toHaveCount(0);
  // Get ready is set from its row only, one place for it (#151 review, point 9)
  await expect(set.getByLabel('Get ready')).toHaveCount(0);
  await set.getByLabel('Logging').selectOption('log');
  await set.getByLabel('Notes').fill('Breathe');
  await set.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit routine settings' })).toBeFocused();
  await expect(page.locator('#e2About')).toContainText(
    'Get ready 0:10 · sound from Settings · logged, not for streaks',
  );
  await expect(page.locator('#e2About')).toContainText('“Breathe”');
  // Back does the same
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await set.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#e2List')).toBeVisible();
  await page.locator('#edit').getByTitle('Back').click();
  expect(await stored(page, 'Settings')).toMatchObject({ prep: 10, streak: false, notes: 'Breathe' });
});

// The phone's Back closes what covers the editor, a step's sheet or Routine settings, and stays in the editor; the next
// Back leaves it. Closed another way first (Done, ×), one Back still leaves the editor (#182)
test("phone Back closes a step's sheet or Routine settings, then leaves the editor", async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Back test');
  await addStep(page, 'Timed');
  await page.locator('#edit').getByRole('button', { name: 'Done', exact: true }).click(); // stored, on the Routines page
  const routines = page.locator('#routines');
  await expect(routines).toHaveClass(/\bon\b/);
  const open = async () => {
    await openRoutine(page, 'Back test');
    await expect(edit(page)).toHaveClass(/\bon\b/);
  };
  const inEditor = () => expect(edit(page)).toHaveClass(/\bon\b/);
  const left = () => expect(routines).toHaveClass(/\bon\b/);
  /* closing a sheet with × or Done takes its step off the history itself (history.back, which finishes later); a Back
     pressed before that is merged into it by the browser, and the editor stays (#257). Wait until it's off */
  const stepOff = () => expect.poll(() => page.evaluate(() => !!(history.state && history.state.sheet))).toBe(false);
  const set = page.locator('#e2Set');

  // a step's sheet: Back closes it, Back again leaves
  await open();
  await page.locator('#e2List [data-k^="b:"]').first().click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).not.toBeVisible();
  await inEditor();
  await page.goBack();
  await left();

  // closed with ×: one Back leaves
  await open();
  await page.locator('#e2List [data-k^="b:"]').first().click();
  await sheet(page).locator('.shhead .shclose').click();
  await expect(sheet(page)).not.toBeVisible();
  await stepOff();
  await page.goBack();
  await left();

  // Routine settings: Back closes it, Back again leaves
  await open();
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await expect(set).toBeVisible();
  await page.goBack();
  await expect(set).not.toBeVisible();
  await expect(page.locator('#e2List')).toBeVisible();
  await inEditor();
  await page.goBack();
  await left();

  // closed with its Done: one Back leaves
  await open();
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await set.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(set).not.toBeVisible();
  await stepOff();
  await page.goBack();
  await left();

  // Archive in Routine settings leaves the editor; Back from there doesn't return to it
  await open();
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await set.locator('#e2Arch').click();
  await left();
  await expect(page).not.toHaveURL(/#\/edit\//);
  await page.goBack();
  await expect(edit(page)).not.toHaveClass(/\bon\b/);
});

// On a phone a tap on the dimmed backdrop closes a sheet, but a tap in the sheet's own empty space doesn't (#236)
test('a tap in a sheet’s empty space leaves it open; the backdrop closes it', async ({ page }) => {
  await newRoutine(page);
  await page.locator('.tlhl .tlq').first().click(); // Get ready
  await expect(sheet(page).getByRole('heading', { name: 'Get ready' })).toBeVisible();
  const s = await sheet(page).boundingBox();
  await page.mouse.click(s.x + s.width - 6, s.y + s.height - 6); // the sheet's corner, its padding
  await expect(sheet(page)).toBeVisible();
  await page.mouse.click(s.x + s.width / 2, Math.max(4, s.y - 40)); // the backdrop above it
  await expect(sheet(page)).not.toBeVisible();
});

// What the reviews of #191 found (#151)
test('multi-line notes keep their lines on the card', async ({ page }) => {
  await newRoutine(page);
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await page.locator('#e2Set').getByLabel('Notes').fill('Warm up first\nThen go');
  await page.locator('#e2Set').getByRole('button', { name: 'Done', exact: true }).click();
  expect(await page.locator('#e2Notes').evaluate((e) => e.innerText)).toBe('“Warm up first\nThen go”');
  // short notes: nothing to show all of
  await expect(page.locator('#e2All')).toBeHidden();
});

test('long notes take three lines on the card, Show all opens them there, and Edit has them all', async ({ page }) => {
  await newRoutine(page);
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  const long = Array.from({ length: 20 }, (_, i) => `Line ${i + 1}: keep your lower back gently against the floor.`);
  await page.locator('#e2Set').getByLabel('Notes').fill(long.join('\n'));
  await page.locator('#e2Set').getByRole('button', { name: 'Done', exact: true }).click();
  const notes = page.locator('#e2Notes');
  await expect(notes).toBeVisible();
  const { h, line } = await notes.evaluate((e) => ({
    h: e.getBoundingClientRect().height,
    line: parseFloat(getComputedStyle(e).lineHeight),
  }));
  expect(h).toBeLessThanOrEqual(line * 3 + 1);
  // Show all opens them in place, Show less cuts them again
  const all = page.getByRole('button', { name: 'Show all' });
  await expect(all).toHaveAttribute('aria-expanded', 'false');
  await all.click();
  const less = page.getByRole('button', { name: 'Show less' });
  await expect(less).toHaveAttribute('aria-expanded', 'true');
  await expect(less).toBeFocused();
  expect(await notes.evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(line * 15);
  await less.click();
  await expect(all).toBeVisible();
  expect(await notes.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThanOrEqual(line * 3 + 1);
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await expect(page.locator('#e2Set').getByLabel('Notes')).toHaveValue(long.join('\n'));
});

test.describe('with text at 200%', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("a row's name and its time don't run into each other", async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await page.reload();
    await newRoutine(page);
    await addStep(page, 'Timed');
    await moreRounds(page, 1);
    for (const row of await page.locator('#e2List .olrow').all()) {
      const [name, time] = await Promise.all([
        row.locator('.grow').evaluate((e) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          return r.getBoundingClientRect().right;
        }),
        row.locator(':scope > .tnum:not(.olno)').evaluate((e) => e.getBoundingClientRect().left),
      ]);
      expect(name, await row.textContent()).toBeLessThanOrEqual(time);
    }
  });
});

// Wide screens (issue 156): what you open shows in a panel beside the outline instead of a sheet over it
const wideRoutine = (page) =>
  page.evaluate(() => {
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([
        {
          id: 'w',
          name: 'Wide',
          cv: 3,
          rounds: 2,
          rest: 30,
          prep: 10,
          blocks: [
            { id: 'a', type: 'timed', name: 'Plank', work: 45, restAfter: 10 },
            { id: 'b', type: 'reps', name: 'Push-ups', reps: 10, counts: 2, mode: 'guided' },
          ],
        },
      ]),
    );
  });
const box = (loc) => loc.evaluate((e) => e.getBoundingClientRect().toJSON());

for (const [name, viewport] of [
  ['a computer', { width: 1280, height: 800 }],
  ['a phone turned sideways', { width: 844, height: 390 }],
])
  test.describe(`on ${name}`, () => {
    test.use({ viewport });

    // the Focus board (issue 151): the editor fills the screen, the preview on the left, a step opened from the timeline in
    // the panel on the right, the timeline the width under them; with nothing open the panel shows the settings card and
    // the steps as rows (issue 245)
    test('a step opens in a panel beside the preview; another step takes its place, Esc closes it', async ({
      page,
    }) => {
      await wideRoutine(page);
      await page.reload();
      await openRoutine(page, 'Wide');
      // Get ready and the rounds sit in the timeline's heading; the steps are rows in the panel, under the card
      await expect(page.locator('.tlhl .tlq').first()).toContainText('Get ready');
      await expect(page.locator('#e2List .olrow')).toHaveCount(3); // Plank, its rest, Push-ups
      const [pv0, card, list] = [
        await box(page.locator('#e2Pv')),
        await box(page.locator('#e2About')),
        await box(page.locator('#e2List')),
      ];
      expect(list.left).toBeGreaterThanOrEqual(pv0.right);
      expect(list.top).toBeGreaterThan(card.bottom);
      await expect(page.locator('#e2RndT')).toHaveText('2 rounds');
      // the timeline marks each round above its tiles
      await expect(page.locator('#e2Bands span')).toHaveText(['Round 1', 'Round 2']);
      await expect(page.locator('#e2About')).toBeVisible();
      const plank = page.locator('#e2Tl .tls', { hasText: 'Plank' }).first();
      await plank.click();
      await expect(sheet(page)).toBeVisible();
      await expect(page.locator('#e2About')).toBeHidden();
      expect(await sheet(page).evaluate((e) => e.matches(':modal'))).toBe(false);
      const [pv, panel, tl] = [
        await box(page.locator('#e2Pv')),
        await box(sheet(page)),
        await box(page.locator('#edit .tl')),
      ];
      expect(panel.left).toBeGreaterThanOrEqual(pv.right);
      expect(panel.top).toBe(pv.top);
      expect(tl.top).toBeGreaterThanOrEqual(Math.max(pv.bottom, panel.bottom) - 0.5);
      expect(tl.width).toBeGreaterThan(panel.right - pv.left - 2);
      // its name first, then the timed step's cue and its length; Duplicate and Delete at the bottom
      const fields = await sheet(page)
        .locator('.shbody > *')
        .evaluateAll((L) => L.map((e) => (e.querySelector('label, .lbl2') || e).textContent.trim().split(/\s/)[0]));
      expect(fields.slice(0, 3)).toEqual(['Name', 'Cue', 'Length']);
      await expect(sheet(page).locator('.shfoot button').first()).toHaveText('Duplicate');
      await expect(plank).toHaveClass(/\bcur\b/);
      // another step just takes the panel's place
      await page.locator('#e2Tl .tls', { hasText: 'Push-ups' }).first().click();
      await expect(sheet(page).locator('.shname')).toHaveValue('Push-ups');
      await expect(plank).not.toHaveClass(/\bcur\b/);
      // closed: focus on the timeline, where the step was picked, and the settings card back in the panel
      await escSheet(page);
      await expect(page.locator('#e2Tl')).toBeFocused();
      await expect(page.locator('#e2About')).toBeVisible();
      // the rounds open from the heading; with one, no marks
      await page.locator('.tlhl .tlq', { has: page.locator('#e2RndT') }).click();
      await expect(page.locator('#edSheetT')).toHaveText(/Rounds/);
      await expect(sheet(page).getByText('Rest between rounds')).toBeVisible();
      await sheet(page).locator('#e2RndM').click();
      await expect(page.locator('#e2RndT')).toHaveText('1 round');
      await expect(page.locator('#e2Bands')).toBeHidden();
      await expect(sheet(page).locator('#e2RndP')).toBeFocused(); // − can't go lower
      await page.keyboard.press('Escape');
      // Routine settings in the panel too, and nothing sideways
      await page.getByRole('button', { name: 'Edit routine settings' }).click();
      await expect(page.locator('#e2Set')).toBeVisible();
      await expect(page.locator('#e2Pv')).toBeVisible();
      expect((await box(page.locator('#e2Set'))).left).toBeGreaterThanOrEqual(pv.right);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });

    // issue 245: the steps as rows in the panel when nothing is open; a row opens its step there and comes back with
    // focus on it, and the row at the preview's playhead is marked
    test('with nothing open the panel lists the steps; a row opens its step and comes back', async ({ page }) => {
      await wideRoutine(page);
      await page.reload();
      await openRoutine(page, 'Wide');
      const list = page.locator('#e2List');
      const row = list.locator('.olrow', { hasText: 'Push-ups' });
      await expect(page.locator('#e2ListT')).toBeVisible();
      await row.click();
      await expect(sheet(page).locator('.shname')).toHaveValue('Push-ups');
      expect(await sheet(page).evaluate((e) => e.matches(':modal'))).toBe(false);
      await expect(list).toBeHidden(); // the step takes the panel
      await escSheet(page);
      await expect(list).toBeVisible();
      await expect(row).toBeFocused();
      // the preview at Push-ups: its row is marked, and only its
      await expect(row).toHaveClass(/\bnow\b/);
      await expect(list.locator('.now')).toHaveCount(1);
      // the playhead elsewhere (Home on the timeline goes to Get ready, which has no row): no row marked
      await page.locator('#e2Tl').focus();
      await page.keyboard.press('Home');
      await expect(list.locator('.now')).toHaveCount(0);
      await page.keyboard.press('ArrowRight');
      await expect(list.locator('.olrow', { hasText: 'Plank' })).toHaveClass(/\bnow\b/);
    });
  });

test('the timeline: hovering a part highlights its step, a click opens it', async ({ page }) => {
  await newRoutine(page);
  await addStep(page, 'Timed');
  const work = page.locator('#e2Tl .tls.work');
  const row = page.locator('#e2List .olcard .olrow', { hasText: 'Work' });
  await work.hover();
  await expect(page.locator('#e2Cap')).toHaveText('Work · 0:10–0:40');
  await expect(row).toHaveClass(/\blit\b/);
  // moving off the timeline: the highlight goes
  await page.locator('#e2Name').hover();
  await expect(row).not.toHaveClass(/\blit\b/);
  await expect(page.locator('#e2Cap')).toHaveText('Tap a part of the timeline to open it.');
  await work.click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('.shname')).toHaveValue('Work');
  await sheet(page).locator('.shhead .shclose').click();
  await expect(row).toBeFocused();
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('Routine settings in the panel: one way to close it, not a second Back and Done', async ({ page }) => {
    await newRoutine(page);
    await page.getByRole('button', { name: 'Edit routine settings' }).click();
    const set = page.locator('#e2Set');
    await expect(set.getByRole('button', { name: 'Done', exact: true })).not.toBeVisible();
    await expect(set.getByRole('button', { name: 'Back', exact: true })).not.toBeVisible();
    await set.getByRole('button', { name: 'Close routine settings' }).click();
    await expect(set).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit routine settings' })).toBeFocused();
  });

  test("a tap in the panel's empty space leaves it open; the rounds' − + line up with the rest's (#236)", async ({
    page,
  }) => {
    await newRoutine(page);
    await moreRounds(page, 1, true);
    const s = await sheet(page).boundingBox();
    await page.mouse.click(s.x + s.width / 2, s.y + s.height - 8); // the empty space under Then
    await expect(sheet(page)).toBeVisible();
    // − and + in the same places as the length's − and + under them
    const [m, p] = [await page.locator('#e2RndM').boundingBox(), await page.locator('#e2RndP').boundingBox()];
    const [dm, dp] = [
      await sheet(page).locator('.ds[data-d="-1"]').boundingBox(),
      await sheet(page).locator('.ds[data-d="1"]').boundingBox(),
    ];
    expect([Math.round(m.x), Math.round(m.width), Math.round(p.x)]).toEqual([
      Math.round(dm.x),
      Math.round(dm.width),
      Math.round(dp.x),
    ]);
  });

  test("the open step's tile is ringed, its stripe in the routine's colour", async ({ page }) => {
    await page.evaluate(() =>
      localStorage.setItem(
        'rf2_routines',
        JSON.stringify([
          {
            id: 'b',
            name: 'Blue',
            color: 'blue',
            cv: 3,
            rounds: 1,
            prep: 10,
            rest: 0,
            blocks: [{ id: 'a', type: 'timed', name: 'Plank', work: 30 }],
          },
        ]),
      ),
    );
    await page.reload();
    await openRoutine(page, 'Blue');
    const tile = page.locator('#e2Tl .tls.work').first();
    await tile.click();
    await expect(tile).toHaveClass(/\bcur\b/);
    const [ring, dot] = await Promise.all([
      tile.evaluate((e) => getComputedStyle(e).boxShadow),
      page.locator('#e2About .dot').evaluate((e) => getComputedStyle(e).backgroundColor),
    ]);
    expect(ring).toContain(dot);
  });

  test('the settings and notes card and the colour follow Routine settings open beside them', async ({ page }) => {
    await newRoutine(page);
    await addStep(page, 'Timed');
    await page.getByRole('button', { name: 'Edit routine settings' }).click();
    const set = page.locator('#e2Set');
    await set.getByRole('radio', { name: 'Blue' }).click();
    await set.getByRole('button', { name: 'Monday' }).click();
    await set.getByLabel('Logging').selectOption('off');
    await set.getByLabel('Notes').fill('Hands up');
    const card = page.locator('#e2About');
    await expect(card).toContainText('Mon');
    await expect(card).toContainText('not logged');
    await expect(card).toContainText('“Hands up”');
    const colour = (sel) =>
      page
        .locator(sel)
        .first()
        .evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await colour('#e2About .dot')).toBe(await colour('#e2List .olwork .olbar'));
    expect(await page.locator('#edit').evaluate((e) => e.style.getPropertyValue('--rc'))).toContain('blue');
  });
  test('a click on the open part keeps it open; its × closes it and the panel shows the settings card', async ({
    page,
  }) => {
    await newRoutine(page);
    await addStep(page, 'Timed');
    const work = page.locator('#e2Tl .tls.work');
    await work.click();
    await expect(sheet(page)).toBeVisible();
    await expect(page.locator('#e2About')).not.toBeVisible();
    // one tap, one thing: a second tap doesn't close what the first opened
    await work.click();
    await expect(sheet(page)).toBeVisible();
    await sheet(page).locator('.shhead .shclose').click();
    await expect(sheet(page)).not.toBeVisible();
    await expect(page.locator('#e2About')).toBeVisible();
  });
});

// The Focus layout (#151): a silent preview showing the step at the playhead, the timeline's tiles to scale, a step's
// Type, and a test run that comes back to the editor
test("the preview shows the step at the playhead, silently; a tap on a tile moves it to the tile's start", async ({
  page,
}) => {
  await wideRoutine(page);
  await page.reload();
  // nothing may speak while the preview plays: counted from Play on
  await page.evaluate(() => {
    window.__said = 0;
    speechSynthesis.speak = () => window.__said++;
  });
  await openRoutine(page, 'Wide');
  // Get ready 0:10, then twice Plank 0:45, its rest 0:10 and Push-ups 0:20, with 0:30 between the rounds
  await expect(page.locator('#pvAll')).toHaveText('3:10');
  await expect(page.locator('#pvName')).toHaveText('Get ready');
  await expect(page.locator('#pvLine')).toHaveText('Next: Plank');
  await expect(page.locator('#pvBig')).toHaveText('10');
  // tiles to scale, a short one at least 4rem (#240): Plank (45 s) longer, Push-ups (20 s) at the minimum
  const [plank, push] = await Promise.all(
    [0, 1].map((i) =>
      page
        .locator('#e2Tl .tls.work')
        .nth(i)
        .evaluate((e) => e.getBoundingClientRect().width),
    ),
  );
  expect(plank).toBeGreaterThan(push + 8);
  expect(push).toBeCloseTo(64, 0);
  // a tap in the middle of Plank: the playhead goes to its start, its head says when, and Plank opens
  await page.locator('#e2Tl .tls.work').first().click();
  await expect(sheet(page)).toBeVisible();
  await expect(page.locator('#pvName')).toHaveText('Plank');
  await expect(page.locator('#pvWhere')).toHaveText('Step 1 · Plank');
  await expect(page.locator('#pvAt')).toHaveText('0:10');
  await expect(page.locator('#e2HeadT')).toHaveText('0:10');
  await sheet(page).locator('.shhead .shclose').click();
  // a drag along the ruler scrubs, as in a video editor: the playhead and its time follow, and nothing opens
  const ruler = await page.locator('#e2Marks').boundingBox();
  await page.mouse.move(ruler.x + 4, ruler.y + ruler.height / 2);
  await page.mouse.down();
  await page.mouse.move(ruler.x + ruler.width / 2, ruler.y + ruler.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(sheet(page)).not.toBeVisible();
  const mid = await page.locator('#pvAt').textContent();
  expect(mid).not.toBe('0:00');
  await expect(page.locator('#e2HeadT')).toHaveText(mid);
  // and the keyboard does the same: Shift and an arrow move the preview 5 s, from the timeline
  await page.locator('#e2Tl').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#pvAt')).not.toHaveText(mid);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(page.locator('#pvAt')).toHaveText(mid);
  await expect(sheet(page)).not.toBeVisible();
  // the ruler is at least 24px tall, a target size WCAG 2.5.8 allows
  expect(ruler.height).toBeGreaterThanOrEqual(24);
  // opening a step from its row shows it too
  await page.locator('#e2List .olcard .olrow', { hasText: 'Push-ups' }).click();
  await expect(page.locator('#pvName')).toHaveText('Push-ups');
  await expect(page.locator('#pvLine')).toHaveText('Rep 1 of 10 · 1');
  await sheet(page).locator('.shhead .shclose').click();
  // Play runs the clock; Pause stops it. (The first tap may wake the voice up with a silent word, as every first tap does)
  await page.evaluate(() => (window.__said = 0));
  await page.getByRole('button', { name: 'Play preview' }).click();
  const at = await page.locator('#pvAt').textContent();
  await expect(page.locator('#pvAt')).not.toHaveText(at, { timeout: 3000 });
  await page.getByRole('button', { name: 'Pause preview' }).click();
  await expect(page.getByRole('button', { name: 'Play preview' })).toBeVisible();
  expect(await page.evaluate(() => window.__said)).toBe(0);
});

// many short steps and rests (#240): 10 × (8 s, rest 4 s), then 4 min
const shortRoutine = (page) =>
  page.evaluate(() => {
    const blocks = [];
    for (let k = 0; k < 10; k++)
      blocks.push({ id: `s${k}`, type: 'timed', name: `Short ${k + 1}`, work: 8, restAfter: 4 });
    blocks.push({ id: 'h', type: 'timed', name: 'Hold', work: 240 });
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([{ id: 's', name: 'Short', cv: 3, rounds: 1, rest: 0, prep: 5, blocks }]),
    );
  });
for (const [name, viewport] of [
  ['a phone', null],
  ['a computer', { width: 1280, height: 800 }],
])
  test.describe(`short steps on ${name} (#240)`, () => {
    if (viewport) test.use({ viewport });
    test('every tile at least 4rem wide with its time; the preview keeps real time', async ({ page }) => {
      await shortRoutine(page);
      await page.reload();
      await openRoutine(page, 'Short');
      const tiles = page.locator('#e2Tl .tls');
      await expect(tiles).toHaveCount(22);
      const widths = await tiles.evaluateAll((L) => L.map((e) => e.getBoundingClientRect().width));
      expect(Math.min(...widths)).toBeGreaterThanOrEqual(63.5);
      await expect(page.locator('#e2Tl .tls.tiny')).toHaveCount(0);
      // too many parts to fit: the timeline scrolls, on a computer too
      expect(await page.locator('#e2TlS').evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
      // the ruler over the middle of Short 1 (0:05–0:13, drawn wider than it runs) is 0:09, with 4 s left
      const t = await tiles.nth(1).boundingBox(),
        r = await page.locator('#e2Marks').boundingBox();
      await page.mouse.click(t.x + t.width / 2, r.y + r.height / 2);
      await expect(page.locator('#pvAt')).toHaveText('0:09');
      await expect(page.locator('#pvBig')).toHaveText('4');
      // Play crosses the stretched tiles at their real pace: 3 s on in about 3 s (at the drawing’s pace it would take about 10)
      await page.getByRole('button', { name: 'Play preview' }).click();
      await expect(page.locator('#pvAt')).toHaveText('0:12', { timeout: 4500 });
      await page.getByRole('button', { name: 'Pause preview' }).click();
    });
  });

// a long routine (#270): 5 min warm-up, 6 × (30 s, rest 15 s), a 25 min step, 2 min cool-down
const longRoutine = (page) =>
  page.evaluate(() => {
    const blocks = [{ id: 'w', type: 'timed', name: 'Warm up', work: 300 }];
    for (let k = 0; k < 6; k++)
      blocks.push({ id: `s${k}`, type: 'timed', name: `Drill ${k + 1}`, work: 30, restAfter: 15 });
    blocks.push({ id: 'l', type: 'timed', name: 'Long run', work: 1500 });
    blocks.push({ id: 'c', type: 'timed', name: 'Cool down', work: 120 });
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([{ id: 'l', name: 'Long', cv: 3, rounds: 1, rest: 0, prep: 0, blocks }]),
    );
  });
for (const [name, viewport] of [
  ['a phone', null],
  ['a computer', { width: 1280, height: 800 }],
])
  test.describe(`a long routine on ${name} (#270)`, () => {
    if (viewport) test.use({ viewport });
    test('the timeline opens readable; + zooms in with the playhead in view, Fit shows it all', async ({ page }) => {
      await longRoutine(page);
      await page.reload();
      await openRoutine(page, 'Long');
      const S = page.locator('#e2TlS'),
        tiles = page.locator('#e2Tl .tls');
      const zin = page.getByRole('button', { name: 'Zoom in' }),
        zout = page.getByRole('button', { name: 'Zoom out' }),
        fitB = page.getByRole('group', { name: 'Zoom the timeline' }).getByRole('button', { name: 'Fit' });
      await expect(tiles).toHaveCount(15);
      // it opens readable: the 25 min step no wider than its share, every tile at least 4rem
      const widths = await tiles.evaluateAll((L) => L.map((e) => e.getBoundingClientRect().width));
      expect(Math.min(...widths)).toBeGreaterThanOrEqual(63.5);
      const scrolls = () => S.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
      if (viewport) {
        // on a computer that is the whole routine already: the cool-down's tile ends inside the view, nothing to zoom out to
        expect(await scrolls()).toBe(false);
        const box = await S.boundingBox(),
          last = await tiles.last().boundingBox();
        expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width + 1);
        await expect(zout).toBeDisabled();
        await expect(fitB).toBeDisabled();
      } else {
        // on a phone it scrolls, so − and Fit can show more of it (#284)
        expect(await scrolls()).toBe(true);
        await expect(zout).toBeEnabled();
        await expect(fitB).toBeEnabled();
      }
      const wide = () => page.locator('#e2TlIn').evaluate((e) => e.scrollWidth);
      const w0 = await wide();
      // the playhead to the long step, then zoom in: twice as wide, the playhead still in view
      await tiles.filter({ hasText: 'Long run' }).click();
      // on a phone the step opens in a sheet over the editor
      if (!viewport) await escSheet(page);
      await zin.click();
      expect(await wide()).toBeGreaterThan(w0 * 1.9);
      expect(await scrolls()).toBe(true);
      const inView = () =>
        page.evaluate(() => {
          const s = document.getElementById('e2TlS').getBoundingClientRect(),
            h = document.getElementById('e2Head').getBoundingClientRect();
          return h.left >= s.left - 1 && h.left <= s.right + 1;
        });
      expect(await inView()).toBe(true);
      await expect(zout).toBeEnabled();
      // all the way in: + turns off, and focus stays on the group
      while (await zin.isEnabled()) await zin.click();
      expect(await inView()).toBe(true);
      // Fit: the whole routine, or as near as 24px a part allows on a phone; no wider than it opened
      await fitB.click();
      expect(await wide()).toBeLessThanOrEqual(w0);
      if (viewport) expect(await scrolls()).toBe(false);
      const thin = await tiles.evaluateAll((L) => Math.min(...L.map((e) => e.getBoundingClientRect().width)));
      expect(thin).toBeGreaterThanOrEqual(23.5);
      await expect(zout).toBeDisabled();
      await expect(fitB).toBeDisabled();
      await expect(zin).toBeEnabled();
    });
  });

// to scale (#288): every second the same width, the whole routine on screen; remembered on this device. Readable, a
// 15 s rest is as wide as a 30 s drill; to scale it is half as wide, and still reachable from the keyboard and the list
test.describe('the timeline to scale on a phone (#288)', () => {
  test('Readable / To scale: widths in proportion to time, ruler even, remembered', async ({ page }) => {
    await longRoutine(page);
    await page.reload();
    await openRoutine(page, 'Long');
    const S = page.locator('#e2TlS'),
      tiles = page.locator('#e2Tl .tls'),
      choice = page.getByRole('radiogroup', { name: 'Draw the timeline' }),
      readable = choice.getByRole('radio', { name: 'Readable' }),
      scaled = choice.getByRole('radio', { name: 'To scale' });
    await expect(readable).toHaveAttribute('aria-checked', 'true');
    // the switch sits under the tiles, as it only changes the view
    const below = await page.evaluate(
      () =>
        document.getElementById('e2Scale').getBoundingClientRect().top >=
        document.getElementById('e2Tl').getBoundingClientRect().bottom,
    );
    expect(below).toBe(true);
    await scaled.click();
    await expect(scaled).toHaveAttribute('aria-checked', 'true');
    const scrolls = () => S.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
    await expect.poll(scrolls).toBe(false);
    // each tile's width in proportion to its time: px a second the same for every part
    const pxs = await tiles.evaluateAll((L) => {
      const d = { 'Warm up': 300, 'Drill 1': 30, Rest: 15, 'Long run': 1500, 'Cool down': 120 };
      return L.filter((e) => d[e.querySelector('.tln').textContent]).map(
        (e) => e.getBoundingClientRect().width / d[e.querySelector('.tln').textContent],
      );
    });
    expect(Math.max(...pxs) - Math.min(...pxs)).toBeLessThan(0.02);
    // the ruler's marks evenly spaced
    const marks = await page
      .locator('#e2Marks span:not(.mn)')
      .evaluateAll((L) => L.map((e) => e.getBoundingClientRect().left));
    expect(marks.length).toBeGreaterThan(2);
    const gaps = marks.slice(1).map((x, i) => x - marks[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1.5);
    // zoom still works: + draws it twice as wide
    await page.getByRole('button', { name: 'Zoom in' }).click();
    expect(await scrolls()).toBe(true);
    // a thin rest is still reached from the keyboard: the timeline's arrows pick it
    await page.locator('#e2Tl').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#e2Cap')).toContainText('Rest');
    // remembered on this device
    await page.reload();
    await expect(scaled).toHaveAttribute('aria-checked', 'true');
    await readable.click();
    expect(
      await tiles.evaluateAll((L) => Math.min(...L.map((e) => e.getBoundingClientRect().width))),
    ).toBeGreaterThanOrEqual(63.5);
  });
});

// many short parts (#284): 30 s get ready, then 10 rounds of 22 s, 22 s and a 10 s rest. Opened readable it scrolls
// even on a computer; Fit shows all 30 parts, thinner, and + goes back to the readable size
test.describe('many parts on a computer (#284)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('Fit shows the whole routine; + goes back to readable', async ({ page }) => {
    await page.evaluate(() => {
      const blocks = [
        { id: 'a', type: 'timed', name: 'Left', work: 22 },
        { id: 'b', type: 'timed', name: 'Right', work: 22, restAfter: 10 },
      ];
      localStorage.setItem(
        'rf2_routines',
        JSON.stringify([{ id: 'm', name: 'Many', cv: 3, rounds: 10, rest: 0, prep: 30, blocks }]),
      );
    });
    await page.reload();
    await openRoutine(page, 'Many');
    const S = page.locator('#e2TlS'),
      tiles = page.locator('#e2Tl .tls'),
      zone = page.getByRole('group', { name: 'Zoom the timeline' });
    const scrolls = () => S.evaluate((e) => e.scrollWidth > e.clientWidth + 1);
    await expect(tiles).toHaveCount(30);
    expect(await scrolls()).toBe(true);
    await expect(zone.getByRole('button', { name: 'Zoom out' })).toBeEnabled();
    await zone.getByRole('button', { name: 'Fit' }).click();
    expect(await scrolls()).toBe(false);
    const thin = await tiles.evaluateAll((L) => Math.min(...L.map((e) => e.getBoundingClientRect().width)));
    expect(thin).toBeGreaterThanOrEqual(23.5);
    await zone.getByRole('button', { name: 'Zoom in' }).click();
    expect(await scrolls()).toBe(true);
    expect(
      await tiles.evaluateAll((L) => Math.min(...L.map((e) => e.getBoundingClientRect().width))),
    ).toBeGreaterThanOrEqual(63.5);
  });
});

// a short routine that fits and has nothing to zoom into: no zoom box, rather than three buttons that do nothing (#284)
test('a short routine has no zoom box', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([
        {
          id: 's',
          name: 'Short',
          cv: 3,
          rounds: 1,
          rest: 0,
          prep: 0,
          blocks: [
            { id: 'a', type: 'timed', name: 'Plank', work: 45 },
            { id: 'b', type: 'timed', name: 'Push-ups', work: 30 },
          ],
        },
      ]),
    ),
  );
  await page.reload();
  await openRoutine(page, 'Short');
  await expect(page.locator('#e2Tl .tls')).toHaveCount(2);
  await expect(page.getByRole('group', { name: 'Zoom the timeline' })).toBeHidden();
  // drawn to scale it would look the same: no switch either (#288)
  await expect(page.getByRole('radiogroup', { name: 'Draw the timeline' })).toBeHidden();
});

test("a step's sheet has no Type; a duration field selects its time as you go in", async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Timed one');
  await addStep(page, 'Timed');
  await page.locator('#e2List .olcard .olrow').first().click();
  await sheet(page).getByLabel('Name', { exact: true }).fill('Plank');
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Step 1');
  await expect(sheet(page).getByRole('radiogroup', { name: 'Type' })).toHaveCount(0);
  const len = sheet(page).getByLabel('Length', { exact: true });
  await expect(len).toHaveValue('0:30');
  // a duration field selects its time as you go in, so typing replaces it (#151 review, point 12)
  await len.focus();
  expect(await len.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([0, 4]);
  await sheet(page).locator('.shhead .shclose').click();
  await edit(page).getByRole('button', { name: 'Done', exact: true }).click();
  expect((await stored(page, 'Timed one')).blocks[0]).toMatchObject({ type: 'timed', name: 'Plank', work: 30 });
});

test('Test is labelled, and stopping a test run comes back to the editor', async ({ page }) => {
  await newRoutine(page);
  await page.locator('#e2Name').fill('Tested');
  await addStep(page, 'Timed');
  const test = edit(page).getByRole('button', { name: 'Test', exact: true });
  await expect(test).toHaveText('Test');
  await test.click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await page.locator('#run').getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#edit')).toHaveClass(/\bon\b/);
  await expect(test).toBeFocused();
  await expect(page.locator('#e2Name')).toHaveValue('Tested');
  expect(await stored(page, 'Tested')).toBeTruthy();
});
