/* Browser test: the built app loads without errors, a new routine can be made, started and stopped, and the app still
   opens offline. Catches what the core/ tests can't: a broken ui/ module, index.html, sw.js or security policy. */
import { test, expect } from '@playwright/test';

// New routine is on the Routines page (#207): opened from Home's All routines, unless it is open already
async function newRoutine(page) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#routines').getByRole('button', { name: 'New routine' }).click();
}

// Every console error fails the test, CSP violations included (Chromium reports them as console errors). Checked after
// each test, also when a step failed, so the error that broke the page shows up next to the failed step.
let errors = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors, 'console errors').toEqual([]));

// adds a step of a kind with its chip in the editor, and closes the sheet it opens
async function addStep(page, chip) {
  await page.getByRole('group', { name: 'Add a step' }).getByRole('button', { name: chip, exact: true }).click();
  await page.locator('#edSheet .shhead .shclose').click();
}

test('make a routine, run it, open the app offline', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();

  // Make a routine with one timed step
  await newRoutine(page);
  await expect(page.locator('#edit')).toHaveClass(/\bon\b/);
  await page.locator('#e2Name').fill('Browser test');
  await addStep(page, 'Timed');
  await expect(page.locator('#e2List')).toContainText('Work');

  // Done: the new routine is on the Routines page (#207); + puts it on today, and Home lists it with its play button.
  // Start it: the run screen opens and the get-ready count goes down
  await page.locator('#edit').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
  const tog = page.getByRole('button', { name: 'Today: Browser test' });
  await expect(tog).toHaveAttribute('aria-pressed', 'false');
  await tog.click();
  await expect(tog).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#routines').getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Start Browser test' }).first().click();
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

  // Usage counts (#129): opening, the new routine and the start from Up next were counted on the device (sent only from punchpace.app)
  const counts = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('rf2_stats')))[0]);
  expect(counts).toEqual({ open: 1, routine_new: 1, run_start: 1, run_start_next: 1 }); // Home's first Start is Up next's

  // Offline: once the offline worker is ready, a reload still opens the app, with the routine
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#list')).toContainText('Browser test');
  await context.setOffline(false);
});

test('usage counts: only event names wait on the device, nothing is sent from here, and Settings turns them off', async ({
  page,
}) => {
  const sent = [];
  page.on('request', (r) => r.url().includes('/stats.json') && sent.push(r.url()));
  await page.goto('./');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('rf2_stats')))
    .toMatch(/^\{"\d{4}-\d{2}-\d{2}":\{"open":1\}\}$/);

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#set')).toContainText('No ads, no tracking.');
  const sw = page.getByRole('checkbox', { name: /Share usage counts/ });
  await expect(sw).toBeChecked();
  await sw.uncheck();
  // off: what was waiting is dropped, and a new opening isn't counted
  expect(await page.evaluate(() => localStorage.getItem('rf2_stats'))).toBe(null);
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('rf2_stats'))).toBe(null);
  expect(sent).toEqual([]); // only punchpace.app sends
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
