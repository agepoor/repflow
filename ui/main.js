/* Starts the app: wires the page to the modules, in the order the app always started. */
import './errors.js'; // first, so it catches errors from the modules below too
import { sndCopy } from '../core/routine.js';
import { acts, initActions, plainActs } from './actions.js';
import {
  closeEditor,
  cur,
  deleteRoutine,
  dup,
  durIn,
  durSet,
  durOut,
  durStep,
  numStep,
  editOn,
  leaveEditor,
  mv,
  newRoutine,
  openEditor,
  pickColor,
  playCombo,
  pvUpd,
  queueAutosave,
  readHead,
  renderSnd,
  rm,
  saveRoutine,
  setB,
  setWhen,
  summary,
  toggleArchiveCur,
  toggleDay,
  vMeasure,
  vfAll,
} from './editor.js';
import { delHist, exportAll, importAll, openHist } from './history.js';
import { infoToggle, svgi, watchChoices } from './html.js';
import { forwardFromOldAddress, takeInMove } from './move.js';
import {
  BC,
  NOW,
  X,
  bye,
  catchUp,
  initSoundUnlock,
  jump,
  liveTap,
  logLate,
  maxRun,
  minRun,
  restoreRun,
  startRun,
  stopRun,
  tap,
  togglePause,
} from './runner.js';
import {
  addPresets,
  copyReport,
  fillReport,
  openSettings,
  resetAll,
  setMode,
  setOpt,
  setStats,
  setTimer,
} from './settings.js';
import { countOpen } from './stats.js';
import {
  BG,
  bgOff,
  bgOn,
  bqBack,
  bqPlayed,
  resetAudio,
  sndOf,
  sndSet,
  sndVal,
  testAudio,
  testVoice,
  toggleMute,
  setVolume,
  volCtl,
  volPanel,
  volShow,
  volTry,
  vdHide,
  vdShow,
} from './sound.js';
import { S } from './storage.js';
import { applyMode } from './theme.js';
import {
  CR,
  askSwitch,
  banner,
  cloud,
  cloudP,
  deleteAcct,
  fromOtherWindow,
  fromWindow,
  keepNewAcct,
  linkProv,
  openLive,
  removeProv,
  scheduleSync,
  setSync,
  signIn,
  signOutNow,
  syncNow,
} from './sync.js';
import {
  addToday,
  initDrag,
  initHistoryNav,
  partNow,
  partsOn,
  renderList,
  route,
  saveDraft,
  setArchived,
  setGuide,
  openRoutines,
  setPart,
  setRSort,
  show,
  skipToday,
  todayTog,
  toggleArch,
} from './views.js';
import { openWeek, wkDay, wkWeek } from './week.js';
import { pvToggle } from './preview.js';
import {
  SHEET_ACTS,
  closeSheet,
  e2Add,
  e2Del,
  e2HoldSet,
  e2UndoIt,
  e2More,
  e2AllNotes,
  e2Rounds,
  e2RoundsIn,
  nameCount,
  openSheet,
  tlHover,
  tlKey,
  tlScrub,
  tlLeave,
  tlPick,
  tlZoom,
  tlScale,
} from './outline.js';

// light or dark as set on this device, before anything is drawn (ui/theme.js)
applyMode();
// On an old address the app forwards itself to punchpace.app (ui/move.js). Start-up waits for that, and stops if the
// page is leaving, so nothing is shown or synced in between.
if (await forwardFromOldAddress()) await new Promise(() => {});
// the side bar on wide screens (issue 193): a view by its id. Leaving the editor saves the routine first, as its Back does
function goTo(v) {
  if (editOn() && cur) leaveEditor();
  ({ lib: () => show('lib'), week: openWeek, hist: openHist, routines: openRoutines, set: openSettings })[v]();
}
// what the page's buttons and fields do (data-on="click:name", see actions.js)
plainActs({
  goTo,
  setMode,
  setTimer,
  e2HoldSet,
  e2More,
  e2AllNotes,
  e2Rounds,
  e2Del,
  e2UndoIt,
  pvToggle,
  tlZoom,
  tlScale,
  edSheetClose: closeSheet,
  addToday,
  copyReport,
  askSwitch,
  closeEditor,
  cloud,
  deleteAcct,
  deleteRoutine,
  delHist,
  dup,
  exportAll,
  jump,
  keepNewAcct,
  linkProv,
  liveTap,
  logLate,
  maxRun,
  minRun,
  mv,
  newRoutine,
  openEditor,
  openHist,
  openLive,
  openSettings,
  openWeek,
  pickColor,
  playCombo,
  removeProv,
  resetAll,
  resetAudio,
  rm,
  saveRoutine,
  setArchived,
  openRoutines,
  setPart,
  setWhen,
  show,
  signIn,
  signOutNow,
  skipToday,
  startRun,
  stopRun,
  syncNow,
  tap,
  testAudio,
  testVoice,
  todayTog,
  toggleArch,
  toggleArchiveCur,
  toggleDay,
  toggleMute,
  togglePause,
  vMeasure,
  wkWeek,
});
const val = (el) => el.value,
  num = (el) => +el.value,
  num0 = (el) => +el.value || 0;
acts({
  durIn: (el) => durIn(el),
  setRSort: (el) => setRSort(el.value),
  // a day in the week view opened or closed: kept that way when the week is drawn again
  wkDay: (el, e, key) => wkDay(el, key),
  durInB: (el, e, id, k) => durIn(el, (s) => setB(id, k, s)),
  durOut: (el) => durOut(el),
  importAll: (el) => importAll(el),
  infoToggle: (el, e, k) => infoToggle(el, k),
  setBV: (el, e, id, k) => setB(id, k, val(el)),
  setBN: (el, e, id, k) => setB(id, k, num(el)),
  setB0: (el, e, id, k) => setB(id, k, num0(el)),
  setOptChk: (el, e, k) => setOpt(k, el.checked),
  setStats: (el) => setStats(el.checked),
  // the editor (ui/outline.js)
  e2Name: (el) => {
    eName.value = el.value;
    nameCount();
  },
  e2Add: (el, e, t) => e2Add(t, el),
  e2RoundsIn: (el) => e2RoundsIn(el),
  e2Dur: (el, e, id) =>
    durIn(el, (s) => {
      const src = document.getElementById(id);
      durSet(src, s);
      src.dispatchEvent(new Event('input', { bubbles: true }));
    }),
  e2NoRest: (el, e, id) => {
    setB(id, 'restAfter', 0);
    closeSheet();
  },
  edSheet: (el, e, kind, x) => openSheet(kind, x, el),
  ...SHEET_ACTS,
  tlPick: (el, e) => tlPick(el, e),
  tlKey: (el, e) => tlKey(el, e),
  tlScrub: (el, e) => tlScrub(el, e),
  tlHover: (el, e) => tlHover(el, e),
  tlLeave: (el, e) => tlLeave(el, e),
  // a report link: filled in as it's tapped, so it has the errors up to now (the link then opens as usual)
  fillReport: (el, e, kind) => fillReport(el, kind),
  setGuideChk: (el) => setGuide(el.checked),
  sndSetV: (el, e, k, c) => sndSet(k, c, val(el)),
  sndSetN: (el, e, k, c) => sndSet(k, c, num(el)),
  sndSetChk: (el, e, k, c) => sndSet(k, c, el.checked),
  // a slider: set it and show its value in the label above
  sndRange: (el, e, k, c) => {
    sndSet(k, c, num(el));
    el.previousElementSibling.lastChild.textContent = sndVal(c, el.value);
  },
  sndTest: (el, e, k) => testVoice(k),
  sndVoice: (el, e, k) => {
    sndSet(k, 'voiceURI', val(el));
    testVoice(k);
  },
  setVolumeV: (el) => setVolume(el.value),
  setVolumeDone: (el) => {
    setVolume(el.value, true);
    volTry();
  },
  volPanelEl: (el) => volPanel(el),
  vdHideLink: (el, e) => {
    e.preventDefault();
    vdHide();
  },
  // the mini player's pause button: doesn't also open the workout
  pauseOnly: () => {
    togglePause();
    return false;
  },
  restorePresets: () => {
    if (
      confirm(
        'Reset the 5 default routines to their original version? Routines with the same name are replaced (duplicates removed); your own routines are kept. Use Reset all to remove those too.',
      )
    )
      addPresets();
  },
});
initActions();

addEventListener('pagehide', saveDraft);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveDraft();
});
initHistoryNav();
(() => {
  let tm = null;
  const stop = () => {
    clearTimeout(tm);
    tm = null;
  };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.durw .ds, .nstep .ds');
    if (!b) return;
    e.preventDefault();
    stop();
    const step = b.closest('.nstep') ? numStep : durStep; // a number or a length
    step(b);
    const rep = (ms) => {
      tm = setTimeout(() => {
        step(b);
        rep(Math.max(60, ms * 0.85));
      }, ms);
    };
    rep(450);
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach((ev) =>
    (ev === 'blur' ? window : document).addEventListener(ev, stop, true),
  );
})();
['input', 'change'].forEach((t) => document.getElementById('edit').addEventListener(t, queueAutosave));
// a duration field selects its time as you go in, so typing replaces it (issue 151 review, point 12)
document.getElementById('edit').addEventListener('focusin', (e) => {
  if (e.target.matches('input.dur')) e.target.select();
});
// the fields the card and the outline show: a change draws them again (Routine settings can be open beside them)
['eRounds', 'eRest', 'ePrep', 'eSec', 'eHold', 'eNotes', 'eLog', 'eSnd'].forEach((id) =>
  document.getElementById(id).addEventListener('input', () => {
    readHead();
    summary();
  }),
);
// blocks with an empty count length follow the routine's: keep their hint and combo preview in step
eSec.addEventListener('input', () => {
  document.querySelectorAll('#edit [data-rsec]').forEach((e) => (e.placeholder = `Routine (${cur.sec} s)`));
  cur.blocks.forEach((b) => pvUpd(b.id));
});
eSnd.addEventListener('change', () => {
  if (eSnd.value !== 'own') delete cur.snd;
  else if (!cur.snd) cur.snd = sndCopy(sndOf(cur));
  renderSnd();
  readHead();
  vfAll();
}); // Own: starts as a copy of Settings
speechSynthesis.onvoiceschanged = () => {
  vdShow();
  if (editOn() && cur) {
    renderSnd();
    vfAll();
  }
  if (document.getElementById('set').classList.contains('on')) openSettings();
};
initSoundUnlock();
document.addEventListener('keydown', (e) => {
  // a dialog (e.g. Stop on a following device) handles its own keys
  if (!run.classList.contains('on') || document.querySelector('dialog[open]')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    const s = X && X.steps && X.steps[X.i];
    if (s && (s.mode === 'tap' || s.type === 'wait')) tap();
    else togglePause();
  }
  if (e.code === 'ArrowRight') jump(1);
  if (e.code === 'ArrowLeft') jump(-1);
  if (e.code === 'Escape') stopRun();
});
setInterval(() => {
  if (CR) banner();
}, 5000);
let PNOW = partNow();
setInterval(() => {
  const p = partNow();
  if (p === PNOW) return;
  PNOW = p;
  if (document.querySelector('#lib.on, #routines.on')) renderList();
}, 60000); // a new part of the day: Up next moves along
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    scheduleSync(300);
    banner();
    if (document.querySelector('#lib.on, #routines.on')) renderList();
  }
});
// another window of the app on this device changed what's stored: take it over (ui/sync.js fromOtherWindow)
addEventListener('storage', (e) => {
  if (e.storageArea === localStorage) fromOtherWindow(e.key);
});
// the running workout across this device's windows (#79): which one plays it, and what it does (ui/sync.js fromWindow)
if (BC) BC.onmessage = (e) => fromWindow(e.data);
addEventListener('pagehide', bye);
addEventListener('pageshow', bye);
addEventListener('online', () => {
  if (!cloudP && localStorage.getItem('rf2_acct')) cloud();
});
initDrag();
watchChoices(); // a choice too wide for a row becomes a list (issue 282)

gearIc.outerHTML = svgi('sliders', 20);
weekIc.outerHTML = svgi('cal', 20);
document.querySelectorAll('i[data-ic]').forEach((e) => (e.outerHTML = svgi(e.dataset.ic, 18)));
document.querySelector('.ctrl .sm').innerHTML = svgi('x', 22, 2.5);
document.querySelectorAll('.ctrl .md')[0].innerHTML = svgi('prev', 24);
document.querySelectorAll('.ctrl .md')[1].innerHTML = svgi('next', 24);
document.querySelectorAll('[data-vol]').forEach((e) => (e.innerHTML = volCtl(e.dataset.vol))); // the sound controls
volShow();
pp.innerHTML = svgi('pause', 30);
minBtn.innerHTML = svgi('down', 22, 2.5);
renderList();
takeInMove(); // before route(): it takes its data out of the address (#move=…) first
route();
setSync('');
restoreRun();
banner();
countOpen({
  installed: matchMedia('(display-mode: standalone)').matches,
  account: !!localStorage.getItem('rf2_acct'),
  partsOff: !partsOn(),
});
if (localStorage.getItem('rf2_acct')) cloud();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
// re-acquire wake lock after switching apps mid-workout
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && X && X.steps && S.wake && navigator.wakeLock)
    try {
      X.wl = await navigator.wakeLock.request('screen');
    } catch (e) {}
});
// background beeps: queue them when hidden; when back, drop the queue and catch up without repeating what already played
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    bgOn();
    return;
  }
  const had = BG.length > 0;
  bgOff();
  if (!had || !X || !X.steps || X.p != null) return;
  const now = NOW(),
    bq = bqPlayed(now);
  catchUp(now);
  if (!X || !X.steps) return;
  bqBack(bq, now);
  const s = X.steps[X.i],
    t = (NOW() - X.s0) / 1000;
  if (s.type === 'time') X.lastSec = Math.ceil(s.dur - t);
  else if (s.mode === 'guided') {
    const per = s.counts * s.tempo + s.repPause,
      rep = Math.floor(t / per),
      k = Math.floor((t - rep * per) / s.tempo);
    if (k < s.counts) X.lastCount = rep * 1000 + k;
  }
});
