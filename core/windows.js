/* What a change to this device's storage, made by another window of the app (a browser tab or the installed app),
   means for this window. Each window keeps the data in memory and saves it whole, so one that holds an old copy
   would write deleted routines back or upload them to the next account that signs in. Also which window plays a
   running workout (#79). No DOM: runs in Node. */
import { runDevice } from './engine.js';

/* written when this device's data is cleared (Reset all, Delete account with its box ticked, Sign out and clear,
   switching to another account's data only), so the other windows start over from what's stored now */
const WIPE_KEY = 'rf2_wipe';
const DATA_KEYS = ['rf2_routines', 'rf2_set', 'rf2_meta', 'rf2_hist', 'rf2_hdel'];
const SYNC_KEYS = ['rf2_sync', 'rf2_synced'];

/* 'wipe': start over (reload); 'data': read routines, settings and history again; 'sync': read what's known to be
   synced again; null: nothing this window keeps in memory. key is null when another window cleared all storage */
function storageChange(key) {
  if (key === null || key === WIPE_KEY) return 'wipe';
  if (DATA_KEYS.includes(key)) return 'data';
  if (SYNC_KEYS.includes(key)) return 'sync';
  return null;
}

/* the keys this app owns among a storage area's keys: rf2_* and the old v1 rf_* (storage.js copies those back in when
   rf2_routines is missing, so clearing only rf2_* would bring v1 routines back). Other sites' keys on the same origin stay */
const appKeys = (keys) => keys.filter((k) => typeof k === 'string' && (k.startsWith('rf2_') || k.startsWith('rf_')));

/* A running workout across windows (#79). The windows of a browser share the device code (rf2_dev), so the account's
   run record (by) can't tell them apart. Each window also has a code of its own (rf2_win, in sessionStorage so a reload
   keeps it), and the window that plays is w: kept on this device only, in rf2_run and the messages between windows,
   never in the account. A window plays only when its device is the controller and w is this window. */

/** @typedef {{ sid?: string, by?: string, dn?: string, w?: string | null, u?: number, end?: string | null }} RunRef */

/**
 * does window win of device dev play workout v?
 * @param {RunRef | null} v @param {string} dev @param {string} win
 */
const playsHere = (v, dev, win) => !!(v && dev && win && v.by === dev && v.w === win);

/**
 * on opening or reloading a window (win), what to do with the workout this device saved (d):
 * - 'play' it here: this window saved it and the browser says it reloaded (reload), or it's from before windows had
 *   codes;
 * - 'keep' it for the window that plays it (live: what another open window says it plays, or null): Home shows it;
 * - 'follow' it, silently, with Play here: nobody answered, and it isn't this window reloading. Its window may be
 *   closed, or only slow to answer and still playing: in the background, or the tab this one is a duplicate of (a
 *   duplicate has its code). Taking the sound without a tap would play the workout twice (#79);
 * - 'drop' it: it ended, is from another device or is over 12 hours old.
 * @param {RunRef | null} d @param {string} dev @param {string} win @param {boolean} reload
 * @param {RunRef | null} live @param {number} now
 * @returns {'play' | 'follow' | 'keep' | 'drop'}
 */
function restoreAs(d, dev, win, reload, live, now) {
  if (!d || !d.sid || d.end || d.by !== dev || now - (+d.u || 0) > 12 * 3600e3) return 'drop';
  if (live) return 'keep';
  return !d.w || (d.w === win && reload) ? 'play' : 'follow';
}

/**
 * is this page (me) a copy of the page that sent message m? Both have the same window code: a duplicated tab copies it.
 * Each page also has an id of its own (i) and the time it opened (b), which aren't copied; the younger page is the
 * copy, takes a new code and goes quiet. Late answers (a window in the background) are caught this way too
 * @param {{ win: string, i: string, b: number }} me @param {{ s?: string, i?: string, b?: number } | null} m
 */
function isCopy(me, m) {
  if (!m || !m.s || m.s !== me.win || !m.i || m.i === me.i) return false;
  const b = +m.b || 0;
  return b < me.b || (b === me.b && m.i < me.i);
}

/**
 * of the workouts this window knows run elsewhere (another window's, the account's), the one to show: the latest
 * change wins, and on a tie another window's, which knows which window plays it
 * @template {RunRef} T
 * @param {(T | null)[]} vs in order of preference
 * @returns {T | null}
 */
function latest(vs) {
  let best = null;
  for (const v of vs) if (v && (!best || (+v.u || 0) > (+best.u || 0))) best = v;
  return best;
}

/**
 * where workout v plays, as the user reads it after "Live" or "Sound", seen from window me ({id, name, win}).
 * A workout of this device without a window that plays it (closed, or unknown when it came from the account) is
 * on this device
 * @param {RunRef} v @param {{ id: string, name: string, win?: string }} me
 */
function runWhere(v, me) {
  if (v.by && v.by === me.id) return v.w && me.win && v.w !== me.win ? 'in another window' : 'on this device';
  return `on ${runDevice(v, me)}`;
}

export { DATA_KEYS, WIPE_KEY, appKeys, isCopy, latest, playsHere, restoreAs, runWhere, storageChange };
