#!/usr/bin/env node
/* Agent driver for PunchPace: opens the app in headless Chromium at phone size and reads one command per line from
   stdin, so it works both from a heredoc (one-shot script) and under tmux (send-keys one command at a time).
   It doesn't start a server: run `npm run dev` (port 8000) or `node scripts/serve.js --build` first. See SKILL.md.

   node .claude/skills/run-punchpace/driver.mjs [--url http://127.0.0.1:8000/] [--device "Pixel 7" | --desktop]
                                                 [--demo] [--out /tmp/punchpace-shots]

   Each command prints its result, then a line "ok" or "ERR <message>". Console errors and page errors are printed as
   they happen, prefixed "! ", and `errors` lists them all; the app's own e2e tests treat any of them as a failure. */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const URL0 = opt('--url', 'http://127.0.0.1:8000/');
const OUT = opt('--out', '/tmp/punchpace-shots');
const DEVICE = argv.includes('--desktop') ? null : opt('--device', 'Pixel 7');
mkdirSync(OUT, { recursive: true });

// The @playwright/test the repo pins may want a newer browser build than the one installed. In the cloud container a
// matching Chromium sits at /opt/pw-browsers/chromium; elsewhere Playwright's own download is used.
const SYS = '/opt/pw-browsers/chromium';
const browser = await chromium.launch({
  ...(existsSync(SYS) && { executablePath: SYS }),
  args: ['--mute-audio'], // beeps; the voice is muted by the app itself when navigator.webdriver is set (ui/sound.js)
});
const ctx = await browser.newContext(
  DEVICE ? { ...devices[DEVICE], serviceWorkers: 'allow' } : { viewport: { width: 1280, height: 800 } },
);
const page = await ctx.newPage();
const errors = [];
const onErr = (t) => (errors.push(t), console.log('! ' + t));
page.on('console', (m) => m.type() === 'error' && onErr(m.text()));
page.on('pageerror', (e) => onErr(e.message));
// The console only says "Failed to load resource"; this names the URL (in the cloud container: the Firebase SDK from
// www.gstatic.com, which Settings loads and the network policy blocks)
page.on('requestfailed', (r) => console.log(`! request failed: ${r.url()} (${r.failure()?.errorText})`));

// --demo: the README's demo routines (docs/screenshots/demo.json) in storage before the app's scripts run, on an empty
// device only, so routines you make during the session survive a reload
if (argv.includes('--demo')) {
  const demo = JSON.parse(readFileSync(ROOT + 'docs/screenshots/demo.json', 'utf8'));
  await page.addInitScript(
    ({ routines, settings }) => {
      if (localStorage.getItem('rf2_routines') !== null) return;
      localStorage.setItem('rf2_routines', JSON.stringify(routines));
      localStorage.setItem('rf2_set', JSON.stringify(settings));
    },
    { routines: demo.routines, settings: demo.settings || {} },
  );
}

let shot = 0;
const T = { timeout: 10000 };
// "button:New routine" -> role + accessible name (exact). "#edit button:Start" -> the same, inside #edit (several views
// have a Start button). Anything else is a Playwright selector (#id, text=…, css).
const loc = (s) => {
  const m = /^(?:(.+?)\s+)?(button|link|heading|checkbox|textbox|tab|switch|radio|combobox):(.+)$/.exec(s);
  if (!m) return page.locator(s).first();
  return (m[1] ? page.locator(m[1]) : page).getByRole(m[2], { name: m[3], exact: true }).first();
};
const split = (rest) => {
  const i = rest.search(/\s/);
  return i < 0 ? [rest, ''] : [rest.slice(0, i), rest.slice(i + 1)];
};

const CMDS = {
  help: () => console.log(Object.keys(CMDS).join(' ')),
  goto: (p) => page.goto(new URL(p || '', URL0).href),
  reload: () => page.reload(),
  // which top-level view is showing: lib (home), edit, run, week, hist, set
  view: async () =>
    console.log(
      await page.evaluate(() =>
        [...document.querySelectorAll('#lib,#edit,#run,#week,#hist,#set')]
          .filter((e) => e.classList.contains('on'))
          .map((e) => e.id)
          .join(' '),
      ),
    ),
  click: (s) => loc(s).click(T),
  fill: (rest) => {
    const [s, v] = split(rest);
    return loc(s).fill(v, T);
  },
  press: (k) => page.keyboard.press(k),
  wait: (s) => loc(s).waitFor({ state: 'visible', ...T }),
  sleep: (ms) => page.waitForTimeout(Number(ms) || 1000),
  text: async (s) => console.log((await loc(s || 'body').innerText(T)).trim()),
  eval: async (js) => console.log(JSON.stringify(await page.evaluate(js))),
  ss: async (name) => {
    const f = `${OUT}/${String(++shot).padStart(2, '0')}-${name || 'shot'}.png`;
    await page.screenshot({ path: f });
    console.log(f);
  },
  // the service worker must be ready before going offline, or the reload has nothing to serve from
  offline: async (on) => {
    if (on !== 'off') await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
    await ctx.setOffline(on !== 'off');
  },
  size: (rest) => {
    const [w, h] = rest.split(/\s+/).map(Number);
    return page.setViewportSize({ width: w, height: h });
  },
  // wipe this device's data (localStorage, offline cache) and reload: a first-time visitor
  reset: async () => {
    await page.evaluate(async () => {
      localStorage.clear();
      for (const k of await caches.keys()) await caches.delete(k);
    });
    await page.reload();
  },
  errors: () => console.log(errors.length ? errors.join('\n') : '(no console errors)'),
  quit: async () => {
    await browser.close();
    process.exit(errors.length ? 1 : 0);
  },
};

await page.goto(URL0);
console.log(`ready ${URL0} (${DEVICE || 'desktop 1280×800'}) screenshots -> ${OUT}`);

const rl = createInterface({ input: process.stdin, terminal: false });
for await (const raw of rl) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [cmd, rest] = split(line);
  console.log('> ' + line);
  if (!CMDS[cmd]) {
    console.log(`ERR unknown command "${cmd}" (try help)`);
    continue;
  }
  try {
    await CMDS[cmd](rest);
    console.log('ok');
  } catch (e) {
    console.log('ERR ' + e.message.split('\n')[0]);
  }
}
await CMDS.quit(); // stdin closed (end of heredoc)
