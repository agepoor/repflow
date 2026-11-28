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
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(sheet(page)).not.toBeVisible();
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
  await expect(page.locator('#e2Rounds')).toHaveText('3 rounds');
  // Get ready 0:10, then 3 × (Work 0:30 + Burpees 10 × 12 at 1 s), rest between rounds 1:00 twice
  await expect(page.locator('#e2Tot')).toHaveText(
    `≈ ${Math.floor((10 + 3 * 150 + 120) / 60)}:${String((10 + 3 * 150 + 120) % 60).padStart(2, '0')}`,
  );
  await expect(page.locator('#e2List .olrow:not(.prep)')).toHaveCount(2);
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
  await page.locator('#e2List .olrow:not(.prep)').first().click();
  await sheet(page).getByLabel('Rest after block').fill('0:15');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  const chip = page.locator('#e2List .sc.rest');
  await expect(chip).toHaveText('Rest 0:15');
  const before = await page.locator('#e2Tot').textContent();
  await chip.click();
  await expect(sheet(page).locator('#edSheetT')).toHaveText('Rest after Work');
  await sheet(page).getByLabel('Rest', { exact: false }).first().fill('0:30');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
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
  const names = () => page.locator('#e2List .olrow:not(.prep) b').allTextContents();
  expect(await names()).toEqual(['Work', 'Sequence', 'Shadow boxing']);
  await page.locator('#e2List .olrow', { hasText: 'Shadow boxing' }).click();
  await sheet(page).getByTitle('Move up').click();
  await expect(sheet(page).getByTitle('Move up')).toBeFocused();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  expect(await names()).toEqual(['Work', 'Shadow boxing', 'Sequence']);
  await page.locator('#e2List .olrow', { hasText: 'Work' }).click();
  await sheet(page).getByTitle('Remove').click();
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
  await expect(page.locator('#e2List .olrow:not(.prep)')).toHaveCount(1);
  await expect(page.locator('#e2List .sc.rest')).toHaveText('Rest 0:30');
  // More settings: the routine settings, and back to the workout
  await page.getByRole('button', { name: /More settings/ }).click();
  await expect(page.locator('#eName')).toBeVisible();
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
  const row = page.locator('#e2List .olrow', { hasText: 'Work' });
  for (let i = 0; i < 8 && !(await row.evaluate((e) => e === document.activeElement)); i++)
    await page.keyboard.press('Tab');
  await expect(row).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('input').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).not.toBeVisible();
  await expect(row).toBeFocused();
});
