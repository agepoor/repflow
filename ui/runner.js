/* The run screen: plays a workout with the timer engine (core/engine.js), shows it, and keeps it in sync across devices. */
import { does } from './actions.js';
import { advance, boxStr, comboGap, drawCombo, guidedAt, secondCues, unbox } from '../core/engine.js';
import { iconKey, isNewer, mig, norm, uid } from '../core/routine.js';
import { isCopy, playsHere, restoreAs, runWhere } from '../core/windows.js';
import { build, callTxt, hasEst, moves, rTot, spoken, stepLen, timeLeft } from '../core/steps.js';
import { fmt, fmtDur } from '../core/time.js';
import { afterTest, cur, editOn, saveRoutine, vfAll } from './editor.js';
import { logWorkout, updHistBtn } from './history.js';
import { COLORS, NEWER, esc, rc, svgi, toast } from './html.js';
import {
  BGT,
  SAYB,
  SV,
  UTT,
  ac,
  beep,
  bell,
  bgOff,
  buzz,
  cSay,
  cdn,
  comboTones,
  fitRate,
  hush,
  muted,
  ph,
  say,
  sayDur,
  silentHere,
  waitTx,
} from './sound.js';
import { H, HDEL, R, S, store } from './storage.js';
import { count } from './stats.js';
import { CLOUD, CR1, CU, SEEN, SWITCH, ask, banner, ownRun, runElsewhere } from './sync.js';
import { partsOn, refocus, remember, renderList, show, upNext } from './views.js';
/* The timer runs on the wall clock: a workout is stored as start times (ms, on the sync server's clock), so it survives
   reloads, locked screens and closed apps, and every signed-in device shows the same moment. One device plays the
   sound (the one you last controlled it from); the others follow silently. */
let X = null; // run state
const PH = { prep: 'var(--step-prep)', work: null, rest: 'var(--step-rest)' };
const DEV = (() => {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem('rf2_dev') || 'null');
  } catch (e) {}
  if (!d || !d.id) {
    const u = navigator.userAgent;
    d = {
      id: uid() + uid(),
      off: 0,
      name: /iPhone/.test(u)
        ? 'iPhone'
        : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)
          ? 'iPad'
          : /Android/.test(u)
            ? /Mobile/.test(u)
              ? 'Android phone'
              : 'Android tablet'
            : /Mac/.test(u)
              ? 'Mac'
              : /Windows/.test(u)
                ? 'Windows PC'
                : /CrOS/.test(u)
                  ? 'Chromebook'
                  : /Linux/.test(u)
                    ? 'Linux PC'
                    : 'another device',
    };
    store(localStorage, 'rf2_dev', JSON.stringify(d));
  }
  return d;
})();
/* this window's own code (core/windows.js, #79): the windows of a browser share DEV, and only the one whose code the
   workout names plays it. Kept in sessionStorage, so a reload keeps the workout playing here. The windows tell each
   other about the workout over a BroadcastChannel (ui/sync.js fromWindow): what it does, and who plays it */
let WIN = '';
function newWin() {
  WIN = uid() + uid();
  store(sessionStorage, 'rf2_win', WIN);
}
try {
  WIN = sessionStorage.getItem('rf2_win') || '';
} catch (e) {}
if (!WIN) newWin();
const BC = typeof BroadcastChannel === 'function' ? new BroadcastChannel('rf2_win') : null;
// this page, which a duplicated tab doesn't copy (core/windows.js isCopy): an id, and when it opened
const PAGE = { i: uid() + uid(), b: Math.round(performance.timeOrigin) };
// every message says which window and page sent it (s, i, b), so a copy with the same code finds out (heardFrom)
function post(m) {
  try {
    if (BC) BC.postMessage({ ...m, s: WIN, ...PAGE });
  } catch (e) {}
}
/* a message from a page with this window's code that opened earlier: this page is a duplicate of it. It takes a code
   of its own, so a workout it took for its own (it plays it) is the other page's again: it goes quiet and follows */
function heardFrom(m) {
  if (!isCopy({ win: WIN, ...PAGE }, m)) return false;
  const was = mine();
  newWin();
  if (was) {
    hush();
    bgOff();
    liveUI();
  }
  return true;
}
// whether the browser says this page was reloaded (not opened, duplicated or restored)
const RELOAD = (() => {
  try {
    const n = performance.getEntriesByType('navigation')[0];
    return !!n && n.type === 'reload';
  } catch (e) {
    return false;
  }
})();
const ME = () => ({ id: DEV.id, name: DEV.name, win: WIN }); // for runWhere
let OFF = +DEV.off || 0;
const NOW = () => Date.now() + OFF; // server-aligned clock
const mine = () => !!(X && X.steps && playsHere(X, DEV.id, WIN));
function runDoc(end) {
  return {
    sid: X.sid,
    r: JSON.stringify(X.r),
    i: X.i,
    s0: X.s0,
    t0: X.t0,
    p: X.p,
    tap: X.tap,
    nc: X.nc,
    ct: X.ct || '',
    calls: X.calls || 0,
    box: boxStr(X.box),
    by: X.by,
    dn: X.dn || '',
    u: X.u,
    end: end || null,
    fin: X.fin || null,
  };
}
// the workout as this device keeps it and tells its other windows: with the window that plays it, which the account never gets
const localDoc = (end) => ({ ...runDoc(end), w: X.w || null });
/* forget the workout this device saved, unless another window of this device plays it (x, the workout as this window
   knows it, or what's saved): that one keeps it. What's saved can lag behind what the other window said over the
   channel (browsers pass on another window's storage writes a little later), so this window's own word counts first */
function unstore(x = X) {
  if (x && x.steps && x.by === DEV.id && x.w && x.w !== WIN) return;
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem('rf2_run') || 'null');
  } catch (e) {}
  if (d && !d.end && d.by === DEV.id && d.w && d.w !== WIN) return;
  localStorage.removeItem('rf2_run');
}
/* save the workout this window plays, and tell the other windows, without a change to send to the account (a window
   that takes back the workout of a window that's gone) */
function announce() {
  const d = localDoc();
  store(localStorage, 'rf2_run', JSON.stringify(d));
  ownRun(d.sid);
  post({ t: 'run', d });
}
let LASTDOC = null,
  UNLOCKED = false,
  LOOP = false,
  LAST = null;
/* save the run on this device and, when signed in, publish it to the other devices */
function pushRun(end) {
  if (!X || !X.steps) return;
  X.u = Math.max(NOW(), (X.u || 0) + 1);
  const d = runDoc(end);
  LASTDOC = d;
  const l = localDoc(end);
  if (end || !mine()) unstore();
  else store(localStorage, 'rf2_run', JSON.stringify(l));
  ownRun(l.sid);
  post({ t: 'run', d: l });
  if (CU && CLOUD && CR1 && !SWITCH) CLOUD.setRun(d, SEEN).catch(() => {});
}
function kick() {
  if (!LOOP) {
    LOOP = true;
    requestAnimationFrame(loop);
  }
}
function wake() {
  if (S.wake && navigator.wakeLock && document.visibilityState === 'visible')
    navigator.wakeLock
      .request('screen')
      .then((w) => {
        if (X && X.steps) X.wl = w;
        else w.release();
      })
      .catch(() => {});
}
/* minimize (⌄ or Back): the workout shrinks into its own card on the home screen, which then shows it live (step, time,
   round, progress, pause); tap the card to expand it again. One workout at a time. An archived one shows on top; the Order view shows only the order. */
let MINI = false,
  MORPH = null;
function liveCard() {
  const r = X.r,
    p = X.p != null;
  /* the banner on Home above Up next (issue 215): "In progress" on top, the routine's dot, its name and where it is under
     it, then pause or play in its colour, and a thin bar for how far along it is. The whole banner opens the workout;
     its name is a button (no action of its own: the click reaches the banner's), so a keyboard and a screen reader
     reach it (issue 131) */
  return `<div class="card rcard live ${rc(r.color, 'blue')}" id="mcard" ${does('click:maxRun')}><span class="dot" aria-hidden="true"></span><button type="button" class="info tap" title="Open workout"><span class="lbw">In progress</span><span class="lbn"><b>${esc(r.name)}</b><span class="muted" id="mbTx"></span></span></button><button class="go" id="mbPP" ${does('click:pauseOnly')} aria-label="${p ? 'Resume' : 'Pause'}">${svgi(p ? 'play' : 'pause', 20)}</button><i id="mbP"></i></div>`;
}
// where a workout shared by another device is, for its row on Home (issue 215): its step and round, as the minimized
// card says them; '' when it can't be read
function stepOf(v) {
  try {
    const r = norm(mig(typeof v.r === 'string' ? JSON.parse(v.r) : v.r)),
      st = build(r),
      s = st[Math.max(0, Math.min(st.length - 1, v.i | 0))];
    return s ? `${s.seq && !s.label ? s.blk : s.label} · Round ${s.round}/${r.rounds}` : '';
  } catch (e) {
    return '';
  }
}
const shown = (el) => (el && el.offsetParent ? el.getBoundingClientRect() : null);
function minRun(back) {
  if (!X || !X.steps || MINI) return;
  MINI = true;
  if (!back) {
    const v = (document.querySelector('.view.on') || {}).id;
    if (v === 'edit' && cur) saveRoutine(false);
    else if (v !== 'lib') show('lib');
  } // Back: route() goes home
  miniUI();
  const b = document.querySelector('#mcard .info');
  if (b) b.focus({ preventScroll: true }); // the run screen it had focus in is going away
  requestAnimationFrame(() => {
    const c = document.getElementById('mcard');
    if (shown(c)) c.scrollIntoView({ block: 'nearest' });
    morph(false, shown(c), () => {
      if (MINI) run.classList.remove('on');
    });
  });
}
function maxRun() {
  if (!X || !X.steps) return;
  if (MORPH) MORPH();
  const r = shown(document.getElementById('mcard'));
  MINI = false;
  run.classList.add('on');
  render();
  miniUI();
  morph(true, r);
  pp.focus({ preventScroll: true });
}
function miniUI() {
  renderList();
  banner();
}
function miniTx() {
  const el = document.getElementById('mbTx');
  if (!el || !X || !X.steps) return;
  const s = X.steps[X.i],
    t = Math.max(0, ((X.p ?? NOW()) - X.s0) / 1000);
  const v =
    s.type === 'wait'
      ? 'tap to start'
      : s.type === 'time'
        ? fmt(s.dur - t)
        : `rep ${Math.min(s.reps, (s.mode === 'tap' ? Math.floor(X.tap / s.counts) : Math.floor(t / (s.counts * s.tempo + s.repPause))) + 1)} / ${s.reps}`;
  const h = `${s.seq && !s.label ? s.blk : s.label} · ${v} · Round ${s.round}/${X.r.rounds}${X.p != null ? ' · Paused' : ''}`;
  if (el.textContent !== h) el.textContent = h;
  const b = document.getElementById('mbP');
  if (b) b.style.width = rBar.style.width;
}
/* the run screen grows out of (open) or shrinks into the card at rect r: a clip that follows the card's shape, the content fading */
function morph(open, r, done) {
  if (MORPH) MORPH();
  let a = [];
  const end = () => {
    if (MORPH !== end) return;
    MORPH = null;
    if (done) done();
    a.forEach((x) => x.cancel());
  };
  MORPH = end;
  if (!r || !r.height || !run.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return end();
  const W = run.getBoundingClientRect(),
    m = (v) => Math.max(0, Math.round(v)) + 'px',
    box = `inset(${m(r.top - W.top)} ${m(W.right - r.right)} ${m(W.bottom - r.bottom)} ${m(r.left - W.left)} round 12px)`,
    full = 'inset(0px 0px 0px 0px round 0px)';
  const o = { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' };
  a = [
    run.animate(
      open
        ? [{ clipPath: box }, { clipPath: full }]
        : [
            { clipPath: full, opacity: 1 },
            { opacity: 1, offset: 0.65 },
            { clipPath: box, opacity: 0 },
          ],
      o,
    ),
    ...[...run.children].map((k) =>
      k.animate(
        open
          ? [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }]
          : [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }],
        o,
      ),
    ),
  ];
  a[0].onfinish = end;
}
function openRun() {
  MINI = false;
  miniUI();
  rName.innerHTML =
    '<span>' + esc(X.r.name) + '</span>' + (X.r.test ? '<span class="muted" title="Not logged">· Test</span>' : '');
  run.classList.remove('fin');
  run.classList.add('on');
  wake();
  kick();
}
/* one workout at a time per account: ask before replacing the one this device shows, or one that runs on another
   device and is only on the home screen here (it would otherwise be replaced without a word, and not logged) */
function replaceOk(r) {
  let w = X && X.steps ? { name: X.r.name, id: X.r.id, by: X.by, dn: X.dn, w: X.w } : null;
  const v = runElsewhere();
  if (!w && v) {
    let cr = {};
    try {
      cr = JSON.parse(v.r) || {};
    } catch (e) {}
    w = { name: cr.name || 'Workout', id: cr.id, by: v.by, dn: v.dn, w: v.w };
  }
  if (!w) return true;
  const at = w.by ? runWhere(w, ME()) : 'on this device',
    where = at === 'on this device' ? '' : ` ${at}`;
  if (w.id === r.id)
    return confirm(where ? `Stop “${w.name}”${where} and start it again here?` : `Restart “${w.name}”?`);
  return confirm(`Stop “${w.name}”${where} and start “${r.name}”?`);
}
function startRun(id, test, from) {
  // test = test run from the editor: plays normally, never logged; from: 'next' when started from Up next
  const r = R.find((r) => r.id === id);
  if (!r) return;
  if (isNewer(r)) return toast(NEWER); // its steps may be ones this version can't play
  remember(); // Stop returns focus to the Start that was used
  if (!replaceOk(r)) return; // one workout at a time
  ac();
  UNLOCKED = true;
  const steps = build(r);
  if (!steps.length) {
    alert('Add a block first.');
    return;
  }
  if (!test) {
    count('run_start');
    if (from === 'next') count('run_start_next');
  }
  if (X && X.wl) X.wl.release().catch(() => {});
  const t = NOW();
  X = {
    sid: uid() + uid(),
    r: JSON.parse(JSON.stringify(r)),
    steps,
    i: 0,
    s0: t,
    t0: t,
    p: null,
    tap: 0,
    nc: 1.5,
    ct: '',
    calls: 0,
    box: {},
    by: DEV.id,
    dn: DEV.name,
    w: WIN,
    u: 0,
    lastCount: -1,
    lastSec: null,
  };
  if (test) {
    X.r.nolog = true;
    X.r.test = true;
  }
  openRun();
  ppIcon();
  liveUI();
  enter(0, t);
  pp.focus({ preventScroll: true }); // only when started here: a workout followed from another device doesn't take focus
}
/* open a workout from its saved state: after a reload, or one that is running on another device */
function adopt(d) {
  let r;
  try {
    r = norm(mig(typeof d.r === 'string' ? JSON.parse(d.r) : d.r));
  } catch (e) {
    return false;
  }
  const steps = r && r.blocks ? build(r) : [];
  if (!steps.length) return false;
  if (X && X.wl) X.wl.release().catch(() => {});
  const t = NOW();
  X = {
    sid: d.sid,
    r,
    steps,
    i: Math.max(0, Math.min(steps.length - 1, d.i | 0)),
    s0: +d.s0 || t,
    t0: +d.t0 || t,
    p: d.p == null ? null : +d.p,
    tap: d.tap | 0,
    nc: +d.nc || 1.5,
    ct: d.ct || '',
    calls: d.calls | 0,
    box: unbox(d.box),
    by: d.by || DEV.id,
    dn: d.dn || '',
    w: d.w || null, // only from this device's other windows (core/windows.js)
    u: +d.u || 0,
    lastCount: -1,
    lastSec: null,
  };
  openRun();
  stepUI();
  ppIcon();
  liveUI();
  render();
  return true;
}
/* on opening: ask the other windows first (hello). One of them may play the saved workout: then it stays there and
   Home shows it (#79; until then a reloaded second tab took it over). Nobody answers: this window picks it up again only
   if it saved it (a reload). Saved by another window, it opens here silently with Play here: that window may only be
   in the background, slow to answer but still playing (a phone), and taking the sound without a tap would play it
   twice. Only what was saved when this window opened: a workout started in another window while it waits for the
   answers is that window's, and reaches this one from it */
function restoreRun() {
  const raw = localStorage.getItem('rf2_run');
  let d = null;
  try {
    d = JSON.parse(raw || 'null');
  } catch (e) {}
  hello().then((live) => {
    const a = restoreAs(d, DEV.id, WIN, RELOAD, live, NOW());
    if (a === 'drop') {
      if (localStorage.getItem('rf2_run') === raw) localStorage.removeItem('rf2_run');
    } else if (!(X && X.steps) && !playedElsewhere(d.sid)) {
      if (a === 'play' && adopt({ ...d, w: WIN })) announce();
      else if (a === 'follow') adopt({ ...d, w: null }); // no window known to play it: No sound · Play here
    }
    banner();
  });
}
// another window said it plays workout sid since this one opened (a late answer, or a change it sent)
function playedElsewhere(sid) {
  const v = runElsewhere();
  return !!(v && v.sid === sid && v.by === DEV.id && v.w && v.w !== WIN);
}
/* ask the other open windows of this device what they play. Resolves after a moment with the workout one of them plays,
   or null. An answer from a page with this window's code makes this one take a code of its own first (heardFrom) */
let HELLO = null;
function hello() {
  if (!BC) return Promise.resolve(null);
  HELLO = [];
  post({ t: 'who', w: WIN });
  return new Promise((res) =>
    setTimeout(() => {
      const r = HELLO || [];
      HELLO = null;
      const p = r.find((m) => m.d && !m.d.end);
      res(p ? p.d : null);
    }, 250),
  );
}
// an answer to hello, from another window
function heard(m) {
  if (HELLO) HELLO.push(m);
}
/* what this window answers when another one asks (hello): its code, and the workout it plays. Nothing once it's
   leaving: a reloading window's old page would otherwise answer its new one with its own code, as a copy would */
let LEAVING = false;
const whoAmI = () => (LEAVING ? null : { t: 'me', w: WIN, d: mine() ? localDoc() : null });
/* a window that plays a workout says so when it closes or reloads, so the others know nobody plays it now. Back from
   the browser's back-forward cache it answers again, and asks what happened meanwhile */
function bye(e) {
  if (e && e.type === 'pageshow') {
    if (e.persisted && LEAVING) {
      LEAVING = false;
      hello();
    }
    return;
  }
  LEAVING = true;
  if (mine()) post({ t: 'bye', sid: X.sid, w: WIN });
}
function closeRun() {
  if (MORPH) MORPH();
  const m = MINI,
    x = X;
  if (X && X.wl) X.wl.release().catch(() => {});
  X = null;
  MINI = false;
  miniUI();
  bgOff();
  hush();
  run.classList.remove('on', 'fin');
  run.style.background = 'var(--bg)';
  runSay.textContent = '';
  unstore(x);
  if (editOn()) vfAll();
  return m;
} // m: was minimized (stay where you are) · editor: voice notes with what the voice learned
/* Stop. On the device that plays the sound it ends the workout everywhere. A following device asks first: end it on
   the other device too, or only close it here (issue 108). Without that choice nobody could end a workout whose device is
   gone, e.g. after Reset all gave it a new device code (issue 114) */
function stopRun() {
  if (X && X.steps && !mine() && !run.classList.contains('fin')) return askStop();
  endRun();
}
function askStop() {
  ask({
    title: 'Stop this workout?',
    text: `<p>It’s ${X.p != null ? 'paused' : 'playing'} <b>${esc(runWhere(X, ME()))}</b>. Stop it there too, or only close it here?</p>`,
    buttons: [
      {
        label: 'Stop everywhere',
        cls: 'danger',
        run: () => {
          claim();
          endRun();
        },
      },
      { label: 'Just close here', run: endRun },
      { label: 'Cancel', cls: 'ghost' },
    ],
  });
}
function endRun() {
  const stay = run.classList.contains('fin') && LAST && LAST.min; // finished while minimized: Close returns to where you were
  // a test run from the editor goes back to it (issue 151), also from its Done screen
  const r0 = X && X.r ? X.r : run.classList.contains('fin') && LAST ? LAST.r : null,
    test = r0 && r0.test && r0.id;
  if (X && X.steps && mine()) pushRun('stop');
  closeRun();
  if (test && !stay && afterTest(test)) return banner();
  if (!stay) show('lib');
  else if (document.querySelector('#lib.on, #routines.on')) renderList();
  banner();
  refocus();
}
/* before signing out on the controller (issue 118): the account learns the workout stopped, so the other devices close it
   instead of finishing and logging it on the clock. It keeps running here: the local copy gets the same time and device
   as the stop, so the echo of this write is ignored (onRemoteRun only reacts when one of them differs). Resolves once
   the account has it, or after a moment offline, so signing out never waits long */
function leaveRun() {
  if (!X || !X.steps || !mine() || !(CU && CLOUD && CR1 && !SWITCH)) return Promise.resolve();
  X.u = Math.max(NOW(), (X.u || 0) + 1);
  LASTDOC = runDoc(); // what this device still runs
  store(localStorage, 'rf2_run', JSON.stringify(localDoc()));
  return Promise.race([CLOUD.setRun(runDoc('stop'), SEEN).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
}
function claim() {
  if (!X || !X.steps || mine()) return;
  X.by = DEV.id;
  X.dn = DEV.name;
  X.w = WIN; // also from another window of this device, which goes quiet when it hears (ui/sync.js applySame)
  liveUI();
}
function ppIcon() {
  const p = !!(X && X.p != null);
  // the label shows only beside the bar (styles.css), where Pause is a wide button as in the Focus design
  pp.innerHTML = `${svgi(p ? 'play' : 'pause', 30)}<span class="ppl">${p ? 'Resume' : 'Pause'}</span>`;
  pp.setAttribute('aria-label', p ? 'Resume' : 'Pause');
  const b = document.getElementById('mbPP');
  if (b) {
    b.innerHTML = svgi(p ? 'play' : 'pause', 20);
    b.setAttribute('aria-label', p ? 'Resume' : 'Pause');
  }
}
function togglePause() {
  if (!X || !X.steps) return;
  claim();
  const t = NOW();
  if (X.p != null) {
    const d = t - X.p;
    X.s0 += d;
    X.t0 += d;
    X.p = null;
  } else {
    X.p = t;
    hush();
  }
  ppIcon();
  pushRun();
}
function jump(d) {
  if (!X || !X.steps) return;
  claim();
  X.bq = null;
  const j = X.i + d;
  if (j < 0) return;
  const t = X.p ?? NOW();
  if (j >= X.steps.length) return finish(t);
  enter(j, t);
}
function color(s) {
  return s.kind === 'work' ? COLORS[X.r.color] : PH[s.kind];
}
function setStep(i, at) {
  X.i = i;
  X.s0 = at;
  X.lastCount = -1;
  X.lastSec = null;
  X.tap = 0;
  X.ct = '';
  X.nc = 1.5;
  X.sc = 0;
  X.vn = '';
} // sc: calls in this step · vn: voice note
function stepUI() {
  const i = X.i,
    s = X.steps[i],
    c = color(s),
    n = X.steps[i + 1],
    bar = S.timer !== 'circle'; // the timer as a bar (the default) or the circle: Settings → Timer, a device setting
  // Focus: a plain screen; the step's colour (grey get ready, the routine's colour for work, green rest) marks the
  // slash before the step name and the ring, and the number turns grey outside work (styles.css, #run[data-kind])
  run.style.setProperty('--sc', c);
  run.dataset.kind = s.kind;
  run.dataset.timer = bar ? 'bar' : 'circle';
  kindL.textContent =
    s.type === 'wait' ? 'Ready?' : s.kind === 'prep' ? 'Get ready' : s.kind === 'rest' ? 'Rest' : 'Work';
  ring.style.stroke = c;
  // beside the bar the kind of step (Get ready, Rest) is over the number already, so the line under it says what comes
  // after it instead, as in the Focus design
  const ahead = bar && s.kind !== 'work' && s.type === 'time' && n && n.type !== 'wait';
  phase.textContent = ahead ? `${i === 0 ? 'Up first' : 'Next'}: ${n.seq ? n.blk : n.label}` : s.seq ? s.blk : s.label;
  // a screen reader hears each new step; the voice coach already says it when it's on (issue 131)
  if (X.said !== i) {
    X.said = i;
    if (!vOn()) runSay.textContent = s.label;
  }
  // a combo or a sequence's move keeps two lines' room for the whole step, so a longer or shorter one moves nothing
  run.classList.toggle('calls', !!(s.boxing || s.seq));
  showCall(s.seq ? s.label : X.ct, false);
  // beside the bar: the step of the workout, and the round only when there's more than one
  rRound.textContent = bar
    ? `${i + 1} / ${X.steps.length}${X.r.rounds > 1 ? ` · Round ${s.round}/${X.r.rounds}` : ''}`
    : `Round ${s.round}/${X.r.rounds}`;
  next.textContent = n
    ? n.type === 'wait'
      ? n.seq
        ? `Next: ${n.label ? n.label + ' · ' : ''}tap to start`
        : `Next: ${n.label === 'Next round' ? `Round ${n.round} · ` : ''}${X.steps[i + 2] ? X.steps[i + 2].label + ' · ' : ''}tap to start`
      : `Next: ${n.label}${n.type === 'reps' ? ` · ${n.reps}×` : ` · ${fmt(n.dur)}`}`
    : 'Last one — finish strong';
  // with the step after this one already under the number: the one after that
  const n2 = X.steps[i + 2];
  pNext.textContent = !ahead
    ? next.textContent
    : n2
      ? `Then: ${n2.label}${n2.type === 'reps' ? ` · ${n2.reps}×` : n2.type === 'wait' ? '' : ` · ${fmt(n2.dur)}`}`
      : 'Then the end';
  // Coming up (issue 193): the next four steps, each with its colour and how long, on a wide screen on its side
  const more = X.steps.slice(i + 1, i + 5);
  comingL.innerHTML = more.length
    ? more
        .map(
          (m) =>
            `<li><span class="ell">${esc(m.label)}</span><span>${m.type === 'wait' ? 'Tap' : m.type === 'reps' ? m.reps + '×' : fmt(m.dur)}</span></li>`,
        )
        .join('')
    : '<li class="last"><span>Last one — finish strong</span></li>';
  // each step's colour as --sc, set here: the security policy blocks style="…" in HTML (#61)
  more.forEach((m, k) => comingL.children[k].style.setProperty('--sc', color(m)));
  const tgt = bar ? 'the number' : 'the circle';
  tapHint.textContent =
    s.type === 'wait'
      ? `Tap ${tgt} when ready · space works too`
      : s.type === 'reps' && s.mode === 'tap'
        ? `Tap ${tgt} for each ` + (s.counts > 1 ? 'count' : 'rep') + ' · space works too'
        : vnTxt(s);
  tapHint.classList.toggle('rsv', !!s.boxing && vOn()); // room for the voice line, so nothing moves when it shows up
  // text under the number: room is kept for the whole step (nothing jumps within a step), and only when the step has text,
  // so a bare number sits exactly in the middle of the ring
  stage.classList.toggle(
    'nosub',
    s.type === 'time' && s.kind === 'work' && !(s.boxing && s.order === 'sequence') && !s.seq,
  );
  stage.classList.toggle('cue', s.type === 'reps' && s.counts > 1 && s.display === 'both' && s.cues.length > 0);
  pips.innerHTML = s.type === 'reps' && s.reps <= 40 ? Array.from({ length: s.reps }, () => '<b></b>').join('') : '';
}
function enter(i, at, quiet) {
  setStep(i, at);
  stepUI();
  const s = X.steps[i],
    bg = at < BGT; // bg: its beep already played in the background
  if (!quiet) {
    // announcements
    if (s.seq) showCall(s.label); // flash: the same step twice in a row still shows a new one
    if (s.type === 'wait') {
      if (!bg) beep(784, 0.2);
      buzz([80, 60, 80]);
      say(waitTx(s));
    } else if (s.kind === 'work') {
      if (!bg) beep(1046, 0.25, 'square', 0.6);
      buzz([120]);
      say(
        s.type === 'reps'
          ? `${s.label}. ${s.reps} ${ph('reps')}`
          : s.boxing
            ? `${s.label}. ${ph('fight')}`
            : s.q
              ? ''
              : s.cue || s.label,
      );
    } else if (s.kind === 'rest') {
      if (!bg) bell();
      buzz([80, 60, 80]);
      say(`${ph(s.label)}. ${sayDur(s.dur)}`);
    } else say(`${X.r.name}. ${ph('Get ready')}`);
  }
  if (mine()) pushRun();
  render();
}
/* steps that ended while the app was in the background or closed: move on to where the workout is now. Back more than
   2 s late: no step announcements, only a beep and the name of the current step, so you know where you are */
function catchUp(now) {
  const a = advance(X.steps, X.i, X.s0, now, !mine());
  if (a.moved) setStep(a.i, a.s0);
  if (a.done) return finish(a.end, a.late);
  if (a.moved) {
    const q = a.late > 2000;
    enter(X.i, X.s0, q);
    if (q && UNLOCKED && mine()) back();
  }
}
function back() {
  const s = X.steps[X.i];
  beep(1046, 0.12, 'sine', 0.5);
  say(s.type === 'wait' ? waitTx(s) : s.kind === 'work' ? (s.q ? '' : s.label) : ph(s.label));
}
function finish(end, late = 0, remote) {
  end = Math.round(end ?? NOW());
  const r = X.r,
    x = X;
  if (mine() && !remote) {
    X.fin = end;
    pushRun('done');
    if (!r.test) count('run_done'); // counted once, by the device that ran it
  }
  const bgd = end < BGT;
  bgOff();
  hush();
  if (late < 2000) {
    if (!bgd) bell();
    buzz([200, 100, 200, 100, 400]);
    say(ph('done'));
  }
  if (X.wl) X.wl.release().catch(() => {});
  const tot = X.steps.filter((s) => s.type === 'reps').reduce((a, s) => a + s.reps, 0),
    calls = X.calls || 0;
  const entry = {
    id: X.sid,
    rid: r.id,
    name: r.name,
    icon: iconKey(r),
    color: r.color,
    ts: end,
    dur: Math.max(0, Math.round((end - X.t0) / 1000)),
    rounds: r.rounds,
    reps: tot,
    calls,
  };
  if (r.streak === false) entry.streak = false; // Log only: in history, not in the streak
  X = { done: true };
  run.style.background = 'var(--bg)';
  unstore(x);
  const ask = !r.nolog && late > 15 * 60e3 && !H.some((h) => h.id === entry.id) && !HDEL[entry.id]; // ended long before the app was opened again: ask instead of logging
  const mr = MINI && shown(document.getElementById('mcard')); // finished while minimized: the done screen grows out of the card
  LAST = { r, entry, ask, min: MINI, L: r.nolog || ask ? null : logWorkout(entry) };
  MINI = false;
  miniUI();
  updHistBtn();
  showDone();
  run.classList.add('on', 'fin');
  runSay.textContent = 'Workout done';
  banner();
  if (mr) morph(true, mr);
}
function showDone() {
  if (!LAST) return;
  const { r, entry, ask, L } = LAST,
    e = entry.dur,
    nx = r.test || !partsOn() ? null : upNext(), // nx: what's left for today, one tap away
    again = R.some((x) => x.id === r.id); // the routine may have been deleted while it ran: then only Close (issue 120)
  const time = `${Math.floor(e / 60)}:${String(e % 60).padStart(2, '0')}`,
    st = [[r.rounds, r.rounds === 1 ? 'Round' : 'Rounds']];
  if (entry.reps) st.push([entry.reps, 'Reps']);
  if (entry.calls) st.push([entry.calls, 'Combos']);
  // Focus: Done with the slash in the routine's colour, its name, the time as the big number, the rest in a row
  doneView.innerHTML = `<div class="dhead ${rc(r.color)}"><span class="dlab">Done</span><h2>${esc(r.name)}</h2></div><div class="dtime" aria-label="Time ${time}">${time}</div>${ask ? `<div class="streak text-muted">Ended while the app was closed · <button class="ghost" ${does('click:logLate')}>Log it</button></div>` : !L ? `<div class="streak text-muted">${svgi('nolog', 16)}${r.test ? 'Test run · not logged' : 'Not logged'}</div>` : (H.find((h) => h.id === entry.id) || entry).streak === false ? `<div class="streak text-muted">${svgi('nolog', 16)}Logged · not counted for streak</div>` : L.cur ? `<div class="streak">${svgi('flame', 16)}${L.cur}-day streak${L.newBest ? ' · new best!' : ''}</div>` : ''}
    <div class="stats">${st.map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    ${nx ? `<button class="primary lg nextb" ${does('click:startRun', nx.id)}>${svgi('play', 20)}<span>Next: ${esc(nx.name)} · ~${fmt(rTot(nx))}</span></button>` : ''}
    <div class="acts"><button ${does('click:stopRun')}>${svgi('x', 18)}Close</button>${again ? `<button class="${nx ? '' : 'primary'}" ${does('click:startRun', r.id, !!r.test)}>${svgi('play', 18)}Again</button>` : ''}</div>`;
}
function logLate() {
  if (!LAST || !LAST.ask) return;
  LAST.ask = false;
  LAST.L = logWorkout(LAST.entry);
  updHistBtn();
  showDone();
}
function loop() {
  if (!X || !X.steps) {
    LOOP = false;
    return;
  }
  if (X.p == null) catchUp(NOW());
  if (X && X.steps) {
    if (X.p == null) tick();
    if (X && X.steps) render();
  }
  requestAnimationFrame(loop);
}
/* sound plays on one device: the one the workout was started or last controlled from */
function liveUI() {
  const el = document.getElementById('live');
  if (!el) return;
  let h = '';
  if (X && X.steps) {
    if (!mine()) {
      // a window that's gone plays nothing: then there's no sound anywhere until a tap here
      const at = runWhere(X, ME());
      h = `${svgi('mute', 15)}<span>${at === 'on this device' ? 'No sound' : `Sound ${esc(at)}`} · <b>Play here</b></span>`;
    } else if (!UNLOCKED) h = `${svgi('vol', 15)}<span><b>Tap for sound</b></span>`;
  }
  el.innerHTML = h;
  el.hidden = !h;
  const b = document.querySelector('.ctrl .sm');
  if (b) {
    // Stop everywhere; on a following device it asks whether to stop the other device too (stopRun)
    b.title = 'Stop';
    b.setAttribute('aria-label', b.title);
  }
}
function liveTap() {
  if (!X || !X.steps) return;
  if (!mine()) {
    claim();
    pushRun();
  }
  UNLOCKED = true;
  ac();
  say(X.steps[X.i].label);
  liveUI();
}
// browsers only allow sound after a tap: the first one after a reload turns it back on
let PRIMED = false; // first tap: unlock speech on Android with a silent utterance
function initSoundUnlock() {
  ['click', 'touchend', 'keydown'].forEach((ev) =>
    document.addEventListener(
      ev,
      () => {
        if (PRIMED || !window.speechSynthesis) return;
        PRIMED = true;
        try {
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          speechSynthesis.speak(u);
        } catch (e) {}
      },
      true,
    ),
  );
  ['click', 'keydown'].forEach((ev) =>
    document.addEventListener(
      ev,
      () => {
        if (UNLOCKED) return;
        UNLOCKED = true;
        try {
          ac();
        } catch (e) {}
        if (mine()) say(X.steps[X.i].label);
        setTimeout(liveUI);
      },
      true,
    ),
  );
}
function nextCombo(s) {
  return drawCombo(s, X.box);
}
function showCall(c, flash = true) {
  call.textContent = c ? spoken(c) : '';
  if (!c) return;
  const L = c.length,
    w = Math.max(...c.split(/\s+/).map((x) => x.length), Math.ceil(L / 3));
  // never bigger than a short combo (var(--call-fs)), only smaller where it's long
  fitText(call, L <= 10 ? '' : `min(var(--call-fs), ${Math.round(480 / w)}px, ${(140 / w).toFixed(1)}vw)`);
  if (flash) {
    call.classList.remove('flash');
    void call.offsetWidth;
    call.classList.add('flash');
  }
}
/* a boxing call (s.vfit). Saying it can take longer than the time it gets (short count length, long combo):
   Voice (default): the next call waits until the previous one is said (max 4 s late), so the voice sets the pace.
   Voice, tones when too fast (pace): calls stay on time; each is said at your voice speed, faster (up to 1.5×) or, when even that
   doesn't fit, played as tones and shown. Never cut off, never behind. Either way the run screen says so (X.vn).
   Tones only: every call as tones, on time (in the background drawn ahead, see bgOn) */
function vOn() {
  return !!window.speechSynthesis && SV().voice && !muted && !silentHere();
}
function vBusy() {
  return speechSynthesis.speaking || performance.now() < SAYB;
}
function boxCall(s, t) {
  const v = vOn(),
    busy = v && vBusy(),
    byCall = busy && !!(UTT && UTT.call),
    m = s.vfit,
    late = t - X.nc;
  if (busy && (!m || !X.sc) && late < 4) {
    if (!m && byCall && late > 0.2) vnSet('wait');
    return;
  } // still saying the previous call (or the block's name, before its first call)
  const q = X.bq;
  while (q && q.length && q[0].i < X.i) q.shift();
  const e = m === 'tones' && q && q.length && q[0].i === X.i ? q.shift() : null; // Tones only: the call drawn ahead in the background
  const c = e ? e.c : nextCombo(s),
    tx = callTxt(c);
  X.ct = c;
  X.calls = (X.calls || 0) + 1;
  X.sc = (X.sc || 0) + 1;
  showCall(c);
  if (e && X.box[s.bid]) X.box[s.bid].num = e.u;
  X.nc = e ? e.n : t + callGap(s, c);
  let said = !m;
  if (!m) say(tx, false, false, { call: true });
  else if (m === 'pace' && v) {
    const k = busy ? 0 : fitRate(tx, X.nc - t);
    if (k) {
      const r = Math.max(k, boxRate(s));
      say(tx, false, false, { call: true, rate: r });
      said = true;
      if (r > SV().rate * 1.1) vnSet('fast');
    } else if (!busy || byCall) vnSet('beep');
  } // busy with something else (Ten seconds): just this call as tones
  if (said) beep(1500, 0.05, 'square', 0.4);
  else comboTones(c, s.cl || 1, s.tm);
  pushRun();
}
const callGap = (s, c) => comboGap(s, c, X.box);
function boxRate(s) {
  const k = String(SV().rate);
  if (s.vrk !== k) {
    s.vrk = k;
    s.vr = Math.max(SV().rate, ...s.combos.map((c) => fitRate(callTxt(c), moves(c) * (s.cl || 1) + (+s.minGap || 0))));
  }
  return s.vr;
} // one steady (faster) voice speed per block
const VN = {
  wait: 'Paced by voice: calls wait until it finishes',
  fast: 'Keeping the pace: voice sped up',
  beep: 'Too fast to speak: tones + call on screen',
};
function vnTxt(s) {
  if (!s || !mine() || !SV().voice) return '';
  if (s.boxing) return VN[X.vn] || '';
  if (s.type === 'reps' && s.mode === 'guided') {
    const p = cSay(s);
    if (p !== SV().speakCounts)
      return p === 'reps' ? 'Counts too fast to speak: rep numbers only' : 'Too fast to speak: beeps only';
  }
  return '';
}
function vnSet(k) {
  if (X.vn === k || X.vn === 'beep') return;
  X.vn = k;
  tapHint.textContent = vnTxt(X.steps[X.i]);
}
function tick() {
  const s = X.steps[X.i],
    t = (X.t = (NOW() - X.s0) / 1000);
  if (t >= stepLen(s)) return;
  if (s.type === 'time') {
    const left = s.dur - t;
    const sec = Math.ceil(left);
    if (sec !== X.lastSec) {
      X.lastSec = sec;
      const q = secondCues(s, sec, cdn(s));
      if (q.beep) {
        beep(q.beep, 0.12);
        if (q.count) say(String(sec), true, true);
      }
      if (q.halfway) say(ph('halfway'), false);
      if (q.ten) {
        say(ph('ten'), false);
      }
    }
    if (s.boxing && mine() && t >= X.nc && left > 1.5) boxCall(s, t);
  } else if (s.mode === 'guided') {
    const { rep, c } = guidedAt(s, t);
    const key = rep * 1000 + c;
    if (key !== X.lastCount && c >= 0) {
      X.lastCount = key;
      countFx(rep, c, s);
    }
  }
}
function countFx(rep, c, s) {
  // rep 0-based, c 0-based
  const first = c === 0;
  beep(first ? 1175 : 740, first ? 0.12 : 0.06, first ? 'square' : 'sine', first ? 0.7 : 0.5);
  if (first) buzz(40);
  const lbl = s.cues[c],
    sp = s.mode === 'guided' ? cSay(s) : SV().speakCounts;
  if (sp === 'every') say(lbl || (s.counts > 1 ? String(c + 1) : String(rep + 1)), true, true);
  else if (sp === 'reps' && first) say(String(rep + 1), true, true);
  big.classList.remove('flash');
  void big.offsetWidth;
  big.classList.add('flash');
}
function tap() {
  if (!X || !X.steps || X.p != null) return;
  const s = X.steps[X.i];
  if (s.type === 'wait') {
    ac();
    jump(1);
    return;
  }
  if (s.type !== 'reps' || s.mode !== 'tap') return;
  const total = s.reps * s.counts;
  if (X.tap >= total) return;
  ac();
  claim();
  const c = X.tap % s.counts,
    rep = Math.floor(X.tap / s.counts);
  countFx(rep, c, s);
  X.tap++;
  if (X.tap >= total) {
    const sid = X.sid,
      i = X.i;
    setTimeout(() => {
      if (X && X.sid === sid && X.i === i && mine()) jump(1);
    }, 350);
  }
  pushRun();
  render();
}
let FB = '';
function fitBig() {
  const t = String(big.textContent),
    L = t.length,
    W = big.parentElement.clientWidth,
    key = t + '|' + W;
  if (key === FB) return;
  FB = key;
  const one = !/\s/.test(t);
  big.style.whiteSpace = one ? 'nowrap' : '';
  big.style.overflowWrap = one ? 'normal' : '';
  if (L <= 4 || one) {
    big.style.fontSize = '';
  } else {
    const w = Math.max(...t.split(/\s+/).map((x) => x.length), Math.ceil(L / 2));
    big.style.fontSize = `min(${Math.round(380 / w)}px, ${(40 / w).toFixed(1)}vh, ${Math.round(118 / w)}vw)`;
  }
  const sw = big.scrollWidth;
  if (W && sw > W) {
    const fs = parseFloat(getComputedStyle(big).fontSize);
    big.style.fontSize = Math.floor(((fs * W) / sw) * 0.96) + 'px';
  }
}
function fitCue() {
  const L = cueLine.textContent.length;
  fitText(cueLine, L <= 10 ? '' : `min(${Math.round(420 / L) + 10}px, ${((4.6 * 10) / L + 1.2).toFixed(1)}vh)`);
}
/* the combo and the cue line keep a fixed room while a step runs (styles.css, nothing moves): a text that doesn't fit
   at its size gets smaller until it does, instead of making the room bigger. Only when the text changes: it reads the
   layout */
function fitText(el, size) {
  const key = el.textContent + '|' + size + '|' + innerWidth + 'x' + innerHeight;
  if (el.dataset.fit === key) return;
  el.dataset.fit = key;
  el.style.fontSize = size;
  for (let k = 0; k < 14 && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1); k++) {
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs <= 12) break;
    el.style.fontSize = Math.max(12, fs * 0.9) + 'px';
  }
}
function render() {
  if (!X || !X.steps) return;
  const s = X.steps[X.i];
  let t = (X.t = Math.max(0, ((X.p ?? NOW()) - X.s0) / 1000)),
    frac = 0;
  if (s.type === 'wait') {
    if (!big.querySelector('svg')) big.innerHTML = svgi('play', 96);
    cueLine.textContent = '';
    sub.textContent = 'tap to start';
    fitBig();
  } else if (s.type === 'time') {
    const left = Math.max(0, s.dur - t);
    big.textContent = fmt(left);
    cueLine.textContent = '';
    fitBig();
    frac = t / s.dur;
    sub.textContent = s.boxing
      ? s.order === 'sequence' && X.box[s.bid]
        ? `combo ${X.box[s.bid].num} / ${s.combos.length}`
        : ''
      : s.seq
        ? `step ${s.si + 1} / ${s.sn}`
        : s.kind === 'work'
          ? ''
          : 'breathe';
  } else {
    let rep,
      c,
      breather = false;
    if (s.mode === 'guided') {
      const per = s.counts * s.tempo + s.repPause;
      t = Math.min(t, s.reps * per - 1e-6);
      rep = Math.floor(t / per);
      const inRep = t - rep * per;
      c = Math.floor(inRep / s.tempo);
      if (inRep >= s.counts * s.tempo) {
        breather = true;
        c = s.counts - 1;
      }
      frac = t / s.dur;
    } else {
      rep = Math.floor(X.tap / s.counts);
      c = X.tap % s.counts;
      frac = X.tap / (s.reps * s.counts);
      if (X.tap >= s.reps * s.counts) {
        rep = s.reps - 1;
        c = s.counts;
      }
    }
    rep = Math.min(rep, s.reps - 1);
    let bigTxt,
      cueTxt = '',
      subTxt;
    if (s.counts > 1) {
      const cue = s.cues[Math.min(c, s.counts - 1)] || '';
      const n = s.mode === 'tap' ? c : c + 1;
      const d = cue ? s.display : 'number';
      if (breather) {
        bigTxt = '·';
        subTxt = `breathe · next rep ${rep + 2}`;
      } else {
        subTxt = `rep ${rep + 1} / ${s.reps}`;
        if (d === 'cue') {
          bigTxt = cue;
          subTxt = `count ${n} · ` + subTxt;
        } else if (d === 'number') {
          bigTxt = n;
          if (cue) subTxt += ' · ' + cue;
        } else {
          bigTxt = n;
          cueTxt = cue;
        }
      }
    } else {
      bigTxt = s.mode === 'tap' ? X.tap : rep + 1;
      subTxt = `of ${s.reps}`;
    }
    big.textContent = bigTxt;
    cueLine.textContent = cueTxt;
    sub.textContent = subTxt;
    fitBig();
    fitCue();
    [...pips.children].forEach((p, k) => {
      p.className =
        k < rep || (k === rep && s.mode === 'tap' && X.tap >= s.reps * s.counts) ? 'done' : k === rep ? 'now' : '';
    });
  }
  ring.style.strokeDashoffset = s.type === 'wait' ? 0 : 289.03 * (1 - Math.min(1, frac));
  // overall progress: by steps in the top bar; by time beside the bar, with what's left (steps without a length, a tap
  // to start or reps you tap, count by steps there too)
  const tot = X.steps.length,
    byStep = ((X.i + Math.min(1, frac)) / tot) * 100;
  rBar.style.width = byStep + '%';
  if (run.dataset.timer === 'bar') {
    const all = timeLeft(X.steps, 0, 0),
      left = timeLeft(X.steps, X.i, s.type === 'time' || s.mode === 'guided' ? t : 0);
    pBar.style.width = (all ? (1 - left / all) * 100 : byStep) + '%';
    // about: some of what's left is an estimate of a step that waits for a tap (issue 248)
    pLeft.textContent = `${hasEst(X.steps, X.i) ? 'about ' : ''}${fmtDur(left)} left`;
  }
  if (MINI) miniTx();
}
// for the modules that replace these
function setOFF(v) {
  OFF = v;
}
function setLAST(v) {
  LAST = v;
}
export {
  X,
  DEV,
  WIN,
  heardFrom,
  ME,
  BC,
  post,
  heard,
  whoAmI,
  bye,
  unstore,
  NOW,
  mine,
  LASTDOC,
  LAST,
  pushRun,
  MINI,
  liveCard,
  stepOf,
  minRun,
  maxRun,
  miniTx,
  startRun,
  adopt,
  restoreRun,
  closeRun,
  stopRun,
  leaveRun,
  ppIcon,
  togglePause,
  jump,
  setStep,
  stepUI,
  catchUp,
  finish,
  showDone,
  logLate,
  liveUI,
  liveTap,
  nextCombo,
  showCall,
  callGap,
  boxRate,
  tap,
  render,
  initSoundUnlock,
  setOFF,
  setLAST,
};
