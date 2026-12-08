/* Browser test: a routine from a newer version of the app (issue 155). It opens read-only with how to update, in both
   editors; leaving the editor, Start and importing it change nothing about it, so this device never writes it back. */
import { test, expect } from '@playwright/test';

// opens a routine in the editor from the Routines page, where every routine is (#207)
async function openRoutine(page, name) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#rlist button.info', { hasText: name }).click();
}

// as a later app might store it: a higher cv, a block type and fields this version doesn't know
const LATER = {
  id: 'later1',
  name: 'From a later app',
  cv: 99,
  rounds: 2,
  rest: 30,
  prep: 10,
  upd: 1000,
  sets: [{ of: ['b1', 'b2'], n: 2 }],
  blocks: [
    { id: 'b1', type: 'timed', name: 'Plank', work: 30, restBefore: 5 },
    { id: 'b2', type: 'sets', name: 'Combos twice' },
  ],
};
const stored = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('rf2_routines')).filter((r) => r.name === 'From a later app'));

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
  await page.evaluate((r) => localStorage.setItem('rf2_routines', JSON.stringify([r])), LATER);
  await page.reload();
});

test('opens read-only with how to update, and leaving writes nothing', async ({ page }) => {
  // loading the app didn't repair it either
  expect(await stored(page)).toEqual([LATER]);
  await openRoutine(page, 'From a later app');
  const ro = page.locator('#edRO');
  await expect(ro).toBeVisible();
  await expect(ro).toContainText('newer version of PunchPace');
  await expect(ro).toContainText('Combos twice');
  await expect(page.locator('#e2Name')).not.toBeVisible();
  await expect(page.locator('#edNew')).not.toBeVisible();
  await expect(page.locator('#edit').getByRole('button', { name: 'Start', exact: true })).not.toBeVisible();
  await page.locator('#edit').getByTitle('Back').click();
  await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
  expect(await stored(page)).toEqual([LATER]);
});

test('putting it on today says to update the app and changes nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'All routines' }).click();
  await page.getByRole('button', { name: 'Today: From a later app' }).click();
  await expect(page.locator('#toast')).toContainText('newer version of PunchPace');
  expect(await stored(page)).toEqual([LATER]);
});

test('importing it keeps it as it is, with an id of its own, and says so', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click();
  const { id, upd, ...rest } = LATER;
  await page.locator('#set input[type=file]').setInputFiles({
    name: 'export.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ routines: [{ ...LATER, name: 'From a later app' }] })),
  });
  await expect(page.locator('#toast')).toContainText('1 routine comes from a newer version of PunchPace');
  const both = await stored(page);
  expect(both).toHaveLength(2);
  const copy = both.find((r) => r.id !== LATER.id);
  const { id: id2, upd: upd2, ...copyRest } = copy;
  expect(copyRest).toEqual(rest);
  expect(both.find((r) => r.id === LATER.id)).toEqual(LATER);
});
