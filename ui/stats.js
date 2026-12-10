/* Usage counts (issue 129; what's counted is in core/stats.js): counts wait in rf2_stats and go to the database in one
   write when the app is opened and when it's put away. Only the live app sends them; Settings → About turns them off. */
import { STATS_DB, STATS_HOST, addCount, mergeCounts, openEvents, patchOf, tidy } from '../core/stats.js';
import { S } from './storage.js';

const KEY = 'rf2_stats';
const LIVE = location.hostname === STATS_HOST;

function load() {
  try {
    return tidy(JSON.parse(localStorage.getItem(KEY) || 'null'), Date.now());
  } catch (e) {
    return {};
  }
}
function save(q) {
  try {
    if (Object.keys(q).length) localStorage.setItem(KEY, JSON.stringify(q));
    else localStorage.removeItem(KEY);
  } catch (e) {} // storage full: a count is lost, nothing else
}

/** one more of an event (core/stats.js EVENTS) */
function count(ev) {
  if (S.stats === false) return;
  save(addCount(load(), ev, Date.now()));
}

let sending = false;
/* the queue goes out in one write; it leaves the queue first, so a second window or a quick reopen can't send it
   twice, and comes back if the write fails */
function sendCounts() {
  if (!LIVE || S.stats === false || sending || !navigator.onLine) return;
  const q = load(),
    body = patchOf(q);
  if (!body) return;
  save({});
  sending = true;
  fetch(`${STATS_DB}/stats.json`, {
    method: 'PATCH',
    body: JSON.stringify(body),
    keepalive: true, // still sent when the app is closed right after
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
    .then((r) => {
      // refused by the rules (4xx): sending it again wouldn't help, so it's dropped
      if (r.status >= 500) throw new Error(String(r.status));
    })
    .catch(() => save(mergeCounts(load(), q)))
    .finally(() => (sending = false));
}

/* the app was opened: count it, and send what's waiting once it has settled */
function countOpen(o) {
  openEvents(o).forEach(count);
  setTimeout(sendCounts, 3000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendCounts();
  });
}

/* Settings switch: off also drops what's waiting */
function statsSwitched(on) {
  if (!on) save({});
}

export { count, countOpen, sendCounts, statsSwitched };
