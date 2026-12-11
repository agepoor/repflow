/* Browser test: one workout seen from two devices. Each browser context is a device with its own device code; they
   share the running workout through a stand-in for cloud.js (fake-cloud.js), so no Firebase is needed. */
import { readFileSync } from 'node:fs';
import { test, expect, devices } from '@playwright/test';

const FAKE = readFileSync(new URL('./fake-cloud.js', import.meta.url), 'utf8');

let shared, pages, errors, account, puts, hold;
test.beforeEach(() => {
  shared = null;
  pages = [];
  errors = [];
  account = {}; // the items the account received (fake-cloud.js put)
  puts = 0;
  hold = null; // a promise: the account answers a sync only once it resolves
});
test.afterEach(() => expect(errors, 'console errors').toEqual([]));
// each test's devices go with it: one left open would still write the shared workout during the next test
test.afterEach(async () => {
  for (const p of pages)
    await p
      .context()
      .close()
      .catch(() => {});
});

// a stored value, as the database keeps it: without null fields
const stored = (v) => (v ? JSON.parse(JSON.stringify(v, (k, x) => (x === null ? undefined : x))) : null);

/* a routine short enough to finish during a test: no get-ready, one 8-second block */
const SHORT = [
  {
    id: 'short',
    name: 'Short',
    color: 'blue',
    rounds: 1,
    prep: 0,
    cv: 3,
    blocks: [{ id: 'b1', type: 'timed', name: 'Work', work: 8 }],
  },
];
/* two routines that run a while, for the tests that don't need one to finish */
const TWO = ['One', 'Two'].map((name, i) => ({
  id: name.toLowerCase(),
  name,
  color: i ? 'green' : 'blue',
  rounds: 1,
  prep: 5,
  cv: 3,
  blocks: [{ id: 'b1', type: 'timed', name: 'Work', work: 60 }],
}));
/* a device signed in to the test account; 'Desktop Chrome' says Windows, so the app calls it "Windows PC".
   routines: what's on it the first time it opens (TWO when left out), planned for every day so Home lists them with
   their play buttons (#207: Home shows only today), and Up next off, so the first play button is the first row's */
async function device(browser, baseURL, kind, routines) {
  const ctx = await browser.newContext({ ...devices[kind], baseURL, serviceWorkers: 'block' });
  await ctx.route('**/cloud.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
  await ctx.addInitScript((rs) => {
    localStorage.setItem('rf2_acct', '1'); // signed in before: sync starts on opening
    if (localStorage.getItem('rf2_routines') !== null) return;
    localStorage.setItem('rf2_routines', JSON.stringify(rs.map((r) => ({ ...r, days: [0, 1, 2, 3, 4, 5, 6] }))));
    localStorage.setItem('rf2_meta', JSON.stringify({ deleted: {}, orderTs: 0, parts: { off: true, ts: 1 } }));
  }, routines || TWO);
  await ctx.exposeFunction('ppGetRun', () => shared);
  await ctx.exposeFunction('ppSetRun', (v) => {
    shared = stored(v);
    for (const p of pages) p.evaluate((x) => window.ppRun && window.ppRun(x), shared).catch(() => {});
  });
  await ctx.exposeFunction('ppPut', async (list) => {
    puts++;
    await hold;
    Object.assign(account, list);
  });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  pages.push(page);
  await page.goto('./');
  await expect(page.locator('#list button.go').first()).toBeVisible();
  return page;
}
/* start the first routine on the home screen and pause it */
async function startAndPause(page) {
  await page.locator('#list button.go').first().click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await page.locator('#pp').click();
  await expect.poll(() => shared && shared.p).toBeTruthy();
}
const banner = (page) => page.locator('#liveBar');

// issue 215: a routine running on another device has its own row above Up next, so Up next suggests another one and
// the list doesn't show it twice; once it's stopped there, it's back
test('a routine running on another device is left out of Up next and the list, until it stops', async ({
  browser,
  baseURL,
}) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const phone = await device(browser, baseURL, 'Pixel 7');
  // Up next on, on the phone (the test devices start with it off)
  await phone.evaluate(() =>
    localStorage.setItem('rf2_meta', JSON.stringify({ deleted: {}, orderTs: 0, parts: { ts: 2 } })),
  );
  await phone.reload();
  await expect(phone.locator('#list .nxname')).toHaveText('One');
  await startAndPause(pc);
  await expect(banner(phone)).toContainText('One');
  await expect(banner(phone)).toContainText('Paused on Windows PC');
  await expect(phone.locator('#list .nxname')).toHaveText('Two');
  await expect(phone.locator('#list .rcard', { hasText: 'One' })).toHaveCount(0);
  // the banner says where it is: the device on top, the routine's step under its name
  await expect(banner(phone).locator('.lbw')).toHaveText('Paused on Windows PC');
  await expect(banner(phone).locator('.muted')).toContainText('Round 1/1');
  // opened on the phone and stopped everywhere: One is Up next again
  await banner(phone).getByRole('button', { name: 'Open' }).click();
  await phone.getByRole('button', { name: 'Stop', exact: true }).click();
  await phone.getByRole('button', { name: 'Stop everywhere' }).click();
  await expect(banner(phone)).toBeEmpty();
  await expect(phone.locator('#list .nxname')).toHaveText('One');
});

test('a following device asks: stop the workout everywhere, or only close it here', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const phone = await device(browser, baseURL, 'Pixel 7');
  await startAndPause(pc);
  await expect(banner(phone)).toContainText('Paused on Windows PC');

  // Just close here: the workout keeps going on the PC, so the phone shows it again
  await phone.getByRole('button', { name: 'Open' }).click();
  await expect(phone.locator('#run')).toHaveClass(/\bon\b/);
  await phone.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(phone.locator('#ask')).toContainText('It’s paused on Windows PC');
  await phone.getByRole('button', { name: 'Just close here' }).click();
  await expect(phone.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(banner(phone)).toContainText('Paused on Windows PC');
  await expect(pc.locator('#run')).toHaveClass(/\bon\b/);

  // Stop everywhere: gone on both devices
  await phone.getByRole('button', { name: 'Open' }).click();
  await phone.getByRole('button', { name: 'Stop', exact: true }).click();
  await phone.getByRole('button', { name: 'Stop everywhere' }).click();
  await expect(phone.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(banner(phone)).toBeEmpty();
  await expect(pc.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(pc.locator('#toast')).toContainText('Workout stopped on Android phone');
  expect(shared.end).toBe('stop');
});

test('a paused workout whose device is gone can be opened and stopped', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  await startAndPause(pc);
  // the PC is gone, as after Reset all gave it a new device code: no device plays the workout any more
  pages = pages.filter((p) => p !== pc);
  await pc.context().close();

  const phone = await device(browser, baseURL, 'Pixel 7');
  await expect(banner(phone)).toContainText('Paused on Windows PC');
  await banner(phone).getByRole('button', { name: 'Open' }).click();
  await phone.getByRole('button', { name: 'Stop', exact: true }).click();
  await phone.getByRole('button', { name: 'Stop everywhere' }).click();
  await expect(banner(phone)).toBeEmpty();
  expect(shared.end).toBe('stop');

  // and it stays gone, also on a device that opens the app later
  const tablet = await device(browser, baseURL, 'Pixel 7');
  await expect(tablet.locator('#list button.go').first()).toBeVisible();
  await expect(banner(tablet)).toBeEmpty();
});

/* the cases in docs/multi-device.md that behave as they should; each bug found there gets its test with its fix */
const live = (page) => page.locator('#live');
const logged = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('rf2_hist') || '[]').map((h) => h.id));

test('a following device takes over the sound with Play here, or by pausing', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const phone = await device(browser, baseURL, 'Pixel 7');
  await pc.locator('#list button.go').first().click();
  await phone.getByRole('button', { name: 'Open' }).click();
  await expect(live(phone)).toContainText('Sound on Windows PC');
  await expect(live(pc)).toBeHidden();

  // Play here: the phone plays the sound, the PC follows; the workout itself doesn't change
  const { s0, i } = shared;
  await live(phone).click();
  await expect.poll(() => shared.dn).toBe('Android phone');
  expect(shared).toMatchObject({ s0, i });
  await expect(live(pc)).toContainText('Sound on Android phone');
  await expect(live(phone)).toBeHidden();

  // pausing on the follower (now the PC) takes the sound back and pauses it on both
  await pc.locator('#pp').click();
  await expect.poll(() => shared.dn).toBe('Windows PC');
  expect(shared.p).toBeTruthy();
  await expect(phone.locator('#pp')).toHaveAttribute('aria-label', 'Resume');
  await expect(live(phone)).toContainText('Sound on Windows PC');
});

test('a workout ends on a device that has it minimized, and is logged once', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome', SHORT);
  const phone = await device(browser, baseURL, 'Pixel 7');
  await pc.locator('#list button.go').first().click();
  await phone.getByRole('button', { name: 'Open' }).click();
  await phone.locator('#minBtn').click();
  await expect(phone.locator('#mcard')).toContainText('Short');

  await expect(pc.locator('#run')).toHaveClass(/\bfin\b/, { timeout: 15000 });
  await expect(phone.locator('#run')).toHaveClass(/\bfin\b/);
  expect(shared.end).toBe('done');
  // each device logs it under the workout's own id, so sync keeps one entry
  expect(await logged(pc)).toEqual([shared.sid]);
  expect(await logged(phone)).toEqual([shared.sid]);
});

/* deleting the routine (#120) elsewhere, as another device does through sync: here another window on this device
   stores the change (a page without the app, so it doesn't pick up the workout itself, as a second app window would:
   #79). The workout carries on and is logged, but the done screen offers only Close */
async function deleteElsewhere(page) {
  const tab = await page.context().newPage();
  await tab.goto('./robots.txt');
  await tab.evaluate(() => {
    const meta = JSON.parse(localStorage.getItem('rf2_meta') || '{"deleted":{}}');
    meta.deleted = { ...meta.deleted, short: Date.now() };
    localStorage.setItem('rf2_routines', '[]');
    localStorage.setItem('rf2_meta', JSON.stringify(meta));
  });
  await tab.close();
}
const again = (page) => page.locator('#doneView').getByRole('button', { name: 'Again' });
const close = (page) => page.locator('#doneView').getByRole('button', { name: 'Close' });

test('a routine deleted while it runs finishes with only Close', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome', SHORT);
  /* paused while the other window deletes it: on a slow machine opening that window can take longer than the 8 s
     workout, which would then end before the routine is gone and rightly offer Again */
  await pc.locator('#list button.go').first().click();
  await expect(pc.locator('#run')).toHaveClass(/\bon\b/);
  await pc.locator('#pp').click();
  await expect.poll(() => shared && shared.p).toBeTruthy();
  await deleteElsewhere(pc);
  // played only once this window has taken in the change (fromOtherWindow waits a moment)
  await expect.poll(() => pc.evaluate(async () => (await import('./ui/storage.js')).R.length)).toBe(0);
  await pc.locator('#pp').click();

  await expect(pc.locator('#run')).toHaveClass(/\bfin\b/, { timeout: 15000 });
  await expect(pc.locator('#doneView')).toContainText('Done');
  await expect(close(pc)).toBeVisible();
  await expect(again(pc)).toHaveCount(0);
  expect(await logged(pc)).toEqual([shared.sid]);
});

/* #260: another window deletes one routine and renames the other while this window's sync waits for the account's
   answer. The answer is merged into that window's version, not this window's old copy, and the changes reach the account */
test('changes made in another window survive a sync that was running at that moment', async ({ browser, baseURL }) => {
  let answer;
  hold = new Promise((r) => (answer = r));
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  await expect.poll(() => puts).toBeGreaterThan(0); // the first sync sends both routines and waits
  const tab = await pc.context().newPage();
  await tab.goto('./robots.txt');
  await tab.evaluate(() => {
    const now = Date.now();
    const meta = JSON.parse(localStorage.getItem('rf2_meta'));
    meta.deleted = { ...meta.deleted, one: now };
    const two = JSON.parse(localStorage.getItem('rf2_routines')).find((r) => r.id === 'two');
    localStorage.setItem('rf2_routines', JSON.stringify([{ ...two, name: 'Renamed', upd: now }]));
    localStorage.setItem('rf2_meta', JSON.stringify(meta));
  });
  await tab.close();
  answer();

  const names = () =>
    pc.evaluate(async () => ({
      shown: (await import('./ui/storage.js')).R.map((r) => r.name),
      stored: JSON.parse(localStorage.getItem('rf2_routines')).map((r) => r.name),
    }));
  await expect.poll(() => account['r/one'] && account['r/one'].del).toBeTruthy();
  await expect.poll(() => account['r/two'] && JSON.parse(account['r/two'].d).name).toBe('Renamed');
  expect(await names()).toEqual({ shown: ['Renamed'], stored: ['Renamed'] });
  await expect(pc.locator('#list')).not.toContainText('One');
});

test('Again goes away when the routine is deleted while the done screen is open', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome', SHORT);
  await pc.locator('#list button.go').first().click();
  await expect(pc.locator('#run')).toHaveClass(/\bfin\b/, { timeout: 15000 });
  await expect(again(pc)).toBeVisible();

  await deleteElsewhere(pc);
  await expect(again(pc)).toHaveCount(0);
  await expect(close(pc)).toBeVisible();
});

test('a workout that ended long before the app was opened again asks before logging', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome', SHORT);
  await pc.locator('#list button.go').first().click();
  await expect.poll(() => shared && shared.sid).toBeTruthy();
  // as if it started an hour ago and the app was closed since
  const hour = 3600e3;
  await pc.evaluate((h) => {
    const d = JSON.parse(localStorage.getItem('rf2_run'));
    Object.assign(d, { s0: d.s0 - h, t0: d.t0 - h, u: d.u - h });
    localStorage.setItem('rf2_run', JSON.stringify(d));
  }, hour);
  shared = { ...shared, s0: shared.s0 - hour, t0: shared.t0 - hour, u: shared.u - hour };
  await pc.reload();
  await expect(pc.locator('#run')).toHaveClass(/\bfin\b/);
  await expect(pc.locator('#doneView')).toContainText('Ended while the app was closed');
  expect(await logged(pc)).toEqual([]);
  await pc.getByRole('button', { name: 'Log it' }).click();
  expect(await logged(pc)).toEqual([shared.sid]);
});

/* signing out on the controller (#118): the other devices close the workout instead of finishing and logging it */
async function signOutMidWorkout(page, how) {
  await page.locator('#minBtn').click();
  // Home's gear on a phone, the side bar's Settings on a computer (issue 193)
  await page
    .getByRole('button', { name: /^Settings\b/ })
    .first()
    .click();
  if (how === 'reset') {
    await page.getByRole('button', { name: 'Reset all' }).click();
    await page.getByRole('button', { name: 'Reset this device' }).click();
  } else {
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.locator('#ask').getByRole('button', { name: 'Sign out', exact: true }).click();
  }
}

test('signing out on the controller stops the workout on the other devices; it keeps running there', async ({
  browser,
  baseURL,
}) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome', SHORT);
  const phone = await device(browser, baseURL, 'Pixel 7', SHORT);
  await pc.locator('#list button.go').first().click();
  await phone.getByRole('button', { name: 'Open' }).click();
  await expect(live(phone)).toContainText('Sound on Windows PC');

  await signOutMidWorkout(pc);
  await expect(phone.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(phone.locator('#toast')).toContainText('Workout stopped on Windows PC');
  expect(shared.end).toBe('stop');
  // the PC still has it (its own write came back, and is ignored), and finishes it on its own
  await expect(pc.locator('#mcard')).toContainText('Short');
  await expect(pc.locator('#run')).toHaveClass(/\bfin\b/, { timeout: 15000 });
  expect(await logged(pc)).toEqual([shared.sid]);
  expect(shared.end).toBe('stop');
  await expect(banner(phone)).toBeEmpty();
  expect(await logged(phone)).toEqual([]);
});

test('Reset all on the controller stops the workout on the other devices', async ({ browser, baseURL }) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const phone = await device(browser, baseURL, 'Pixel 7');
  await pc.locator('#list button.go').first().click();
  await phone.getByRole('button', { name: 'Open' }).click();

  await signOutMidWorkout(pc, 'reset');
  await expect(phone.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(phone.locator('#toast')).toContainText('Workout stopped on Windows PC');
  expect(shared.end).toBe('stop');
});

/* starting a routine while another device runs one (#117): ask first, as on the device that runs it */
test('starting a routine while another device runs one asks first; Cancel keeps it running', async ({
  browser,
  baseURL,
}) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const phone = await device(browser, baseURL, 'Pixel 7');
  await pc.locator('#list button.go').first().click();
  await expect(banner(phone)).toContainText('Live on Windows PC');
  const { sid } = shared;
  const first = await pc.locator('#list .info b').first().textContent();
  const asked = [];

  // Cancel: nothing changes on either device. The phone's Home lists only the other routine: the one running on the
  // PC has its own row above (issue 215)
  phone.once('dialog', (d) => {
    asked.push(d.message());
    d.dismiss();
  });
  await expect(phone.locator('#list .rcard', { hasText: first })).toHaveCount(0);
  await phone.locator('#list button.go').first().click();
  expect(asked[0]).toMatch(new RegExp(`^Stop “${first}” on Windows PC and start “.+”\\?$`));
  await expect(phone.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(banner(phone)).toContainText('Live on Windows PC');
  expect(shared.sid).toBe(sid);
  await expect(pc.locator('#run')).toHaveClass(/\bon\b/);

  // the same routine, as a test run from its editor (Home doesn't offer it here): start it again here
  phone.once('dialog', (d) => {
    asked.push(d.message());
    d.dismiss();
  });
  await phone.getByRole('button', { name: 'All routines' }).click();
  await phone.locator('#rlist button.info', { hasText: first }).click();
  await phone.locator('#edit .tst').click();
  expect(asked[1]).toBe(`Stop “${first}” on Windows PC and start it again here?`);
  expect(shared.sid).toBe(sid);
  await phone.locator('#edit').getByTitle('Back').click();
  await phone.locator('#routines').getByRole('button', { name: 'Back' }).click();

  // OK: the phone runs the new one, the PC switches to it
  phone.once('dialog', (d) => d.accept());
  await phone.locator('#list button.go').first().click();
  await expect(phone.locator('#run')).toHaveClass(/\bon\b/);
  await expect.poll(() => shared.sid).not.toBe(sid);
  expect(shared.dn).toBe('Android phone');
  await expect(pc.locator('#toast')).toContainText('started on Android phone');
});

/* the same kind of device under another code (issue 121): another browser, profile or address of the app on the same
   phone. Its name alone would read as this phone, so it says so */
test('a workout from the same kind of device under another code says another browser or app', async ({
  browser,
  baseURL,
}) => {
  const phone = await device(browser, baseURL, 'Pixel 7');
  const other = await device(browser, baseURL, 'Pixel 7'); // e.g. another browser on the same phone
  await startAndPause(other);
  await expect(banner(phone)).toContainText('Paused on Android phone (another browser or app)');
  await phone.getByRole('button', { name: 'Open' }).click();
  await expect(live(phone)).toContainText('Sound on Android phone (another browser or app)');
  await expect(live(phone)).toBeVisible();
});

/* two windows of one browser (#79): tabs, or the installed app and a tab. They share the device code, so each window
   has a code of its own, and only the window the workout names plays it. Signed out, so the windows only have each
   other (no account): what one plays, the others learn from it directly */
async function tab(ctx) {
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.locator('#list button.go').first()).toBeVisible();
  return page;
}
test('two windows of one browser: one plays the workout, Open moves it, a reload doesn’t take it back', async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL, serviceWorkers: 'block' });
  await ctx.addInitScript((rs) => {
    if (localStorage.getItem('rf2_routines') !== null) return;
    localStorage.setItem('rf2_routines', JSON.stringify(rs.map((r) => ({ ...r, days: [0, 1, 2, 3, 4, 5, 6] }))));
    localStorage.setItem('rf2_meta', JSON.stringify({ deleted: {}, orderTs: 0, parts: { off: true, ts: 1 } }));
  }, TWO);
  const a = await tab(ctx);
  const b = await ctx.newPage();
  b.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // on opening, a window asks the others what they play and waits a moment (250 ms) for the answers: here until the
  // test says, so the workout surely starts in the other window meanwhile (until the fix it took that workout as saved
  // when it opened). ppAsked: its wait is over
  await b.addInitScript(() => {
    if (sessionStorage.getItem('ppHeld')) return; // only on opening, not on the reload below
    sessionStorage.setItem('ppHeld', '1');
    const st = window.setTimeout;
    window.setTimeout = (f, t, ...x) => {
      if (t !== 250 || window.ppAsked !== undefined) return st(f, t, ...x);
      window.ppAsked = false;
      window.ppGo = () => st(() => (f(...x), (window.ppAsked = true)), 0);
      return 0;
    };
  });
  await b.goto('./');

  // started in one window meanwhile: the other shows it on Home, without a device name, and doesn't take it as saved
  // when it opened (the workout wasn't, then)
  await a.locator('#list button.go').first().click();
  await expect(a.locator('#run')).toHaveClass(/\bon\b/);
  await expect(banner(b).locator('.lbw')).toHaveText('Live in another window');
  await b.evaluate(() => window.ppGo());
  await b.waitForFunction(() => window.ppAsked);
  await expect(b.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(banner(b).locator('.lbw')).toHaveText('Live in another window');
  await expect(live(a)).toBeHidden();

  // Open moves it: this window plays it now, the first one goes quiet and follows
  await banner(b).getByRole('button', { name: 'Open' }).click();
  await expect(b.locator('#run')).toHaveClass(/\bon\b/);
  await expect(live(b)).toBeHidden();
  await expect(live(a)).toContainText('Sound in another window · Play here');

  // a pause in the window that follows takes it back, and pauses it in both
  await a.locator('#pp').click();
  await expect(live(a)).toBeHidden();
  await expect(live(b)).toContainText('Sound in another window');
  await expect(b.locator('#pp')).toHaveAttribute('aria-label', 'Resume');

  // the following window reloads: it doesn't take the workout over (until #79 it did), Home shows where it is
  await b.reload();
  await expect(banner(b).locator('.lbw')).toHaveText('Paused in another window');
  await expect(b.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(live(a)).toBeHidden();

  // the window that plays reloads: it keeps it
  await a.reload();
  await expect(a.locator('#run')).toHaveClass(/\bon\b/);
  await expect(a.locator('#pp')).toHaveAttribute('aria-label', 'Resume');
  await expect(banner(b).locator('.lbw')).toHaveText('Paused in another window');

  // it closes: nobody plays it, so the other window opens it as this device's, and it plays there
  await a.close();
  await expect(banner(b).locator('.lbw')).toHaveText('Paused on this device');
  await banner(b).getByRole('button', { name: 'Open' }).click();
  await expect(b.locator('#run')).toHaveClass(/\bon\b/);
  await expect(live(b)).toBeHidden();

  // Stop ends it in every window, without asking
  const c = await tab(ctx);
  await expect(banner(c).locator('.lbw')).toHaveText('Paused in another window');
  await b.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(banner(c)).toBeEmpty();
  // also in the window that stopped it: no banner left over from what the other windows said about it, to open it again
  await expect(b.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(b.locator('#list button.go').first()).toBeVisible();
  await expect(banner(b)).toBeEmpty();
  await ctx.close();
});

// a duplicated tab copies sessionStorage, and with it the window code: the copy takes a code of its own, and leaves the
// sound to the original, also when the original answers late (in the background) and the copy took it for its own
test('a duplicated window doesn’t play the workout too', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL, serviceWorkers: 'block' });
  await ctx.addInitScript((rs) => {
    if (localStorage.getItem('rf2_routines') !== null) return;
    localStorage.setItem('rf2_routines', JSON.stringify(rs.map((r) => ({ ...r, days: [0, 1, 2, 3, 4, 5, 6] }))));
  }, TWO);
  const a = await tab(ctx);
  await a.locator('#list button.go').first().click();
  await expect(a.locator('#run')).toHaveClass(/\bon\b/);
  const win = await a.evaluate(() => sessionStorage.getItem('rf2_win'));
  const duplicate = async () => {
    const copy = await ctx.newPage();
    copy.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await copy.addInitScript((w) => sessionStorage.setItem('rf2_win', w), win);
    await copy.goto('./');
    return copy;
  };

  // the original answers in time: the copy shows it on Home
  const copy = await duplicate();
  await expect(banner(copy).locator('.lbw')).toHaveText('Live in another window');
  await expect(copy.locator('#run')).not.toHaveClass(/\bon\b/);
  await expect(live(a)).toBeHidden();
  await copy.close();

  // the original answers a second late: the copy opens it without sound, then learns it's a copy and who plays
  await a.evaluate(async () => {
    const { BC } = await import('./ui/runner.js');
    const h = BC.onmessage;
    BC.onmessage = (e) => setTimeout(() => h(e), 1000);
  });
  const late = await duplicate();
  await expect(late.locator('#run')).toHaveClass(/\bon\b/);
  await expect(live(late)).toContainText('Sound in another window · Play here');
  expect(await late.evaluate(() => sessionStorage.getItem('rf2_win'))).not.toBe(win);
  await expect(live(a)).toBeHidden();
  await ctx.close();
});

// signed in: the account only knows the device; which of its windows plays stays on the device
test('signed in, two windows of one browser and another device: one window plays, the account sees the device', async ({
  browser,
  baseURL,
}) => {
  const pc = await device(browser, baseURL, 'Desktop Chrome');
  const tab2 = await pc.context().newPage();
  tab2.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  pages.push(tab2);
  await tab2.goto('./');
  const phone = await device(browser, baseURL, 'Pixel 7');

  await pc.locator('#list button.go').first().click();
  await expect(banner(tab2).locator('.lbw')).toHaveText('Live in another window');
  await expect(banner(phone).locator('.lbw')).toHaveText('Live on Windows PC');

  await banner(tab2).getByRole('button', { name: 'Open' }).click();
  await expect(live(tab2)).toBeHidden();
  await expect(live(pc)).toContainText('Sound in another window');
  await expect.poll(() => shared && shared.dn).toBe('Windows PC');
  expect(shared.w).toBeUndefined(); // the window never reaches the account

  // the phone takes over: both windows of the PC follow it
  await banner(phone).getByRole('button', { name: 'Open' }).click();
  await live(phone).click();
  await expect.poll(() => shared.dn).toBe('Android phone');
  await expect(live(tab2)).toContainText('Sound on Android phone');
  await expect(live(pc)).toContainText('Sound on Android phone');
});

/* on a phone a window in the background goes on playing but answers late, or not before the next one has decided:
   a window that opens then follows the workout silently, and takes the sound only with a tap (#79) */
test('a window opening while the one that plays doesn’t answer follows it without sound', async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL, serviceWorkers: 'block' });
  await ctx.addInitScript((rs) => {
    if (localStorage.getItem('rf2_routines') !== null) return;
    localStorage.setItem('rf2_routines', JSON.stringify(rs.map((r) => ({ ...r, days: [0, 1, 2, 3, 4, 5, 6] }))));
    localStorage.setItem('rf2_meta', JSON.stringify({ deleted: {}, orderTs: 0, parts: { off: true, ts: 1 } }));
  }, TWO);
  const a = await tab(ctx);
  await a.locator('#list button.go').first().click();
  await expect(a.locator('#run')).toHaveClass(/\bon\b/);
  await a.evaluate(async () => (await import('./ui/runner.js')).BC.close()); // it still plays, but hears and says nothing

  const b = await tab(ctx);
  await expect(b.locator('#run')).toHaveClass(/\bon\b/);
  await expect(live(b)).toContainText('No sound · Play here');
  await expect(live(a)).toBeHidden(); // a still has the sound

  // a tap takes it
  await live(b).click();
  await expect(live(b)).toBeHidden();
  await ctx.close();
});
