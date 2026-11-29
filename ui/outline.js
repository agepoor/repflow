/* The new editor's main screen (issue 152), behind Settings → Try the new editor: the routine as a flat outline under a
   timeline drawn to scale. It edits the same routine as the old editor (ui/editor.js) and reads and writes its fields:
   the routine settings stay in the old card, shown by More settings, and a step opens its old fields in a sheet. */
import { does } from './actions.js';
import { bDur, seqSteps } from '../core/routine.js';
import { mmss } from '../core/time.js';
import { timeline, tlTotal } from '../core/timeline.js';
import { BT, addBlock, cur, dur, durIn, playCombo, setB, setRun, summary } from './editor.js';
import * as SH from './sheets.js';
import { COLORS, esc, svgi } from './html.js';
import { S } from './storage.js';

const newEd = () => !!S.newEd;
/* wide enough for two columns (issue 156): what you open shows in a panel beside the outline instead of a sheet over
   it. In em, so a larger text size keeps the phone layout longer */
const WIDE = matchMedia('(min-width: 48em)');
const wide = () => WIDE.matches && newEd();
let SEL = -1; // the timeline part that's picked, -1: none
let PARTS = [];
let SHEET = null; // what the sheet shows: { kind, id, at }
let OPENER = null; // where focus goes back to when the sheet closes

/* the editor in the new or the old layout, from the setting; More settings starts closed */
function edMode() {
  edit.classList.toggle('ed2', newEd());
  edit.classList.remove('more');
  placeSettings(newEd());
  SEL = -1;
}
/* More settings (issue 154) holds the old card's fields for what you set once, moved into its groups while the new
   editor is on and back when it's off: one field per setting, with its listeners, hints and saving as they are */
const SLOTS = ['eIconBtn', 'iconGrid', 'eColorPick', 'eDaysW', 'eWhenW', 'eSndW', 'eSndBox', 'eLogW', 'eNotesW'];
const HOME = new Map(); // where each one sits in the old card: a marker left there
function placeSettings(on) {
  for (const id of SLOTS) {
    const el = document.getElementById(id);
    if (on) {
      if (!HOME.has(id)) {
        const m = document.createComment(id);
        el.before(m);
        HOME.set(id, m);
      }
      e2Set.querySelector(`[data-slot="${id}"]`).append(el);
    } else if (HOME.has(id)) HOME.get(id).after(el);
  }
}

// what happens after each round (the routine's Continue setting), as said under Rest between rounds
const HOLD = { '': 'Go on', rounds: 'Wait for a tap', blocks: 'Tap before every step' };
const ICON = { reps: 'hash', timed: 'timer', seq: 'steps', boxing: 'glove', rest: 'moon' };
const time = (s) => (s == null ? 'tap' : mmss(s));
const runs = (b) => (b.firstOnly ? ' · round 1 only' : b.lastOnly ? ' · last round only' : '');
// what a step does, in a few words, under its name
function about(b) {
  const n = (txt, sep) => (txt || '').split(sep).filter((x) => x.trim()).length;
  if (b.type === 'reps') return `${b.reps} × ${b.counts}${b.mode === 'tap' ? ' · tap to count' : ''}`;
  if (b.type === 'boxing') return `${n(b.combos, '\n')} combos`;
  if (b.type === 'seq') {
    const L = seqSteps(b);
    return `${L.length} move${L.length !== 1 ? 's' : ''}${L.some((x) => x.tap) ? ' · taps' : ''}`;
  }
  return 'Timed';
}
// which outline row a timeline part lights up
const keyOf = (p) => (p.bid ? 'b:' + p.bid : p.after ? 'a:' + p.after : p.kind);

/* fills in the outline and the timeline from the routine being edited */
function renderOutline() {
  if (!cur || !newEd()) return;
  if (document.activeElement !== e2Name) e2Name.value = cur.name;
  if (document.activeElement !== e2Sec) e2Sec.value = cur.sec || 1;
  renderTimeline();
  const n = Math.max(1, cur.rounds | 0);
  // spaced by what things are to each other (design/README.md): Get ready, then the rounds as one group: their heading
  // 8px above the steps, the round's end and Add step 12px below them
  const rows = [
    `<button class="olrow prep" data-k="prep" ${does('click:edSheet', 'prep')}><span class="olic">${svgi('timer', 18)}</span><span class="grow">Get ready</span><span class="tnum">${mmss(cur.prep)}</span></button>`,
  ];
  const head = `<div class="olrounds"><h3 id="e2RoundsT">Rounds</h3><div class="stepper" role="group" aria-labelledby="e2RoundsT"><button class="ghost" aria-label="One round fewer" ${n <= 1 ? 'disabled' : ''} ${does('click:e2Rounds', -1)}>−</button><output id="e2Rounds" aria-live="polite">${n}</output><button class="ghost" aria-label="One round more" ${does('click:e2Rounds', 1)}>+</button></div></div>`;
  const group = [];
  // each step a tile edged in its timeline colour; a rest only where there is one, small, between two tiles
  const list = [];
  if (!cur.blocks.length) list.push('<p class="olempty muted fs-sm">No steps yet. Add one below.</p>');
  cur.blocks.forEach((b) => {
    if (b.type === 'rest')
      list.push(
        `<button class="olrow olrb" data-k="b:${b.id}" ${does('click:edSheet', 'step', b.id)}><span class="olic">${svgi('moon', 18)}</span><span class="grow">${esc(b.name || 'Rest')}<span class="muted fs-sm">${runs(b)}</span></span><span class="tnum">${mmss(b.work)}</span></button>`,
      );
    else
      list.push(
        `<button class="olrow" data-k="b:${b.id}" style="--c:${COLORS[BT[b.type][2]]}" ${does('click:edSheet', 'step', b.id)}><span class="olic">${svgi(ICON[b.type], 20)}</span><span class="grow"><b>${esc(b.name)}</b><span class="muted fs-sm">${about(b)}${runs(b)}</span></span><span class="tnum">${time(bDur(b, cur))}</span></button>`,
      );
    if (b.type !== 'rest' && b.restAfter > 0)
      list.push(
        `<button class="olr" data-k="a:${b.id}" aria-label="Rest after ${esc(b.name)}: ${mmss(b.restAfter)}" ${does('click:edSheet', 'after', b.id)}>${svgi('moon', 14)}Rest ${mmss(b.restAfter)}</button>`,
      );
  });
  group.push(`<div class="olset">${head}<div class="olcard">${list.join('')}</div></div>`);
  if (n > 1)
    group.push(
      `<button class="olrow olrend" data-k="round" ${does('click:edSheet', 'round')}><span class="olic">${svgi('moon', 18)}</span><span class="grow">Rest between rounds<span class="fs-sm">then ${HOLD[cur.hold || ''].toLowerCase()}</span></span><span class="tnum">${mmss(cur.rest)}</span></button>`,
    );
  // the list ends in the same shape as its steps: a dashed tile to add one
  group.push(
    `<button class="olrow oladdtile" data-k="add" ${does('click:edSheet', 'add')}><span class="olic">${svgi('plus', 18)}</span><span class="grow">Add step</span></button>`,
  );
  rows.push(`<div class="olgroup">${group.join('')}</div>`);
  e2List.innerHTML = rows.join('');
  light();
  // the open step's summary line follows its changes
  const b = SHEET && SHEET.kind === 'step' && cur.blocks.find((x) => x.id === SHEET.id),
    sum = document.getElementById('shSum');
  if (b && sum) sum.textContent = SH.sumLine(b);
}

/* the timeline: every part to scale, a part without a fixed length as a short striped piece */
function renderTimeline() {
  PARTS = timeline(cur);
  if (SEL >= PARTS.length) SEL = -1;
  const t = tlTotal(PARTS),
    n = Math.max(1, cur.rounds | 0);
  e2Tot.textContent = `≈ ${mmss(t.time)}${t.taps ? ` + ${t.taps} tap${t.taps > 1 ? 's' : ''}` : ''}`;
  const steps = cur.blocks.filter((b) => b.type !== 'rest').length;
  e2Shape.textContent = `${n} round${n !== 1 ? 's' : ''} · ${steps} step${steps !== 1 ? 's' : ''}`;
  const unit = Math.max(t.time / 40, 1),
    len = (p) => (p.dur == null ? unit : p.dur),
    all = PARTS.reduce((a, p) => a + len(p), 0) || 1;
  let at = 0;
  const pos = PARTS.map((p) => {
    const x = { left: (at / all) * 100, w: (len(p) / all) * 100 };
    at += len(p);
    return x;
  });
  e2Tl.innerHTML = PARTS.map(
    (p, i) =>
      `<span class="tls ${p.kind}${p.dur == null ? ' open' : ''}" data-i="${i}" style="left:${pos[i].left}%;width:${pos[i].w}%${p.kind === 'work' && p.bid ? `;--c:${COLORS[BT[cur.blocks.find((b) => b.id === p.bid).type][2]]}` : ''}"></span>`,
  ).join('');
  const marks = [];
  if (n > 1)
    PARTS.forEach((p, i) => {
      if (p.kind !== 'prep' && p.kind !== 'round' && !marks.some((m) => m.r === p.round))
        marks.push({ r: p.round, html: `<span style="left:${pos[i].left}%">${p.round}</span>` });
    });
  e2Marks.innerHTML = marks.map((m) => m.html).join('');
  e2Tl.setAttribute('aria-valuemin', '0');
  e2Tl.setAttribute('aria-valuemax', String(Math.max(0, PARTS.length - 1)));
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
/* the picked part grows, the line under it says what and when, and its row in the outline lights up */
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
  !SHEET
    ? ''
    : SHEET.kind === 'step'
      ? 'b:' + SHEET.id
      : SHEET.kind === 'after'
        ? 'a:' + SHEET.id
        : SHEET.kind === 'add' && SHEET.at == null
          ? 'add'
          : SHEET.kind;
function markOpen() {
  const k = openKey();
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
function tlPick(el, e) {
  const i = partAt(e),
    p = PARTS[i];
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
  light();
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

/* the sheet: one step's fields, the rest after a step, get ready, rest between rounds, or which kind of step to add */
function sheetHtml(s) {
  const head = (title) =>
    `<div class="shhead"><h2 id="edSheetT">${esc(title)}</h2><button class="ghost shclose" aria-label="Close" title="Close" ${does('click:edSheetClose')}>${svgi('x', 20)}</button></div>`;
  const b = s.id && cur.blocks.find((x) => x.id === s.id);
  if (s.kind === 'step' && b) return SH.stepSheet(b);
  if (s.kind === 'after' && b)
    return (
      head(`Rest after ${b.name}`) +
      `<div class="grid">${dur(b.id, 'restAfter', b.restAfter, 'Rest')}</div><p class="muted fs-sm">After ${esc(b.name)}, in every round it runs in. Not after the very last step.</p><button class="danger ib" ${does('click:e2NoRest', b.id)}>${svgi('trash', 18)}No rest</button>`
    );
  if (s.kind === 'prep' || s.kind === 'round') {
    const [title, src, note] =
      s.kind === 'prep'
        ? ['Get ready', ePrep, 'Before the first step. 0:00: no get ready.']
        : ['Rest between rounds', eRest, 'After every round but the last.'];
    return (
      head(title) +
      `<div class="shbody"><div><label for="e2Dur">Length <span class="dh"></span></label><div class="durw"><input id="e2Dur" class="dur" inputmode="decimal" autocomplete="off" placeholder="0:00" data-min="0" data-v="${src.dataset.v}" value="${esc(src.value)}" ${does('input:e2Dur blur:durOut', src.id)}><button type="button" class="ds" tabindex="-1" data-d="-1" aria-label="Less">−</button><button type="button" class="ds" tabindex="-1" data-d="1" aria-label="More">+</button></div><p class="muted fs-sm m-0 mt-1">${note}</p></div>${
        s.kind === 'round'
          ? `<div><span class="lbl2" id="e2HoldL">Then</span><div class="seg seg3" role="radiogroup" aria-labelledby="e2HoldL">${Object.entries(
              HOLD,
            )
              .map(
                ([v, l]) =>
                  `<button type="button" role="radio" id="e2hold-${v || 'go'}" aria-checked="${(cur.hold || '') === v}" class="${(cur.hold || '') === v ? 'on' : ''}" ${does('click:e2HoldSet', v)}>${l}</button>`,
              )
              .join('')}</div></div>`
          : ''
      }</div>`
    );
  }
  if (s.kind === 'add')
    return (
      head('Add a step') +
      `<div class="addk">${Object.entries(BT)
        .map(
          ([t, [ic, name, col]]) =>
            `<button class="ib" ${does('click:e2Add', t, s.at == null ? null : s.at)}><span style="color:${COLORS[col]};display:flex">${ic}</span>${name}</button>`,
        )
        .join('')}</div>`
    );
  return '';
}
function openSheet(kind, x, opener) {
  SHEET = { kind, id: kind === 'step' || kind === 'after' ? x : null, at: kind === 'add' ? x : null };
  SH.resetSheets();
  if (opener) OPENER = opener;
  edSheet.innerHTML = sheetHtml(SHEET);
  if (wide()) {
    // the panel: More settings makes way for it, and another step just takes its place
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
  if (back) back.focus();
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
  if (again) again.focus();
});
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
  openSheet(s.kind, s.kind === 'add' ? s.at : s.id, o);
});
// Back on the phone leaves the editor: the sheet (in the top layer, over every view) goes with it
addEventListener('popstate', closeSheet);

/* changes the new screen makes to the old editor's fields, which keep the routine settings (and trigger the summary,
   the autosave and everything else that listens to them) */
function copyTo(id, v) {
  const el = document.getElementById(id);
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
function e2Rounds(d) {
  copyTo('eRounds', Math.max(1, (+eRounds.value || 1) + d));
  // focus stays on the button used, or on + when − can't go lower
  const [minus, plus] = e2List.querySelectorAll('.olrounds button');
  (d < 0 && !minus.disabled ? minus : plus).focus();
}
// what happens after each round, from the Rest between rounds sheet: the choice keeps focus as the sheet is drawn again
function e2HoldSet(v) {
  copyTo('eHold', v);
  refreshSheet();
  const f = document.getElementById('e2hold-' + (v || 'go'));
  if (f) f.focus();
}
function e2Add(t, at) {
  const id = addBlock(t, at == null ? undefined : at);
  openSheet('step', id);
}
function e2More(on = true) {
  if (on !== false && wide()) closeSheet(); // one thing in the panel at a time
  edit.classList.toggle('more', on !== false);
  if (on === false) {
    summary();
    e2MoreBtn.focus();
  } else {
    e2Arch.innerHTML = svgi(cur.archived ? 'unarchive' : 'archive', 18) + (cur.archived ? 'Unarchive' : 'Archive');
    e2Arch.hidden = !!cur._new;
    if (!wide()) scrollTo(0, 0);
    e2SetT.focus();
  }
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
  newEd,
  edMode,
  renderOutline,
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
};
