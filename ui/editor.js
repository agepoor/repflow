/* The routine editor. */
import { does } from './actions.js';
import { bDur, holdMode, iconKey, logMode, CV, isNewer, mig, newBlock, norm, seqSteps, uid } from '../core/routine.js';
import { DN, DOW, PARTS, WHEN, partOf, rDays } from '../core/schedule.js';
import { callTxt, mkey, moves, movesOf, spoken, toneMap } from '../core/steps.js';
import { durStepSize, durWords, fmtDur, mmss, parseDur } from '../core/time.js';
import { rk, vSlow } from '../core/voice.js';
import { openWeek } from './week.js';
import { COLORS, NEWER, esc, svgi, toast, toneColor } from './html.js';
import { boxRate, startRun } from './runner.js';
import {
  SAYB,
  SV,
  ac,
  beep,
  comboTones,
  countPlan,
  fitRate,
  muted,
  say,
  silentHere,
  sndForm,
  vAt,
  vEd,
  vKey,
  voiceSec,
  withSnd,
} from './sound.js';
import { R, persist, setR } from './storage.js';
import { edReset, refreshSheet, renderOutline } from './outline.js';
import { ROUTING, openRoutines, partTxt, partsOn, renderList, show } from './views.js';
/* editor autosave: every change is written to the library shortly after you stop typing (and right away when the app is hidden) */
let autoT = null;
const editOn = () => document.getElementById('edit').classList.contains('on');
function queueAutosave() {
  if (!cur || !editOn() || isNewer(cur)) return;
  clearTimeout(autoT);
  autoT = setTimeout(autosave, 600);
}
function autosave() {
  clearTimeout(autoT);
  autoT = null;
  if (!cur || !editOn() || isNewer(cur)) return;
  readHead();
  const c = JSON.parse(JSON.stringify(cur));
  delete c._new;
  putR(c);
  persist();
  cur.upd = c.upd;
}
/* the editor copy replaces the library routine but keeps its newest change time, so a sync can't bring back the older version */
function putR(x) {
  const i = R.findIndex((r) => r.id === x.id);
  if (i >= 0) {
    x.upd = Math.max(x.upd || 0, R[i].upd || 0);
    R[i] = x;
  } else R.push(x);
}
function durHint(el, txt, bad) {
  const h = (el.closest('.durw') || el).parentNode.querySelector('.dh');
  if (h) {
    h.textContent = txt;
    h.classList.toggle('bad', !!bad);
  }
  el.classList.toggle('bad', !!bad);
}
function durSet(el, s) {
  el.dataset.v = Math.max(0, Math.round(+s || 0));
  el.value = fmtDur(el.dataset.v);
  durHint(el, '');
}
function durIn(el, set) {
  const min = +el.dataset.min || 0;
  let s = parseDur(el.value);
  if (s === null && min === 0) s = 0;
  if (s === null || isNaN(s) || s < min) {
    durHint(el, s === null || isNaN(s) ? '· try 1:30' : `· min ${durWords(min)}`, true);
    return;
  }
  el.dataset.v = s;
  durHint(el, '· ' + durWords(s));
  if (set) set(s);
}
function durOut(el) {
  durSet(el, el.dataset.v);
}
function durStep(btn) {
  const el = btn.parentNode.querySelector('input');
  const min = +el.dataset.min || 0;
  let s = parseDur(el.value);
  if (s === null || isNaN(s)) s = +el.dataset.v || 0;
  const d = +btn.dataset.d;
  let n;
  if (d > 0) {
    const st = durStepSize(s);
    n = Math.floor(s / st) * st + st;
  } else {
    const st = durStepSize(Math.max(0, s - 1));
    n = Math.ceil(s / st) * st - st;
  }
  n = Math.max(min, n);
  el.value = String(n);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  durSet(el, el.dataset.v);
  try {
    navigator.vibrate && navigator.vibrate(8);
  } catch (e) {}
}
/* a duration field's − and +, named after their field so a screen reader says which (issue 151 review, point 11) */
const ds = (lbl) =>
  `<button type="button" class="ds" tabindex="-1" data-d="-1" aria-label="${lbl}, shorter">−</button><button type="button" class="ds" tabindex="-1" data-d="1" aria-label="${lbl}, longer">+</button>`;
function dur(id, k, v, lbl, min = 0) {
  v = Math.max(min, Math.round(+v || 0));
  return `<div><label for="${id}-${k}">${lbl} <span class="dh"></span></label><div class="durw"><input id="${id}-${k}" class="dur" inputmode="decimal" autocomplete="off" placeholder="0:00" data-min="${min}" data-v="${v}" value="${fmtDur(v)}" ${does('input:durInB blur:durOut', id, k)}>${ds(lbl)}</div></div>`;
}
function toggleArchiveCur() {
  if (isNewer(cur)) return toast(NEWER);
  readHead();
  if (cur.archived) delete cur.archived;
  else cur.archived = true;
  saveRoutine(false);
}

let cur = null;
const BT = {
  reps: [svgi('hash', 18), 'Reps / counts', 'orange'],
  timed: [svgi('timer', 18), 'Timed', 'red'],
  seq: [svgi('steps', 18), 'Sequence', 'purple'],
  boxing: [svgi('glove', 18), 'Boxing combos', 'blue'],
  rest: [svgi('moon', 18), 'Rest', 'green'],
};
let EDBACK = 'lib'; // where the editor's Back goes: home, the Routines page or the week it was opened from
function newRoutine(from) {
  EDBACK = from === 'routines' ? from : 'lib';
  cur = {
    id: uid(),
    name: 'New routine',
    icon: 'activity',
    color: 'orange',
    rounds: 1,
    rest: 60,
    prep: 10,
    notes: '',
    blocks: [],
    _new: true,
  };
  fillEditor();
  show('edit');
}
function openEditor(id, from) {
  EDBACK = from || 'lib';
  cur = JSON.parse(JSON.stringify(R.find((r) => r.id === id)));
  fillEditor();
  show('edit');
}
function renderSwatches() {
  eColorPick.innerHTML = Object.entries(COLORS)
    .map(
      ([n, c]) =>
        `<button role="radio" aria-checked="${n === eColor.value}" aria-label="${cap(n)}" title="${cap(n)}" class="${n === eColor.value ? 'on' : ''}" style="--c:${c}" ${does('click:pickColor', n)}>${n === eColor.value ? svgi('check', 16, 3) : ''}</button>`,
    )
    .join('');
}
const cap = (n) => n[0].toUpperCase() + n.slice(1);
function pickColor(n) {
  eColor.value = n;
  cur.color = n;
  renderSwatches();
  renderDays();
  summary(); // the card, the timeline and the rows take the new colour
}
// a day button's name for a screen reader: the whole day, not the one letter it shows (two T's, two S's)
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function renderDays() {
  const d = rDays(cur);
  eDays.style.setProperty('--c', COLORS[cur.color] || COLORS.orange);
  eDays.innerHTML = DOW.map(
    (x) =>
      `<button type="button" class="${d.includes(x) ? 'on' : ''}" aria-pressed="${d.includes(x)}" aria-label="${DAY[x]}" title="${DN[x]}" ${does('click:toggleDay', x)}>${DN[x][0]}</button>`,
  ).join('');
  eDaysHint.textContent = d.length
    ? '· in Today on ' + (d.length === 7 ? 'every day' : d.length === 1 ? DN[d[0]] : d.length + ' days')
    : '· none picked: any day';
  renderWhen();
}
function renderWhen() {
  const w = partOf(cur);
  eWhen.parentNode.hidden = !partsOn();
  eWhen.style.setProperty('--c', COLORS[cur.color] || COLORS.orange);
  eWhen.innerHTML = ['', ...PARTS]
    .map(
      (x) =>
        `<button type="button" class="${w === x ? 'on' : ''}" aria-pressed="${w === x}" title="${x ? WHEN[x] + ' · ' + partTxt(x) : 'Anytime · no fixed moment'}" ${does('click:setWhen', x)}>${x ? WHEN[x] : 'Anytime'}</button>`,
    )
    .join('');
  eWhenHint.textContent = w ? '· ' + partTxt(w) : '· no fixed moment';
}
function setWhen(x) {
  if (x && partOf(cur) !== x) cur.when = x;
  else delete cur.when;
  renderWhen();
  summary();
}
function toggleDay(x) {
  const d = rDays(cur);
  const n = d.includes(x) ? d.filter((y) => y !== x) : [...d, x];
  if (n.length) cur.days = DOW.filter((y) => n.includes(y));
  else delete cur.days;
  renderDays();
  summary();
}
function fillEditor() {
  cur = norm(mig(cur));
  // from a newer version of the app: shown, not edited
  edit.classList.toggle('ro', isNewer(cur));
  if (isNewer(cur)) return renderRO();
  // a new routine not named yet: the name field shows its placeholder (issue 151 review, point 12); it is saved as New routine
  eName.value = cur._new && cur.name === 'New routine' ? '' : cur.name;
  eRounds.value = cur.rounds;
  durSet(eRest, cur.rest);
  durSet(ePrep, cur.prep);
  eNotes.value = cur.notes || '';
  eSec.value = cur.sec || 1;
  eLog.value = logMode(cur);
  eHold.value = holdMode(cur);
  eColor.value = cur.color in COLORS ? cur.color : 'orange';
  renderSwatches();
  renderDays();
  renderSnd();
  edReset();
  renderBlocks();
}
/* a routine from a newer version, read-only: its name, its steps by name, and how to get the app that can change it */
function renderRO() {
  edRO.innerHTML = `<h3 class="m-0">${esc(cur.name || 'Routine')}</h3><p>${NEWER}</p><ul>${(Array.isArray(cur.blocks)
    ? cur.blocks
    : []
  )
    .map((b) => `<li>${esc((b && b.name) || 'Step')}</li>`)
    .join('')}</ul>`;
}
/* a number as − value +, the same control as a length's (one way to set a number, design/README.md): its unit after the
   value instead of in the label. o.unit: 's' or '×'; o.hint: words after the label; o.ph: what an empty field means
   (the routine's own seconds per count), and then empty is stored as 0 */
function num(id, k, v, lbl, step = 1, min = 0, o = {}) {
  const hint = o.hint ? ` <span class="dh">${o.hint}</span>` : '';
  return `<div><label for="${id}-${k}">${lbl}${hint}</label>${numBox(`${id}-${k}`, v, lbl, step, min, o, does(o.ph ? 'input:setB0' : 'input:setBN', id, k))}</div>`;
}
// the control itself, also for fields outside a step (Routine settings, the rounds): − and + named after the field
function numBox(fid, v, lbl, step, min, o, on) {
  const ph = o.ph != null ? ` placeholder="${o.ph}"` : '',
    unit = o.unit ? `<span class="nunit" aria-hidden="true">${o.unit}</span>` : '';
  return `<div class="nstep"><button type="button" class="ds" tabindex="-1" data-d="-1" aria-label="${lbl}, less">−</button><span class="nval"><input id="${fid}" type="number" inputmode="decimal" step="${step}" min="${min}" value="${v ?? ''}"${ph} ${on}>${unit}</span><button type="button" class="ds" tabindex="-1" data-d="1" aria-label="${lbl}, more">+</button></div>`;
}
/* − or + on a number: one step (held down: again and again, see ui/main.js), kept on the step's grid and above its
   minimum; from an empty field, from what empty means (its placeholder) */
function numStep(btn) {
  const el = btn.closest('.nstep').querySelector('input'),
    st = +el.step || 1,
    min = el.min === '' ? -Infinity : +el.min,
    max = el.max === '' ? Infinity : +el.max;
  const from = el.value === '' ? parseFloat(el.placeholder) || 0 : +el.value || 0;
  const v = Math.min(max, Math.max(min, Math.round((from + st * +btn.dataset.d) / st) * st));
  el.value = String(+v.toFixed(3));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  try {
    navigator.vibrate && navigator.vibrate(8);
  } catch (e) {}
}
/* after a change to the steps: the outline and the open step's sheet again (via summary) */
function renderBlocks() {
  summary();
  refreshSheet();
}
/* editor: the voice can't keep up with this block (estimated for this device's voice): what happens instead; for combos, as chosen under Calls */
function repsVoice(b) {
  if (!vEd() || b.mode === 'tap' || SV().speakCounts === 'off') return null;
  const p = countPlan(
    {
      counts: Math.max(1, b.counts | 0),
      reps: Math.max(1, b.reps | 0),
      tempo: b.tempo > 0 ? b.tempo : cur.sec || 1,
      repPause: +b.repPause || 0,
      cues: (b.cues || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    },
    SV().lang,
  );
  return p.say === SV().speakCounts ? null : p;
}
function vfNote(b) {
  return withSnd(cur, () => vfNote0(b));
} // with this routine's sound & voice
function vfNote0(b) {
  const f = (x) => +x.toFixed(1),
    f2 = (x) => +x.toFixed(2),
    warn = (t) => `<span class="vw">${svgi('alert', 14, 2.5)}<span>${t}</span></span>`;
  if (b.type === 'reps') {
    const p = repsVoice(b);
    if (!p || !p.w) return '';
    return `<div class="vnote">${warn(`${SV().speakCounts === 'reps' ? 'Rep numbers' : 'Counts'} too fast to speak · “${esc(p.w.t)}” needs ~${f(p.w.v)} s, gets ${f2(p.w.slot)} s`)}<span class="muted">${p.say === 'reps' ? 'Counts beep; the rep number is spoken at the start of each rep.' : 'Beeps only, no voice.'} A longer count length or a faster voice (${cur.snd ? 'Sound &amp; voice' : 'Settings'}) brings it back.</span>${vState(b.id, [p.w.t], SV().lang)}</div>`;
  }
  if (b.type === 'seq') {
    if (!vEd()) return '';
    const lang = SV().lang,
      F = [];
    let n = 0,
      w = null; // the next step cuts a phrase off
    seqSteps(b).forEach((x) => {
      if (x.tap || x.q) return;
      const v = voiceSec(x.t, SV().rate, lang);
      if (!vSlow(v, x.dur)) return;
      n++;
      F.push(x.t);
      if (!w || v - x.dur > w.v - w.d) w = { v, d: x.dur, t: x.t };
    });
    return n
      ? `<div class="vnote">${warn(`Voice too slow for ${n === 1 ? '1 step' : `${n} steps`} · “${esc(w.t)}” needs ~${f(w.v)} s, gets ${f2(w.d)} s`)}<span class="muted">The next step cuts it off. Give it more time with @, or a shorter name.</span>${vState(b.id, F, lang)}</div>`
      : '';
  }
  if (b.type !== 'boxing' || !vEd() || b.vfit === 'tones') return ''; // Tones only: the voice doesn't say the calls
  const cl = b.tempo > 0 ? b.tempo : cur.sec || 1,
    g = Math.max(0, +b.minGap || 0),
    G = Math.max(g, +b.maxGap || 0),
    lang = SV().lang,
    pace = b.vfit === 'pace';
  const L = (b.combos || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean),
    F = [];
  let n = 0,
    fast = 0,
    beep = 0,
    w = null;
  L.forEach((l) => {
    const tx = callTxt(l),
      m = moves(l) * cl,
      v = voiceSec(tx, SV().rate, lang);
    if (!vSlow(v, m + g)) return;
    n++;
    F.push(tx);
    if (!w || v - m > w.v - w.m) w = { v, m };
    if (fitRate(tx, m + g, lang)) fast++;
    else beep++;
  });
  if (!n) return '';
  const tm = G > g ? `${f2(w.m + g)}–${f2(w.m + G)} s` : `${f2(w.m + g)} s`;
  const body = !pace
    ? `Calls wait for the voice: up to ~${f(w.v)} s apart instead of ${tm}.`
    : beep && fast
      ? `Calls stay on time: ${fast} said faster, ${beep} as tones (shown on screen).`
      : beep
        ? `Calls stay on time: ${n === L.length ? 'as tones, each call shown on screen' : `${beep} as tones (shown on screen), the others are said`}.`
        : 'Calls stay on time: the voice speaks faster (up to 1.5×).';
  return `<div class="vnote">${warn(`Voice too slow for ${n === L.length ? (n === 1 ? 'this combo' : `all ${n} combos`) : `${n} of ${L.length} combos`} · needs ~${f(w.v)} s, time per call ${tm}`)}<span class="muted">${body}</span>${vState(b.id, F, lang)}</div>`;
}
/* in a voice note: are these times measured (said on this device) or estimated? Estimated: Measure lets the voice say them once */
let VFLAG = {},
  VMS = 0; // per block: its slow phrases not heard yet · VMS: measuring
function vState(id, ts, lang) {
  const k = vKey(lang),
    r = SV().rate,
    x = rk(r) + '×';
  ts = [...new Set(ts)].filter((t) => vAt(k, t, r) == null);
  VFLAG[id] = ts;
  const one = ts.length === 1;
  return `<span class="vst">${!ts.length ? `Measured with this voice at ${x} on this device.` : `Estimated: the voice hasn't said ${one ? 'this' : 'these'} at ${x} on this device yet. ${VMS ? 'Listening…' : `<button type="button" class="ghost" ${does('click:vMeasure', id)} title="The voice says ${one ? 'it' : 'them'} once, so the app can time ${one ? 'it' : 'them'}">${svgi('play', 12)}Measure</button>`}`}</span>`;
}
function vMeasure(id) {
  const L = (VFLAG[id] || []).slice(0, 8);
  if (!L.length || VMS) return;
  ac();
  VMS = 1;
  const t0 = performance.now();
  let i = 0;
  vfAll();
  const next = () => {
    const ss = speechSynthesis,
      end = () => {
        VMS = 0;
        vfAll();
        if (cur && cur.snd) renderSnd();
      };
    if (!editOn() || performance.now() - t0 > 40000) return end();
    if (ss.speaking || ss.pending || performance.now() < SAYB + 200) return setTimeout(next, 150);
    if (i >= L.length) return end();
    withSnd(cur, () => say(L[i++], true, false, { force: true }));
    setTimeout(next, 400);
  }; // one at a time, each from silence (vLearn times it)
  next();
}
function seqInfo(b) {
  const L = seqSteps(b);
  if (!L.length) return '';
  const tp = L.filter((x) => x.tap).length,
    bad = L.filter((x) => x.bad);
  return `<span>${L.length} move${L.length !== 1 ? 's' : ''} · ${mmss(bDur(b))}${tp ? ` + ${tp} tap${tp > 1 ? 's' : ''}` : ''}</span>${bad.length ? `<br><span class="warn">${svgi('alert', 14, 2.5)} Not understood: ${bad.map((x) => `“@${esc(x.v)}”`).join(', ')} · use @6, @1.5, @1:30 or @tap</span>` : ''}`;
}
function cueInfo(b) {
  const n = (b.cues || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean).length,
    c = Math.max(1, b.counts | 0);
  if (!n) return '';
  const ok = n === c;
  // how the words fit the counts, in a line: one each, or what happens to the counts without a word or the extra words
  const msg = ok
    ? `${n} word${n > 1 ? 's' : ''}, one per count`
    : n < c
      ? `${n} word${n > 1 ? 's' : ''} for ${c} counts: ${n + 1 === c ? `count ${c} shows its number` : `counts ${n + 1}–${c} show their numbers`}`
      : `${n} words for ${c} counts: the last ${n - c > 1 ? `${n - c} aren't` : "one isn't"} said`;
  return `<span class="${ok ? 'ok' : 'warn'}">${svgi(ok ? 'check' : 'alert', 14, 2.5)} ${msg}</span>`;
}
function setB(id, k, v) {
  const b = cur.blocks.find((b) => b.id === id);
  if (!b) {
    renderBlocks();
    return;
  }
  b[k] = v;
  if (k === 'cues' || k === 'counts') {
    const el = document.getElementById('cc_' + id);
    if (el) el.innerHTML = cueInfo(b);
  }
  if (k === 'mode') renderBlocks();
  else if (k !== 'name') pvUpd(id);
  summary();
}
function setRun(id, v) {
  const b = cur.blocks.find((b) => b.id === id);
  if (!b) {
    renderBlocks();
    return;
  }
  if (v === 'first') b.firstOnly = true;
  else delete b.firstOnly;
  b.lastOnly = v === 'last';
  summary();
}
/* adds a block at the end (or at index at); returns its id */
function addBlock(t, at) {
  const b = newBlock(t, uid());
  cur.blocks.splice(at == null ? cur.blocks.length : at, 0, b);
  renderBlocks();
  return b.id;
}
function mv(i, d) {
  const j = i + d;
  if (j < 0 || j >= cur.blocks.length) return;
  [cur.blocks[i], cur.blocks[j]] = [cur.blocks[j], cur.blocks[i]];
  renderBlocks();
}
function dup(i) {
  cur.blocks.splice(i + 1, 0, { ...cur.blocks[i], id: uid() });
  renderBlocks();
}
function rm(i) {
  cur.blocks.splice(i, 1);
  renderBlocks();
}
function readHead() {
  cur.icon = iconKey(cur);
  cur.name = eName.value.trim() ? eName.value : 'New routine';
  cur.rounds = Math.max(1, +eRounds.value || 1);
  cur.rest = +eRest.dataset.v || 0;
  cur.prep = +ePrep.dataset.v || 0;
  cur.color = eColor.value;
  cur.notes = eNotes.value;
  cur.sec = Math.min(10, Math.max(0.05, +eSec.value || 1));
  const lg = eLog.value;
  if (lg === 'off') cur.nolog = true;
  else delete cur.nolog;
  if (lg === 'log') cur.streak = false;
  else if (cur.streak === false) delete cur.streak;
  if (eSnd.value !== 'own') delete cur.snd;
  if (eHold.value) cur.hold = eHold.value;
  else delete cur.hold;
  cur.cv = CV;
}
/* after every change: the routine read from its fields, the outline drawn again, and saved shortly */
function summary() {
  readHead();
  renderOutline();
  queueAutosave();
}
let TESTING = null; // the routine a test run was started from the editor for: stopping it comes back here (issue 151)
function saveRoutine(start) {
  clearTimeout(autoT);
  autoT = null;
  // a routine from a newer version: read-only, so leaving writes nothing, and it can't start here
  if (isNewer(cur)) {
    if (start) return toast(NEWER);
    back();
    return;
  }
  // a new routine made from Home is shown on the Routines page, where every routine is: Home lists only today's
  if (cur._new && EDBACK === 'lib' && !ROUTING) EDBACK = 'routines';
  keep();
  TESTING = start === 'test' ? cur.id : null;
  if (start) startRun(cur.id, start === 'test');
  else back();
}
function keep() {
  readHead();
  delete cur._new;
  putR(cur);
  persist();
  renderList();
}
// the side bar on wide screens (issue 193) leaves the editor for another view: it saves as Back does, then goes there
function leaveEditor() {
  clearTimeout(autoT);
  autoT = null;
  if (!isNewer(cur)) keep();
}
// leaving the editor: back where it was opened from
function back() {
  if (EDBACK === 'week' && !ROUTING) openWeek();
  else if (EDBACK === 'routines') openRoutines();
  else show('lib');
}
/* a test run ended (runner.js endRun): true when it was started here and the editor is still under it, which then has
   focus back on Test, so tweak and test again is one tap each */
function afterTest(id) {
  const t = TESTING === id && editOn() && cur && cur.id === id;
  TESTING = null;
  if (t) document.querySelector('#edit .tst').focus({ preventScroll: true });
  return t;
}
function closeEditor() {
  saveRoutine(false);
}
function deleteRoutine() {
  if (!confirm('Delete this routine?')) return;
  clearTimeout(autoT);
  autoT = null;
  setR(R.filter((r) => r.id !== cur.id));
  persist();
  renderList();
  back();
}
function renderSnd() {
  if (!cur) return;
  const o = cur.snd;
  eSnd.value = o ? 'own' : '';
  eSndBox.hidden = !o;
  eSndBox.innerHTML = o
    ? `<div class="muted span-all fs-sm">This routine uses these instead of Settings → Sound &amp; voice for routines. Volume, vibrate and keep screen on are for the whole app (Settings → Run).</div>` +
      sndForm(o, 'R')
    : '';
}
function playCombo(id, n) {
  const b = cur && cur.blocks.find((x) => x.id === id),
    l =
      b &&
      (b.combos || '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)[n];
  if (l)
    withSnd(cur, () => {
      const cl = b.tempo > 0 ? b.tempo : cur.sec || 1,
        tx = callTxt(l),
        m = b.vfit;
      let r = 0;
      if (vEd() && !muted && !silentHere() && m !== 'tones') {
        r = SV().rate || 1;
        if (m === 'pace') {
          const s = {
              combos: (b.combos || '')
                .split('\n')
                .map((x) => x.trim())
                .filter(Boolean),
              cl,
              minGap: b.minGap,
            },
            k = fitRate(tx, moves(l) * cl + Math.max(0, +b.minGap || 0));
          r = k && Math.max(k, boxRate(s));
        }
      }
      if (r) {
        say(tx, true, false, { call: true, rate: r, force: true });
        beep(1500, 0.05, 'square', 0.4);
      } else comboTones(l, cl, toneMap(cur.blocks), ac().currentTime + 0.05, true);
    });
} // editor ▶: as set under Calls (voice, faster voice or tones; silent when muted, like everything else)
function poolPreview(id) {
  return withSnd(cur, () => poolPreview0(id));
} // with this routine's sound & voice
function poolPreview0(id) {
  const b = cur && cur.blocks.find((x) => x.id === id);
  if (!b) return '';
  const cl = b.tempo > 0 ? b.tempo : cur.sec || 1,
    vo = vEd() && b.vfit !== 'tones',
    g = Math.max(0, +b.minGap || 0),
    tm = toneMap(cur.blocks);
  const L = (b.combos || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!L.length) return '';
  return L.map((l, n) => {
    const m = movesOf(l),
      v = vo ? voiceSec(callTxt(l), SV().rate, SV().lang) : 0,
      sl = vo && vSlow(v, moves(l) * cl + g);
    /* one row a combo, divided by lines: play on the content edge, its moves as tags, and under them what it takes */
    return `<div class="pvrow"><button class="pvp" ${does('click:playCombo', id, n)} title="${vo ? 'Play as in the workout' : 'Play as tones'}" aria-label="${vo ? 'Play as in the workout' : 'Play as tones'}">${svgi('play', 18)}</button><div class="pvwhat"><div class="pvtags">${m
      .map((t) => {
        const i = tm.get(mkey(t));
        return `<span class="tag${i >= 0 ? ` t" style="--t:${toneColor(i)}` : ''}">${esc(spoken(t))}</span>`;
      })
      .join(
        '',
      )}</div><p class="fhint">${m.length} move${m.length !== 1 ? 's' : ''} · ${+(m.length * cl).toFixed(2)} s + extra${vo ? ` · <span class="${sl ? 'warn' : ''}">voice ~${+v.toFixed(1)} s</span>` : ''}</p></div></div>`;
  }).join('');
}
function pvUpd(id) {
  if (cur)
    cur.blocks.forEach((x) => {
      const e = x.type === 'boxing' && document.getElementById('pv-' + x.id);
      if (e) e.innerHTML = poolPreview(x.id);
    }); // all: a routine's moves share their tones
  const n = document.getElementById('vf-' + id),
    b = cur && cur.blocks.find((x) => x.id === id);
  if (n && b) n.innerHTML = vfNote(b);
  const q = b && b.type === 'seq' && document.getElementById('sq-' + id);
  if (q) q.innerHTML = seqInfo(b);
}
function vfAll() {
  if (!cur) return;
  pvUpd();
  cur.blocks.forEach((b) => {
    const n = document.getElementById('vf-' + b.id);
    if (n) n.innerHTML = vfNote(b);
  });
} // every block's voice note and combo preview
// for the modules that replace these
function setCur(v) {
  cur = v;
}
export {
  autoT,
  afterTest,
  ds,
  renderBlocks,
  editOn,
  queueAutosave,
  autosave,
  durIn,
  durOut,
  durStep,
  numStep,
  numBox,
  toggleArchiveCur,
  cur,
  newRoutine,
  openEditor,
  pickColor,
  setWhen,
  toggleDay,
  fillEditor,
  vMeasure,
  setB,
  setRun,
  addBlock,
  mv,
  dup,
  rm,
  readHead,
  summary,
  saveRoutine,
  closeEditor,
  leaveEditor,
  deleteRoutine,
  renderSnd,
  playCombo,
  pvUpd,
  vfAll,
  setCur,
  BT,
  dur,
  durSet,
  num,
  cueInfo,
  seqInfo,
  poolPreview,
  vfNote,
};
