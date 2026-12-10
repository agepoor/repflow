/* Usage counts (issue 129): how often the app is opened and its main features used, as totals per day and nothing else.
   No device code, account, routine name or any other content is ever counted: only the event names below.
   Counts wait on the device (a queue) and go to the database in one write, which only adds to each day's totals. */
import { dayAdd, dk } from './time.js';

/** The database the counts go to: the app's own (cloud.js FIREBASE_CONFIG.databaseURL), under `stats/`. */
const STATS_DB = 'https://workout-pacer-default-rtdb.europe-west1.firebasedatabase.app';

/** Only the address the app lives at sends counts: never a PR preview, a test or someone running it locally. */
const STATS_HOST = 'punchpace.app';

/* Everything that can be counted; database.rules.json accepts these names and no others. */
const EVENTS = /** @type {const} */ ([
  'open', // the app was opened
  'open_app', // … as the installed app, not in a browser tab
  'open_account', // … signed in
  'open_parts_off', // … with parts of the day switched off
  'routine_new', // a new routine was made
  'run_start', // a workout was started (not a test run from the editor)
  'run_start_next', // … from Up next
  'run_done', // a workout was finished
]);

/** @typedef {(typeof EVENTS)[number]} StatEvent */
/** @typedef {Record<string, Record<string, number>>} StatQueue counts waiting to be sent, by day ('2026-12-10') */

/** The database rules accept at most this much added to one count in one write. */
const MAX_ADD = 50;
/** Days kept while offline; older counts are dropped rather than sent late. */
const KEEP_DAYS = 14;

/**
 * The queue with one more of `ev` today. Unknown events are ignored; a count stops at MAX_ADD, so a queue is always
 * one write the rules accept.
 * @param {StatQueue} q
 * @param {string} ev
 * @param {number} ts the time it happened
 * @returns {StatQueue}
 */
function addCount(q, ev, ts) {
  if (!EVENTS.includes(/** @type {StatEvent} */ (ev))) return q;
  const day = dk(ts),
    d = { ...(q[day] || {}) };
  d[ev] = Math.min(MAX_ADD, (d[ev] || 0) + 1);
  return { ...q, [day]: d };
}

/**
 * The queue without days older than KEEP_DAYS before `ts`, without anything that isn't a known event or a count.
 * @param {StatQueue} q
 * @param {number} ts now
 * @returns {StatQueue}
 */
function tidy(q, ts) {
  const oldest = dk(ts - KEEP_DAYS * 864e5),
    out = /** @type {StatQueue} */ ({});
  Object.keys(q || {}).forEach((day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < oldest) return;
    const d = {};
    EVENTS.forEach((ev) => {
      const n = q[day] && q[day][ev];
      if (Number.isInteger(n) && n > 0) d[ev] = Math.min(MAX_ADD, n);
    });
    if (Object.keys(d).length) out[day] = d;
  });
  return out;
}

/**
 * The body of one PATCH to `stats.json`: each count added on the server to what's there ({".sv": {"increment": n}}),
 * so devices never overwrite each other's counts. Null when there's nothing to send.
 * @param {StatQueue} q
 * @returns {Record<string, { '.sv': { increment: number } }> | null}
 */
function patchOf(q) {
  const body = {};
  Object.keys(q).forEach((day) =>
    Object.keys(q[day]).forEach((ev) => (body[`${day}/${ev}`] = { '.sv': { increment: q[day][ev] } })),
  );
  return Object.keys(body).length ? body : null;
}

/**
 * Puts counts that couldn't be sent back into the queue, next to any counted meanwhile.
 * @param {StatQueue} q
 * @param {StatQueue} back
 * @returns {StatQueue}
 */
function mergeCounts(q, back) {
  const out = { ...q };
  Object.keys(back).forEach((day) => {
    const d = { ...(out[day] || {}) };
    Object.keys(back[day]).forEach((ev) => (d[ev] = Math.min(MAX_ADD, (d[ev] || 0) + back[day][ev])));
    out[day] = d;
  });
  return out;
}

/**
 * What one opening of the app counts.
 * @param {{ installed: boolean, account: boolean, partsOff: boolean }} o
 * @returns {StatEvent[]}
 */
function openEvents(o) {
  return /** @type {StatEvent[]} */ (
    ['open', o.installed && 'open_app', o.account && 'open_account', o.partsOff && 'open_parts_off'].filter(Boolean)
  );
}

/* short column names for the stats table (npm run stats) */
const SHORT = {
  open: 'opened',
  open_app: 'installed',
  open_account: 'signed in',
  open_parts_off: 'parts off',
  routine_new: 'new routine',
  run_start: 'started',
  run_start_next: 'from Up next',
  run_done: 'finished',
};

/**
 * The counts as a text table: one row per day (newest first, days without counts included), one column per event,
 * and a total over all the days shown.
 * @param {Record<string, Record<string, number>> | null} data what's stored under `stats/`
 * @param {string} today the last day shown ('2026-12-10')
 * @param {number} days how many days back
 * @returns {string}
 */
function statsTable(data, today, days) {
  const cols = EVENTS.map((ev) => SHORT[ev]),
    keys = Array.from({ length: days }, (_, i) => dayAdd(today, -i)),
    rows = keys.map((k) => [k, ...EVENTS.map((ev) => String((data && data[k] && data[k][ev]) || 0))]),
    total = [
      'total',
      ...EVENTS.map((ev) => String(keys.reduce((a, k) => a + ((data && data[k] && data[k][ev]) || 0), 0))),
    ],
    all = [['day', ...cols], ...rows, total],
    w = all[0].map((_, i) => Math.max(...all.map((r) => r[i].length)));
  const line = (r) =>
    r
      .map((c, i) => (i ? c.padStart(w[i]) : c.padEnd(w[i])))
      .join('  ')
      .trimEnd();
  return [line(all[0]), ...rows.map(line), line(total)].join('\n');
}

export {
  STATS_DB,
  STATS_HOST,
  EVENTS,
  MAX_ADD,
  KEEP_DAYS,
  addCount,
  tidy,
  patchOf,
  mergeCounts,
  openEvents,
  statsTable,
};
