/* Browser test: the new editor behind Settings → Try the new editor (#152). Off, the editor is as it was. On, it opens
   on the outline under a timeline, and the tasks from the editor prototype's test (#150) work: make a routine from
   nothing (1), change the rest after a step (3), move a step up and remove one (6). A routine edited in one editor
   opens the same in the other, and the screen works with only the keyboard. */
import { test, expect } from '@playwright/test';

const edit = (page) => page.locator('#edit');
const sheet = (page) => page.locator('#edSheet');

async function setNewEditor(page, on) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const box = page.getByRole('checkbox', { name: 'Try the new editor' });
  if (on) await box.check();
  else await box.uncheck();
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();
}
// the routine as stored on this device
const stored = (page, name) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem('rf2_routines')).find((r) => r.name === name), name);
// adds a step of a kind from Add step, and leaves its sheet with Done
async function addStep(page, kind) {
  await edit(page).getByRole('button', { name: 'Add step' }).click();
  await sheet(page).getByRole('button', { name: kind, exact: true }).click();
  await expect(sheet(page).locator('#edSheetT')).toHaveText(kind);
  await sheet(page).locator('.shhead .shclose').click();
  await expect(sheet(page)).not.toBeVisible();
  // focus is back on Add step once the sheet has closed
  await expect(edit(page).getByRole('button', { name: 'Add step' })).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
});

test('off by default: the editor is as it was', async ({ page }) => {
  await page.getByRole('button', { name: 'New routine' }).click();
  await expect(page.locator('#edNew')).not.toBeVisible();
  await expect(edit(page).getByRole('button', { name: 'Timed', exact: true })).toBeVisible();
});

test('task 1: a new routine with a timed and a reps step, 3 rounds, that runs', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await expect(page.locator('#edNew')).toBeVisible();
  await page.locator('#e2Name').fill('Task one');
  await addStep(page, 'Timed');
  await addStep(page, 'Reps / counts');
  await page.getByRole('button', { name: 'One round more' }).click();
  await page.getByRole('button', { name: 'One round more' }).click();
  await expect(page.locator('#e2Rounds')).toHaveText('3');
  // Get ready 0:10, then 3 × (Work 0:30 + Burpees 10 × 12 at 1 s), rest between rounds 1:00 twice
  await expect(page.locator('#e2Tot')).toHaveText(
    `≈ ${Math.floor((10 + 3 * 150 + 120) / 60)}:${String((10 + 3 * 150 + 120) % 60).padStart(2, '0')}`,
  );
  await expect(page.locator('#e2List .olcard .olrow')).toHaveCount(2);
  await edit(page).getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  const r = await stored(page, 'Task one');
  expect(r.rounds).toBe(3);
  expect(r.blocks.map((b) => b.type)).toEqual(['timed', 'reps']);
});

test('task 3: change the rest after a step from 0:15 to 0:30', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Task three');
  await addStep(page, 'Timed');
  await addStep(page, 'Timed');
  await page.locator('#e2List .olcard .olrow').first().click();
  await sheet(page).getByLabel('Rest after').fill('0:15');
  await sheet(page).locator('.shhead .shclose').click();
  const chip = page.locator('#e2List .olr').first();
  await expect(chip).toHaveText('Rest 0:15');
  const before = await page.locator('#e2Tot').textContent();
  await chip.click();
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Rest after Work');
  await sheet(page).getByLabel('Rest', { exact: false }).first().fill('0:30');
  await sheet(page).locator('.shhead .shclose').click();
  await expect(chip).toHaveText('Rest 0:30');
  await expect(page.locator('#e2Tot')).not.toHaveText(before);
  await expect(chip).toBeFocused();
});

test('task 6: move a step up, and remove one', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Task six');
  await addStep(page, 'Timed');
  await addStep(page, 'Sequence');
  await addStep(page, 'Boxing combos');
  const names = () => page.locator('#e2List .olcard .olrow b').allTextContents();
  expect(await names()).toEqual(['Work', 'Sequence', 'Shadow boxing']);
  await page.locator('#e2List .olrow', { hasText: 'Shadow boxing' }).click();
  await sheet(page).getByRole('button', { name: 'Move up' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Move up' })).toBeFocused();
  await sheet(page).locator('.shhead .shclose').click();
  expect(await names()).toEqual(['Work', 'Shadow boxing', 'Sequence']);
  await page.locator('#e2List .olrow', { hasText: 'Work' }).click();
  await sheet(page).getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(sheet(page)).not.toBeVisible();
  expect(await names()).toEqual(['Shadow boxing', 'Sequence']);
});

test('a routine edited in the new editor opens the same in the old one, and the other way round', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Both ways');
  await addStep(page, 'Timed');
  await page.locator('#edit').getByTitle('Back').click();
  await setNewEditor(page, false);
  await page.locator('#list button.info', { hasText: 'Both ways' }).click();
  await expect(page.locator('#blocks .block')).toHaveCount(1);
  await edit(page).getByRole('button', { name: 'Rest', exact: true }).click();
  await page.locator('#edit').getByTitle('Back').click();
  await setNewEditor(page, true);
  await page.locator('#list button.info', { hasText: 'Both ways' }).click();
  await expect(page.locator('#e2List .olcard .olrow:not(.olrb)')).toHaveCount(1);
  await expect(page.locator('#e2List .olrb')).toContainText('0:30');
  // More settings: the routine settings, and back to the workout
  await page.getByRole('button', { name: /More settings/ }).click();
  await expect(page.locator('#e2SetT')).toBeFocused();
  await expect(page.locator('#e2Set').getByLabel('Logging')).toBeVisible();
  await page.getByRole('button', { name: 'Workout' }).click();
  await expect(page.locator('#edNew')).toBeVisible();
  await expect(page.locator('#e2MoreBtn')).toBeFocused();
});

test('keyboard only: the timeline names each part, a step opens and closes, focus comes back', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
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
  await page.keyboard.press('Escape');
  await expect(sheet(page)).not.toBeVisible();
  await expect(row).toBeFocused();
  // and the row itself opens it too
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('input').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).not.toBeVisible();
  await expect(row).toBeFocused();
});

test('task 4: make the warm-up run in round 1 only', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Task four');
  await addStep(page, 'Sequence');
  await addStep(page, 'Timed');
  await page.getByRole('button', { name: 'One round more' }).click();
  await page.locator('#e2List .olrow', { hasText: 'Sequence' }).click();
  await sheet(page).getByLabel('Step name').fill('Warm-up');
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
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Every sheet');
  const open = async (kind) => {
    await edit(page).getByRole('button', { name: 'Add step' }).click();
    await sheet(page).getByRole('button', { name: kind, exact: true }).click();
  };
  const done = () => sheet(page).locator('.shhead .shclose').click();

  await open('Reps / counts');
  await sheet(page).getByLabel('Reps', { exact: true }).fill('8');
  await sheet(page).getByRole('radio', { name: 'Tap to count' }).click();
  await sheet(page).getByRole('button', { name: '+ Word' }).click();
  await page.keyboard.type('down');
  await page.keyboard.press('Enter');
  await sheet(page).getByRole('button', { name: '+ Word' }).click();
  await page.keyboard.type('up');
  await sheet(page).getByRole('button', { name: 'OK' }).click();
  await sheet(page).getByLabel('Show').selectOption('cue');
  await sheet(page).getByText('Timing').click();
  await sheet(page).getByLabel('Breather between reps (s)').fill('1.5');
  await done();

  await open('Timed');
  await sheet(page).getByLabel('Duration').fill('0:45');
  await sheet(page).getByLabel('Said at the start').fill('Elbows under shoulders');
  await sheet(page).getByRole('radio', { name: 'Last round' }).click();
  await done();

  await open('Sequence');
  await sheet(page).getByLabel('Move 2', { exact: true }).fill('Arm circles');
  await sheet(page)
    .getByRole('button', { name: /Time for move 3/ })
    .click();
  await sheet(page).getByRole('radio', { name: 'Wait for a tap' }).click();
  await sheet(page).getByRole('button', { name: '+ Move' }).click();
  await page.keyboard.type('Jumping jacks');
  await done();

  await open('Boxing combos');
  await sheet(page).locator('.chips .chip').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('1-6-3-2');
  await page.keyboard.press('Enter');
  await sheet(page).locator('.chips .chip', { hasText: '2-3-2' }).click();
  await sheet(page).getByRole('button', { name: 'Remove this combo' }).click();
  await sheet(page).getByLabel('Order').selectOption('sequence');
  await sheet(page).getByLabel('Calls').selectOption('tones');
  await sheet(page).getByText('Timing').click();
  await sheet(page).getByLabel('Repeat each call ×').fill('2');
  await done();

  await page.locator('#edit').getByTitle('Back').click();
  const [reps, timed, seq, box] = (await stored(page, 'Every sheet')).blocks;
  expect(reps).toMatchObject({ reps: 8, mode: 'tap', cues: 'down, up', display: 'cue', repPause: 1.5 });
  expect(timed).toMatchObject({ work: 45, cue: 'Elbows under shoulders', lastOnly: true });
  expect(seq.steps).toBe('Ready @tap\nArm circles\nStep two @tap\nHold @10\nJumping jacks');
  expect(box).toMatchObject({ combos: '1-6-3-2\n1-2-3\n1-1-2', order: 'sequence', vfit: 'tones', repeat: 2 });
});

test('task 5: days, part of day, colour, icon, sound, tracking and notes are in More settings, and saved', async ({
  page,
}) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#e2Name').fill('Task five');
  await addStep(page, 'Timed');
  await page.getByRole('button', { name: /More settings/ }).click();
  const more = page.locator('#e2Set');
  await more.getByTitle('Mon').click();
  await more.getByTitle('Thu').click();
  await more.getByRole('button', { name: 'Evening' }).click();
  await more.getByRole('radio', { name: 'blue' }).click();
  // every icon is there to pick, without opening anything first
  await more.getByRole('group', { name: 'Icon' }).getByRole('button', { name: 'Boxing glove' }).click();
  await more.getByLabel('Logging').selectOption('log');
  await more.getByLabel('Notes').fill('Hands up');
  await more.getByLabel('Sound & voice').selectOption('own');
  await expect(page.locator('#eSndBox')).toBeVisible();
  await page.getByRole('button', { name: 'Workout' }).click();
  await page.locator('#edit').getByTitle('Back').click();
  const r = await stored(page, 'Task five');
  expect(r).toMatchObject({ days: [1, 4], when: 'pm', color: 'blue', icon: 'glove', streak: false, notes: 'Hands up' });
  expect(r.snd).toBeTruthy();
  // switched off again, the old editor has every one of them back in its card
  await setNewEditor(page, false);
  await page.locator('#list button.info', { hasText: 'Task five' }).click();
  await expect(page.locator('#edit .edset #eDays')).toBeVisible();
  await expect(page.locator('#edit .edset #eNotes')).toHaveValue('Hands up');
});

// Wide screens (issue 156): what you open shows in a panel beside the outline instead of a sheet over it
const wideRoutine = (page) =>
  page.evaluate(() => {
    localStorage.setItem('rf2_set', JSON.stringify({ newEd: true }));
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

    test('a step opens in a panel beside the outline; another step takes its place, Esc closes it', async ({
      page,
    }) => {
      await wideRoutine(page);
      await page.reload();
      await page.locator('#list button.info', { hasText: 'Wide' }).click();
      const plank = page.locator('#e2List .olcard .olrow', { hasText: 'Plank' });
      await plank.click();
      await expect(sheet(page)).toBeVisible();
      expect(await sheet(page).evaluate((e) => e.matches(':modal'))).toBe(false);
      const [list, panel] = [await box(page.locator('#e2List')), await box(sheet(page))];
      expect(panel.left).toBeGreaterThanOrEqual(list.right);
      await expect(plank).toHaveAttribute('aria-current', 'true');
      // the outline stays usable: another step just takes the panel's place
      await page.locator('#e2List .olcard .olrow', { hasText: 'Push-ups' }).click();
      await expect(sheet(page).locator('.shname')).toHaveValue('Push-ups');
      await expect(plank).not.toHaveAttribute('aria-current', 'true');
      await page.keyboard.press('Escape');
      await expect(sheet(page)).not.toBeVisible();
      await expect(page.locator('#e2List .olcard .olrow', { hasText: 'Push-ups' })).toBeFocused();
      // More settings in the panel too, and nothing sideways
      await page.getByRole('button', { name: /More settings/ }).click();
      await expect(page.locator('#e2Set')).toBeVisible();
      await expect(page.locator('#e2List')).toBeVisible();
      expect((await box(page.locator('#e2Set'))).left).toBeGreaterThanOrEqual(list.right);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  });

test('the timeline: hovering a part highlights its step, a click opens it', async ({ page }) => {
  await setNewEditor(page, true);
  await page.getByRole('button', { name: 'New routine' }).click();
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
  test('a click on the open part closes it again, and the panel shows its placeholder', async ({ page }) => {
    await setNewEditor(page, true);
    await page.getByRole('button', { name: 'New routine' }).click();
    await addStep(page, 'Timed');
    const work = page.locator('#e2Tl .tls.work');
    await work.click();
    await expect(sheet(page)).toBeVisible();
    await expect(page.locator('#e2Hint')).not.toBeVisible();
    await work.click();
    await expect(sheet(page)).not.toBeVisible();
    await expect(page.locator('#e2Hint')).toBeVisible();
    await expect(page.locator('#e2Hint')).toHaveText('Tap a step, a rest or a part of the timeline to change it here.');
  });
});
