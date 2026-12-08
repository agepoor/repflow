/* History & streaks, import/export. */
import { does } from './actions.js';
import { isNewer, mig, norm, uid } from '../core/routine.js';
import { streakOf } from '../core/schedule.js';
import { dayAdd, dk, kd, mmss, weekStart } from '../core/time.js';
import { COLORS, esc, nsTag, plural, svgi, toast } from './html.js';
// The shared data keeps its short names for now (H: history, HDEL: removed workouts, R: routines, S: settings):
// they are renamed in storage.js and every module that uses them at once, in a later step of #71.
import { H, HDEL, R, S, persist, saveH, setH, setS } from './storage.js';
import { scheduleSync } from './sync.js';
import { renderList, show } from './views.js';

function streaks(list = H) {
  return streakOf(list);
}
function logWorkout(e) {
  const before = streaks().best;
  if (!H.some((h) => h.id === e.id) && !HDEL[e.id]) {
    H.push(e);
    saveH();
    scheduleSync();
  }
  const st = streaks();
  return { ...st, newBest: st.cur > 1 && st.cur > before };
}
function updHistBtn() {
  const b = document.getElementById('histBtn');
  if (!b) return;
  const st = streaks();
  b.classList.toggle('on', st.today);
  b.innerHTML = svgi('flame', 20) + (st.cur ? `<b>${st.cur}</b>` : '');
  b.title = st.cur ? `${st.cur}-day streak · History` : 'History';
}
function openHist() {
  renderHist();
  show('hist');
}
function delHist(id) {
  if (!confirm('Remove this workout from your history?')) return;
  HDEL[id] = Date.now();
  setH(H.filter((h) => h.id !== id));
  saveH();
  scheduleSync();
  renderHist();
  updHistBtn();
}

/* History (Focus, issue 190): three figures (streak, sessions, total time), the last weeks as a heatmap, and the workouts
   under a heading per day, newest first. A workout opens to show its details and Remove. */
function renderHist() {
  const today = dk(Date.now());
  histBody.innerHTML =
    histStats() +
    heatmap(today) +
    (H.length
      ? workoutList(today)
      : '<p class="muted hnone">No workouts yet. Finish a routine and it shows up here.</p>');
}
// all the time logged, as "9h 40" or "40 min"
function totalTime(sec) {
  const min = Math.round(sec / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}`;
}
function histStats() {
  const stat = (value, label) => `<div class="hstat"><b>${value}</b><span>${label}</span></div>`;
  return (
    '<div class="hstats">' +
    stat(streaks().cur, 'day streak') +
    stat(H.length, H.length === 1 ? 'session' : 'sessions') +
    stat(totalTime(H.reduce((sum, h) => sum + (h.dur || 0), 0)), 'total') +
    '</div>'
  );
}
const HEAT_WEEKS = 15; // fits a phone's width with squares large enough to see
// a square per day, darker with more workouts; days with only Log only workouts (not counted for streaks) apart
function heatmap(today, weeks = HEAT_WEEKS) {
  const perDay = {},
    countsForStreak = {};
  H.forEach((h) => {
    const key = dk(h.ts);
    perDay[key] = (perDay[key] || 0) + 1;
    if (h.streak !== false) countsForStreak[key] = true;
  });
  const start = dayAdd(weekStart(today), -(weeks - 1) * 7);
  let cells = '',
    days = 0,
    logOnlyDays = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const key = dayAdd(start, i),
      count = perDay[key] || 0,
      logOnly = count > 0 && !countsForStreak[key];
    if (count) days++;
    if (logOnly) logOnlyDays++;
    cells += heatCell(key, today, count, logOnly);
  }
  const levels = '<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i>';
  return (
    `<div class="heat" role="img" aria-label="Last ${weeks} weeks: workouts on ${plural(days, 'day')}">${cells}</div>` +
    `<div class="legend" aria-hidden="true">Less ${levels} More${logOnlyDays ? '<i class="lo"></i> Log only' : ''}</div>`
  );
}
function heatCell(key, today, count, logOnly) {
  const level = key > today ? 'fut' : logOnly ? 'lo' : count >= 3 ? 'l3' : count === 2 ? 'l2' : count ? 'l1' : '';
  const title = `${key}: ${plural(count, 'workout')}${logOnly ? ' (log only)' : ''}`;
  return `<i class="${level}${key === today ? ' today' : ''}" title="${title}"></i>`;
}
// the last 100 workouts, under a heading per day
function workoutList(today) {
  const yesterday = dayAdd(today, -1),
    dayName = (key) =>
      key === today
        ? 'Today'
        : key === yesterday
          ? 'Yesterday'
          : key > dayAdd(today, -7)
            ? kd(key).toLocaleDateString('en', { weekday: 'long' })
            : kd(key).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short' });
  let html = '',
    lastDay = '';
  [...H]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 100)
    .forEach((h) => {
      const key = dk(h.ts);
      if (key !== lastDay) {
        html += (lastDay ? '</div>' : '') + `<h3 class="hday">${dayName(key)}</h3><div class="hlist">`;
        lastDay = key;
      }
      html += workoutRow(h);
    });
  return html + '</div>';
}
// a workout: time, its routine's dot and name, how long; opened, what was done and Remove
function workoutRow(h) {
  const bits = [plural(h.rounds, 'round')];
  if (h.reps) bits.push(`${h.reps} reps`);
  if (h.calls) bits.push(`${h.calls} combos`);
  if (h.streak === false) bits.push(nsTag('log only', 'Logged, not counted for streak', 12));
  return (
    '<details class="hitem">' +
    '<summary>' +
    `<span class="htime">${new Date(h.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>` +
    `<i class="wdot on" style="--c:${COLORS[h.color] || COLORS.blue}"></i>` +
    `<b class="ell" title="${esc(h.name)}">${esc(h.name)}</b><span class="hdur">${mmss(h.dur)}</span>` +
    '</summary>' +
    `<div class="hmore"><span class="muted">${bits.join(' · ')}</span>` +
    `<button class="ghost danger ib" ${does('click:delHist', h.id)}>${svgi('trash', 16)}Remove</button></div>` +
    '</details>'
  );
}

function exportAll() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ routines: R, settings: S, history: H }, null, 2)], { type: 'application/json' }),
  );
  link.download = 'punchpace-routines.json';
  link.click();
}
function importAll(input) {
  const file = input.files[0];
  if (!file) return;
  file.text().then((text) => {
    try {
      const data = JSON.parse(text);
      const list = data.routines || data;
      let later = 0;
      (Array.isArray(list) ? list : [list]).forEach((r) => {
        if (!r || typeof r !== 'object') return;
        // from a newer version: kept exactly as it is, only with an id of its own here
        if (isNewer(r)) {
          later++;
          const x = { ...r, id: uid() };
          delete x.upd;
          R.push(x);
          return;
        }
        r = mig(r);
        r.id = uid();
        r = norm({ ...r, blocks: (r.blocks || []).map((b) => ({ ...b, id: uid() })) });
        delete r.upd;
        R.push(r);
      });
      if (data.settings) setS({ ...S, ...data.settings });
      if (Array.isArray(data.history)) {
        const ids = new Set(H.map((h) => h.id));
        data.history.forEach((h) => {
          if (h && h.id && !ids.has(h.id) && !HDEL[h.id]) H.push(h);
        });
        H.sort((a, b) => a.ts - b.ts);
        saveH();
      }
      persist();
      renderList();
      if (later)
        toast(
          `${later} routine${later > 1 ? 's come' : ' comes'} from a newer version of PunchPace: kept as ${later > 1 ? 'they are' : 'it is'}. Update the app to change or start ${later > 1 ? 'them' : 'it'}.`,
        );
    } catch (e) {
      alert('Invalid file');
    }
  });
  input.value = '';
}
export { heatmap, streaks, logWorkout, updHistBtn, openHist, delHist, renderHist, exportAll, importAll };
