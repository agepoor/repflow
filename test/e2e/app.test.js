/* Browser test: the built app loads without errors, a new routine can be made, started and stopped, and the app still
   opens offline. Catches what the core/ tests can't: a broken ui/ module, index.html, sw.js or security policy. */
import { test, expect } from '@playwright/test';

// Every console error fails the test, CSP violations included (Chromium reports them as console errors). Checked after
// each test, also when a step failed, so the error that broke the page shows up next to the failed step.
let errors = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors, 'console errors').toEqual([]));

test('make a routine, run it, open the app offline', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();

  // Make a routine with one timed block
  await page.getByRole('button', { name: 'New routine' }).click();
  await expect(page.locator('#edit')).toHaveClass(/\bon\b/);
  await page.locator('#eName').fill('Browser test');
  await page.getByRole('button', { name: 'Timed' }).click();
  await expect(page.locator('#blocks')).toContainText('Work');

  // Start it: the run screen opens and the get-ready count goes down
  await page.locator('#edit').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  const big = page.locator('#big');
  await expect(big).toHaveText(/^\d+$/);
  const first = Number(await big.textContent());
  await expect.poll(async () => Number(await big.textContent()), { timeout: 5000 }).toBeLessThan(first);

  // Stop it: back home, with the new routine in the list
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#lib')).toHaveClass(/\bon\b/);
  await expect(page.locator('#list')).toContainText('Browser test');

  // Offline: once the offline worker is ready, a reload still opens the app, with the routine
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#list')).toContainText('Browser test');
  await context.setOffline(false);
});

test('editor: a block folds to its summary line, and a block can be added between two', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.getByRole('button', { name: 'Timed' }).click();
  await page.getByRole('button', { name: 'Rest' }).click();
  const names = () => page.locator('#blocks .block .head input').evaluateAll((l) => l.map((e) => e.value));
  expect(await names()).toEqual(['Work', 'Rest']);

  // fold the first block: its settings hide, its name and time stay
  const work = page.locator('#blocks .block').first();
  const fold = work.locator('.bfold');
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(fold).toHaveText('0:30');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await expect(work.locator('.bbody')).toBeHidden();
  await expect(work.locator('.head input')).toHaveValue('Work');

  // add a sequence between the two blocks: it lands in the middle and gets the focus
  await page.getByRole('button', { name: 'Add block here' }).click();
  const here = page.getByRole('group', { name: 'Add a block here' });
  await here.getByRole('button', { name: 'Sequence' }).click();
  await expect(here).toHaveCount(0);
  expect(await names()).toEqual(['Work', 'Sequence', 'Rest']);
  await expect(page.locator('#blocks .block').nth(1).locator('.bfold')).toBeFocused();
  await expect(page.locator('#blocks .block').nth(1).locator('.bfold')).toHaveText('4 steps · 0:16 + 1 tap');
  await expect(fold).toHaveAttribute('aria-expanded', 'false'); // the first block stays folded
  await expect(page.getByRole('button', { name: 'Add block here' })).toHaveCount(2);
});

test('Settings shows the version and commit', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#set')).toHaveClass(/\bon\b/);
  // build.sh fills these in from package.json and git; "dev" would mean the placeholder was left in
  await expect(page.locator('#set')).toContainText(/Version \d+\.\d+(\.\d+)? · [0-9a-f]{7,}(-dirty)?/);
});

test('Settings fills in a problem report: version, browser and recent errors, never sent by itself', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  // an error as the page would see one; dispatched, so it doesn't count as a console error for this test
  await page.evaluate(() =>
    dispatchEvent(
      new ErrorEvent('error', { message: 'Test error', filename: location.origin + '/ui/x.js', lineno: 7 }),
    ),
  );

  await page.getByText("What's in it").click();
  const preview = page.locator('#reportPreview');
  await expect(preview).toContainText(/Version: \d+\.\d+(\.\d+)? · [0-9a-f]{7,}/);
  await expect(preview).toContainText('Browser: Chrome');
  await expect(preview).toContainText('- Test error (x.js:7)');

  // the links are filled in as they're tapped; stop them opening anything, then read where they'd go
  await page.evaluate(() => addEventListener('click', (e) => e.target.closest('a') && e.preventDefault()));
  const email = page.getByRole('link', { name: 'Email a report' });
  await email.click();
  const mail = decodeURIComponent(await email.getAttribute('href'));
  expect(mail).toMatch(/^mailto:hello@punchpace\.app\?subject=PunchPace problem report&body=What happened\?/);
  expect(mail).toContain('Test error (x.js:7)');

  const issue = page.getByRole('link', { name: 'Open a GitHub issue' });
  await issue.click();
  const u = new URL(await issue.getAttribute('href'));
  expect(u.searchParams.get('template')).toBe('problem.yml');
  expect(u.searchParams.get('version')).toMatch(/^\d+\.\d+(\.\d+)? · [0-9a-f]{7,}/);
  expect(u.searchParams.get('more')).toContain('Test error (x.js:7)');

  // where no email app opens: Copy report puts the same report on the clipboard
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy report' }).click();
  await expect(page.locator('#toast')).toContainText('Report copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- Test error (x.js:7)');
});
