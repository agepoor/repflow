/* Browser test: what you can see and tap meets design/README.md on every screen at phone size. Every control has a tap
   area of at least 44×44px (its box, or a larger ::after around it), and axe-core finds no WCAG A/AA problems: text has
   enough contrast (it also sees opacity and real backgrounds, unlike test/tokens.test.js), every field and control has
   a name. Text follows the browser's
   text size without anything sticking out sideways at 320px wide, home's cards wrap their text instead of running it
   under their buttons, and reduce motion stops the flash and pop. */
import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';

// New routine is on the Routines page (#207): opened from Home's All routines, unless it is open already
async function newRoutine(page) {
  if (!(await page.locator('#routines').evaluate((e) => e.classList.contains('on'))))
    await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#routines').getByRole('button', { name: 'New routine' }).click();
}

const AXE = createRequire(import.meta.url).resolve('axe-core');
const TARGET = 44;

// axe-core is injected as a script, which the app's security policy would block: this test only, not the app
test.use({ bypassCSP: true });

// Every visible control smaller than TARGET in either direction. A checkbox counts as its label, since tapping the label
// ticks it. An ::after that sticks out around the control (the .hit rule in styles.css) is part of its tap area.
const small = (page, scope) =>
  page.evaluate(
    ({ scope, min }) => {
      const out = [];
      const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [data-on*="click:"]';
      for (let e of document.querySelectorAll(`${scope} :is(${sel})`)) {
        if (e.matches('input[type=checkbox], input[type=radio]') && e.closest('label')) e = e.closest('label');
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
        let [w, h] = [r.width, r.height];
        const a = getComputedStyle(e, '::after');
        if (a.content !== 'none' && a.position === 'absolute') {
          const px = (v) => Math.min(0, parseFloat(v) || 0);
          w -= px(a.left) + px(a.right);
          h -= px(a.top) + px(a.bottom);
        }
        // half a pixel of rounding from layouts that share a row (the days of the week)
        if (w < min - 0.5 || h < min - 0.5) {
          const name = (e.getAttribute('aria-label') || e.title || e.textContent || e.tagName).trim().slice(0, 30);
          out.push(`${name} (${Math.round(w)}×${Math.round(h)})`);
        }
      }
      return out;
    },
    { scope, min: TARGET },
  );

// axe-core's WCAG 2.2 A and AA rules: contrast, a name for every field and control, valid ARIA (#131)
const wcagProblems = async (page, scope) => {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (scope) => {
    const r = await window.axe.run(scope, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return r.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
  }, scope);
};

const check = async (page, scope) => {
  expect.soft(await small(page, scope), `controls under ${TARGET}px in ${scope}`).toEqual([]);
  expect.soft(await wcagProblems(page, scope), `WCAG A/AA problems in ${scope}`).toEqual([]);
};

// Opens every screen in turn and runs check on it: home, week, history, Settings (all its explainers open), the editor
// with one block of each kind (explainers open) and the run screen
async function everyScreen(page, check) {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
  await check(page, '#lib');

  await page.getByRole('button', { name: 'This week' }).click();
  await check(page, '#week');
  await page.locator('#week').getByTitle('Back').click();

  await page.getByRole('button', { name: 'History' }).click();
  await check(page, '#hist');
  await page.locator('#hist').getByTitle('Back').click();

  await page.getByRole('button', { name: 'Settings' }).click();
  for (const d of await page.locator('#set details').all()) await d.locator('summary').click();
  await check(page, '#set');
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();

  // the Routines page (#207), its archived routines open
  await page.getByRole('button', { name: 'All routines' }).click();
  await check(page, '#routines');

  await newRoutine(page);
  await page.locator('#e2Name').fill('Tap test');
  for (const kind of ['Reps', 'Timed', 'Sequence', 'Boxing', 'Rest']) await addStep(page, kind);
  // the editor (#152): the outline under its timeline, a step's sheet, adding a step
  await page.locator('#e2Tl .tls').first().hover();
  await check(page, '#edit');
  // a sheet of each kind of step, with its folded parts and a move's time choices open
  for (const row of await page.locator('#e2List .olcard .olrow').all()) {
    await row.click();
    const sh = page.locator('#edSheet');
    for (const d of await sh.locator('details').all()) await d.locator('summary').click();
    const chip = sh.locator('.lrow .seqt').first();
    if (await chip.count()) await chip.click();
    await check(page, '#edSheet');
    // its list typed as plain text, then back to the chips
    const type = sh.getByRole('radio', { name: 'Type' });
    if (await type.count()) {
      await type.click();
      await check(page, '#edSheet');
      await sh.getByRole('radio', { name: 'List' }).click();
    }
    await sh.locator('.shhead .shclose').click();
  }
  // Get ready and the rounds, from the timeline's heading
  for (const q of await page.locator('.tlhl .tlq').all()) {
    await q.click();
    await check(page, '#edSheet');
    await page.locator('#edSheet .shhead .shclose').click();
  }
  // Routine settings
  await page.getByRole('button', { name: 'Edit routine settings' }).click();
  await check(page, '#edit');
  // with the routine's own sound and voice (issue 253), then back to Settings' so the run below sounds as before
  await page.locator('#eSnd').selectOption('own');
  await check(page, '#edit');
  await page.locator('#eSnd').selectOption('');
  await page.locator('#e2Set').getByRole('button', { name: 'Done', exact: true }).click();

  await startFromHome(page, 'Tap test');
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await check(page, '#run');
}

test('every screen: tap areas of at least 44px and no WCAG A/AA problems', ({ page }) => everyScreen(page, check));

// Everything on a screen that sticks out past its right or left edge, a screen (a step's sheet) that scrolls sideways
// inside itself, and a button whose label is cut off (#212)
const sideways = (page, scope) =>
  page.evaluate((scope) => {
    const W = document.documentElement.clientWidth,
      out = [];
    const what = (e) =>
      `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.textContent.trim().slice(0, 20)}"`;
    for (const e of document.querySelectorAll(`${scope}, ${scope} *`)) {
      // the editor's timeline and its row of add chips scroll sideways on purpose on a phone (#151): what's in them may
      // lie past the edge, as long as the scrolling box itself fits
      const sc = e.closest('.tlscroll, .tlhead .e2add');
      if (sc && sc !== e) continue;
      const r = e.getBoundingClientRect();
      if (r.width && (r.right > W + 0.5 || r.left < -0.5)) out.push(what(e));
      // the label's own text, not scrollWidth, which also counts the larger tap area some buttons have (::after); a
      // name that ends in … on purpose (text-overflow) isn't cut off
      const ends = (x) => getComputedStyle(x).textOverflow === 'ellipsis';
      if (e.matches('button') && r.width && !ends(e) && ![...e.querySelectorAll('*')].some(ends)) {
        const t = document.createRange();
        t.selectNodeContents(e);
        const tr = t.getBoundingClientRect();
        if (tr.width && (tr.left < r.left - 0.5 || tr.right > r.right + 0.5)) out.push(`${what(e)} is cut off`);
      }
    }
    const s = document.querySelector(scope);
    if (s.scrollWidth > s.clientWidth + 1) out.push(`${scope} scrolls sideways (${s.scrollWidth}px)`);
    if (document.documentElement.scrollWidth > W)
      out.push(`page scrolls sideways (${document.documentElement.scrollWidth}px)`);
    return out;
  }, scope);

test.describe('text at 200% on a 320px screen', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('every screen: the text is larger and nothing sticks out sideways', async ({ page, context }) => {
    // the browser's text size setting, as a phone's text size reaches the page: 32px is 200% of the default 16px
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await everyScreen(page, async (page, scope) => {
      expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('32px');
      expect.soft(await sideways(page, scope), `sticks out sideways in ${scope}`).toEqual([]);
    });
  });
});

// The run screen's parts that overlap (#134): a row squeezed smaller than its text (which then spills over the circle or
// is cut off), rows running into each other, the number, cue and sub line sticking out of the circle, and the play
// controls pushed off the bottom
const overlaps = (page) =>
  page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const name = (e) => e.id || e.className;
    // rows in the layout: not hidden, and not taken out of it (the screen reader line, .sr)
    const rows = [...document.querySelectorAll('#run > *')].filter(
      (e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).position !== 'absolute',
    );
    const out = [];
    // one column: each row must end above the next. Two columns (on its side, a grid): no two boxes may cross
    const grid = getComputedStyle(document.getElementById('run')).display === 'grid';
    const cross = (a, b) =>
      grid
        ? a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5
        : a.bottom > b.top + 0.5;
    // squeezed rows drop to (nearly) nothing; some slack, as the heavy italic font reaches a little past its line box
    for (const e of rows) if (e.clientHeight < e.scrollHeight * 0.8) out.push(`${name(e)} is squeezed`);
    for (const [i, a] of rows.entries())
      for (const b of rows.slice(i + 1))
        if (box(a).height && box(b).height && cross(box(a), box(b))) out.push(`${name(a)} runs into ${name(b)}`);
    if (box(document.querySelector('#run .ctrl')).bottom > innerHeight) out.push('the controls are off the screen');
    const ring = box(document.getElementById('stage'));
    for (const e of document.querySelectorAll('#stage .center > *')) {
      const r = box(e);
      if (r.height && (r.top < ring.top || r.bottom > ring.bottom || r.left < ring.left || r.right > ring.right))
        out.push(`#${e.id} sticks out of the circle`);
    }
    return out;
  });

// the run screen's timer (Settings → Timer): the bar is the default, the circle is set on this device before the app loads
const useTimer = (page, timer) =>
  timer === 'circle' &&
  page.addInitScript(() => {
    if (localStorage.getItem('rf2_set') === null) localStorage.setItem('rf2_set', JSON.stringify({ timer: 'circle' }));
  });

// While a step runs, nothing on the run screen moves or changes size (#231 follow-up): a new combo, a longer or shorter
// one, a cue or a count's flash don't nudge the number, the combo's edge or the bar. Each part's place is recorded every
// frame (transforms included, so an effect that moves things counts too) through combos of very different lengths
// and through counts
async function steady(page, ms) {
  return page.evaluate(async (ms) => {
    const parts = ['big', 'call', 'cueLine', 'phase', 'prog', 'kindL'];
    const seen = Object.fromEntries(parts.map((id) => [id, new Set()]));
    const calls = new Set(),
      cut = new Set();
    const end = performance.now() + ms;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      calls.add(document.getElementById('call').textContent);
      // the combo and the cue line keep a fixed room: a longer text gets smaller to fit, it's never cut off
      for (const e of [document.getElementById('call'), document.getElementById('cueLine')])
        if (e.textContent && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1))
          cut.add(`#${e.id}: ${e.textContent}`);
      for (const id of parts) {
        const e = document.getElementById(id);
        if (!e || !e.getBoundingClientRect().height) continue;
        const r = e.getBoundingClientRect(),
          q = (v) => Math.round(v * 2) / 2;
        // each part's room: its top, height and its start edge (or its middle, where it's centred); the width and the
        // size of the text in it may follow the text (a long combo gets smaller), the number's size may not
        const cs = getComputedStyle(e),
          x = cs.textAlign === 'center' ? `middle ${q((r.left + r.right) / 2)}` : `left ${q(r.left)}`;
        // the number's box keeps its width too: a box that shrinks with its digits left bits of the wider number on screen
        seen[id].add(
          `${x} top ${q(r.top)} height ${q(r.height)}${id === 'big' ? ` width ${q(r.width)} font ${cs.fontSize}` : ''}`,
        );
      }
    }
    return {
      calls: calls.size,
      cut: [...cut],
      moved: Object.entries(seen)
        .filter(([, v]) => v.size > 1)
        .map(([id, v]) => `#${id}: ${[...v].slice(0, 4).join(' | ')}${v.size > 4 ? ` … (${v.size} places)` : ''}`),
    };
  }, ms);
}
for (const [timer, w, h] of [
  ['bar', 412, 860],
  ['bar', 915, 412],
  ['circle', 412, 860],
  ['circle', 915, 412],
])
  test.describe(`run screen, ${timer}, ${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    test('nothing moves or changes size while a step runs: new combos, counts', async ({ page }) => {
      await useTimer(page, timer);
      await page.goto('./');
      await newRoutine(page);
      await page.locator('#e2Name').fill('Steady');
      const sh = page.locator('#edSheet');
      // combos of very different lengths, called quickly: a short count length and no extra time
      await page
        .getByRole('group', { name: 'Add a step' })
        .getByRole('button', { name: 'Boxing', exact: true })
        .click();
      await sh.getByRole('radio', { name: 'Type' }).click();
      await sh.getByRole('textbox', { name: /^Combos/ }).fill('1\n1-2-3-2-1-2 slip slip roll hook\n2\n1-1-2 slip roll');
      await sh.getByLabel('Order').selectOption('sequence'); // every length comes up while recording
      await sh.locator('details.more > summary').click();
      await sh.getByRole('spinbutton', { name: /Seconds per count/ }).fill('0.3');
      await sh.getByLabel('Extra time, at least', { exact: true }).fill('0');
      await sh.getByLabel('Extra time, at most', { exact: true }).fill('0');
      await sh.getByLabel('Calls').selectOption('tones');
      await sh.locator('.shhead .shclose').click();
      // counts with a word for each, quickly
      await page.getByRole('group', { name: 'Add a step' }).getByRole('button', { name: 'Reps', exact: true }).click();
      await sh.getByRole('radio', { name: 'Type' }).click();
      await sh.getByRole('textbox', { name: /^Count words/ }).fill('Lift, swing out wide and down slowly');
      await sh.getByLabel('Counts per rep', { exact: true }).fill('2');
      await sh.locator('details.more > summary').click();
      await sh.getByRole('spinbutton', { name: /Seconds per count/ }).fill('0.4');
      await sh.locator('.shhead .shclose').click();
      // a sequence's moves count down their seconds: from 10 to 9 the number gets a digit narrower
      await page
        .getByRole('group', { name: 'Add a step' })
        .getByRole('button', { name: 'Sequence', exact: true })
        .click();
      await sh.getByRole('textbox', { name: /^Each move/ }).fill('0:12');
      await sh.getByRole('textbox', { name: /^Each move/ }).blur();
      await sh.getByRole('radio', { name: 'Type' }).click();
      await sh.getByRole('textbox', { name: /^Moves/ }).fill('Arm circles\nLeg swings');
      await sh.locator('.shhead .shclose').click();
      await startFromHome(page, 'Steady');
      await page.getByRole('button', { name: 'Next', exact: true }).click(); // past Get ready
      // the first combo comes once the voice has said the step's name: 1.5 s in, at most 4 s later (ui/runner.js boxCall)
      await expect(page.locator('#call')).not.toBeEmpty({ timeout: 8000 });
      const box = await steady(page, 6000);
      expect(box.calls, 'combos called while recording').toBeGreaterThan(3);
      expect.soft(box.moved, 'moved during combos').toEqual([]);
      expect.soft(box.cut, 'cut off').toEqual([]);
      await page.getByRole('button', { name: 'Next', exact: true }).click(); // to the reps
      await page.waitForTimeout(300);
      const counts = await steady(page, 3000);
      expect.soft(counts.moved, 'moved during counts').toEqual([]);
      await page.getByRole('button', { name: 'Next', exact: true }).click(); // to the sequence's first move: 12, 11, …
      await expect(page.locator('#big')).toHaveText('11', { timeout: 3000 });
      const down = await steady(page, 2500);
      expect(await page.locator('#big').textContent(), 'past 10 while recording').toMatch(/^[89]$/);
      expect.soft(down.moved, 'moved counting down past 10').toEqual([]);
      expect.soft(counts.cut, 'cut off').toEqual([]);
      await page.getByRole('button', { name: 'Stop' }).click();
    });
  });

test.describe('run screen on a short screen (a browser tab) with text at 200%', () => {
  test.use({ viewport: { width: 412, height: 640 } });

  for (const timer of ['bar', 'circle'])
    test(`${timer}: nothing overlaps, also with the pill for a workout running elsewhere`, async ({
      page,
      context,
    }) => {
      await useTimer(page, timer);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
      await page.goto('./');
      await newRoutine(page);
      await page.locator('#e2Name').fill('Morning boxing and mobility');
      await addStep(page, 'Boxing');
      await startFromHome(page, 'Morning boxing and mobility');
      // past Get ready, to a combo: the call, the step name, the time and the cue all show
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      // the first combo comes once the voice has said the step's name: 1.5 s in, at most 4 s later (ui/runner.js boxCall)
      await expect(page.locator('#call')).not.toBeEmpty({ timeout: 8000 });
      expect.soft(await overlaps(page), 'overlapping on the run screen').toEqual([]);
      // the pill a following device shows; set here, as this test has no second device
      await page.evaluate(() => {
        Object.assign(document.getElementById('live'), { hidden: false, textContent: 'Running on Windows · Chrome' });
      });
      expect.soft(await overlaps(page), 'overlapping on the run screen with the pill').toEqual([]);
      await page.getByRole('button', { name: 'Stop' }).click();
    });
});

// on its side (issue 193): the timer left, the step and the controls right, nothing overlapping and nothing to scroll.
// A phone keeps the one Next line; a tablet or computer lists the next steps (Coming up) in its place. With the bar, the
// Next line sits beside the bar (#pNext), and Coming up under it
test.describe('run screen on its side', () => {
  for (const timer of ['bar', 'circle'])
    for (const [w, h, coming] of [
      [915, 412, false],
      [1194, 834, true],
      [1280, 800, true],
    ])
      test(`${timer}, ${w}×${h}: two columns, nothing overlaps or scrolls${coming ? ', Coming up in place of Next' : ''}`, async ({
        page,
      }) => {
        await useTimer(page, timer);
        await page.setViewportSize({ width: w, height: h });
        await page.goto('./');
        await newRoutine(page);
        await page.locator('#e2Name').fill('Side run');
        for (const kind of ['Timed', 'Reps', 'Rest', 'Timed', 'Timed']) await addStep(page, kind);
        await startFromHome(page, 'Side run');
        await expect(page.locator('#run')).toHaveCSS('display', 'grid');
        const [stage, ctrl] = [
          await page.locator('#stage').boundingBox(),
          await page.locator('#run .ctrl').boundingBox(),
        ];
        expect(ctrl.x).toBeGreaterThanOrEqual(stage.x + stage.width);
        expect.soft(await overlaps(page), 'overlapping on the run screen').toEqual([]);
        expect(await page.locator('#run').evaluate((r) => r.scrollHeight <= r.clientHeight)).toBe(true);
        const nextLine = timer === 'bar' ? '#pNext' : '#next';
        await expect(page.locator('#run')).toHaveAttribute('data-timer', timer);
        await expect(page.locator('#ring')).toBeVisible({ visible: timer === 'circle' });
        if (coming) {
          await expect(page.locator(nextLine)).toBeHidden();
          await expect(page.locator('#comingL li')).toHaveCount(4);
          await expect(page.locator('#comingL li').first()).toContainText('Work');
          await check(page, '#run');
        } else {
          await expect(page.locator('#coming')).toBeHidden();
          await expect(page.locator(nextLine)).toBeVisible();
        }
        if (timer === 'bar') await expect(page.locator('#pLeft')).toHaveText(/^\d+:\d\d left$/);
        await page.getByRole('button', { name: 'Stop' }).click();
      });
});

// A toast on the run screen (a device without voices says so as the workout starts) floats above Stop, Pause and Next
// instead of over them (#229), upright on a phone and with the controls beside the step on a computer
test.describe('a toast on the run screen', () => {
  for (const [w, h] of [
    [390, 844],
    [1280, 800],
  ])
    test(`${w}×${h}: the controls can still be tapped`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('./');
      await newRoutine(page);
      await page.locator('#e2Name').fill('Toast run');
      await addStep(page, 'Timed');
      await startFromHome(page, 'Toast run');
      await page.evaluate(async () =>
        (await import('./ui/html.js')).toast(
          'Voice coach is not working on this device. Details: Settings → Test sound & voice.',
        ),
      );
      const toast = await page.locator('#toast').boundingBox();
      for (const b of await page.locator('#run .ctrl button').all()) {
        const r = await b.boundingBox();
        if (!r) continue; // not shown in this layout
        const apart =
          r.x >= toast.x + toast.width ||
          toast.x >= r.x + r.width ||
          r.y >= toast.y + toast.height ||
          toast.y >= r.y + r.height;
        expect.soft(apart, `the toast covers ${await b.getAttribute('aria-label')}`).toBe(true);
      }
      await page.locator('#pp').click(); // a real click: fails if something covers it
      await expect(page.locator('#pp')).toHaveAttribute('aria-label', 'Resume');
      await page.getByRole('button', { name: 'Stop' }).click();
    });
});

// Home's routine cards whose name or details reach under the buttons beside them (#144). The text itself is measured,
// not its box: text that doesn't wrap spills out of a box that stays in place. A part that cuts its text off with …
// on purpose (a row's name since #200) is measured by its box, which is where the … ends. Compact rows are left out.
const underButtons = (page) =>
  page.evaluate(() => {
    const out = [];
    const right = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = document.createRange();
        text.selectNodeContents(node);
        return node.textContent.trim() ? text.getBoundingClientRect().right : -Infinity;
      }
      if (getComputedStyle(node).textOverflow === 'ellipsis') return node.getBoundingClientRect().right;
      return Math.max(-Infinity, ...[...node.childNodes].map(right));
    };
    for (const card of document.querySelectorAll('#lib .rcard, #routines .rcard')) {
      const info = card.querySelector('.info'),
        next = card.querySelector('.info ~ button');
      if (!info || !next || !next.getBoundingClientRect().width) continue;
      const over = right(info) - next.getBoundingClientRect().left;
      if (over > 0.5) out.push(`${info.querySelector('b').textContent} (${Math.round(over)}px)`);
    }
    return out;
  });

test.describe('home on a 384px phone screen', () => {
  test.use({ viewport: { width: 384, height: 832 } });

  test("a routine's name and details wrap instead of running under its buttons", async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
    // planned for every day, so it shows as a row in Today (the first one planned is Up next): a long name, and details
    // with count 1.5 s and log only (the report in #144); another one archived
    await page.evaluate(() => {
      const R = JSON.parse(localStorage.getItem('rf2_routines'));
      const name = 'Morning mobility, shadow boxing and stretching',
        every = [0, 1, 2, 3, 4, 5, 6];
      Object.assign(R[0], { days: every });
      Object.assign(R[2], { name, sec: 1.5, streak: false, days: every });
      Object.assign(R[1], { name: 'An archived routine with a long name', archived: true });
      localStorage.setItem('rf2_routines', JSON.stringify(R));
    });
    await page.reload();
    await expect(page.locator('#list .nxhero')).toHaveCount(1);
    await expect(page.locator('#list .rcard.today')).toHaveCount(1);
    expect(await underButtons(page)).toEqual([]);
    // the Routines page, its archived routines open
    await page.getByRole('button', { name: 'All routines' }).click();
    await page.getByRole('button', { name: /^Archived/ }).click();
    await expect(page.locator('#arch .rcard')).toBeVisible();
    expect(await underButtons(page)).toEqual([]);
  });
});

// A 90-character routine name (#220): new names stop at 40, but a longer one can arrive from an import or another
// device. Up next shows it on two lines at most with Start on screen; This week (the day and the legend) and History on
// one line; nothing sticks out, runs under a button or overlaps on Home, the Routines page and the run screen
test.describe('a 90-character routine name on a 384px phone screen', () => {
  test.use({ viewport: { width: 384, height: 832 } });
  const LONG = 'Morning mobility with shoulder circles, hip openers, deep squats and a long cool-down walk';
  // how many lines an element's text takes, by its height against its line height
  const lines = (loc) =>
    loc.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));

  for (const [label, px] of [
    ['normal text', 16],
    ['text at 200%', 32],
  ])
    test(`${label}: two lines in Up next, one in This week and History, nothing overlaps`, async ({
      page,
      context,
    }) => {
      if (px !== 16) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: 26 } });
      }
      await page.addInitScript((name) => {
        if (localStorage.getItem('rf2_routines') !== null) return;
        const r = (id, name, color) => ({
          id,
          name,
          color,
          days: [0, 1, 2, 3, 4, 5, 6],
          rounds: 1,
          blocks: [{ id: id + '-b', type: 'timed', name: 'Work', work: 30 }],
        });
        localStorage.setItem('rf2_routines', JSON.stringify([r('ln-a', name, 'blue'), r('ln-b', 'Wind down', 'pink')]));
        const h = { id: 'ln-h', rid: 'ln-a', name, color: 'blue', ts: Date.now() - 864e5, dur: 390, rounds: 1 };
        localStorage.setItem('rf2_hist', JSON.stringify([{ ...h, reps: 0, calls: 0 }]));
      }, LONG);
      await page.goto('./');
      expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe(px + 'px');

      // Home: Up next keeps to two lines and Start stays on screen
      const name = page.locator('#list .nxhero .nxname');
      await expect(name).toHaveText(LONG);
      expect(await lines(name.locator('span'))).toBeLessThanOrEqual(2);
      const start = page.locator('#list .nxhero').getByRole('button', { name: 'Start ' + LONG });
      expect(await start.evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
      expect.soft(await underButtons(page), 'under the buttons on Home').toEqual([]);
      expect.soft(await sideways(page, '#lib'), 'sticks out sideways on Home').toEqual([]);

      await page.getByRole('button', { name: 'All routines' }).click();
      expect.soft(await underButtons(page), 'under the buttons on the Routines page').toEqual([]);
      expect.soft(await sideways(page, '#routines'), 'sticks out sideways on the Routines page').toEqual([]);
      await page.locator('#routines').getByRole('button', { name: 'Back' }).click();

      // This week: today's day is open; the name on one line there and in the legend
      await page.getByRole('button', { name: 'This week' }).click();
      const today = page.locator('#week details.wday.today');
      await expect(today).toHaveAttribute('open', '');
      expect(await lines(today.locator('.wname', { hasText: LONG }))).toBe(1);
      expect(await lines(page.locator('#week .wlnames span', { hasText: LONG }))).toBe(1);
      expect.soft(await sideways(page, '#week'), 'sticks out sideways in This week').toEqual([]);
      await page.locator('#week').getByTitle('Back').click();

      await page.getByRole('button', { name: 'History' }).click();
      expect(await lines(page.locator('#hist .hitem summary b', { hasText: LONG }))).toBe(1);
      expect.soft(await sideways(page, '#hist'), 'sticks out sideways in History').toEqual([]);
      await page.locator('#hist').getByTitle('Back').click();

      // the run screen: its top bar holds the name without anything overlapping
      await start.click();
      await expect(page.locator('#rName')).toHaveText(LONG);
      expect.soft(await overlaps(page), 'overlapping on the run screen').toEqual([]);
      expect.soft(await sideways(page, '#run'), 'sticks out sideways on the run screen').toEqual([]);
      await page.getByRole('button', { name: 'Stop' }).click();
    });
});

// Settings sections space their parts with one rule (#143, #192, design/README.md): 8px under a heading (the section's
// or a group's own), 20px before a group of its own (.sgrp), 12px between everything else. Every gap that
// doesn't fit, with the section it's in.
// Every vertical gap between two stacked boxes on a screen (issue 169, design/README.md): one of the five gaps of the
// spacing rule, a label 8px above its field, and nothing touching unless a line divides it. Lines of one text and
// inline content flow with their text and don't count; side-by-side boxes aren't stacked.
const spacingProblems = (page, scope) =>
  page.evaluate((scope) => {
    const OK = [4, 8, 12, 20, 24];
    const out = [];
    const TEXT = new Set(['B', 'SPAN', 'SMALL', 'STRONG', 'EM', 'I', 'BR', 'OUTPUT']);
    const shown = (e) => {
      const r = e.getBoundingClientRect(),
        cs = getComputedStyle(e);
      return (
        r.height > 0 &&
        cs.position !== 'absolute' &&
        cs.position !== 'fixed' &&
        cs.display !== 'contents' &&
        e.tagName !== 'DIALOG'
      );
    };
    const lab = (e) => {
      const id = e.id ? '#' + e.id : '';
      const cl =
        typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '';
      const t = e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20);
      return `${e.tagName.toLowerCase()}${id}${cl}${t ? ` "${t}"` : ''}`;
    };
    const edge = (e, side) => parseFloat(getComputedStyle(e)[`border${side}Width`]) > 0;
    // what you see of a box: a slider draws only its 16px thumb, in the middle of its 44px tap area
    const drawn = (e) => {
      const r = e.getBoundingClientRect();
      if (!e.matches('input[type=range]')) return r;
      const mid = (r.top + r.bottom) / 2;
      return { top: mid - 8, bottom: mid + 8 };
    };
    const field = (e) =>
      e.matches('input, select, textarea, .durw, .days, .swatches, .seg, [role=radiogroup], [role=group]');
    const stacked = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'flex' || cs.display === 'inline-flex') return cs.flexDirection.startsWith('column');
      if (cs.display === 'grid') return true; // rows of a grid: each row's top against the one above
      return cs.display === 'block' || cs.display === 'list-item' || cs.display === 'flow-root';
    };
    const walk = (el) => {
      if (el.matches('svg, svg *, select, details:not([open]) > :not(summary)')) return;
      // a wrapper with display: contents lays out its children as the parent's (the editor on a wide screen)
      const flat = (e) => [...e.children].flatMap((k) => (getComputedStyle(k).display === 'contents' ? flat(k) : [k]));
      const kids = flat(el).filter(shown);
      // in a block of text, inline elements (code, links, a bold word) flow with the text: not boxes to space
      const boxes = kids.filter((k) => getComputedStyle(k).display !== 'inline');
      if (stacked(el)) {
        const kids =
          getComputedStyle(el).display.includes('flex') || getComputedStyle(el).display.includes('grid')
            ? flat(el).filter(shown)
            : boxes;
        // a grid: compare row by row (the cells that start lowest in a row against the next row's top)
        const rows = [];
        kids.forEach((k) => {
          const r = drawn(k);
          const row = rows.find((x) => Math.abs(x.top - r.top) < 1);
          if (row) {
            row.bottom = Math.max(row.bottom, r.bottom);
            row.els.push(k);
          } else rows.push({ top: r.top, bottom: r.bottom, els: [k] });
        });
        rows.forEach((b, i) => {
          const a = rows[i - 1];
          if (!a) return;
          const A = a.els[a.els.length - 1],
            B = b.els[0];
          if (b.top < a.bottom - 1) return; // side by side, not stacked
          if (TEXT.has(A.tagName) && TEXT.has(B.tagName)) return; // lines of one text
          const gap = Math.round((b.top - a.bottom) * 2) / 2;
          const isLabel = A.tagName === 'LABEL' && !A.classList.contains('chk') && field(B);
          if (isLabel) {
            if (Math.abs(gap - 8) > 0.5) out.push(`${lab(A)} → ${lab(B)}: ${gap}px (a label sits 8px above its field)`);
            return;
          }
          if (gap === 0 && (edge(A, 'Bottom') || edge(B, 'Top'))) return; // rows divided by a line
          if (!OK.some((o) => Math.abs(gap - o) <= 0.5)) out.push(`${lab(A)} → ${lab(B)}: ${gap}px`);
        });
      }
      kids.forEach(walk);
    };
    walk(document.querySelector(scope));
    // a labelled slider's box ends where its thumb does, so the gap under it is the one you see
    for (const r of document.querySelector(scope).querySelectorAll('label + input[type=range]')) {
      if (!shown(r)) continue;
      const below = r.parentElement.getBoundingClientRect().bottom - drawn(r).bottom;
      if (Math.abs(below) > 0.5) out.push(`${lab(r)}: its box ends ${Math.round(below)}px under its thumb`);
    }
    return out;
  }, scope);

const settingsGaps = (page) =>
  page.evaluate(() => {
    const out = [];
    const shown = (e) => e.getBoundingClientRect().height > 0;
    const label = (e) => e.tagName.toLowerCase() + (e.className ? '.' + e.className.split(' ').join('.') : '');
    for (const box of document.querySelectorAll('#set .sset, #set .sset > .sgrp')) {
      const sec = box.closest('.sset').querySelector('.sech')?.textContent;
      const kids = [...box.children].filter(shown);
      for (const [i, b] of kids.entries()) {
        const a = kids[i - 1];
        if (!a) continue;
        const want = a.matches('.sech, .ssub') ? 8 : b.classList.contains('sgrp') ? 20 : 12;
        const gap = Math.round((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) * 2) / 2;
        if (gap !== want) out.push(`${sec}: ${label(a)} → ${label(b)} ${gap}px (want ${want})`);
      }
    }
    // a list of rows divided by lines (Volume, Vibrate, …): what's in a row stays 12px clear of each line
    for (const row of document.querySelectorAll('#set .srow')) {
      const kids = [...row.children].filter(shown);
      if (!shown(row) || !kids.length) continue;
      const r = row.getBoundingClientRect(),
        name = row.querySelector('.srt')?.firstChild?.textContent,
        top = Math.min(...kids.map((k) => k.getBoundingClientRect().top)),
        bottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)),
        line = parseFloat(getComputedStyle(row).borderBottomWidth);
      if (row.previousElementSibling?.matches('.srow') && top - r.top < 12)
        out.push(`${name}: ${Math.round(top - r.top)}px under the line above it (want 12)`);
      if (line && r.bottom - line - bottom < 12)
        out.push(`${name}: ${Math.round(r.bottom - line - bottom)}px above the line under it (want 12)`);
    }
    return out;
  });

// Buttons (issue 255, design/README.md): every text button is one of the kinds, all sized by one rule from the
// --button-* tokens. Each is measured against a probe button of its kind made on the spot (so the test follows the
// tokens): font size, weight and face, padding, radius and height, and its fill (Quiet: the --fill where it sits;
// Main: the accent; Strong: the text colour; Ghost: none). Buttons side by side are --button-row-gap apart, unless the
// row spreads them to its ends; a row of icon-only buttons may be tighter. No button has a style of its own beyond a
// custom property (a colour swatch's --c). Controls that aren't text buttons are left out (NOT).
const buttonProblems = (page, scope) =>
  page.evaluate((scope) => {
    const NOT = [
      '.tap, .info, .olrow, .wrow, .addrow, .lrm, .pvp, .seqt, .allr', // list rows, a list's own actions, a link
      '.seg button, .days button, .swatches button', // choices
      '.ds, .nstep > button, .shmv, .wstep', // − / +, ‹ ›
      '#run .ctrl button, .volmute, .volbtn, .navl button, .tlq', // run screen, side bar, the timeline heading's details
      '.go:not(.primary), .tg, .skip, .shclose', // a row's icons, a sheet's ×
    ].join(', ');
    const root = document.querySelector(scope);
    const shown = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    };
    const name = (b) => (b.textContent || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    // a probe of each kind, on its own in the page: no screen's rule reaches it (the fill is the --fill where the
    // button sits, below)
    const probe = (cls) => {
      const p = document.createElement('button');
      p.className = cls;
      p.textContent = 'x';
      document.body.append(p);
      const cs = getComputedStyle(p);
      const v = {
        size: cs.fontSize,
        weight: cs.fontWeight,
        face: cs.fontFamily,
        pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].join(' '),
        radius: cs.borderRadius,
        min: cs.minHeight,
      };
      p.remove();
      return v;
    };
    const colour = (c) => {
      const d = document.createElement('div');
      d.style.backgroundColor = c;
      document.body.append(d);
      const v = getComputedStyle(d).backgroundColor;
      d.remove();
      return v;
    };
    const kindOf = (b) =>
      b.matches('.primary') ? 'primary' : b.matches('.strong') ? 'strong' : b.matches('.ghost') ? 'ghost' : 'quiet';
    const out = [];
    const all = [...root.querySelectorAll('button, a.btn')].filter(shown);
    for (const b of all) {
      const st = b.getAttribute('style');
      if (st && st.split(';').some((d) => d.trim() && !d.trim().startsWith('--')))
        out.push(`${name(b)}: a style of its own (${st})`);
      if (b.matches(NOT) || !b.textContent.trim()) continue;
      const kind = kindOf(b);
      const want = probe(`${kind === 'quiet' ? '' : kind}${b.matches('.lg') ? ' lg' : ''}`);
      const cs = getComputedStyle(b);
      const got = {
        size: cs.fontSize,
        weight: cs.fontWeight,
        face: cs.fontFamily,
        pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].join(' '),
        radius: cs.borderRadius,
        min: cs.minHeight,
      };
      for (const k of Object.keys(want))
        if (got[k] !== want[k]) out.push(`${name(b)} (${kind}): ${k} ${got[k]}, its kind has ${want[k]}`);
      if (b.getBoundingClientRect().height < parseFloat(want.min) - 0.5)
        out.push(`${name(b)}: ${Math.round(b.getBoundingClientRect().height)}px tall, its kind ${want.min}`);
      const fill = {
        quiet: colour(cs.getPropertyValue('--fill')),
        primary: colour('var(--accent)'),
        strong: colour('var(--text)'),
        ghost: 'rgba(0, 0, 0, 0)',
      }[kind];
      if (!b.matches(':hover') && cs.backgroundColor !== fill)
        out.push(`${name(b)} (${kind}): fill ${cs.backgroundColor}, its kind ${fill}`);
    }
    // rows: buttons side by side in one parent, on one line
    const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--button-row-gap'));
    const rows = new Map();
    for (const b of all) {
      if (b.matches(NOT)) continue;
      if (!rows.has(b.parentElement)) rows.set(b.parentElement, []);
      rows.get(b.parentElement).push(b);
    }
    for (const [p, bs] of rows) {
      if (bs.length < 2 || bs.every((b) => !b.textContent.trim())) continue; // icon-only: their padding is the gap
      const spread = /space-(between|around|evenly)/.test(getComputedStyle(p).justifyContent);
      for (let i = 1; i < bs.length; i++) {
        const a = bs[i - 1].getBoundingClientRect(),
          c = bs[i].getBoundingClientRect();
        if (Math.abs(a.top - c.top) > 2) continue; // wrapped onto the next line
        const g = Math.round((c.left - a.right) * 2) / 2;
        if (Math.abs(g - gap) > 0.5 && !(spread && g > gap))
          out.push(`${name(bs[i - 1])} → ${name(bs[i])}: ${g}px apart (want ${gap})`);
      }
    }
    return out;
  }, scope);

// Only a filled button lights up under the pointer: a ghost button (Back, ×, Not now) and something you tap that reads
// as text or a picture (a routine's name, the week, the heatmap) keep their background on hover. Each one is hovered
// in turn; the names of those whose background changes.
async function hoverFills(page, scope) {
  const out = [];
  for (const b of await page.locator(`${scope} :is(button.ghost, button.tap)`).all()) {
    if (!(await b.isVisible())) continue;
    await page.mouse.move(0, 0);
    const before = await b.evaluate((e) => getComputedStyle(e).backgroundColor);
    await b.hover();
    await page.waitForTimeout(150); // past any transition
    const [after, name] = await b.evaluate((e) => [
      getComputedStyle(e).backgroundColor,
      (e.getAttribute('aria-label') || e.textContent).trim().replace(/\s+/g, ' ').slice(0, 30),
    ]);
    if (after !== before) out.push(`${name}: ${before} → ${after}`);
  }
  return out;
}

test('every screen: each text button is one of the kinds, buttons in a row one gap apart', ({ page }) =>
  everyScreen(page, async (page, scope) => {
    expect.soft(await buttonProblems(page, scope), `buttons in ${scope}`).toEqual([]);
  }));

test.describe('buttons on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('the side bar, the editor with a step and Routine settings in its panel, and the Done screen', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
    expect.soft(await buttonProblems(page, 'body'), 'Home and the side bar').toEqual([]);
    expect.soft(await hoverFills(page, 'body'), 'Home: ghost buttons and tap areas with a hover fill').toEqual([]);
    await page.getByRole('button', { name: 'All routines' }).click();
    expect.soft(await hoverFills(page, '#routines'), 'Routines: hover fills').toEqual([]);
    await page.locator('#rlist button.info').first().click();
    await page.locator('#e2Tl .tls.work').first().click();
    await expect(page.locator('#edSheet')).toBeVisible();
    expect.soft(await buttonProblems(page, '#edit'), 'the editor with a step open').toEqual([]);
    await page.locator('#edSheet .shclose').click();
    await page.getByRole('button', { name: 'Edit routine settings' }).click();
    expect.soft(await buttonProblems(page, '#edit'), 'Routine settings in the panel').toEqual([]);
    await page.getByRole('button', { name: 'Close routine settings' }).click();
    // a test run to its end: the Done screen's Close and Again
    await page.locator('#edit .tst').click();
    await expect(page.locator('#run')).toHaveClass(/\bon\b/);
    const next = page.locator('#run .ctrl').getByRole('button', { name: 'Next' });
    for (let i = 0; i < 60 && !(await page.locator('#doneView button').count()); i++) {
      if (await page.locator('#live').isVisible()) await page.locator('#live').click();
      else await next.click();
    }
    await expect(page.locator('#doneView').getByRole('button', { name: 'Close' })).toBeVisible();
    expect.soft(await buttonProblems(page, '#run'), 'the Done screen').toEqual([]);
  });
});

test('every screen: vertical gaps follow the spacing rule', ({ page }) =>
  everyScreen(page, async (page, scope) => {
    // the run screen sizes to the screen's height
    if (scope === '#run') return;
    expect.soft(await spacingProblems(page, scope), `gaps in ${scope}`).toEqual([]);
  }));

// The gaps you see in a row (issue 215): from the details to the first icon and from icon to icon, measured on the
// drawn shapes (their geometry plus half the stroke), not the icon boxes: --space-6 each, within a pixel and a half,
// on Home and on the Routines page; the details end in one column
const rowGaps = (page, scope) =>
  page.evaluate((scope) => {
    const ink = (svg) => {
      const s = svg.getBoundingClientRect().width / 24;
      let l = Infinity,
        r = -Infinity;
      for (const p of svg.querySelectorAll('path, rect, circle')) {
        const b = p.getBoundingClientRect();
        l = Math.min(l, b.left);
        r = Math.max(r, b.right);
      }
      return [l - s, r + s];
    };
    const textRight = (e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return r.getBoundingClientRect().right;
    };
    const out = [],
      ends = new Set();
    for (const c of document.querySelectorAll(`${scope} .rcard`)) {
      const d = textRight(c.querySelector('.muted')),
        g = [...c.querySelectorAll(':scope > :is(button:not(.info), span.tg) svg')].map(ink),
        name = c.querySelector('b').textContent;
      ends.add(Math.round(d));
      if (c.querySelector('.nogo')) continue; // one icon after an empty place: no gap to compare
      const gaps = [g[0][0] - d, ...g.slice(1).map((x, i) => x[0] - g[i][1])];
      gaps.forEach((v) => Math.abs(v - 24) > 1.5 && out.push(`${name}: ${v.toFixed(1)}px`));
    }
    if (ends.size > 1) out.push(`details end at ${[...ends].join(', ')}`);
    return out;
  }, scope);

test('a row shows its gaps evenly: details, × and play 24px apart', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const R = JSON.parse(localStorage.getItem('rf2_routines'));
    R.slice(0, 3).forEach((r) => (r.days = [0, 1, 2, 3, 4, 5, 6]));
    localStorage.setItem('rf2_routines', JSON.stringify(R));
  });
  await page.reload();
  await expect(page.locator('#list .rcard').first()).toBeVisible();
  expect.soft(await rowGaps(page, '#list'), 'Home').toEqual([]);
  await page.getByRole('button', { name: 'All routines' }).click();
  expect.soft(await rowGaps(page, '#rlist'), 'Routines page').toEqual([]);
});

// A workout minimized to Home (issue 215): a banner above the rest of today, 24px apart, its dot and icon on the
// banner's inner edges (--space-4 in from the content edges); tap areas, WCAG and the spacing rule pass with it there
test('a minimized workout is a banner on Home, on the grid', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const R = JSON.parse(localStorage.getItem('rf2_routines'));
    R.slice(0, 2).forEach((r) => (r.days = [0, 1, 2, 3, 4, 5, 6]));
    localStorage.setItem('rf2_routines', JSON.stringify(R));
  });
  await page.reload();
  await page.locator('#list .nxhero .go').click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await page.locator('#minBtn').click();
  await expect(page.locator('#liveBar #mcard')).toBeVisible();
  await expect(page.locator('#run')).not.toHaveClass(/\bon\b/);
  await check(page, '#lib');
  // the banner's own gaps (the gap to the list is measured below; Up next's grid shows its details between its name and
  // Start, which the gap check would read in markup order)
  expect.soft(await spacingProblems(page, '#liveBar'), 'gaps in the row').toEqual([]);
  const edges = await page.evaluate(() => {
    const R = (e) => e.getBoundingClientRect();
    const list = R(document.getElementById('list')),
      card = document.getElementById('mcard');
    return {
      pause: Math.round(R(card.querySelector('#mbPP svg')).right - list.right),
      dot: Math.round(R(card.querySelector('.dot')).left - list.left),
      below: Math.round(R(document.getElementById('list').firstElementChild).top - R(card).bottom),
    };
  });
  expect(edges).toEqual({ pause: -16, dot: 16, below: 24 });
});

// The editor from top to bottom, each gap by what the two things are to each other (issue 169, the Focus layout since
// 151): the header, the preview, the timeline, the settings card and the rows 24 apart (sections), Get ready and the
// rounds 20 (two groups), the rounds' heading 8 above its steps, steps 4 apart (one timeline), the round's end 12 below them, and Add a
// step 24 below
test('the editor is spaced by what things are to each other', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([
        {
          id: 'sp',
          name: 'Spacing',
          cv: 3,
          rounds: 2,
          rest: 30,
          prep: 10,
          blocks: [
            { id: 'a', type: 'timed', name: 'A', work: 30 },
            { id: 'b', type: 'timed', name: 'B', work: 30, restAfter: 10 },
            { id: 'c', type: 'timed', name: 'C', work: 30 },
          ],
        },
      ]),
    );
  });
  await page.reload();
  await page.getByRole('button', { name: 'All routines' }).click();
  await page.locator('#rlist button.info', { hasText: 'Spacing' }).click();
  const gaps = await page.evaluate(() => {
    const q = (s) => document.querySelector(s).getBoundingClientRect();
    const tiles = [...document.querySelectorAll('#e2List .olcard .olrow:not(.olr)')].map((e) =>
      e.getBoundingClientRect(),
    );
    const gap = (a, b) => Math.round(b.top - a.bottom);
    return {
      'header → preview': gap(q('#edit > .edhead'), q('#e2Pv')),
      'preview → timeline': gap(q('#e2Pv'), q('#edNew .tl')),
      'timeline → card': gap(q('#edNew .tl'), q('#e2About')),
      'card → Steps': gap(q('#e2About'), q('#e2ListT')),
      'Steps → first step': gap(q('#e2ListT'), tiles[0]),
      'step → step': gap(tiles[0], tiles[1]),
    };
  });
  expect(gaps).toEqual({
    'header → preview': 24,
    'preview → timeline': 24,
    'timeline → card': 24,
    'card → Steps': 24,
    'Steps → first step': 8,
    'step → step': 4,
  });
});

// A choice (#282, design/README.md): a row only while every label fits an equal column, with at least 12px between
// labels; otherwise a list, one option to a line. Then (the rounds sheet) is a list in the editor's panel
const choiceProblems = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.seg')]
      .filter((s) => s.clientWidth > 0)
      .flatMap((s) => {
        const bs = [...s.children],
          name = s.getAttribute('aria-label') || s.previousElementSibling?.textContent.trim() || s.className;
        const ink = (b) => {
          const r = document.createRange();
          r.selectNodeContents(b);
          return r.getBoundingClientRect();
        };
        if (s.classList.contains('list'))
          return bs.some((b, i) => i && b.getBoundingClientRect().top < bs[i - 1].getBoundingClientRect().bottom - 1)
            ? [`${name}: a list with options side by side`]
            : [];
        const out = [];
        for (let i = 1; i < bs.length; i++) {
          const a = ink(bs[i - 1]),
            b = ink(bs[i]);
          if (Math.abs(a.top - b.top) > 2) out.push(`${name}: a row on two lines`);
          else if (b.left - a.right < 12) out.push(`${name}: ${Math.round(b.left - a.right)}px between labels`);
        }
        return out;
      }),
  );
for (const [name, viewport] of [
  ['a phone', null],
  ['a computer', { width: 1280, height: 800 }],
])
  test.describe(`choices on ${name}`, () => {
    if (viewport) test.use({ viewport });
    test('a row with room between its labels, or a list', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: 'All routines' }).click();
      await page.locator('#rlist button.info').first().click();
      await page.locator('.tlhl .tlq', { has: page.locator('#e2RndT') }).click();
      const then = page.getByRole('radiogroup', { name: 'Then' });
      await expect(then).toBeVisible();
      if (viewport) await expect(then).toHaveClass(/\blist\b/);
      expect(await choiceProblems(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await page.locator('#e2Tl .tls.work').first().click();
      await page.locator('#edSheet details.more > summary').click();
      expect(await choiceProblems(page)).toEqual([]);
      await check(page, '#edit');
      await page.goto('./');
      // Settings: Home's gear on a phone, the side bar on a computer
      await (
        viewport ? page.locator('.navl').getByRole('button', { name: 'Settings' }) : page.locator('#setBtn')
      ).click();
      await expect(page.getByRole('radiogroup', { name: 'Mode' })).toBeVisible();
      expect(await choiceProblems(page)).toEqual([]);
    });
  });

// The timeline (#270, design/README.md): its heading holds what changes the routine, each a button with a fill, one gap
// apart on a line and 16px after the heading's name (on a phone, the name has its own line: #284); what changes the
// view (zoom) sits under the tiles
for (const [name, viewport] of [
  ['a phone', null],
  ['a computer', { width: 1280, height: 800 }],
])
  test.describe(`the timeline on ${name}`, () => {
    if (viewport) test.use({ viewport });
    test('its heading changes the routine, evenly spaced; zoom under the tiles', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('button', { name: 'All routines' }).click();
      await page.locator('#rlist button.info').first().click();
      await expect(page.locator('#e2Tl .tls').first()).toBeVisible();
      const got = await page.evaluate(() => {
        const head = document.querySelector('.tlhl'),
          items = [...head.children],
          css = getComputedStyle(document.documentElement),
          gap = parseFloat(css.getPropertyValue('--button-row-gap')),
          after = parseFloat(css.getPropertyValue('--space-4')), // the heading, set apart from its buttons
          zoom = document.querySelector('[aria-label="Zoom the timeline"]');
        const uneven = [];
        for (let i = 1; i < items.length; i++) {
          const a = items[i - 1].getBoundingClientRect(),
            b = items[i].getBoundingClientRect();
          if (Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) > 2) continue; // wrapped onto the next line
          const g = Math.round(b.left - a.right);
          if (Math.abs(g - (i === 1 ? after : gap)) > 0.5)
            uneven.push(`${items[i].textContent.trim()}: ${g}px after the one before`);
        }
        return {
          uneven,
          unfilled: [...head.querySelectorAll('button')]
            .filter((b) => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)')
            .map((b) => b.textContent.trim()),
          zoomInHeading: !!zoom.closest('.tlhead'),
          // hidden when there is nothing to zoom (#284)
          zoomUnderTiles:
            zoom.hidden ||
            zoom.getBoundingClientRect().top >= document.getElementById('e2Tl').getBoundingClientRect().bottom,
        };
      });
      expect(got).toEqual({ uneven: [], unfilled: [], zoomInHeading: false, zoomUnderTiles: true });
      // on a phone each section's heading has its own line (#284): Timeline over its buttons, Steps over the rows
      const heads = await page.evaluate(() => {
        const r = (e) => e.getBoundingClientRect();
        const tl = r(document.querySelector('.tlhl .sech')),
          first = r(document.querySelector('.tlhl .tlq')),
          steps = document.getElementById('e2ListT'),
          row = r(document.querySelector('#e2List .olrow'));
        return {
          timelineAlone: tl.bottom <= first.top,
          steps: steps.getBoundingClientRect().height > 0 && r(steps).bottom <= row.top,
        };
      });
      expect(heads).toEqual({ timelineAlone: !viewport, steps: true });
      await check(page, '#edit');
    });
  });

// The editor on a wide screen (issue 156; the Focus board since 151): a step opened from the timeline in the panel beside
// the preview, and Routine settings
test.describe('the editor on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('tap areas, WCAG A/AA and the spacing rule, with the panel open', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'All routines' }).click();
    await page.locator('#rlist button.info').first().click();
    // with nothing open, the settings card and the steps as rows (issue 245)
    await expect(page.locator('#e2List .olrow').first()).toBeVisible();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with nothing open').toEqual([]);
    await page.locator('#e2Tl .tls.work').first().click();
    await expect(page.locator('#edSheet')).toBeVisible();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with a step open').toEqual([]);
    // with its More settings open and its list typed as plain text
    await page.locator('#edSheet details.more > summary').click();
    const type = page.locator('#edSheet').getByRole('radio', { name: 'Type' }).first();
    if (await type.count()) await type.click();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with More settings open, typed').toEqual([]);
    // closed, the panel shows the settings card again, whose Edit opens Routine settings there
    await page.locator('#edSheet .shclose').click();
    await page.getByRole('button', { name: 'Edit routine settings' }).click();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with Routine settings open').toEqual([]);
    // the routine's own sound and voice in the panel (issue 253): one column, its groups 20px apart, Voice beside Test
    // with its name readable, and no label or the voice timing line on a second line
    await page.locator('#eSnd').selectOption('own');
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with its own sound').toEqual([]);
    const box = await page.locator('#eSndBox').evaluate((b) => ({
      voice: b.querySelector('.fieldrow select').getBoundingClientRect().width,
      test: b.querySelector('.fieldrow button').getBoundingClientRect().top,
      voiceTop: b.querySelector('.fieldrow select').getBoundingClientRect().top,
      wrapped: [...b.querySelectorAll('label:not(.srow), details.info > summary')]
        .filter((l) => {
          const r = document.createRange();
          r.selectNodeContents(l);
          return (
            r.getClientRects().length > 1 && new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1
          );
        })
        .map((l) => l.textContent.trim()),
      groups: [...b.children].slice(1).map((g, i) => {
        const a = b.children[i].getBoundingClientRect(),
          r = g.getBoundingClientRect();
        return Math.round(r.top - a.bottom);
      }),
      columns: [...b.querySelectorAll('.sndg')].map((g) => getComputedStyle(g).gridTemplateColumns.split(' ').length),
    }));
    expect.soft(box.voice, 'the Voice menu keeps room for a name').toBeGreaterThanOrEqual(180);
    expect.soft(box.test, 'Test beside the Voice menu').toBe(box.voiceTop);
    expect.soft(box.wrapped, 'labels on two lines').toEqual([]);
    expect.soft(box.groups, 'its groups 20px apart').toEqual([20, 20, 20]);
    expect.soft(box.columns, 'one column in the panel').toEqual([1, 1, 1]);
  });
});

// every logo on screen draws inside its own box: a part of it past its viewBox is cut off (the rail's symbol was)
const logoCut = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg.brand')]
      .filter((svg) => svg.getBoundingClientRect().width > 0)
      .flatMap((svg) => {
        const b = svg.getBBox(),
          v = svg.viewBox.baseVal;
        return b.x >= v.x && b.y >= v.y && b.x + b.width <= v.x + v.width && b.y + b.height <= v.y + v.height
          ? []
          : [
              `${svg.closest('[id]').id} ${svg.getAttribute('class')}: drawing ${Math.round(b.x)} ${Math.round(b.y)} ${Math.round(b.width)}×${Math.round(b.height)} in a box ${v.x} ${v.y} ${v.width}×${v.height}`,
            ];
      }),
  );

// the side bar (#193): on a computer it opens each view and marks it, in place of Home's icons and the views' Back; the
// editor takes the whole screen (the Focus board, issue 151), so it makes way there, and Back returns with the routine
// saved. On a phone it isn't there
test.describe('the side bar on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('opens and marks each view, tap areas and WCAG A/AA; makes way for the editor', async ({ page }) => {
    await page.goto('./');
    const side = page.getByRole('navigation', { name: 'Main' });
    await expect(side).toBeVisible();
    await expect(page.locator('#lib > header .row')).toBeHidden();
    expect.soft(await logoCut(page), "the side bar's logo is cut off").toEqual([]);
    for (const [name, id] of [
      ['This week', 'week'],
      ['History', 'hist'],
      ['Routines', 'routines'],
      ['Settings', 'set'],
      ['Today', 'lib'],
    ]) {
      const b = side.getByRole('button', { name, exact: true });
      await b.click();
      await expect(page.locator('#' + id)).toHaveClass(/\bon\b/);
      await expect(b).toHaveAttribute('aria-current', 'page');
      await expect(side.locator('[aria-current]')).toHaveCount(1);
      await expect(page.locator(`#${id} .navback`)).toHaveCount(id === 'lib' ? 0 : 1);
      if (id !== 'lib') await expect(page.locator(`#${id} .navback`)).toBeHidden();
      await check(page, '#side');
      await check(page, '#' + id);
    }
    await side.getByRole('button', { name: 'Routines', exact: true }).click();
    await page.locator('#rlist button.info').first().click();
    await expect(side).toBeHidden();
    expect((await page.locator('#edit > header').boundingBox()).x).toBeLessThan(32);
    await page.locator('#e2Name').fill('Renamed in the editor');
    await page.locator('#edit').getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
    await expect(side).toBeVisible();
    await expect(side.getByRole('button', { name: 'Routines', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#rlist')).toContainText('Renamed in the editor');
  });
  test('a phone has no side bar', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 915 });
    await page.goto('./');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
    await expect(page.locator('#lib > header .row')).toBeVisible();
    expect.soft(await logoCut(page), "Home's logo is cut off").toEqual([]);
  });
  // a phone on its side (and a tablet held upright): a rail of icons, each still named; every screen checked there
  test('a phone on its side: a rail of icons; every screen fits, tap areas and WCAG A/AA', async ({ page }) => {
    await page.setViewportSize({ width: 915, height: 412 });
    await page.goto('./');
    const side = page.getByRole('navigation', { name: 'Main' });
    expect((await side.boundingBox()).width).toBeLessThanOrEqual(80);
    await expect(side.locator('.navt').first()).toHaveCSS('position', 'absolute');
    expect.soft(await logoCut(page), "the rail's logo is cut off").toEqual([]);
    for (const [name, id] of [
      ['Today', 'lib'],
      ['This week', 'week'],
      ['History', 'hist'],
      ['Settings', 'set'],
      ['Routines', 'routines'],
    ]) {
      await side.getByRole('button', { name, exact: true }).click();
      await expect(page.locator('#' + id)).toHaveClass(/\bon\b/);
      await check(page, '#side');
      await check(page, '#' + id);
      expect.soft(await sideways(page, '#' + id), `sticking out on ${id}`).toEqual([]);
    }
    await page.locator('#rlist button.info').first().click();
    await page.locator('#e2Tl .tls.work').first().click();
    await check(page, '#edit');
    expect.soft(await sideways(page, '#edit'), 'sticking out in the editor').toEqual([]);
  });
});

// Home on a wide screen (issue 193): this week and the last 12 weeks beside today, each opening its view; on a smaller
// tablet only today. Up next's Start goes under the name when the list beside them is too narrow for both
test.describe('Home on a computer and a tablet on its side', () => {
  for (const [w, h] of [
    [1280, 800],
    [1194, 834],
  ])
    test(`${w}×${h}: the weeks beside today, tap areas, WCAG A/AA and gaps; each opens its view`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('./');
      const side = page.locator('#homeSide');
      await expect(side).toBeVisible();
      await check(page, '#lib');
      expect.soft(await spacingProblems(page, '#homeSide'), 'gaps in the weeks column').toEqual([]);
      // beside each other, the weeks right of today, and Up next's name not overlapping Start
      const [list, weeks] = [await page.locator('#list').boundingBox(), await side.boundingBox()];
      expect(weeks.x).toBeGreaterThanOrEqual(list.x + list.width);
      const name = page.locator('.nxname');
      if (await name.count()) {
        const [n, go] = [await name.boundingBox(), await page.locator('.nxbody .go').boundingBox()];
        expect(n.x + n.width <= go.x || n.y + n.height <= go.y).toBe(true);
      }
      await side.getByRole('button', { name: /^This week/ }).click();
      await expect(page.locator('#week')).toHaveClass(/\bon\b/);
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Today' }).click();
      await side.getByRole('button', { name: /^History:/ }).click();
      await expect(page.locator('#hist')).toHaveClass(/\bon\b/);
    });
  test('1024×768: only today, no weeks column', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('./');
    await expect(page.locator('#list')).toBeVisible();
    await expect(page.locator('#homeSide')).toBeHidden();
  });
  // Up next's name at every width, from a phone to a computer (#273): it breaks only between words, in at most two
  // lines (a third line, cut off with "…", still has its characters), and no line with one lone character
  // ("Stretchin / g", "boxing 3 × / 3"), with the text at 100% and at 200%
  for (const px of [16, 32])
    test(`Up next's name breaks only between words, phone to computer, text at ${(px / 16) * 100}%`, async ({
      page,
      context,
    }) => {
      if (px !== 16)
        await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: px, fixed: 26 } });
      const names = [
        'Stretching',
        'Box breathing',
        'Strengthening routine',
        'Evening wind-down',
        'Shadow boxing 3 × 3',
        'Core and back 2 × 10',
      ];
      const widths = [320, 375, 680, 768, 1024, 1264, 1280];
      await page.goto('./');
      for (const n of names) {
        await page.evaluate((name) => {
          const blocks = [{ id: 'nx-b', type: 'timed', name: 'Work', work: 30 }];
          const r = { id: 'nx-a', name, color: 'blue', days: [0, 1, 2, 3, 4, 5, 6], rounds: 1, blocks };
          localStorage.setItem('rf2_routines', JSON.stringify([r]));
        }, n);
        await page.reload();
        const span = page.locator('#list .nxhero .nxname > span');
        await expect(span).toHaveText(n);
        for (const w of widths) {
          await page.setViewportSize({ width: w, height: 800 });
          // the text of each line, from where each character sits
          const lines = await span.evaluate((e) => {
            const t = e.firstChild,
              out = [];
            for (let i = 0; i < t.length; i++) {
              const r = document.createRange();
              r.setStart(t, i);
              r.setEnd(t, i + 1);
              const y = Math.round(r.getBoundingClientRect().top);
              if (!out.length || out.at(-1).y !== y) out.push({ y, s: '' });
              out.at(-1).s += t.data[i];
            }
            return out.map((l) => l.s);
          });
          const at = `"${n}" at ${w}px: ${JSON.stringify(lines)}`;
          expect.soft(lines.length, at).toBeLessThanOrEqual(2);
          for (let i = 1; i < lines.length; i++)
            expect.soft(/[\s-]$/.test(lines[i - 1]), `a line starts inside a word: ${at}`).toBe(true);
          expect
            .soft(
              lines.filter((l) => l.trim().length < 2),
              `a lone character: ${at}`,
            )
            .toEqual([]);
        }
      }
    });
});

// This week beside today shades each day as its square in the last 12 weeks (#251): a day with two workouts as two, a
// day with only Log only workouts grey, never the accent for any day with something in it
test('Home on a computer: each day of this week has the colour of its square in the 12 weeks', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    if (localStorage.getItem('rf2_hist')) return;
    const at = (daysAgo, h) => {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      d.setHours(h, 0, 0, 0);
      return d.getTime();
    };
    // today two, then each earlier day one, every other one Log only
    const hist = [{ ts: at(0, 0) }, { ts: at(0, 0) }];
    for (let d = 1; d < 7; d++) hist.push({ ts: at(d, 9), ...(d % 2 ? { streak: false } : {}) });
    localStorage.setItem(
      'rf2_hist',
      JSON.stringify(hist.map((h, i) => ({ id: 'h' + i, rid: 'x', name: 'Test', dur: 60, ...h }))),
    );
  });
  await page.goto('./');
  await expect(page.locator('#homeSide .hsd')).toHaveCount(7);
  const pairs = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('#homeSide .heat i')].slice(-7),
      days = [...document.querySelectorAll('#homeSide .hsd')];
    return days
      .map((d, k) => ({ d, c: cells[k] }))
      .filter(({ c }) => !c.classList.contains('fut'))
      .map(({ d, c }) => [getComputedStyle(d.querySelector('i')).backgroundColor, getComputedStyle(c).backgroundColor]);
  });
  expect(pairs.length).toBeGreaterThan(0);
  for (const [day, square] of pairs) expect(day).toBe(square);
  await expect(page.locator('#homeSide .hsd.today')).toHaveClass(/\bl2\b/);
});

// A row on Home says only how long its routine takes, and the lengths line up at the row's end (#258), whatever else
// is special about the routine (tap to count, its own count length, Log only) and however long its name
test.describe("Home's rows on a phone", () => {
  test.use({ viewport: { width: 384, height: 832 } });
  test('only the length, in one column', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
    await page.evaluate(() => {
      const R = JSON.parse(localStorage.getItem('rf2_routines')),
        every = [0, 1, 2, 3, 4, 5, 6];
      R.forEach((r) => (r.days = every));
      Object.assign(R[1], { name: 'Morning mobility, shadow boxing and stretching', sec: 1.5, streak: false });
      localStorage.setItem('rf2_routines', JSON.stringify(R));
    });
    await page.reload();
    const rows = page.locator('#list .rcard.today');
    expect(await rows.count()).toBeGreaterThanOrEqual(2);
    for (const t of await rows.locator('.info .muted').allTextContents()) expect(t).toMatch(/^~\d+(:\d\d)+$/);
    const ends = await rows
      .locator('.info .muted')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right));
    for (const e of ends) expect(Math.abs(e - ends[0])).toBeLessThan(1);
    expect(await underButtons(page)).toEqual([]);
  });
});

// The Routines page in Your order with a mouse (#271): the count says a routine can be dragged, a row shows a grip in
// place of its dot while hovered, a drag moves it without a hold, and a click still opens it. Sorted by name, no hint.
// A computer, not the phone the other tests use: a mouse is a fine pointer that hovers
test.describe('Routines page on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  test('drag a routine with the mouse', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'All routines' }).click();
    await expect(page.locator('#rcount')).toContainText('drag one to move it');
    const rows = page.locator('#rlist .rcard'),
      names = () => rows.locator('b').allTextContents();
    const before = await names();
    expect(before.length).toBeGreaterThanOrEqual(3);
    const first = rows.first();
    await first.locator('b').hover();
    await expect(first.locator('.grip')).toBeVisible();
    await expect(first.locator('.dot')).toBeHidden();
    // a fill or ring on a row has room inside: it reaches --space-3 past the row on each side, --space-1 above and below
    const room = await first.evaluate((row) => {
      const root = getComputedStyle(document.documentElement),
        b = getComputedStyle(row, '::before'),
        px = (v) => parseFloat(v);
      return {
        sides: [b.left, b.right, b.top, b.bottom].map(px),
        want: [-1, -1, -1, -1].map((k, i) => k * px(root.getPropertyValue(i < 2 ? '--space-3' : '--space-1'))),
      };
    });
    expect(room.sides).toEqual(room.want);
    // pressed and moved straight away, two rows down
    const [a, c] = [await first.boundingBox(), await rows.nth(2).boundingBox()];
    await page.mouse.down();
    for (let y = a.y + a.height / 2; y < c.y + c.height; y += 8) await page.mouse.move(a.x + 40, y);
    await page.mouse.move(a.x + 40, c.y + c.height * 0.75); // past the middle of the third row
    await page.mouse.up();
    await expect.poll(names).toEqual([before[1], before[2], before[0], ...before.slice(3)]);
    await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
    // a click opens the routine
    await rows.first().locator('b').click();
    await expect(page.locator('#e2Name')).toHaveValue(before[1]);
    await page.locator('#edit').getByRole('button', { name: 'Done' }).click(); // back to the Routines page
    await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
    // opened and closed with the mouse: focus is back on the routine, without a ring or a grip; only the row under
    // the mouse shows its grip (issue 272)
    await expect(page.locator('#rlist button.info').first()).toBeFocused();
    expect(await page.locator('#rlist .info:focus-visible').count()).toBe(0);
    await rows.nth(3).locator('b').hover();
    await expect(page.locator('#rlist .grip:visible')).toHaveCount(1);
    await expect(rows.nth(3).locator('.grip')).toBeVisible();
    await page.locator('#rsort').selectOption('name');
    await expect(page.locator('#rcount')).not.toContainText('move');
    await expect(page.locator('#rlist .grip')).toHaveCount(0);
  });
});

test('Settings: every card spaces its parts with one rule', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#reportInfo summary').click();
  await expect(page.locator('#reportPreview')).not.toBeEmpty();
  expect(await settingsGaps(page)).toEqual([]);
});

test('Settings → Timer: the bar by default, the circle once chosen, and the choice stays', async ({ page }) => {
  await page.goto('./');
  await newRoutine(page);
  await page.locator('#e2Name').fill('Timer choice');
  await addStep(page, 'Timed');
  await startFromHome(page, 'Timer choice');
  await expect(page.locator('#run')).toHaveAttribute('data-timer', 'bar');
  await expect(page.locator('#prog')).toBeVisible();
  await expect(page.locator('#ring')).toBeHidden();
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  const timer = page.getByRole('radiogroup', { name: 'Timer' });
  await expect(timer.getByRole('radio', { name: 'Bar' })).toHaveAttribute('aria-checked', 'true');
  await timer.getByRole('radio', { name: 'Circle' }).click();
  await expect(timer.getByRole('radio', { name: 'Circle' })).toHaveAttribute('aria-checked', 'true');
  await page.goto('./'); // a new visit: the choice is kept on this device
  await page.getByRole('button', { name: 'Start Timer choice' }).first().click();
  await expect(page.locator('#run')).toHaveAttribute('data-timer', 'circle');
  await expect(page.locator('#ring')).toBeVisible();
  await expect(page.locator('#prog')).toBeHidden();
  await page.getByRole('button', { name: 'Stop' }).click();
});

// adds a step of a kind with its chip in the editor, and closes the sheet it opens
async function addStep(page, chip) {
  await page.getByRole('group', { name: 'Add a step' }).getByRole('button', { name: chip, exact: true }).click();
  await page.locator('#edSheet .shhead .shclose').click();
}
// leaves the editor with Done (a new routine: to the Routines page), puts the routine on today and starts it from Home
async function startFromHome(page, name) {
  await page.locator('#edit').getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Today: ' + name }).click();
  // Back to Home: the Routines page's Back on a phone, the side bar's Today on a wider screen (issue 193)
  const back = page.locator('#routines').getByRole('button', { name: 'Back' });
  if (await back.isVisible()) await back.click();
  else await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Today' }).click();
  await page
    .getByRole('button', { name: 'Start ' + name })
    .first()
    .click();
}

// Tab until the element with focus matches sel (a CSS selector) and holds text, as someone with only a keyboard would
async function tabTo(page, sel, text = '') {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const hit = await page.evaluate(
      ([sel, text]) => document.activeElement.matches(sel) && document.activeElement.textContent.includes(text),
      [sel, text],
    );
    if (hit) return;
  }
  throw new Error(`Tab never reached ${sel} ${text}`);
}

test('keyboard only: make a routine, put it on today, move it, start it and stop it; focus follows each screen', async ({
  page,
}) => {
  await page.goto('./');
  await tabTo(page, '#lib [data-on="click:openRoutines"]');
  await page.keyboard.press('Enter');
  await expect(page.locator('#routines h2')).toBeFocused();
  await tabTo(page, '#routines [data-on="click:newRoutine"]');
  await page.keyboard.press('Enter');
  // a view that opens moves focus to its heading, where a screen reader starts reading
  await expect(page.locator('#eTitle')).toBeFocused();
  await expect(page.locator('#eTitle')).toHaveText('New routine');
  await tabTo(page, '#e2Name');
  await page.keyboard.type('Keyboard test');
  await tabTo(page, '#e2Add button', 'Timed');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('#e2List')).toContainText('Work');
  await tabTo(page, '#edit [data-on="click:closeEditor"]', 'Done');
  await page.keyboard.press('Enter');
  // a new routine is shown on the Routines page (#207), focus back on New; the today toggle puts it on today
  await expect(page.locator('#routines')).toHaveClass(/\bon\b/);
  await expect(page.locator('#routines [data-on="click:newRoutine"]')).toBeFocused();
  const tog = page.getByRole('button', { name: 'Today: Keyboard test' });
  await tabTo(page, '#rlist .tg[aria-label="Today: Keyboard test"]');
  await page.keyboard.press('Enter');
  await expect(tog).toHaveAttribute('aria-pressed', 'true');
  await expect(tog).toBeFocused();
  // Alt+↑ on its name moves it a place up in Your order, focus stays on it
  const names = () => page.locator('#rlist .rcard b').allTextContents();
  const before = await names();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Alt+ArrowUp');
  const i = before.indexOf('Keyboard test');
  expect((await names())[i - 1]).toBe('Keyboard test');
  await expect(page.locator('#rlist button.info', { hasText: 'Keyboard test' })).toBeFocused();
  await tabTo(page, '#routines button', 'Back');
  await page.keyboard.press('Enter');
  await tabTo(page, '#lib button.go');
  await page.keyboard.press('Enter');
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await expect(page.locator('#pp')).toBeFocused();
  await tabTo(page, '#run [data-on="click:stopRun"]');
  await page.keyboard.press('Enter');
  await expect(page.locator('#run')).not.toHaveClass(/\bon\b/);
  // back home, focus returns to where you left it (the routine's Start), not to the top of the page
  await expect(page.locator('#lib button.go').first()).toBeFocused();
  // the routine opens from its name
  await tabTo(page, '#list button.info', 'Keyboard test');
  await page.keyboard.press('Enter');
  await expect(page.locator('#eTitle')).toHaveText('Edit routine');
  await expect(page.locator('#e2Name')).toHaveValue('Keyboard test');
});

test('the run screen tells a screen reader each new step when the voice coach is off', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  const voice = page.locator('#setForm').getByRole('checkbox', { name: 'Voice coach' });
  if (await voice.isChecked()) await voice.uncheck();
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();
  await newRoutine(page);
  await page.locator('#e2Name').fill('Announce test');
  await addStep(page, 'Timed');
  await startFromHome(page, 'Announce test');
  const say = page.locator('#runSay');
  await expect(say).toHaveAttribute('aria-live', 'polite');
  await expect(say).toHaveText('Get ready');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(say).not.toHaveText('Get ready');
  await expect(say).toHaveText(await page.locator('#phase').textContent(), { ignoreCase: true });
});

test('reduce motion: nothing flashes or pops', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'All routines' })).toBeVisible();
  // the classes the app adds: a new step on the run screen, a routine that moved, and the done screen's badge
  const animations = await page.evaluate(() => {
    const badge = Object.assign(document.createElement('div'), { className: 'badge' });
    document.getElementById('doneView').append(badge);
    const card = document.querySelector('#rlist .rcard');
    document.getElementById('big').classList.add('flash');
    card.classList.add('flash');
    return [document.getElementById('big'), card, badge].map((e) => getComputedStyle(e).animationName);
  });
  expect(animations).toEqual(['none', 'none', 'none']);
  // the editor's picked timeline part grows at once (#152)
  const grow = await page.evaluate(() => {
    const seg = Object.assign(document.createElement('span'), { className: 'tls on' });
    document.getElementById('e2Tl').append(seg);
    return getComputedStyle(seg).transitionDuration;
  });
  expect(grow).toBe('0s');
});

// Week and History with something in them (#190): the screens tour above sees them empty. Days and workouts open and
// close by keyboard, tap areas and contrast pass, and the gaps follow the spacing rule.
test('week and history with workouts: open by keyboard, tap areas, contrast and gaps', async ({ page }) => {
  // A Thursday at noon, so the workouts below fall in the same weeks every run: weeks start on Monday, so today and
  // 1–3 days ago are this week and 10 days ago is last week's Monday. On another weekday they'd spread differently.
  await page.clock.setFixedTime(new Date(2026, 11, 10, 12));
  await page.addInitScript(() => {
    if (localStorage.getItem('rf2_routines') !== null) return;
    const now = Date.now(),
      r = (id, name, color, when) => ({
        id,
        name,
        color,
        when,
        days: [0, 1, 2, 3, 4, 5, 6],
        rounds: 1,
        blocks: [{ id: id + '-b', type: 'timed', name: 'Work', work: 30 }],
      });
    localStorage.setItem(
      'rf2_routines',
      JSON.stringify([r('wk-a', 'Morning mobility', 'blue', 'am'), r('wk-b', 'Wind down', 'pink', 'pm')]),
    );
    const day = 864e5,
      hist = [0, 1, 2, 3, 10].map((ago, i) => ({
        id: 'wk-h' + i,
        rid: 'wk-a',
        name: 'Morning mobility',
        color: 'blue',
        ts: now - ago * day - 6e4,
        dur: 390,
        rounds: 1,
        reps: 0,
        calls: 0,
      }));
    localStorage.setItem('rf2_hist', JSON.stringify(hist));
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'This week' }).click();
  const today = page.locator('#week details.wday.today');
  await expect(today).toHaveAttribute('open', '');
  await expect(today.locator('summary')).toContainText('Today');
  await expect(today.locator('.witem')).toHaveCount(2);
  // the day's counts in words, not only in the dots' colours
  await expect(today.locator('.wline')).toHaveText('1 of 2');
  await tabTo(page, '#week details.wday.today > summary');
  await page.keyboard.press('Enter');
  await expect(today).not.toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(today).toHaveAttribute('open', '');
  await check(page, '#week');
  expect.soft(await spacingProblems(page, '#week'), 'gaps in #week').toEqual([]);
  // a step back shows last week, only what was done; forward again, and no further than this week
  await page.getByRole('button', { name: 'Earlier week' }).click();
  await expect(page.locator('#weekTitle')).toHaveText('Last week');
  await expect(page.locator('#week .wline').filter({ hasText: /planned|missed/ })).toHaveCount(0);
  await expect(page.locator('#week .wline').filter({ hasText: '1 done' })).toHaveCount(1);
  await check(page, '#week');
  await page.getByRole('button', { name: 'Later week' }).click();
  await expect(page.locator('#weekTitle')).toHaveText('This week');
  await expect(page.getByRole('button', { name: 'Later week' })).toBeDisabled();
  await page.locator('#week').getByTitle('Back').click();

  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.locator('#hist .hstat').first()).toContainText('day streak');
  const workout = page.locator('#hist details.hitem').first();
  await tabTo(page, '#hist details.hitem > summary');
  await page.keyboard.press('Enter');
  await expect(workout).toHaveAttribute('open', '');
  await expect(workout.getByRole('button', { name: 'Remove' })).toBeVisible();
  await check(page, '#hist');
  expect.soft(await spacingProblems(page, '#hist'), 'gaps in #hist').toEqual([]);
});
