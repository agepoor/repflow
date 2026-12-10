/* Settings. */
import { does } from './actions.js';
import { details, issueUrl, mailtoUrl, reportText } from '../core/report.js';
import { PRESETS } from '../core/routine.js';
import { toast } from './html.js';
import { recentErrors } from './errors.js';
import { sndForm, vdShow, volCtl, volShow } from './sound.js';
import { R, S, persist, setR } from './storage.js';
import { cloud, resetDevice, setSync, syncCard, syncState } from './sync.js';
import { statsSwitched } from './stats.js';
import { MODES, applyMode, modeOf } from './theme.js';
import { renderList, renderParts, show } from './views.js';
// Reset all: the whole device starts over, signed out first if signed in (ui/sync.js resetDevice)
const resetAll = () => resetDevice();
function addPresets() {
  PRESETS().forEach((p) => {
    const i = R.findIndex((r) => r.name === p.name);
    setR(R.filter((r, k) => k === i || r.name !== p.name));
    const j = R.findIndex((r) => r.name === p.name);
    if (j >= 0) R[j] = p;
    else R.push(p);
  });
  persist();
  renderList();
}

function setOpt(k, v) {
  S[k] = v;
  persist();
} // a device setting from its checkbox
// a row of radio buttons like the editor's choices: Mode (light, dark or as the phone is, ui/theme.js) and the run
// screen's Timer
const choice = (key, label, opts, cur, act) =>
  `<span class="lbl2" id="${key}L">${label}</span><div class="seg" role="radiogroup" aria-labelledby="${key}L">${opts
    .map(
      ([v, l]) =>
        `<button type="button" role="radio" id="${key}-${v}" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}" ${does(act, v)}>${l}</button>`,
    )
    .join('')}</div>`;
const markChoice = (key, opts, v) =>
  opts.forEach(([k]) => {
    const b = document.getElementById(`${key}-${k}`);
    if (!b) return;
    b.setAttribute('aria-checked', String(k === v));
    b.classList.toggle('on', k === v);
  });
const modeChoice = () => choice('mode', 'Mode', MODES, modeOf(), 'click:setMode');
// the run screen's timer: a bar under the number (Focus, the default) or the circle around it. A device setting, like the
// volume: a phone held at arm's length and a computer across the room can differ
const TIMERS = [
  ['bar', 'Bar'],
  ['circle', 'Circle'],
];
const timerOf = () => (S.timer === 'circle' ? 'circle' : 'bar');
// a row of Settings with a switch at its end: the name, a hint under it, and the checkbox the label taps
const switchRow = (name, hint, on, act) =>
  `<label class="chk srow"><span class="srt">${name}${hint ? `<span class="muted">${hint}</span>` : ''}</span><input type="checkbox" ${on ? 'checked' : ''} ${act}></label>`;
function setMode(v) {
  S.mode = v;
  persist();
  applyMode();
  markChoice('mode', MODES, v);
}
// usage counts (ui/stats.js, issue 129): off also drops the counts still waiting to be sent
function setStats(on) {
  S.stats = on;
  persist();
  statsSwitched(on);
}
function setTimer(v) {
  S.timer = v;
  persist();
  markChoice('timer', TIMERS, v);
}
function openSettings() {
  setTimeout(vdShow);
  modeForm.innerHTML = modeChoice();
  timerForm.innerHTML = choice('timer', 'Timer', TIMERS, timerOf(), 'click:setTimer');
  devForm.innerHTML = `<div class="srow"><span class="srt">Volume</span>${volCtl('inline')}</div>${switchRow(
    'Vibrate',
    'Android only',
    S.vibrate,
    does('change:setOptChk', 'vibrate'),
  )}${switchRow('Keep screen on', '', S.wake, does('change:setOptChk', 'wake'))}`;
  setForm.innerHTML = sndForm(S, 'S');
  statsForm.innerHTML = switchRow(
    'Share usage counts',
    'How often the app and its features are used, never what’s in your routines',
    S.stats !== false,
    does('change:setStats'),
  );
  volShow();
  renderParts();
  cloud();
  document.getElementById('syncCard').innerHTML = syncCard();
  setSync(syncState);
  show('set');
}
/* a problem report from what this device knows right now: no routines, history or account (core/report.js) */
const reportDetails = () =>
  details({
    version: appVersion.textContent.replace(/^Version /, ''),
    ua: navigator.userAgent,
    installed: matchMedia('(display-mode: standalone)').matches,
    screen: `${screen.width}×${screen.height}`,
    lang: navigator.language,
    errors: recentErrors(),
    now: Date.now(),
  });
/* fills in a report link as it's tapped (it then opens as usual), or the "What's in it" preview as it opens */
function fillReport(el, kind) {
  const d = reportDetails();
  if (kind === 'email') el.href = mailtoUrl(d);
  else if (kind === 'issue') el.href = issueUrl(d);
  else if (el.open) reportPreview.textContent = reportText(d);
}
/* for a device where the email link opens nothing (no email app set up): the report on the clipboard, or shown and
   selected so it can be copied by hand where the clipboard isn't allowed */
async function copyReport() {
  const text = reportText(reportDetails());
  try {
    await navigator.clipboard.writeText(text);
    toast('Report copied. Paste it in an email to hello@punchpace.app.');
  } catch (e) {
    reportInfo.open = true;
    reportPreview.textContent = text;
    getSelection().selectAllChildren(reportPreview);
    toast('Copy the selected report and send it to hello@punchpace.app.');
  }
}
export {
  switchRow,
  resetAll,
  addPresets,
  setOpt,
  setMode,
  setStats,
  setTimer,
  timerOf,
  openSettings,
  fillReport,
  copyReport,
};
