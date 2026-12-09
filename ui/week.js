/* Week view (Focus, issue 190): a week as one list of days, Monday to Sunday. This week marks today (open) and greys
   the days ahead; ‹ › step back to earlier weeks, which show only what was done (weekDays says why). A day shows a dot
   per routine in its colour (filled: done, empty: not done) and its counts in words; open, it lists the routines. A
   legend at the bottom names the colours. What each day holds comes from weekDays in core/schedule.js. */
import { does } from './actions.js';
import { WHEN, dayLine, heatLevels, partOf, streakOf, weekDays } from '../core/schedule.js';
import { dayAdd, dk, kd, weekStart } from '../core/time.js';
import { heatmap } from './history.js';
import { COLORS, esc, svgi } from './html.js';
// The shared data keeps its short names for now (H: history, R: routines): they are renamed in storage.js and every
// module that uses them at once, in a later step of #71.
import { H, R } from './storage.js';
import { show } from './views.js';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* the days opened or closed by hand, so a redraw (a sync, coming back from the editor) keeps them as they were; today
   is open unless it was closed. The keys are dates, so a new day starts fresh. */
const opened = {};
function wkDay(el, key) {
  opened[key] = el.open;
}
// which week is shown: 0 this week, -1 last week, …; opening the view starts at this week
let shift = 0;
function openWeek() {
  shift = 0;
  renderWeek();
  show('week');
}
// ‹ and ›: a week back or forward, never past this week or before the first workout
function wkWeek(step) {
  shift = Math.min(0, shift + step);
  renderWeek();
}
function renderWeek() {
  const today = dk(Date.now()),
    start = dayAdd(weekStart(today), shift * 7),
    first = H.length ? weekStart(dk(Math.min(...H.map((h) => h.ts)))) : weekStart(today),
    active = R.filter((r) => !r.archived),
    byId = Object.fromEntries(active.map((r) => [r.id, r])),
    days = weekDays(active, H, today, start);
  weekTitle.textContent = shift === 0 ? 'This week' : shift === -1 ? 'Last week' : `${-shift} weeks ago`;
  // the dates and streak from the content's left edge, ‹ and › together at its right edge
  weekSub.innerHTML =
    `<span>${weekLine(start, today)}</span>` +
    `<button class="ghost wstep prev" ${does('click:wkWeek', -1)} aria-label="Earlier week"${start <= first ? ' disabled' : ''}>${svgi('right', 20)}</button>` +
    `<button class="ghost wstep" ${does('click:wkWeek', 1)} aria-label="Later week"${shift === 0 ? ' disabled' : ''}>${svgi('right', 20)}</button>`;
  weekBody.innerHTML =
    `<div class="wdays">${days.map((d) => dayRow(d, byId)).join('')}</div>` + legend(active, days, shift === 0);
}

// "16 – 22 Nov", both months when the week spans two; this week adds the streak. Short month names, so it fits on one
// line beside ‹ › on a phone
function weekLine(start, today) {
  const from = kd(start),
    to = kd(dayAdd(start, 6)),
    month = (d) => d.toLocaleDateString('en', { month: 'short' }),
    range =
      from.getMonth() === to.getMonth()
        ? `${from.getDate()} – ${to.getDate()} ${month(to)}`
        : `${from.getDate()} ${month(from)} – ${to.getDate()} ${month(to)}`,
    streak = start === weekStart(today) ? streakOf(H).cur : 0;
  return range + (streak ? ` · streak ${streak} day${streak > 1 ? 's' : ''}` : '');
}

// a routine as the week shows it: the routine itself, or for one that is gone, its name and colour from the workout
const look = (item, byId) => byId[item.rid] || { id: null, name: item.name || 'Removed routine', color: item.color };
// a dot in the routine's colour: filled when done, a ring when not (the day's line says the same in words)
const dot = (r, done) => `<i class="wdot${done ? ' on' : ''}" style="--c:${COLORS[r.color] || COLORS.blue}"></i>`;

function dayRow(day, byId) {
  const d = kd(day.key),
    isOpen = opened[day.key] ?? day.when === 'today',
    // the date first, in a column of its own, so the dates line up and the names start on one line whatever their
    // length; today says so instead of its weekday: in Monday-to-Sunday order the place shows which day it is
    name = `<b><span class="wdate">${d.getDate()}</span>${day.when === 'today' ? 'Today' : WEEKDAY[d.getDay()]}</b>`,
    // skipped and No logging ones have no dot: they aren't to do, so they would only ever be an empty ring
    dots = day.items
      .filter((x) => x.state !== 'skipped' && x.state !== 'nolog')
      .map((x) => dot(look(x, byId), x.state === 'done'))
      .join(''),
    classes = `wday ${day.when}`;
  // a rest day has nothing to open: a plain row, without the chevron
  if (!day.items.length)
    return `<div class="${classes} rest"><div class="wsum">${name}<span class="wline">${dayLine(day)}</span></div></div>`;
  return (
    `<details class="${classes}"${isOpen ? ' open' : ''} ${does('toggle:wkDay', day.key)}>` +
    `<summary class="wsum">${name}${dots ? `<span class="wdots" aria-hidden="true">${dots}</span>` : ''}` +
    `<span class="wline">${dayLine(day)}</span>${svgi('down', 18)}</summary>` +
    `<ul class="witems">${day.items.map((x) => itemRow(x, look(x, byId))).join('')}</ul>` +
    '</details>'
  );
}

// a routine on that day: its dot and name (tap to open it in the editor), then what it is that day. A routine that is
// gone can't be opened: the same row, as text
function itemRow(item, r) {
  const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    part = WHEN[partOf(r)] || 'Anytime',
    what = {
      done: `Done ${item.at ? time(item.at) : ''}${item.count > 1 ? ` · ×${item.count}` : ''}`,
      open: item.added ? `Added · ${part}` : part,
      missed: 'Missed',
      skipped: 'Skipped',
      nolog: 'No logging',
    }[item.state],
    inner =
      (item.state === 'skipped' || item.state === 'nolog'
        ? '<i class="wdot none"></i>'
        : dot(r, item.state === 'done')) +
      `<span class="wname ell" title="${esc(r.name)}">${esc(r.name)}</span><span class="wwhat">${what}</span>`;
  return (
    `<li class="witem ${item.state}">` +
    (r.id
      ? `<button type="button" class="wrow tap" ${does('click:openEditor', r.id, 'week')}>${inner}</button>`
      : `<span class="wrow">${inner}</span>`) +
    '</li>'
  );
}

// the routines of the week, one per line in their colours, then what a filled and an empty dot mean (an earlier week
// shows only done ones, so only Done)
function legend(active, days, thisWeek) {
  const seen = new Map();
  days.forEach((d) => d.items.forEach((x) => seen.set(x.rid, x)));
  const byId = Object.fromEntries(active.map((r) => [r.id, r])),
    routines = [
      ...active.filter((r) => seen.has(r.id)),
      ...[...seen.values()].filter((x) => !byId[x.rid]).map((x) => look(x, byId)),
    ];
  if (!routines.length)
    return thisWeek
      ? '<p class="muted wempty">No routines planned this week. Set a routine’s days in its settings.</p>'
      : '<p class="muted wempty">No workouts this week.</p>';
  return (
    '<div class="wlegend">' +
    `<ul class="wlnames">${routines.map((r) => `<li>${dot(r, true)}<span class="ell" title="${esc(r.name)}">${esc(r.name)}</span></li>`).join('')}</ul>` +
    '<ul class="wlkey"><li><i class="wdot on key"></i>Done</li>' +
    (thisWeek ? '<li><i class="wdot key"></i>Not done</li>' : '') +
    '</ul></div>'
  );
}
/* Home's right-hand column on a wide screen (issue 193): this week as a strip of days, Monday to Sunday, each filled
   in the heatmap's shade for what was done that day (issue 251: the same colour as its square below; today marked, the
   days ahead greyed, as in the week), and the last 12 weeks as
   History's heatmap. Each opens its own view. Only shown from 72em wide (styles.css) */
const SIDE_WEEKS = 12;
function homeSide() {
  const today = dk(Date.now()),
    start = weekStart(today),
    level = heatLevels(H);
  const days = [...Array(7)].map((_, i) => dayAdd(start, i)),
    done = days.filter((k) => level(k)).length,
    streak = streakOf(H).cur,
    from = dayAdd(start, -(SIDE_WEEKS - 1) * 7),
    sessions = H.filter((h) => dk(h.ts) >= from).length,
    head = (title, aside) => `<h3 class="sech hsh"><span>${title}</span><span class="hsx">${aside}</span></h3>`;
  const day = (k) =>
    `<span aria-hidden="true" class="hsd${level(k) ? ` on ${level(k)}` : ''}${k === today ? ' today' : k > today ? ' ahead' : ''}"><i></i>${WEEKDAY[kd(k).getDay()][0]}</span>`;
  return (
    '<section class="hsec">' +
    head('This week', streak ? `streak ${streak} day${streak > 1 ? 's' : ''}` : '') +
    `<button type="button" class="hsweek tap" ${does('click:openWeek')}><span class="sr">This week: workouts on ${done} of 7 days</span>${days.map(day).join('')}</button>` +
    '</section><section class="hsec">' +
    head(`Last ${SIDE_WEEKS} weeks`, `${sessions} session${sessions === 1 ? '' : 's'}`) +
    `<button type="button" class="hsheat tap" ${does('click:openHist')}><span class="sr">History: ${sessions} session${sessions === 1 ? '' : 's'} in the last ${SIDE_WEEKS} weeks</span><span aria-hidden="true">${heatmap(today, SIDE_WEEKS)}</span></button>` +
    '</section>'
  );
}
export { homeSide, wkDay, wkWeek, openWeek, renderWeek };
