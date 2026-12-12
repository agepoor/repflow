/* Home screen (today), the Routines page, routing between views, parts of the day (Settings) and press and hold to
   reorder. */
import { does } from './actions.js';
import { isNewer } from '../core/routine.js';
import {
  DN,
  PARTS,
  WHEN,
  daysTxt,
  lastDone,
  nextUp,
  onDay,
  partAt,
  partOf,
  partTimes,
  partsOnIn,
  rDays,
  setDay,
  todayCount,
  weekCount,
} from '../core/schedule.js';
import { build } from '../core/steps.js';
import { dayWords, dk, fmt, hhmm } from '../core/time.js';
import { autoT, autosave, cur, fillEditor, openEditor, readHead, saveRoutine, setCur, vfAll } from './editor.js';
import { openHist, updHistBtn } from './history.js';
import { layerOff, layerPop } from './outline.js';
import { homeSide, openWeek, renderWeek } from './week.js';
import { NEWER, esc, nsTag, rc, svgi, toast } from './html.js';
import { MINI, X, minRun, miniTx, stopRun } from './runner.js';
import { openSettings, switchRow } from './settings.js';
import { buzz } from './sound.js';
import { H, META, R, S, persist, saveRaw, setR, store } from './storage.js';
import { banner, liveElsewhere, scheduleSync } from './sync.js';
let ROUTING = false;
let AFTER = null; // the view whose address is set once a history step has come off (show)
/* Keyboard and screen reader (issue 131): a view that opens moves focus to its heading, so a screen reader starts reading
   there. Back on Home or the Routines page, focus returns to the button that left it, found again by its action as
   the list is redrawn. */
let BACK = null;
// whether the last thing used was the keyboard: focus put back after a mouse or a finger shows no ring (Firefox draws
// one for any focus from a script), so a row clicked open doesn't come back marked (issue 272)
let keyed = false;
addEventListener('keydown', () => (keyed = true), true);
addEventListener('pointerdown', () => (keyed = false), true);
function remember() {
  const el = document.activeElement,
    v = el && el.closest && el.closest('#lib, #routines');
  if (v && el.dataset && el.dataset.on) BACK = { v: v.id, on: el.dataset.on, args: el.dataset.args || '' };
}
function refocus(v = 'lib') {
  const b = BACK && BACK.v === v ? BACK : null;
  BACK = null;
  if (!b) return false;
  const el = [...document.querySelectorAll(`#${v} [data-on]`)].find(
    (e) => e.dataset.on === b.on && (e.dataset.args || '') === b.args,
  );
  // focusVisible: a browser without it ignores it
  if (el && el.offsetParent) el.focus({ preventScroll: true, focusVisible: keyed });
  return !!el;
}
function focusHeading(v) {
  const h = document.querySelector(`#${v} h1, #${v} h2`);
  if (!h) return;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
}
function routeOf(v) {
  return v === 'hist'
    ? '#/history'
    : v === 'week'
      ? '#/week'
      : v === 'set'
        ? '#/settings'
        : v === 'routines'
          ? '#/routines'
          : v === 'edit' && cur
            ? cur._new
              ? '#/new'
              : '#/edit/' + cur.id
            : '#/';
}
function show(v) {
  const from = (document.querySelector('.view.on') || {}).id;
  if ((from === 'lib' || from === 'routines') && v !== from) remember();
  if ((v === 'lib' || v === 'routines') && document.getElementById('list')) renderList();
  if (v === 'edit') eTitle.textContent = cur && cur._new ? 'New routine' : 'Edit routine';
  document.querySelectorAll('.view').forEach((e) => e.classList.toggle('on', e.id === v));
  // the side bar (issue 193) marks where you are; a routine open in the editor belongs to Routines
  document.querySelectorAll('#side [data-v]').forEach((b) => {
    if (b.dataset.v === (v === 'edit' ? 'routines' : v)) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  scrollTo(0, 0);
  if (v !== from) v === 'lib' ? refocus() : (v === 'routines' && refocus(v)) || focusHeading(v);
  if (v !== 'edit') sessionStorage.removeItem('rf2_draft');
  else vfAll(); // back in the editor: voice notes with the latest settings and what the voice learned
  if (ROUTING) return;
  // leaving the editor with a sheet's or Routine settings' step still in the history (issue 182): that comes off first
  if (from === 'edit' && v !== 'edit' && layerOff()) {
    ROUTING = true;
    AFTER = v;
    history.back();
  } else setRoute(v);
}
// the address for view v: a step in the browser history, so Back goes where you were
function setRoute(v) {
  const h = routeOf(v),
    st = history.state && history.state.rf;
  if (v === 'lib') {
    if (st) {
      ROUTING = true;
      history.back();
    } else if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
  } else if (location.hash !== h) {
    st ? history.replaceState({ rf: 1 }, '', h) : history.pushState({ rf: 1 }, '', h);
  }
}
function saveDraft() {
  if (cur && !isNewer(cur) && document.getElementById('edit').classList.contains('on')) {
    if (autoT) autosave();
    try {
      readHead();
      store(sessionStorage, 'rf2_draft', JSON.stringify(cur));
    } catch (e) {}
  }
}
function route() {
  const h = location.hash || '#/',
    view = (document.querySelector('.view.on') || {}).id;
  let d = null;
  try {
    d = JSON.parse(sessionStorage.getItem('rf2_draft') || 'null');
  } catch (e) {}
  ROUTING = true;
  try {
    let m;
    if (h === '#/history') openHist();
    else if (h === '#/week') openWeek();
    else if (h === '#/settings') openSettings();
    else if (h === '#/routines') view === 'edit' && cur ? saveRoutine(false) : openRoutines();
    else if ((m = h.match(/^#\/edit\/(.+)$/)) && R.find((r) => r.id === m[1])) {
      if (view !== 'edit' || !cur || cur.id !== m[1]) {
        if (d && d.id === m[1]) {
          setCur(d);
          fillEditor();
          show('edit');
        } else openEditor(m[1]);
      }
    } else if (h === '#/new' && d && d._new) {
      setCur(d);
      fillEditor();
      show('edit');
    } else {
      if (view === 'edit' && cur) saveRoutine(false);
      else show('lib');
      if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');
    }
  } finally {
    ROUTING = false;
  }
}
function initHistoryNav() {
  addEventListener('popstate', () => {
    if (layerPop()) return; // Back closed a sheet or Routine settings and stays in the editor
    if (ROUTING) {
      ROUTING = false;
      if (AFTER) {
        const v = AFTER;
        AFTER = null;
        setRoute(v);
      }
      return;
    }
    if (run.classList.contains('on')) {
      if (X && X.steps) minRun(true);
      else {
        ROUTING = true;
        stopRun();
        ROUTING = false;
      }
    }
    route();
  }); // Back minimizes a running workout
}
const partsOn = () => partsOnIn(META.parts);
function partT() {
  return partTimes(META.parts);
}
const clk = (n) =>
  new Date(2000, 0, 1, Math.floor(n / 60), n % 60).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); // shown: the device's clock format, like the time fields
function partTxt(w) {
  const t = partT();
  return w === 'am'
    ? 'until ' + clk(t.mid)
    : w === 'mid'
      ? clk(t.mid) + '–' + clk(t.eve)
      : w === 'pm'
        ? 'from ' + clk(t.eve)
        : '';
}
function partNow(d = new Date()) {
  return partAt(META.parts, d);
}
function renderParts() {
  const el = document.getElementById('partForm');
  if (!el) return;
  const t = partT(),
    on = partsOn(),
    d = on ? '' : ' disabled';
  // one switch with the parts' hours under it (partSum), then the hours themselves, for while it's on
  el.innerHTML = `<div class="srows">${switchRow('Parts of the day and Up next', '<span id="partSum"></span>', on, does('change:setGuideChk'))}</div>
  <div class="settings"><div${on ? '' : ' class="dim"'}><label for="pMid">Midday starts</label><input id="pMid" type="time" value="${hhmm(t.mid)}" ${does('change:setPart')}${d}></div><div${on ? '' : ' class="dim"'}><label for="pEve">Evening starts</label><input id="pEve" type="time" value="${hhmm(t.eve)}" ${does('change:setPart')}${d}></div></div>`;
  partSum();
}
function setGuide(on) {
  META.parts = { ...partT(), ts: Date.now(), ...(on ? {} : { off: true }) };
  saveRaw();
  scheduleSync();
  renderParts();
}
function partSum(bad) {
  const el = document.getElementById('partSum');
  if (!el) return;
  el.style.color = bad ? 'var(--danger-text)' : '';
  el.textContent =
    bad ||
    (partsOn()
      ? `Morning ${partTxt('am')} · Midday ${partTxt('mid')} · Evening ${partTxt('pm')}`
      : 'Off: Today is one list in your own order, without Up next or Next.');
}
function setPart() {
  const v = (id) => {
      const m = /^(\d\d):(\d\d)/.exec(document.getElementById(id).value || '');
      return m ? +m[1] * 60 + +m[2] : NaN;
    },
    m = v('pMid'),
    e = v('pEve');
  if (!(m > 0)) return partSum('Midday has to start after midnight.');
  if (!(e > m)) return partSum('Evening has to start after midday.');
  const t = partT();
  if (t.mid === m && t.eve === e) return partSum();
  META.parts = { mid: m, eve: e, ts: Date.now(), ...(partsOn() ? {} : { off: true }) };
  saveRaw();
  scheduleSync();
  partSum();
}
function upNext() {
  return nextUp(R, H, META.parts);
}
/* What today holds for a routine (skip and add are date keys of the days it was skipped or added to, see setDay):
   planned for today's weekday, skipped today (still planned, not highlighted for the rest of the day), added to today
   this time only, and done today */
function todayOf(now = new Date()) {
  const wd = now.getDay(),
    tk = dk(now.getTime());
  const skip = (r) => onDay(r, 'skip', tk),
    planned = (r) => rDays(r).includes(wd),
    added = (r) => onDay(r, 'add', tk) && !planned(r),
    on = (r) => (planned(r) && !skip(r)) || added(r),
    done = (r) => H.some((h) => h.rid === r.id && dk(h.ts) === tk);
  return { wd, tk, skip, planned, added, on, done };
}
const dotHtml = () => `<span class="dot" aria-hidden="true"></span>`;
// Up next's name over this many characters takes the display size a step down, so it fits two lines (issue 220)
const LONG_NAME = 20;
/* how many letters Up next's name needs on one line; its size is fitted to that (styles.css, issue 273): its longest
   word, which never breaks, and for a name up to LONG_NAME, about 60% of it, so it fits two lines however its words
   fall (a longer one is a step smaller and ends in "…" after two lines anyway) */
const nameFit = (n) => {
  const word = Math.max(1, ...n.split(/[\s-]+/).map((w) => w.length));
  return n.length > LONG_NAME ? word : Math.max(word, Math.ceil(n.length * 0.6));
};
const totOf = (r) => build(r).reduce((a, s) => a + (s.dur || 0), 0);
function renderList() {
  updHistBtn();
  renderRoutines();
  const act = R.filter((r) => !r.archived),
    arc = R.filter((r) => r.archived),
    T = todayOf(),
    { wd, skip, planned, added, done } = T;
  const tod = act.filter(T.on),
    LV = MINI && X && X.steps ? X.r.id : null; // LV: the minimized workout, shown in its own row above (sync.js banner)
  // a routine whose workout is running or paused, here (minimized) or on another device, has its own row above (issue
  // 215): Up next suggests from the others, and the list doesn't show it a second time
  const busy = (r) => r.id === LV || r.id === liveElsewhere();
  const go = (r) =>
    `<button class="go" ${does('click:startRun', r.id)} aria-label="Start ${esc(r.name)}">${svgi('play', 20)}</button>`;
  /* a routine's details: a row on Home says only how long it takes, so the times line up in one column (issue 258); the Up
     next block also says how many rounds and what's special about it (tap to count, an own count length, not logged or
     not counted) */
  const meta = (r, big) => {
    const len = `~${fmt(totOf(r))}`;
    if (!big) return len;
    const st = build(r);
    return `${r.rounds} round${r.rounds > 1 ? 's' : ''} · ${len}${st.some((s) => s.mode === 'tap' || s.type === 'wait') ? ' + tap' : ''}${(r.sec || 1) !== 1 ? ` · count ${r.sec} s` : ''}${r.nolog ? ' · ' + nsTag('not logged', 'Not logged') : r.streak === false ? ' · ' + nsTag('log only', 'Logged, not counted for streak') : ''}`;
  };
  // skip it today, or take it off today when it was only added for today
  const off = (r, label) =>
    added(r)
      ? `<button class="ghost skip" ${does('click:addToday', r.id, false)} title="Remove from today" aria-label="Remove ${esc(r.name)} from today">${label || svgi('x', 20)}</button>`
      : `<button class="ghost skip" ${does('click:skipToday', r.id, true)} title="Skip today" aria-label="Skip ${esc(r.name)} today">${label || svgi('x', 20)}</button>`;
  /* today (Focus, issue 207): one line per routine, dot · name · details, then × (not now) and play. Done: muted, a small
     check after the name, and play again in place of play. Skipped: it keeps its place, muted, Skipped where the
     details were, and + in place of play puts it back on today (as + does on the Routines page). A row's actions are
     icons, in the same two places on every row (design/README.md) */
  const full = (r) => {
    if (skip(r))
      return `<div class="card rcard today skipped ${rc(r.color)}" data-id="${r.id}">${dotHtml()}
   <button type="button" class="info tap" ${does('click:openEditor', r.id)}><b>${esc(r.name)}</b><span class="muted">Skipped</span></button>
   <span class="nogo" aria-hidden="true"></span><button class="ghost tg" ${does('click:skipToday', r.id, false)} aria-label="Undo skip: ${esc(r.name)}" title="Skipped today · add it back">${svgi('plus', 20)}</button></div>`;
    const ok = done(r);
    return `<div class="card rcard ${ok ? 'done' : 'today'} ${rc(r.color)}" data-id="${r.id}">${dotHtml()}
   <button type="button" class="info tap" ${does('click:openEditor', r.id)}><b>${esc(r.name)}</b>${ok ? `<span class="ok" title="Done today">${svgi('check', 14, 2.5)}</span>` : ''}<span class="muted">${meta(r)}</span></button>
   ${ok ? `<span class="nogo" aria-hidden="true"></span><button class="go again" ${does('click:startRun', r.id)} aria-label="Play ${esc(r.name)} again">${svgi('again', 20)}</button>` : off(r) + go(r)}</div>`;
  };
  /* Up next (Focus, issue 204): the suggested routine as the one big thing on Home, standing out by size and space, without
     a card; a guide, any order is fine. Its dot (in the routine's colour) sits in the list's dot column, Start and
     Not now line up with the list's play buttons. How this routine is going is the line under it, one fact (issue 215);
     today's progress is Home's first line (#dayBar). Not now skips it for today (or takes it off today when it was only added for today); Undo
     on its row brings it back. */
  const hero = (r) => {
    const w = partOf(r),
      ld = lastDone(r, H),
      wc = weekCount(r, H, new Date());
    const notNow = added(r)
      ? `${does('click:addToday', r.id, false)} aria-label="Not now: take ${esc(r.name)} off today"`
      : `${does('click:skipToday', r.id, true)} aria-label="Not now: skip ${esc(r.name)} today"`;
    return `<section class="nxhero ${rc(r.color)}" data-nxw="${nameFit(r.name)}" data-id="${r.id}" aria-label="Up next">
   <div class="sech nxhead"><span class="nxwhen">Up next${w ? ` · ${WHEN[w]}` : ''}</span></div>
   <div class="nxbody"><div class="nxnm"><button type="button" class="info tap nxname${r.name.length > LONG_NAME ? ' long' : ''}" title="${esc(r.name)}" ${does('click:openEditor', r.id)}><span>${esc(r.name)}</span></button></div>
   <button class="go primary lg" ${does('click:startRun', r.id, false, 'next')} aria-label="Start ${esc(r.name)}">${svgi('play', 18)}Start</button>
   <span class="muted nxmeta">${meta(r, true)}</span></div>
   <div class="nxstats">${wc ? `<span>This week <b>${wc.done} of ${wc.planned}</b></span>` : ld ? `<span>Last done <b>${dayWords(ld, T.tk)}</b></span>` : ''}<button type="button" class="ghost nxnot" ${notNow}>Not now</button></div></section>`;
  };
  const grp = (a, f) => `<div class="grp">${a.map(f).join('')}</div>`;
  // the suggestion (as the done screen's Next, leaving out a routine that's running): the Up next block on top; a guide,
  // any order is fine
  const NX = partsOn()
    ? nextUp(
        R.filter((r) => !busy(r)),
        H,
        META.parts,
      )
    : null;
  const head = (t) => `<div class="sech">${t}</div>`;
  /* Today's routines: with the guidance on and any of them given a part of the day, each part is a section of its own
     (Morning · until 12:00, Midday · now, Evening, Anytime), so Home has one level of headings (issue 204); otherwise
     one section with the given title. The current part is marked "now": a guide, any order is fine */
  const today = (a, title) =>
    !partsOn() || !a.some(partOf)
      ? head(title) + grp(a, full)
      : [...PARTS, '']
          .map((w) => {
            const l = a.filter((r) => partOf(r) === w),
              now = w && w === partNow();
            return l.length
              ? `<div class="sech${now ? ' now' : ''}">${w ? WHEN[w] : 'Anytime'}${w ? `<span class="pt"> · ${partTxt(w)}</span>` : ''}${now ? '<span class="pn"> · now</span>' : ''}</div>` +
                  grp(l, full)
              : '';
          })
          .join('');
  /* Home is today only (issue 207): Up next, then the rest of today (skipped ones keep their place), or a quiet note when
     nothing is left; the routines themselves are on the Routines page, reached by All routines at the end */
  const hx = NX && tod.includes(NX) && !done(NX) ? NX : null,
    rest = act.filter((r) => r !== hx && !busy(r) && (tod.includes(r) || (planned(r) && skip(r))));
  const none = `<div class="card noday">${svgi('moon', 18)}<span>${act.some(planned) ? 'Nothing left for today' : 'Nothing planned for today'}<span class="muted"> · add one from All routines</span></span></div>`;
  const all = `<button class="allr" ${does('click:openRoutines')}>All routines${svgi('right', 16)}</button>`;
  document.getElementById('list').innerHTML = !act.length
    ? `<p class="muted">${arc.length ? 'All routines are archived.' : 'No routines yet.'}</p>` +
      (arc.length
        ? all
        : `<button class="addrow" ${does('click:newRoutine')}>${svgi('plus', 20, 2.5)}New routine</button>`)
    : (hx
        ? hero(hx) + (rest.length ? today(rest, 'Later today') : '')
        : rest.length
          ? today(rest, `Today · ${DN[wd]}`)
          : head(`Today · ${DN[wd]}`) + none) + all;
  // Up next's name size from its letter count (styles.css .nxname): set here, as style="…" is blocked by the policy (#61)
  for (const e of document.querySelectorAll('#list [data-nxw]')) e.style.setProperty('--nxw', e.dataset.nxw);
  document.getElementById('homeSide').innerHTML = homeSide();
  // the day so far, Home's first line (issue 215): how many of today's routines are done, a bar each
  const tc = todayCount(R, H, new Date());
  document.getElementById('dayBar').innerHTML = tc.total
    ? `<div class="dayline"><span>${new Date().toLocaleDateString('en', { weekday: 'long' })} · <b>${tc.done} of ${tc.total}</b> done</span><span class="nxbars" aria-hidden="true">${Array.from({ length: tc.total }, (_, i) => `<i${i < tc.done ? ' class="on"' : ''}></i>`).join('')}</span></div>`
    : '';
  if (LV) miniTx();
  if (MINI) banner();
  if (document.getElementById('week').classList.contains('on')) renderWeek();
}

/* The Routines page (issue 207): every routine in one list, in the chosen order. A row: dot · name (opens the editor) ·
   its days and length, then one today toggle: + puts it on today (on a skipped one, that is the undo), ✓ says it is
   on today and takes it off, a green check says it was done today. Sorted by Your order, press and hold a row to move
   it, or drag it with a mouse (Alt+↑/↓ from the keyboard); the count says so, and with a mouse a grip shows in place of
   the dot (issue 271). The sort is this device's own (S.rsort). Archived ones open under the list. */
const SORTS = ['order', 'name', 'last', 'time'];
const sortOf = () => (SORTS.includes(S.rsort) ? S.rsort : 'order');
function sorted(act) {
  const s = sortOf(),
    at = (r) => R.indexOf(r);
  if (s === 'name') return act.slice().sort((a, b) => a.name.localeCompare(b.name) || at(a) - at(b));
  if (s === 'last') {
    const ld = (r) => lastDone(r, H) || '';
    return act.slice().sort((a, b) => (ld(b) > ld(a) ? 1 : ld(b) < ld(a) ? -1 : at(a) - at(b)));
  }
  if (s === 'time') {
    const p = (r) => [...PARTS, ''].indexOf(partOf(r) || '');
    return act.slice().sort((a, b) => p(a) - p(b) || at(a) - at(b));
  }
  return act;
}
function renderRoutines() {
  const el = document.getElementById('rlist');
  if (!el) return;
  const act = R.filter((r) => !r.archived),
    arc = R.filter((r) => r.archived),
    T = todayOf(),
    s = sortOf();
  const move = s === 'order' && act.length > 1,
    how = matchMedia('(pointer: coarse)').matches ? 'hold one to move it' : 'drag one to move it';
  document.getElementById('rcount').textContent =
    `${act.length} routine${act.length !== 1 ? 's' : ''}` + (move ? ` · ${how}` : '');
  document.getElementById('rsort').value = s;
  const tg = (r) => {
    const n = esc(r.name);
    if (T.done(r) && T.on(r))
      return `<span class="tg ok" role="img" aria-label="${n}: done today" title="Done today">${svgi('check', 20, 2.5)}</span>`;
    const on = T.on(r),
      tip = on
        ? 'On today · tap to take it off'
        : T.planned(r) && T.skip(r)
          ? 'Skipped today · tap to add it back'
          : 'Add to today';
    return `<button class="ghost tg${on ? ' on' : ''}" ${does('click:todayTog', r.id)} aria-pressed="${on}" aria-label="Today: ${n}" title="${tip}">${svgi(on ? 'check' : 'plus', 20, on ? 2.5 : 2)}</button>`;
  };
  const detail = (r) =>
    T.planned(r) && T.skip(r) ? 'Skipped today' : `${daysTxt(r) || 'Not planned'} · ~${fmt(totOf(r))}`;
  const grip = move ? `<span class="grip" aria-hidden="true">${svgi('grip', 16)}</span>` : '';
  el.classList.toggle('movable', move);
  el.innerHTML = act.length
    ? `<div class="grp">${sorted(act)
        .map(
          (r) => `<div class="card rcard rrow ${rc(r.color)}" data-id="${r.id}">${dotHtml()}${grip}
   <button type="button" class="info tap" ${does('click:openEditor', r.id, 'routines')}${move ? ` aria-description="Drag, or press and hold, to move; or Alt and the arrow keys"` : ''}><b>${esc(r.name)}</b><span class="muted">${detail(r)}</span></button>${tg(r)}</div>`,
        )
        .join('')}</div>`
    : `<p class="muted">${arc.length ? 'All routines are archived.' : 'No routines yet.'}</p>`;
  const ab = arc.length
    ? `<div class="lfoot"><button class="ghost" ${does('click:toggleArch')} aria-expanded="${archOpen}">Archived (${arc.length})<span class="chev">${svgi('right', 16)}</span></button></div>`
    : '';
  document.getElementById('arch').innerHTML =
    ab +
    (archOpen
      ? arc
          .map(
            (r) => `<div class="card rcard arch ${rc(r.color)}">${dotHtml()}
   <button type="button" class="info tap" ${does('click:openEditor', r.id, 'routines')}><b>${esc(r.name)}</b><span class="muted">${r.rounds} round${r.rounds > 1 ? 's' : ''} · ${r.blocks.length} block${r.blocks.length !== 1 ? 's' : ''}</span></button>
   <button ${does('click:setArchived', r.id, false)}>Unarchive</button></div>`,
          )
          .join('')
      : '');
}
function openRoutines() {
  renderRoutines();
  show('routines');
}
function setRSort(v) {
  S.rsort = SORTS.includes(v) ? v : 'order';
  saveRaw();
  renderRoutines();
}
// after a redraw, focus back on the Routines page's control that was used, found again by its action
function refocusAct(on, id) {
  const el = [...document.querySelectorAll(`#rlist [data-on="${on}"]`)].find((e) =>
    (e.dataset.args || '').includes(`"${id}"`),
  );
  if (el) el.focus({ preventScroll: true });
}
// the Routines page's today toggle: on today → off (skip it, or take off one added only for today); off → on (undo a
// skip, or add it for today)
function todayTog(id) {
  const r = R.find((r) => r.id === id);
  if (!r) return;
  if (isNewer(r)) return toast(NEWER);
  const T = todayOf();
  if (T.on(r)) T.added(r) ? setDay(r, 'add', false) : setDay(r, 'skip', true);
  else T.planned(r) ? setDay(r, 'skip', false) : setDay(r, 'add', true);
  persist();
  renderList();
  refocusAct('click:todayTog', id);
}
let archOpen = false;
function toggleArch() {
  archOpen = !archOpen;
  renderList();
}
function skipToday(id, on) {
  const r = R.find((r) => r.id === id);
  if (!r) return;
  if (isNewer(r)) return toast(NEWER);
  setDay(r, 'skip', on);
  persist();
  renderList();
}
// a jump instead of a smooth scroll when the system asks for reduced motion
const scrollMotion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
function addToday(id, on) {
  const r = R.find((r) => r.id === id);
  if (!r) return;
  if (isNewer(r)) return toast(NEWER);
  setDay(r, 'add', on);
  persist();
  renderList();
}
function setArchived(id, v) {
  const r = R.find((r) => r.id === id);
  if (!r) return;
  if (isNewer(r)) return toast(NEWER);
  if (v) r.archived = true;
  else delete r.archived;
  persist();
  renderList();
}
// the active routines in a new order (ids): they take the places the active ones held in R, archived ones stay put
function reorder(ids) {
  const by = {};
  R.forEach((r) => (by[r.id] = r));
  const slots = R.map((r, i) => (ids.includes(r.id) ? i : -1)).filter((i) => i >= 0);
  const nr = R.slice();
  slots.forEach((sl, k) => (nr[sl] = by[ids[k]]));
  setR(nr);
  persist();
}
function flashRow(id) {
  const c = document.querySelector(`#rlist .rcard[data-id="${id}"]`);
  if (!c) return;
  c.classList.add('flash');
  c.scrollIntoView({ block: 'nearest', behavior: scrollMotion() });
  setTimeout(() => c.classList.remove('flash'), 1300);
}
// Alt+↑/↓ on a row (Your order): the routine moves one place, focus stays on it
function moveKey(e) {
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || sortOf() !== 'order') return;
  const card = e.target.closest('.rcard');
  if (!card) return;
  e.preventDefault();
  const ids = [...document.querySelectorAll('#rlist .rcard')].map((c) => c.dataset.id),
    from = ids.indexOf(card.dataset.id),
    to = from + (e.key === 'ArrowUp' ? -1 : 1);
  if (to < 0 || to >= ids.length) return;
  const [m] = ids.splice(from, 1);
  ids.splice(to, 0, m);
  reorder(ids);
  renderList();
  refocusAct('click:openEditor', m);
  flashRow(m);
}

/* press and hold to move (issue 207), only in Your order: a row held still for a moment lifts and follows the finger; a
   dashed slot shows where it will land. Moving before then scrolls the page as usual. A mouse or pen doesn't scroll by
   dragging, so with one a row lifts as soon as it moves (issue 271): people drag right away, without waiting. On drop the
   row settles into the slot and flashes. Dragged above or below the list: nothing moves. */
const HOLD = 400;
let dragBusy = false,
  quiet = 0;
function initDrag() {
  const list = document.getElementById('rlist');
  list.addEventListener('keydown', moveKey);
  // on window, so it comes before the actions (ui/actions.js listens on document)
  addEventListener(
    'click',
    (e) => {
      if (Date.now() < quiet) (e.stopPropagation(), e.preventDefault());
    },
    true,
  );
  list.addEventListener('contextmenu', (e) => {
    if (list.classList.contains('movable')) e.preventDefault();
  }); // a long press on a phone would open the menu
  list.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.rcard');
    if (!card || e.target.closest('.tg') || dragBusy || !list.classList.contains('movable') || e.button > 0) return;
    const id = card.dataset.id,
      pid = e.pointerId,
      sx0 = e.clientX,
      sy0 = e.clientY,
      y0 = scrollY;
    let st = null,
      cy = e.clientY,
      raf = 0;
    const timer = setTimeout(() => start(), HOLD);
    // while a row is held, the page doesn't scroll under the finger
    const noScroll = (ev) => st && ev.cancelable && ev.preventDefault();
    const start = () => {
      try {
        list.setPointerCapture(pid);
      } catch (_) {}
      document.addEventListener('touchmove', noScroll, { passive: false });
      list.classList.add('sorting');
      buzz(15);
      const cards = [...list.querySelectorAll('.rcard')],
        from = cards.indexOf(card);
      const box = cards.map((c) => {
        const b = c.getBoundingClientRect();
        return { top: b.top + scrollY, h: b.height };
      });
      const sz = box[1] ? box[1].top - box[0].top : box[0].h,
        lt = list.getBoundingClientRect().top + scrollY;
      const slot = document.createElement('div');
      slot.className = 'dslot';
      slot.style.cssText = `top:${box[from].top - lt}px;height:${box[from].h}px`;
      list.prepend(slot);
      card.classList.add('drag', 'lift');
      setTimeout(() => card.classList.remove('lift'), 160);
      st = { cards, card, from, to: from, box, sz, slot, lt, off: sy0 + y0 - (box[from].top + box[from].h / 2) };
      place();
    }; // keeps the spot where it was grabbed under the finger
    const place = () => {
      const { cards, card, from, box, sz } = st,
        n = cards.length,
        c = cy + scrollY - st.off; // centre of the dragged row, page coordinates
      card.style.transform = `translateY(${c - (box[from].top + box[from].h / 2)}px)`;
      const fy = cy + scrollY,
        out = fy < box[0].top - 24 || fy > box[n - 1].top + box[n - 1].h + 24;
      let to = from;
      if (!out) {
        for (let k = from + 1; k < n; k++) if (c > box[k].top + box[k].h / 2) to = k;
        for (let k = from - 1; k >= 0; k--) if (c < box[k].top + box[k].h / 2) to = k;
      }
      st.to = to;
      card.classList.toggle('cancel', out);
      st.slot.classList.toggle('same', to === from);
      st.slot.style.top = box[to].top - st.lt + 'px';
      cards.forEach((x, k) => {
        if (x === card) return;
        const sh = from < to && k > from && k <= to ? -sz : from > to && k >= to && k < from ? sz : 0;
        x.style.transform = sh ? `translateY(${sh}px)` : '';
      });
    };
    const edge = () => {
      raf = 0;
      if (!st) return;
      const v =
        cy < 70 ? -Math.ceil((70 - cy) / 6) : cy > innerHeight - 70 ? Math.ceil((cy - innerHeight + 70) / 6) : 0;
      if (v) {
        const y = scrollY;
        scrollBy(0, v);
        if (scrollY !== y) place();
        raf = requestAnimationFrame(edge);
      }
    };
    const move = (ev) => {
      if (ev.pointerId !== pid) return;
      cy = ev.clientY;
      if (!st) {
        if (Math.hypot(ev.clientX - sx0, cy - sy0) <= 8) return;
        if (e.pointerType === 'touch') return end(); // moved before the hold: a scroll, not a move
        clearTimeout(timer);
        start(); // a mouse or pen dragging: a move straight away
      }
      place();
      if (!raf) raf = requestAnimationFrame(edge);
    };
    const end = () => {
      clearTimeout(timer);
      list.removeEventListener('pointermove', move);
      list.removeEventListener('pointerup', up);
      list.removeEventListener('pointercancel', up);
      document.removeEventListener('touchmove', noScroll);
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const up = (ev) => {
      if (ev.pointerId !== pid) return;
      end();
      if (!st) return;
      quiet = Date.now() + 400; // the release after a move is not a tap: the row's name would open the editor
      const { cards, from, to, box } = st;
      st = null;
      if (to !== from) {
        const ids = cards.map((c) => c.dataset.id);
        const [m] = ids.splice(from, 1);
        ids.splice(to, 0, m);
        reorder(ids);
      }
      // settle into the slot so it is clear where it went; unchanged: it just slides back, no highlight
      dragBusy = true;
      card.classList.remove('cancel');
      card.classList.add('lift');
      if (to !== from) {
        card.classList.add('landed');
        buzz(10);
      }
      card.style.transform = `translateY(${box[to].top - box[from].top}px)`;
      setTimeout(() => {
        dragBusy = false;
        list.classList.remove('sorting');
        renderList();
        if (to !== from) flashRow(id);
      }, 550);
    };
    list.addEventListener('pointermove', move);
    list.addEventListener('pointerup', up);
    list.addEventListener('pointercancel', up);
  });
}
export {
  ROUTING,
  show,
  remember,
  refocus,
  saveDraft,
  route,
  partsOn,
  partTxt,
  partNow,
  renderParts,
  setGuide,
  setPart,
  upNext,
  renderList,
  renderRoutines,
  openRoutines,
  setRSort,
  todayTog,
  toggleArch,
  skipToday,
  addToday,
  setArchived,
  initHistoryNav,
  initDrag,
};
