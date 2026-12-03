/* Week view (Focus, issue 190): this week as one list of days, today open on top, then the days ahead, then the days
   before, newest first. A day shows a dot per routine in its colour (filled: done, empty: not done) and its counts in
   words; open, it lists the routines. A legend at the bottom names the colours. What each day holds comes from
   weekDays in core/schedule.js. */
import { does } from './actions.js';
import { WHEN, dayLine, partOf, streakOf, weekDays } from '../core/schedule.js';
import { dayAdd, dk, kd, weekStart } from '../core/time.js';
import { COLORS, esc, svgi } from './html.js';
// The shared data keeps its short names for now (H: history, R: routines): they are renamed in storage.js and every
// module that uses them at once, in a later step of #71.
import { H, R } from './storage.js';
import { show } from './views.js';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/* the days opened or closed by hand, so a redraw (a sync, coming back from the editor) keeps them as they were; today
   is open unless it was closed. Cleared on a new day, as the keys are dates. */
const opened = {};
function wkDay(el, key) {
  opened[key] = el.open;
}
function openWeek() {
  renderWeek();
  show('week');
}
function renderWeek() {
  const today = dk(Date.now()),
    active = R.filter((r) => !r.archived),
    byId = Object.fromEntries(active.map((r) => [r.id, r])),
    days = weekDays(active, H, today),
    order = [
      ...days.filter((d) => d.when === 'today'),
      ...days.filter((d) => d.when === 'ahead'),
      ...days.filter((d) => d.when === 'past').reverse(),
    ];
  weekSub.textContent = weekLine(today);
  weekBody.innerHTML = `<div class="wdays">${order.map((d) => dayRow(d, byId)).join('')}</div>` + legend(active, days);
}

// "16 – 22 November · streak 5 days"; both months when the week spans two
function weekLine(today) {
  const start = kd(weekStart(today)),
    end = kd(dayAdd(weekStart(today), 6)),
    month = (d) => d.toLocaleDateString('en', { month: 'long' }),
    range =
      start.getMonth() === end.getMonth()
        ? `${start.getDate()} – ${end.getDate()} ${month(end)}`
        : `${start.getDate()} ${month(start)} – ${end.getDate()} ${month(end)}`,
    streak = streakOf(H).cur;
  return range + (streak ? ` · streak ${streak} day${streak > 1 ? 's' : ''}` : '');
}

// a dot in the routine's colour: filled when done, a ring when not (the day's line says the same in words)
const dot = (r, done) => `<i class="wdot${done ? ' on' : ''}" style="--c:${COLORS[r.color]}"></i>`;

function dayRow(day, byId) {
  const isOpen = opened[day.key] ?? day.when === 'today',
    name = day.when === 'today' ? 'Today' : WEEKDAY[kd(day.key).getDay()],
    // skipped and No logging ones have no dot: they aren't to do, so they would only ever be an empty ring
    dots = day.items
      .filter((x) => x.state !== 'skipped' && x.state !== 'nolog')
      .map((x) => dot(byId[x.rid], x.state === 'done'))
      .join(''),
    today = day.when === 'today' ? ' today' : '';
  // a rest day has nothing to open: a plain row, without the chevron
  if (!day.items.length)
    return `<div class="wday rest${today}"><div class="wsum"><b>${name}</b><span class="wline">${dayLine(day)}</span></div></div>`;
  return (
    `<details class="wday${today}"${isOpen ? ' open' : ''} ${does('toggle:wkDay', day.key)}>` +
    `<summary class="wsum"><b>${name}</b><span class="wdots" aria-hidden="true">${dots}</span>` +
    `<span class="wline">${dayLine(day)}</span>${svgi('down', 18)}</summary>` +
    `<ul class="witems">${day.items.map((x) => itemRow(x, byId[x.rid])).join('')}</ul>` +
    '</details>'
  );
}

// a routine on that day: its dot and name (tap to open it in the editor), then what it is that day
function itemRow(item, r) {
  const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    part = WHEN[partOf(r)] || 'Anytime',
    what = {
      done: `Done ${item.at ? time(item.at) : ''}${item.count > 1 ? ` · ×${item.count}` : ''}`,
      open: item.added ? `Added · ${part}` : part,
      missed: 'Missed',
      skipped: 'Skipped',
      nolog: 'No logging',
    }[item.state];
  return (
    `<li class="witem ${item.state}">` +
    `<button type="button" class="tap" ${does('click:openEditor', r.id, 'week')}>` +
    (item.state === 'skipped' || item.state === 'nolog' ? '<i class="wdot none"></i>' : dot(r, item.state === 'done')) +
    `<span class="wname">${esc(r.name)}</span><span class="wwhat">${what}</span></button></li>`
  );
}

// the routines this week in their colours, then what a filled and an empty dot mean
function legend(active, days) {
  const ids = new Set(days.flatMap((d) => d.items.map((x) => x.rid))),
    routines = active.filter((r) => ids.has(r.id));
  if (!routines.length)
    return '<p class="muted wempty">No routines planned this week. Set a routine’s days in its settings.</p>';
  return (
    '<div class="wlegend">' +
    `<ul class="wlnames">${routines.map((r) => `<li>${dot(r, true)}${esc(r.name)}</li>`).join('')}</ul>` +
    '<ul class="wlkey"><li><i class="wdot on key"></i>Done</li><li><i class="wdot key"></i>Not done</li></ul>' +
    '</div>'
  );
}
export { wkDay, openWeek, renderWeek };
