/* Browser test: what you can see and tap meets design/README.md on every screen at phone size. Every control has a tap
   area of at least 44×44px (its box, or a larger ::after around it), and axe-core finds no WCAG A/AA problems: text has
   enough contrast (it also sees opacity and real backgrounds, unlike test/tokens.test.js), every field and control has
   a name. Text follows the browser's
   text size without anything sticking out sideways at 320px wide, home's cards wrap their text instead of running it
   under their buttons, and reduce motion stops the flash and pop. */
import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';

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
  await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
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

  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#eName').fill('Tap test');
  for (const kind of ['Reps / counts', 'Timed', 'Sequence', 'Boxing combos', 'Rest'])
    await page.getByRole('button', { name: kind, exact: true }).click();
  for (const d of await page.locator('#edit details').all()) await d.locator('summary').click();
  await check(page, '#edit');

  // the new editor (Settings → Try the new editor, #152): the outline under its timeline, a step's sheet, adding a step
  await page.locator('#edit').getByTitle('Back').click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: 'Try the new editor' }).check();
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();
  await page.locator('#list button.info', { hasText: 'Tap test' }).click();
  await expect(page.locator('#edNew')).toBeVisible();
  await page.locator('#e2Tl .tls').first().hover();
  await check(page, '#edit');
  // a sheet of each kind of step, with its folded parts and a chip or a move's time choices open
  for (const row of await page.locator('#e2List .olcard .olrow').all()) {
    await row.click();
    const sh = page.locator('#edSheet');
    for (const d of await sh.locator('details').all()) await d.locator('summary').click();
    const chip = sh.locator('.chips .chip:not(.add), .seqrow .chip').first();
    if (await chip.count()) await chip.click();
    await check(page, '#edSheet');
    await sh.locator('.shhead .shclose').click();
  }
  await page.locator('#e2List .olrow.prep').click();
  await check(page, '#edSheet');
  await page.locator('#edSheet .shhead .shclose').click();
  await page.locator('#edit').getByRole('button', { name: 'Add step' }).click();
  await check(page, '#edSheet');
  await page.locator('#edSheet .shhead .shclose').click();
  // More settings, with every icon shown
  await page.getByRole('button', { name: /More settings/ }).click();
  await check(page, '#edit');
  await page.getByRole('button', { name: 'Workout' }).click();

  await page.locator('#edit').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await check(page, '#run');
}

test('every screen: tap areas of at least 44px and no WCAG A/AA problems', ({ page }) => everyScreen(page, check));

// Everything on a screen that sticks out past its right or left edge
const sideways = (page, scope) =>
  page.evaluate((scope) => {
    const W = document.documentElement.clientWidth,
      out = [];
    for (const e of document.querySelectorAll(`${scope}, ${scope} *`)) {
      const r = e.getBoundingClientRect();
      if (r.width && (r.right > W + 0.5 || r.left < -0.5))
        out.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.textContent.trim().slice(0, 20)}"`);
    }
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
    // squeezed rows drop to (nearly) nothing; some slack, as the heavy italic font reaches a little past its line box
    for (const e of rows) if (e.clientHeight < e.scrollHeight * 0.8) out.push(`${name(e)} is squeezed`);
    for (const [i, a] of rows.entries())
      for (const b of rows.slice(i + 1))
        if (box(a).height && box(b).height && box(a).bottom > box(b).top + 0.5)
          out.push(`${name(a)} runs into ${name(b)}`);
    if (box(document.querySelector('#run .ctrl')).bottom > innerHeight) out.push('the controls are off the screen');
    const ring = box(document.getElementById('stage'));
    for (const e of document.querySelectorAll('#stage .center > *')) {
      const r = box(e);
      if (r.height && (r.top < ring.top || r.bottom > ring.bottom || r.left < ring.left || r.right > ring.right))
        out.push(`#${e.id} sticks out of the circle`);
    }
    return out;
  });

test.describe('run screen on a short screen (a browser tab) with text at 200%', () => {
  test.use({ viewport: { width: 412, height: 640 } });

  test('nothing overlaps, also with the pill for a workout running elsewhere', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    await page.goto('./');
    await page.getByRole('button', { name: 'New routine' }).click();
    await page.locator('#eName').fill('Morning boxing and mobility');
    await page.getByRole('button', { name: 'Boxing combos', exact: true }).click();
    await page.locator('#edit').getByRole('button', { name: 'Start', exact: true }).click();
    // past Get ready, to a combo: the call, the step name, the time and the cue all show
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.locator('#call')).not.toBeEmpty();
    expect.soft(await overlaps(page), 'overlapping on the run screen').toEqual([]);
    // the pill a following device shows; set here, as this test has no second device
    await page.evaluate(() => {
      Object.assign(document.getElementById('live'), { hidden: false, textContent: 'Running on Windows · Chrome' });
    });
    expect.soft(await overlaps(page), 'overlapping on the run screen with the pill').toEqual([]);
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
    for (const card of document.querySelectorAll('#lib .rcard:not(.mini)')) {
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
    await expect(page.locator('#list .rcard').first()).toBeVisible();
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
    await page.getByRole('button', { name: /^Archived/ }).click();
    await expect(page.locator('#arch .rcard')).toBeVisible();
    expect(await underButtons(page)).toEqual([]);
  });
});

// Settings cards space their parts with one rule (#143, design/README.md): 8px under the heading, 20px (and a line)
// before a group of its own (.sgrp), 12px between everything else. Every gap that doesn't fit, with the card it's in.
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
      // a wrapper with display: contents lays out its children as the parent's (the new editor on a wide screen)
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
          const r = k.getBoundingClientRect();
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
    return out;
  }, scope);

const settingsGaps = (page) =>
  page.evaluate(() => {
    const out = [];
    const shown = (e) => e.getBoundingClientRect().height > 0;
    const label = (e) => e.tagName.toLowerCase() + (e.className ? '.' + e.className.split(' ').join('.') : '');
    for (const box of document.querySelectorAll('#set .card, #set .card > .sgrp')) {
      const card = box.closest('.card').querySelector('h2')?.textContent;
      const kids = [...box.children].filter(shown);
      for (const [i, b] of kids.entries()) {
        const a = kids[i - 1];
        if (!a) continue;
        const want = a.tagName === 'H2' ? 8 : b.classList.contains('sgrp') ? 20 : 12;
        const gap = Math.round((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) * 2) / 2;
        if (gap !== want) out.push(`${card}: ${label(a)} → ${label(b)} ${gap}px (want ${want})`);
      }
    }
    return out;
  });

test('every screen: vertical gaps follow the spacing rule', ({ page }) =>
  everyScreen(page, async (page, scope) => {
    // the run screen sizes to the screen's height
    if (scope === '#run') return;
    expect.soft(await spacingProblems(page, scope), `gaps in ${scope}`).toEqual([]);
  }));

// The new editor's outline from top to bottom, each gap by what the two things are to each other (issue 169): sections
// 24, Get ready and the rounds 20 (two groups), the rounds' heading 8 above its steps, steps 8 apart, the round's end
// and Add step 12 below them
test("the new editor's outline is spaced by what things are to each other", async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('rf2_set', JSON.stringify({ newEd: true }));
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
  await page.locator('#list button.info', { hasText: 'Spacing' }).click();
  const gaps = await page.evaluate(() => {
    const q = (s) => document.querySelector(s).getBoundingClientRect();
    const tiles = [...document.querySelectorAll('#e2List .olcard .olrow')].map((e) => e.getBoundingClientRect());
    const gap = (a, b) => Math.round(b.top - a.bottom);
    const addRow = q('#e2List .oladdtile');
    return {
      'name → timeline': gap(q('#edNew .e2top'), q('#edNew .tl')),
      'timeline → Get ready': gap(q('#edNew .tl'), q('#e2List .olrow.prep')),
      'Get ready → Rounds': gap(q('#e2List .olrow.prep'), q('#e2List .olrounds')),
      'Rounds → first step': gap(q('#e2List .olrounds'), tiles[0]),
      'step → step': gap(tiles[0], tiles[1]),
      'last step → round end': gap(tiles[tiles.length - 1], q('#e2List .olrend')),
      'round end → Add step': gap(q('#e2List .olrend'), addRow),
    };
  });
  expect(gaps).toEqual({
    'name → timeline': 24,
    'timeline → Get ready': 24,
    'Get ready → Rounds': 20,
    'Rounds → first step': 8,
    'step → step': 8,
    'last step → round end': 12,
    'round end → Add step': 12,
  });
});

// The new editor on a wide screen (issue 156): the outline with a step open in the panel beside it, and More settings
test.describe('the new editor on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('tap areas, WCAG A/AA and the spacing rule, with the panel open', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => localStorage.setItem('rf2_set', JSON.stringify({ newEd: true })));
    await page.reload();
    await page.locator('#list button.info').first().click();
    await page.locator('#e2List .olcard .olrow').first().click();
    await expect(page.locator('#edSheet')).toBeVisible();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with a step open').toEqual([]);
    await page.getByRole('button', { name: /More settings/ }).click();
    await check(page, '#edit');
    expect.soft(await spacingProblems(page, '#edit'), 'gaps with More settings open').toEqual([]);
  });
});

test('Settings: every card spaces its parts with one rule', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('#reportInfo summary').click();
  await expect(page.locator('#reportPreview')).not.toBeEmpty();
  expect(await settingsGaps(page)).toEqual([]);
});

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

test('keyboard only: make a routine, start it and stop it; focus follows each screen', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
  await tabTo(page, '[data-on="click:newRoutine"]');
  await page.keyboard.press('Enter');
  // a view that opens moves focus to its heading, where a screen reader starts reading
  await expect(page.locator('#eTitle')).toBeFocused();
  await expect(page.locator('#eTitle')).toHaveText('New routine');
  await tabTo(page, '#eName');
  await page.keyboard.type('Keyboard test');
  await tabTo(page, '[data-on="click:addBlock"][data-args=\'["timed"]\']');
  await page.keyboard.press('Enter');
  await expect(page.locator('#blocks')).toContainText('Work');
  await tabTo(page, '#edit .go1');
  await page.keyboard.press('Enter');
  await expect(page.locator('#run')).toHaveClass(/\bon\b/);
  await expect(page.locator('#pp')).toBeFocused();
  await tabTo(page, '#run [data-on="click:stopRun"]');
  await page.keyboard.press('Enter');
  await expect(page.locator('#run')).not.toHaveClass(/\bon\b/);
  // back home, focus returns to where you left it (New routine), not to the top of the page
  await expect(page.locator('[data-on="click:newRoutine"]')).toBeFocused();
  // the routine opens from its name
  await tabTo(page, '#list button.info', 'Keyboard test');
  await page.keyboard.press('Enter');
  await expect(page.locator('#eTitle')).toHaveText('Edit routine');
  await expect(page.locator('#eName')).toHaveValue('Keyboard test');
});

test('the run screen tells a screen reader each new step when the voice coach is off', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  const voice = page.locator('#setForm').getByRole('checkbox', { name: 'Voice coach' });
  if (await voice.isChecked()) await voice.uncheck();
  await page.locator('#set').getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#eName').fill('Announce test');
  await page.getByRole('button', { name: 'Timed', exact: true }).click();
  await page.locator('#edit').getByRole('button', { name: 'Start', exact: true }).click();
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
  await expect(page.getByRole('button', { name: 'New routine' })).toBeVisible();
  // the classes the app adds: a new step on the run screen, a routine that moved, and the done screen's badge
  const animations = await page.evaluate(() => {
    const badge = Object.assign(document.createElement('div'), { className: 'badge' });
    document.getElementById('doneView').append(badge);
    const card = document.querySelector('#list .rcard');
    document.getElementById('big').classList.add('flash');
    card.classList.add('flash');
    return [document.getElementById('big'), card, badge].map((e) => getComputedStyle(e).animationName);
  });
  expect(animations).toEqual(['none', 'none', 'none']);
  // the new editor's picked timeline part grows at once (#152)
  const grow = await page.evaluate(() => {
    const seg = Object.assign(document.createElement('span'), { className: 'tls on' });
    document.getElementById('e2Tl').append(seg);
    return getComputedStyle(seg).transitionDuration;
  });
  expect(grow).toBe('0s');
});
