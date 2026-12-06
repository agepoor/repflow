/* The editor's main screen (issue 152, the only editor since 191; the Focus layout since 151): a silent preview, the
   routine as tiles on a timeline drawn to scale, and as a flat outline. It writes the routine through the fields
   ui/editor.js reads (readHead): the routine settings are in Routine settings, the rest in a hidden holder (#edFields),
   and a step opens in a sheet, or in the panel beside the outline on a wide screen. */
import { does } from './actions.js';
import { bDur } from '../core/routine.js';
import { mmss } from '../core/time.js';
import { timeline, tlTotal } from '../core/timeline.js';
import { onDrawing, partAt as atDrawing, ticks } from '../core/preview.js';
import {
  addBlock,
  cur,
  ds,
  dur,
  durIn,
  playCombo,
  renderBlocks,
  retypeB,
  rm,
  setB,
  setRun,
  summary,
} from './editor.js';
import { drawing, playing, pvReset, pvSeek, pvSeekPart, pvSet, pvShare } from './preview.js';
import * as SH from './sheets.js';
import { COLORS, esc, svgi } from './html.js';
import { aboutRoutine } from '../core/about.js';
import { partsOn } from './views.js';
/* wide enough for two columns (issue 156): what you open shows in a panel beside the outline instead of a sheet over
   it. In em, so a larger text size keeps the phone layout longer */
const WIDE = matchMedia('(min-width: 48em)');
const wide = () => WIDE.matches;
let SEL = -1; // the timeline part that's picked, -1: none
let PARTS = [];
let SHEET = null; // what the sheet shows: { kind, id, at }
let OPENER = null; // where focus goes back to when the sheet closes

/* a routine opens on its outline: Routine settings closed, nothing picked on the timeline */
function edReset() {
  edit.classList.remove('more');
  SEL = -1;
  pvReset();
  undoHide();
}

// what happens after each round (the routine's Continue setting), as said under Rest between rounds
const HOLD = { '': 'Go on', rounds: 'Wait for a tap', blocks: 'Tap before every step' };
const time = (s) => (s == null ? 'tap' : mmss(s));
const runs = (b) => (b.firstOnly ? ' · round 1 only' : b.lastOnly ? ' · last round only' : '');
// which outline row a timeline part lights up
const keyOf = (p) => (p.bid ? 'b:' + p.bid : p.after ? 'a:' + p.after : p.kind);

/* the settings and notes card: what the routine's settings say, in its colour (core/about.js) */
function renderAbout() {
  const a = aboutRoutine(cur, { parts: partsOn() });
  edit.style.setProperty('--rc', COLORS[cur.color] || COLORS.orange);
  e2When.textContent = a.when;
  e2How.textContent = a.more;
  e2Notes.textContent = a.notes;
}
/* one row of the outline: its number, a bar (the routine's colour for work, muted for get ready and rests), the name,
   the time and an arrow. kind: work, prep or rest */
function row(k, no, kind, name, time, act, extra = '') {
  return `<button class="olrow ${kind}" data-k="${k}" ${act}${extra}><span class="olno tnum">${no || ''}</span><span class="olbar"></span><span class="grow">${name}</span><span class="tnum">${time}</span><span class="olgo">${svgi('right', 16)}</span></button>`;
}
/* the name's length against its limit (issue 220), shown only near it so it stays quiet while you type a short name */
const NAME_MAX = 40,
  NAME_COUNT = 30;
function nameCount() {
  const n = e2Name.value.length;
  e2Count.hidden = n < NAME_COUNT;
  e2Count.textContent = n < NAME_COUNT ? '' : `${n} / ${NAME_MAX}`;
}
/* fills in the card, the timeline and the outline from the routine being edited */
function renderOutline() {
  if (!cur) return;
  // the name as typed (eName): a new routine's is empty, with its placeholder, until you name it
  if (document.activeElement !== e2Name) e2Name.value = eName.value;
  nameCount();
  renderAbout();
  renderTimeline();
  const n = Math.max(1, cur.rounds | 0);
  // only the steps are numbered, as in the header's count and the preview (issue 151 review, point 5)
  let no = 0;
  // spaced by what things are to each other (design/README.md): Get ready, then the rounds as one group: their heading
  // 8px above the steps, the round's end 12px below them
  const rows = [row('prep', 0, 'olprep prep', 'Get ready', mmss(cur.prep), does('click:edSheet', 'prep'))];
  const head = `<div class="olrounds"><h3 id="e2RoundsT">Rounds</h3><div class="stepper" role="group" aria-labelledby="e2RoundsT"><button class="ghost" aria-label="One round fewer" ${n <= 1 ? 'disabled' : ''} ${does('click:e2Rounds', -1)}>−</button><output id="e2Rounds" aria-live="polite">${n}</output><button class="ghost" aria-label="One round more" ${does('click:e2Rounds', 1)}>+</button></div></div>`;
  const group = [];
  // each step a numbered row; a step's rest after it a row of its own
  const list = [];
  if (!cur.blocks.length) list.push('<p class="olempty muted fs-sm">No steps yet. Add one below.</p>');
  cur.blocks.forEach((b) => {
    const when = runs(b) ? `<span class="muted fs-sm">${runs(b).slice(3)}</span>` : '';
    if (b.type === 'rest')
      list.push(
        row(
          `b:${b.id}`,
          0,
          'olrest olrb',
          esc(b.name || 'Rest') + when,
          mmss(b.work),
          does('click:edSheet', 'step', b.id),
        ),
      );
    else
      list.push(
        row(
          `b:${b.id}`,
          ++no,
          'olwork',
          `<b>${esc(b.name)}</b>${when}`,
          time(bDur(b, cur)),
          does('click:edSheet', 'step', b.id),
        ),
      );
    if (b.type !== 'rest' && b.restAfter > 0)
      list.push(
        row(
          `a:${b.id}`,
          0,
          'olrest olr',
          'Rest',
          mmss(b.restAfter),
          does('click:edSheet', 'after', b.id),
          ` aria-label="Rest after ${esc(b.name)}: ${mmss(b.restAfter)}"`,
        ),
      );
  });
  group.push(`<div class="olset">${head}<div class="olcard">${list.join('')}</div></div>`);
  if (n > 1)
    group.push(
      row(
        'round',
        0,
        'olrest olrend',
        `Rest between rounds<span class="muted fs-sm">then ${HOLD[cur.hold || ''].toLowerCase()}</span>`,
        mmss(cur.rest),
        does('click:edSheet', 'round'),
      ),
    );
  rows.push(`<div class="olgroup">${group.join('')}</div>`);
  e2List.innerHTML = rows.join('');
  light();
  // the open step's summary line follows its changes
  const b = SHEET && SHEET.kind === 'step' && cur.blocks.find((x) => x.id === SHEET.id),
    sum = document.getElementById('shSum'),
    title = document.getElementById('edSheetT');
  if (b && sum) sum.textContent = SH.sumLine(b);
  if (b && title) title.textContent = SH.stepTitle(b);
  const mt = b && document.getElementById(b.id + '-moreT');
  if (mt) mt.innerHTML = SH.moreTitle(b);
  const cn = b && b.type === 'boxing' && document.getElementById(b.id + '-combos-n');
  if (cn) cn.textContent = `· ${SH.items(b, 'combos').length}`;
}

/* the timeline (Focus board): every part a tile as long as it runs (a part without a fixed length a short striped one),
   its name and time on it, under a ruler, with the preview's playhead. On a phone it is wider than the screen and
   scrolls sideways; on a wide screen it fits */
const TL_PX = 2.5; // px per s on a phone
function renderTimeline() {
  PARTS = timeline(cur);
  if (SEL >= PARTS.length) SEL = -1;
  const t = tlTotal(PARTS);
  e2Tot.textContent = `≈ ${mmss(t.time)}${t.taps ? ` + ${t.taps} tap${t.taps > 1 ? 's' : ''}` : ''}`;
  const steps = cur.blocks.filter((b) => b.type !== 'rest').length;
  e2Shape.textContent = `${steps} step${steps !== 1 ? 's' : ''}`;
  pvSet(cur, PARTS, t.time, follow);
  const { spans, all } = drawing(),
    pc = (x) => (all ? (x / all) * 100 : 0);
  e2TlIn.style.setProperty('--tlw', `${Math.round(all * TL_PX)}px`);
  e2Tl.innerHTML =
    PARTS.map((p, i) => {
      const time = p.kind === 'wait' ? 'Tap' : p.dur == null ? 'Tap' : mmss(p.dur);
      // its name and time as a tooltip too: a tile too narrow shows neither (tiny)
      return `<span class="tls ${p.kind}${p.dur == null ? ' open' : ''}" data-i="${i}" title="${esc(p.label)} · ${time}" style="left:${pc(spans[i].at)}%;width:${pc(spans[i].len)}%"><span class="tln">${esc(p.label)}</span><span class="tlt tnum">${time}</span></span>`;
    }).join('') + '<span class="tlph" id="e2Head"></span>';
  // the rounds over the tiles: each round's stretch, from its first part to its last (Get ready belongs to none)
  const n = Math.max(1, cur.rounds | 0);
  const bands = [];
  if (n > 1)
    PARTS.forEach((p, i) => {
      if (p.kind === 'prep' || p.kind === 'round') return;
      const b = bands[p.round - 1] || (bands[p.round - 1] = { at: spans[i].at, end: 0 });
      b.end = spans[i].at + spans[i].len;
    });
  e2Bands.innerHTML = bands
    .map((b, k) => `<span style="left:${pc(b.at)}%;width:${pc(b.end - b.at)}%">Round ${k + 1}</span>`)
    .join('');
  e2Bands.hidden = !bands.length;
  e2PrepT.textContent = mmss(cur.prep || 0);
  e2RndT.textContent = `${n} round${n > 1 ? 's' : ''}`;
  e2Marks.innerHTML = ticks(t.time)
    .map((x) => `<span style="left:${pc(onDrawing(PARTS, spans, x))}%">${mmss(x)}</span>`)
    .join('');
  e2Tl.setAttribute('aria-valuemin', '0');
  e2Tl.setAttribute('aria-valuemax', String(Math.max(0, PARTS.length - 1)));
  follow(pvShare(), playing());
  requestAnimationFrame(tiny);
}
// a tile too narrow for its name and time shows only its colour
function tiny() {
  e2Tl.querySelectorAll('.tls').forEach((e) => e.classList.toggle('tiny', e.offsetWidth < 48));
}
new ResizeObserver(() => tiny()).observe(e2TlIn);
/* the playhead follows the preview; while it plays on a phone, the timeline scrolls to keep it in view */
function follow(share, on) {
  const h = document.getElementById('e2Head');
  if (!h) return;
  h.style.left = `${share * 100}%`;
  if (!on) return;
  const x = h.offsetLeft,
    w = e2TlS.clientWidth;
  if (x < e2TlS.scrollLeft || x > e2TlS.scrollLeft + w - 24) e2TlS.scrollLeft = Math.max(0, x - w / 3);
}
// what a part is, for the line under the timeline and for a screen reader
function caption(p) {
  if (!p) return 'Tap a part of the timeline to open it.';
  const r = Math.max(1, cur.rounds | 0) > 1 ? `Round ${p.round} · ` : '';
  if (p.kind === 'wait') return `${r}waits for a tap`;
  const what = p.after ? `Rest after ${(cur.blocks.find((b) => b.id === p.after) || {}).name}` : p.label;
  const when = p.dur == null ? 'as long as it takes' : `${mmss(p.start)}–${mmss(p.start + p.dur)}`;
  return `${r}${what} · ${when}${p.taps ? ` + ${p.taps} tap${p.taps > 1 ? 's' : ''}` : ''}`;
}
/* the picked tile is ringed (the step's other tiles marked too), the line under it says what and when, and its row in
   the outline lights up */
function light() {
  const p = PARTS[SEL];
  e2Tl.querySelectorAll('.tls').forEach((e, i) => {
    e.classList.toggle('on', i === SEL);
    e.classList.toggle('same', !!p && i !== SEL && keyOf(PARTS[i]) === keyOf(p));
  });
  e2Cap.textContent = caption(p);
  e2Tl.setAttribute('aria-valuenow', String(Math.max(0, SEL)));
  e2Tl.setAttribute('aria-valuetext', caption(p));
  e2List.querySelectorAll('[data-k]').forEach((e) => e.classList.toggle('lit', !!p && e.dataset.k === keyOf(p)));
  markOpen();
}
// the row whose sheet is open: on a wide screen it sits beside it in the panel, so the row shows which one it is
// the key (data-k) of the row whose sheet is open, '' when none
const openKey = () =>
  !SHEET ? '' : SHEET.kind === 'step' ? 'b:' + SHEET.id : SHEET.kind === 'after' ? 'a:' + SHEET.id : SHEET.kind;
function markOpen() {
  const k = openKey();
  // and its tiles, ringed while it's open whatever the pointer does: on a wide screen the timeline is the list
  e2Tl.querySelectorAll('.tls').forEach((e, i) => e.classList.toggle('cur', !!k && keyOf(PARTS[i]) === k));
  e2List.querySelectorAll('[data-k]').forEach((e) => {
    const on = !!k && e.dataset.k === k;
    e.classList.toggle('open', on);
    if (on) e.setAttribute('aria-current', 'true');
    else e.removeAttribute('aria-current');
  });
}
/* the timeline: hovering a part (or moving to it with the arrow keys) highlights its item in the list and names it under
   the timeline; a click (or Enter) opens that item, in its sheet or the panel, and brings its row into view */
function partAt(e) {
  const seg = e.target.closest('.tls');
  if (seg) return +seg.dataset.i;
  // between two thin parts: the nearest one
  let best = -1,
    d = Infinity;
  e2Tl.querySelectorAll('.tls').forEach((s, i) => {
    const r = s.getBoundingClientRect(),
      dd = Math.abs(e.clientX - (r.left + r.right) / 2);
    if (dd < d) [best, d] = [i, dd];
  });
  return best;
}
function tlHover(el, e) {
  const i = partAt(e);
  if (i !== SEL) {
    SEL = i;
    light();
  }
}
// the pointer leaves the timeline: the highlight goes, unless the keyboard is on it
function tlLeave(el, e) {
  if (e.target !== el || document.activeElement === el) return;
  SEL = -1;
  light();
}
/* a tap on the timeline: the preview's playhead goes where you tapped, and that part opens */
function tlPick(el, e) {
  const i = partAt(e),
    p = PARTS[i],
    seg = e.target.closest('.tls'),
    sp = drawing().spans[i];
  if (sp && seg) {
    const r = seg.getBoundingClientRect();
    pvSeek(sp.at + Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) * sp.len);
  } else if (sp) pvSeekPart(i);
  // the part whose item is already open: closed again, and the panel shows its placeholder
  if (p && edSheet.open && openKey() && [keyOf(p), p.kind === 'wait' ? 'round' : ''].includes(openKey())) {
    closeSheet();
    SEL = -1;
    light();
    return;
  }
  SEL = i;
  light();
  openPart(p);
}
function tlKey(el, e) {
  const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (k) SEL = Math.min(PARTS.length - 1, Math.max(0, SEL + k));
  else if (e.key === 'Home') SEL = 0;
  else if (e.key === 'End') SEL = PARTS.length - 1;
  else if (e.key === 'Escape' && SEL >= 0) SEL = -1;
  else if ((e.key === 'Enter' || e.key === ' ') && SEL >= 0) {
    e.preventDefault();
    return openPart(PARTS[SEL]);
  } else return;
  e.preventDefault();
  if (SEL >= 0 && !playing()) pvSeekPart(SEL);
  light();
  // on a phone, where the timeline scrolls: the picked tile comes into view
  const t = e2Tl.querySelectorAll('.tls')[SEL];
  if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// a timeline part's item: a step, a rest (a Rest block or a step's Rest after), Get ready, or the round's end (which
// also holds a wait for a tap between rounds)
function openPart(p) {
  if (!p) return;
  const [kind, id] = p.bid
    ? ['step', p.bid]
    : p.after
      ? ['after', p.after]
      : p.kind === 'prep'
        ? ['prep']
        : Math.max(1, cur.rounds | 0) > 1
          ? ['round']
          : [];
  if (!kind) return;
  const row = e2List.querySelector(`[data-k="${keyOf(p)}"]`) || e2List.querySelector(`[data-k="${kind}"]`);
  if (row)
    row.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  openSheet(kind, id, row || e2Tl);
}

/* the sheet: one step's fields, the rest after a step, get ready, or rest between rounds */
function sheetHtml(s) {
  const head = (title) =>
    `<div class="shhead"><h2 id="edSheetT">${esc(title)}</h2><button class="ghost shclose" aria-label="Close" title="Close" ${does('click:edSheetClose')}>${svgi('x', 20)}</button></div>`;
  const b = s.id && cur.blocks.find((x) => x.id === s.id);
  if (s.kind === 'step' && b) return SH.stepSheet(b);
  if (s.kind === 'after' && b)
    return (
      head(`Rest after ${b.name}`) +
      `<div class="grid">${dur(b.id, 'restAfter', b.restAfter, 'Rest after')}</div><p class="muted fs-sm">After ${esc(b.name)}, in every round it runs in. Not after the very last step.</p><button class="danger ib" ${does('click:e2NoRest', b.id)}>${svgi('trash', 18)}No rest</button>`
    );
  // the rounds (from the timeline's heading on a wide screen): how many, then the rest between them and what comes after
  if (s.kind === 'rounds') {
    const n = Math.max(1, cur.rounds | 0);
    return (
      head('Rounds') +
      `<div class="shbody"><div><span class="lbl2" id="e2RndL">Rounds</span><div class="stepper" role="group" aria-labelledby="e2RndL"><button class="ghost" id="e2RndM" aria-label="One round fewer" ${n <= 1 ? 'disabled' : ''} ${does('click:e2Rounds', -1)}>−</button><output aria-live="polite">${n}</output><button class="ghost" id="e2RndP" aria-label="One round more" ${does('click:e2Rounds', 1)}>+</button></div></div>${
        n > 1
          ? roundFields('Rest between rounds')
          : '<p class="muted fs-sm m-0">One round: the steps run once. Add one to repeat them.</p>'
      }</div>`
    );
  }
  if (s.kind === 'prep' || s.kind === 'round') {
    const title = s.kind === 'prep' ? 'Get ready' : 'Rest between rounds';
    return (
      head(title) +
      `<div class="shbody">${s.kind === 'prep' ? lenField(ePrep, 'Length', 'Before the first step. 0:00: no get ready.') : roundFields('Length')}</div>`
    );
  }
  return '';
}
// a length in the sheet for one of the routine's own fields (#edFields): get ready, or the rest between rounds
function lenField(src, label, note) {
  return `<div><label for="e2Dur">${label} <span class="dh"></span></label><div class="durw"><input id="e2Dur" class="dur" inputmode="decimal" autocomplete="off" placeholder="0:00" data-min="0" data-v="${src.dataset.v}" value="${esc(src.value)}" ${does('input:e2Dur blur:durOut', src.id)}>${ds(label)}</div><p class="muted fs-sm m-0 mt-1">${note}</p></div>`;
}
// the rest between rounds and what comes after it
function roundFields(label) {
  return (
    lenField(eRest, label, 'After every round but the last.') +
    `<div><span class="lbl2" id="e2HoldL">Then</span><div class="seg seg3" role="radiogroup" aria-labelledby="e2HoldL">${Object.entries(
      HOLD,
    )
      .map(
        ([v, l]) =>
          `<button type="button" role="radio" id="e2hold-${v || 'go'}" aria-checked="${(cur.hold || '') === v}" class="${(cur.hold || '') === v ? 'on' : ''}" ${does('click:e2HoldSet', v)}>${l}</button>`,
      )
      .join('')}</div></div>`
  );
}
function openSheet(kind, x, opener) {
  SHEET = { kind, id: kind === 'step' || kind === 'after' ? x : null };
  // the preview shows it, unless it is playing or the playhead is on it already (a tap on the timeline put it there)
  const k = openKey(),
    d = drawing(),
    at = PARTS.findIndex((p) => keyOf(p) === k),
    now = PARTS[atDrawing(d.spans, pvShare() * d.all).i];
  if (at >= 0 && !playing() && !(now && keyOf(now) === k)) pvSeekPart(at);
  SH.resetSheets();
  if (opener) OPENER = opener;
  edSheet.innerHTML = sheetHtml(SHEET);
  if (wide()) {
    // the panel: Routine settings makes way for it, and another step just takes its place
    edit.classList.remove('more');
    if (!edSheet.open) edSheet.show();
  } else if (!edSheet.open) edSheet.showModal();
  markOpen();
  const first = edSheet.querySelector('input, select, textarea');
  (first || edSheet.querySelector('button')).focus();
}
/* after a change that redraws the step (a move, a mode change): the same sheet again, or closed when its step is gone */
function refreshSheet() {
  if (!SHEET || !edSheet.open) return;
  const html = sheetHtml(SHEET);
  if (!html) return edSheet.close();
  // focus stays on the same field or button (Move up keeps focus while the step moves), found by its id or name. By id
  // with getElementById: a block's id can start with a digit, which a CSS selector (#9u…) can't
  const a = document.activeElement,
    inside = a && edSheet.contains(a),
    id = inside && a.id,
    title = inside && !a.id && a.title;
  edSheet.innerHTML = html;
  const back = id
    ? document.getElementById(id)
    : title
      ? [...edSheet.querySelectorAll('[title]')].find((e) => e.title === title)
      : null;
  // a move button that got switched off (the step reached the top or the bottom): the other one
  if (back && back.disabled && /^sh(Up|Down)$/.test(back.id))
    document.getElementById(back.id === 'shUp' ? 'shDown' : 'shUp').focus();
  else if (back) back.focus();
}
function closeSheet() {
  if (edSheet.open) edSheet.close();
}
// the dialog's own close (Done, Esc, Back): the outline again, and focus back where the sheet was opened from
edSheet.addEventListener('close', () => {
  SHEET = null;
  edSheet.innerHTML = '';
  renderOutline();
  const k = OPENER && OPENER.dataset && OPENER.dataset.k;
  const again = (k && e2List.querySelector(`[data-k="${k}"]`)) || (OPENER && OPENER.isConnected && OPENER);
  OPENER = null;
  shown(again).focus();
});
// where focus goes: the element, or the timeline when it isn't on screen (a step's row, on a wide screen, where the
// timeline is the list)
const shown = (el) => (el && el.getClientRects().length ? el : e2Tl);
// a tap on the dimmed backdrop closes the sheet, like Done
edSheet.addEventListener('click', (e) => {
  if (e.target === edSheet) closeSheet();
});
// Esc closes the panel too (a modal sheet does that by itself)
edSheet.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !edSheet.matches(':modal')) {
    e.preventDefault();
    closeSheet();
  }
});
// turned or resized across the two layouts with something open: it opens again as a sheet or in the panel
WIDE.addEventListener('change', () => {
  if (!edSheet.open || !SHEET) return;
  const s = SHEET,
    o = OPENER;
  edSheet.close();
  openSheet(s.kind, s.id, o);
});
// Back on the phone leaves the editor: the sheet (in the top layer, over every view) goes with it
addEventListener('popstate', closeSheet);

/* changes the outline makes to the routine's fields (#edFields, Routine settings), which readHead reads (and trigger the summary,
   the autosave and everything else that listens to them) */
function copyTo(id, v) {
  const el = document.getElementById(id);
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function e2Rounds(d) {
  const inSheet = edSheet.contains(document.activeElement);
  copyTo('eRounds', Math.max(1, (+eRounds.value || 1) + d));
  // focus stays on the button used, or on + when − can't go lower: in the Rounds sheet, or the outline's stepper
  if (inSheet) refreshSheet();
  const [minus, plus] = inSheet
    ? [document.getElementById('e2RndM'), document.getElementById('e2RndP')]
    : e2List.querySelectorAll('.olrounds button');
  (d < 0 && !minus.disabled ? minus : plus).focus();
}
// what happens after each round, from the Rest between rounds sheet: the choice keeps focus as the sheet is drawn again
function e2HoldSet(v) {
  copyTo('eHold', v);
  refreshSheet();
  const f = document.getElementById('e2hold-' + (v || 'go'));
  if (f) f.focus();
}
/* a chip under the outline: a step of that kind at the end, opened in its sheet */
function e2Add(t, chip) {
  openSheet('step', addBlock(t), chip);
}
function e2More(on = true) {
  if (on !== false && wide()) closeSheet(); // one thing in the panel at a time
  edit.classList.toggle('more', on !== false);
  if (on === false) {
    summary();
    e2Edit.focus();
  } else {
    e2Arch.innerHTML = svgi(cur.archived ? 'unarchive' : 'archive', 18) + (cur.archived ? 'Unarchive' : 'Archive');
    e2Arch.hidden = !!cur._new;
    if (!wide()) scrollTo(0, 0);
    e2SetT.focus();
  }
}
/* Delete, with a moment to take it back (issue 151 review, point 2): the steps as they were, and an Undo at the bottom of the
   screen that has focus, so a wrong tap costs one more */
let UNDO = null,
  UNDO_T = 0;
function e2Del(i) {
  const b = cur.blocks[i];
  if (!b) return;
  UNDO = { blocks: JSON.parse(JSON.stringify(cur.blocks)), id: b.id };
  OPENER = e2UndoB; // where focus goes once the sheet has closed
  closeSheet();
  rm(i);
  e2UndoT.textContent = `${b.type === 'rest' ? 'Rest' : 'Step'} deleted`;
  e2Undo.hidden = false;
  clearTimeout(UNDO_T);
  UNDO_T = setTimeout(undoHide, 10000);
  if (!edSheet.open) e2UndoB.focus();
}
function e2UndoIt() {
  if (!UNDO) return;
  cur.blocks = UNDO.blocks;
  const id = UNDO.id;
  undoHide();
  renderBlocks();
  shown(e2List.querySelector(`[data-k="b:${id}"]`)).focus();
}
function undoHide() {
  clearTimeout(UNDO_T);
  UNDO = null;
  e2Undo.hidden = true;
}
/* a step's Type (reps, timed or rest): the same step as the other kind, its sheet drawn again (core/routine.js retype) */
function e2Type(id, t) {
  retypeB(id, t);
  refreshSheet();
  const f = document.getElementById(`${id}-type-${t}`);
  if (f) f.focus();
}

/* the step sheets' own controls (ui/sheets.js): change the step, draw the sheet again, put focus where it belongs */
const blk = (id) => cur.blocks.find((x) => x.id === id);
function again(focusId) {
  refreshSheet();
  const f = focusId && document.getElementById(focusId);
  if (f) f.focus();
}
const SHEET_ACTS = {
  chipEdit: (el, e, id, field, i) => again(SH.chipEdit(blk(id), field, i)),
  chipSet: (el, e, id, field, i) => setB(id, field, SH.chipSet(blk(id), field, i, el.value)),
  chipDone: (el, e, id, field, i) => again(SH.chipDone(blk(id), field, i)),
  // Enter in a chip's field: OK
  chipKey: (el, e, id, field, i) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    again(SH.chipDone(blk(id), field, i));
  },
  chipDel: (el, e, id, field, i) => {
    setB(id, field, SH.chipDel(blk(id), field, i));
    again(`${id}-${field}-add`);
  },
  chipAdd: (el, e, id, field) => again(SH.chipAdd(blk(id), field)),
  // List or Type for this kind of list, from now on on this device
  listAs: (el, e, id, field, v) => {
    SH.setTyped(field, v === 'type');
    SH.resetSheets();
    again(`${id}-${field}-as-${v}`);
  },
  moreToggle: (el, e, id) => SH.moreToggle(el, id),
  hearOne: (el, e, id) => playCombo(id, Math.floor(Math.random() * SH.items(blk(id), 'combos').length)),
  seqOpen: (el, e, id, i) => {
    SH.seqOpen(i);
    again(`${id}-sq${i}c`);
  },
  seqKind: (el, e, id, i, kind) => {
    const each = +blk(id).work > 0 ? +blk(id).work : 3;
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => {
        L[i].kind = kind;
        if (kind === 'own' && !L[i].dur) L[i].dur = each;
      }),
    );
    again(`${id}-sq${i}-${kind}`);
  },
  // an emptied move stays until focus leaves it (removing it while typing would move the rows under the cursor)
  seqText: (el, e, id, i) => {
    const L = SH.seqLines(blk(id));
    if (!el.value.trim() && L[i] && L[i].kind !== 'own') return;
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => (L[i].t = el.value.trim())),
    );
  },
  seqBlur: (el, e, id, i) => {
    if (el.value.trim() || (SH.seqLines(blk(id))[i] || {}).kind === 'own') return;
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => L.splice(i, 1)),
    );
    SH.seqOpen(null);
    refreshSheet();
  },
  seqDur: (el, e, id, i) =>
    durIn(el, (s) =>
      setB(
        id,
        'steps',
        SH.seqEdit(blk(id), (L) => (L[i].dur = s)),
      ),
    ),
  seqMove: (el, e, id, i) => {
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => L.splice(i - 1, 0, L.splice(i, 1)[0])),
    );
    SH.seqOpen(null);
    SH.seqOpen(i - 1);
    again(`${id}-sq${i - 1}c`);
  },
  seqDel: (el, e, id, i) => {
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => L.splice(i, 1)),
    );
    SH.seqOpen(null);
    again(`${id}-sq-add`);
  },
  seqAdd: (el, e, id) => {
    const n = SH.seqLines(blk(id)).length;
    setB(
      id,
      'steps',
      SH.seqEdit(blk(id), (L) => L.push({ t: `Move ${n + 1}`, kind: 'same' })),
    );
    again(`${id}-sq${n}t`);
    const f = document.getElementById(`${id}-sq${n}t`);
    if (f) f.select();
  },
  // a choice: the sheet is drawn again with the new choice, which keeps focus
  e2Set: (el, e, id, k, v) => {
    setB(id, k, v);
    again(`${id}-${k}-${v}`);
  },
  e2Runs: (el, e, id, v) => {
    setRun(id, v);
    again(`${id}-runs-${v}`);
  },
};
export {
  SHEET_ACTS,
  edReset,
  renderOutline,
  nameCount,
  refreshSheet,
  openSheet,
  closeSheet,
  tlPick,
  tlKey,
  tlHover,
  tlLeave,
  copyTo,
  e2Rounds,
  e2Add,
  e2More,
  e2HoldSet,
  e2Del,
  e2UndoIt,
  e2Type,
};
