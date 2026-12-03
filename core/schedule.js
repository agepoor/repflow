/* When routines are planned: days of the week, parts of the day, today, up next and streaks.
   No DOM or browser UI: runs in any JavaScript engine. */
import { dayAdd, dk, weekStart } from './time.js';
/* part of the day: r.when = 'am' | 'mid' | 'pm'; none = anytime. Today is grouped by it; the clock only decides which part is current */
const WHEN = { am: 'Morning', mid: 'Midday', pm: 'Evening' },
  PARTS = ['am', 'mid', 'pm'],
  partOf = (r) => (WHEN[r.when] ? r.when : '');
/* when the parts start: META.parts = {mid, eve} in minutes after midnight (default 12:00 and 17:00) + ts; synced, the newest change wins.
   META.parts.off = the guidance is switched off: Today is one list again, no "now", no Up next, no Next on the done screen; routines keep their part */
const partsOnIn = (parts) => !(parts && parts.off);
function partTimes(parts) {
  const p = parts || {},
    m = +p.mid,
    e = +p.eve;
  return m > 0 && e > m && e < 1440 ? { mid: m, eve: e } : { mid: 720, eve: 1020 };
}
function partAt(parts, d = new Date()) {
  const t = partTimes(parts),
    n = d.getHours() * 60 + d.getMinutes();
  return n < t.mid ? 'am' : n < t.eve ? 'mid' : 'pm';
}
function inToday(r, d = new Date()) {
  const wd = d.getDay(),
    tk = dk(d.getTime());
  return (
    !r.archived && ((rDays(r).includes(wd) && !onDay(r, 'skip', tk)) || (onDay(r, 'add', tk) && !rDays(r).includes(wd)))
  );
}
const doneOnDay = (r, hist, tk = dk(Date.now())) => hist.some((h) => h.rid === r.id && dk(h.ts) === tk);
/* up next (label on the home screen, Next on the done screen): the first routine left for today (in your order) from the current part of the day, then Anytime, then earlier parts (missed), then later ones.
   Routines with No logging are never marked done, so they are left out */
function nextUp(list, hist, parts, d = new Date()) {
  const c = PARTS.indexOf(partAt(parts, d)),
    rk = (r) => {
      const w = partOf(r);
      if (!w) return 1;
      const i = PARTS.indexOf(w);
      return i === c ? 0 : i < c ? 2 : 3;
    };
  const l = list.filter((r) => inToday(r, d) && !r.nolog && !doneOnDay(r, hist, dk(d.getTime())));
  return (
    l
      .map((r, i) => [rk(r), i, r])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map((x) => x[2])[0] || null
  );
}
/* Up next's details (issue 204). todayCount: how many of today's routines are done so far, out of how many; routines
   with No logging are left out, as they never count as done. */
function todayCount(list, hist, d = new Date()) {
  const tk = dk(d.getTime()),
    l = list.filter((r) => inToday(r, d) && !r.nolog);
  return { done: l.filter((r) => doneOnDay(r, hist, tk)).length, total: l.length };
}
/* the day key of the last workout logged for this routine, or null when it was never done */
function lastDone(r, hist) {
  const ts = hist.reduce((m, h) => (h.rid === r.id && h.ts > m ? h.ts : m), -Infinity);
  return ts === -Infinity ? null : dk(ts);
}
/* this week (Monday on): on how many days it was done, out of the days it is planned; null without days, where a
   number per week means nothing */
function weekCount(r, hist, d = new Date()) {
  const planned = rDays(r).length;
  if (!planned) return null;
  const tk = dk(d.getTime()),
    from = weekStart(tk),
    days = new Set(hist.filter((h) => h.rid === r.id).map((h) => dk(h.ts)));
  return { done: [...days].filter((k) => k >= from && k <= tk).length, planned };
}
/* r.skip / r.add hold a list of date keys, so every skip and add of the week stays visible in the week view; kept for 14 days */
const dlist = (v) => (Array.isArray(v) ? v : []),
  onDay = (r, f, k) => dlist(r[f]).includes(k);
function setDay(r, f, on) {
  const tk = dk(Date.now()),
    min = dayAdd(tk, -14),
    l = dlist(r[f]).filter((k) => k !== tk && k >= min);
  if (on) l.push(tk);
  if (l.length) r[f] = l;
  else delete r[f];
}
/* days of the week: r.days = weekday numbers (0 = Sun … 6 = Sat), Monday first in the UI; none = anytime */
const DOW = [1, 2, 3, 4, 5, 6, 0],
  DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function rDays(r) {
  return Array.isArray(r.days) ? DOW.filter((d) => r.days.includes(d)) : [];
}
function daysTxt(r) {
  const d = rDays(r);
  if (d.length === 7) return 'Every day';
  const out = []; // three or more days in a row as a range: Mon–Fri
  for (let i = 0; i < d.length;) {
    let j = i;
    while (j + 1 < d.length && DOW.indexOf(d[j + 1]) === DOW.indexOf(d[j]) + 1) j++;
    out.push(
      j - i >= 2
        ? DN[d[i]] + '–' + DN[d[j]]
        : d
            .slice(i, j + 1)
            .map((x) => DN[x])
            .join(' · '),
    );
    i = j + 1;
  }
  return out.join(' · ');
}
/**
 * @typedef {object} WeekItem one routine on one day of the week view
 * @property {string} rid the routine's id
 * @property {'done' | 'open' | 'missed' | 'skipped' | 'nolog'} state done that day; planned and still to do (today or
 *   ahead); planned and not done on a past day; skipped; planned but with No logging, so never marked done
 * @property {boolean} added not on its usual days: added once, or done as an extra
 * @property {number} count workouts logged for it that day
 * @property {number} [at] when the last of them was logged (ms)
 */
/**
 * @typedef {object} WeekDay
 * @property {string} key the day (YYYY-MM-DD)
 * @property {'past' | 'today' | 'ahead'} when
 * @property {WeekItem[]} items by part of the day (morning first, anytime last), then in the routines' order;
 *   skipped ones at the end
 * @property {number} done how many of the routines that count are done
 * @property {number} total the routines that count: planned or done, not skipped and not No logging
 * @property {number} missed planned on a past day and not done
 * @property {number} skipped
 */
const PART_ORDER = { am: 0, mid: 1, pm: 2 };
/* This week (issue 190): per day, Monday first, what was planned (on its days, or added once), done, missed or skipped.
   A workout done on a day it wasn't planned counts as an extra; routines with No logging are listed but never counted,
   as they are never marked done. Pass the routines that aren't archived, in the user's order. */
/**
 * @param {Array<{id: string, days?: number[], when?: string, nolog?: boolean, skip?: string[], add?: string[]}>} routines
 * @param {Array<{rid: string, ts: number}>} hist
 * @param {string} today day key
 * @returns {WeekDay[]}
 */
function weekDays(routines, hist, today) {
  const start = weekStart(today),
    out = [];
  for (let i = 0; i < 7; i++) {
    const key = dayAdd(start, i),
      weekday = (i + 1) % 7,
      when = key < today ? 'past' : key === today ? 'today' : 'ahead',
      workouts = hist.filter((h) => dk(h.ts) === key),
      items = [];
    routines.forEach((r, order) => {
      const onItsDays = rDays(r).includes(weekday),
        done = workouts.filter((h) => h.rid === r.id),
        skipped = onItsDays && onDay(r, 'skip', key) && !done.length,
        planned = (onItsDays || onDay(r, 'add', key)) && !skipped;
      if (!planned && !skipped && !done.length) return;
      const state = done.length
        ? 'done'
        : skipped
          ? 'skipped'
          : r.nolog
            ? 'nolog'
            : when === 'past'
              ? 'missed'
              : 'open';
      /** @type {WeekItem} */
      const item = { rid: r.id, state, added: !onItsDays, count: done.length };
      if (done.length) item.at = Math.max(...done.map((h) => h.ts));
      items.push([skipped ? 1 : 0, PART_ORDER[partOf(r)] ?? 3, order, item]);
    });
    const list = items.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map((x) => x[3]),
      counted = list.filter((x) => x.state !== 'skipped' && x.state !== 'nolog');
    out.push({
      key,
      when,
      items: list,
      done: counted.filter((x) => x.state === 'done').length,
      total: counted.length,
      missed: counted.filter((x) => x.state === 'missed').length,
      skipped: list.filter((x) => x.state === 'skipped').length,
    });
  }
  return out;
}
/* a day's counts in words, for its row: "2 of 3 · 1 missed", "3 planned" ahead, "Rest day" without routines */
/**
 * @param {WeekDay} day
 * @returns {string}
 */
function dayLine(day) {
  const parts = [];
  if (day.total) parts.push(day.when === 'ahead' ? `${day.total} planned` : `${day.done} of ${day.total}`);
  if (day.missed) parts.push(`${day.missed} missed`);
  if (day.skipped) parts.push(`${day.skipped} skipped`);
  if (!parts.length) parts.push(day.items.length ? 'No logging' : 'Rest day');
  return parts.join(' · ');
}
function streakOf(list) {
  const days = new Set(list.filter((h) => h.streak !== false).map((h) => dk(h.ts))),
    today = dk(Date.now());
  let cur = 0,
    k = days.has(today) ? today : dayAdd(today, -1);
  while (days.has(k)) {
    cur++;
    k = dayAdd(k, -1);
  }
  let best = 0,
    run = 0,
    prev = null;
  [...days].sort().forEach((d) => {
    run = prev && dayAdd(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  });
  return { cur, best, today: days.has(today) };
}
export {
  WHEN,
  PARTS,
  partOf,
  partsOnIn,
  partTimes,
  partAt,
  doneOnDay,
  nextUp,
  inToday,
  todayCount,
  lastDone,
  weekCount,
  onDay,
  setDay,
  DOW,
  DN,
  rDays,
  daysTxt,
  weekDays,
  dayLine,
  streakOf,
};
