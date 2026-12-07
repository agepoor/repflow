/* The editor's step sheets (issue 153): one per kind of step, as drawn for the redesign. The name and a summary line
   on top; then what most steps change: the step's length, what it says (combos, count words and a sequence's moves as
   chips and rows, or typed as plain text) and its main choices; everything else under one More settings fold, whose
   title names what's changed; Move, Duplicate and Delete at the bottom. The title is the step's number among the steps
   (issue 151). Every field writes through ui/editor.js's setB,
   so the routine format is the one it always was. */
import { does } from './actions.js';
import { bDur, seqSteps } from '../core/routine.js';
import { mmss } from '../core/time.js';
import { BT, cueInfo, cur, dur, num, poolPreview, seqInfo, vfNote } from './editor.js';
import { esc, svgi } from './html.js';
import { S, store } from './storage.js';

let EDIT = null; // the chip being changed: { field, i }
let OPENSEQ = -1; // the sequence row whose time choices are open

const LISTS = { combos: '\n', cues: ',' };
const items = (b, field) =>
  (b[field] || '')
    .split(LISTS[field])
    .map((x) => x.trim())
    .filter(Boolean);
const joinItems = (field, L) => L.join(field === 'cues' ? ', ' : '\n');
const runsOf = (b) => (b.firstOnly ? 'first' : b.lastOnly ? 'last' : 'all');
const RUNS = [
  ['all', 'Every round'],
  ['first', 'Round 1'],
  ['last', 'Last round'],
];
const WHERE = { all: 'every round', first: 'round 1 only', last: 'last round only' };

/* what this step changes from the usual, in the words of its More settings: shown on the fold and under the name, so a
   setting that's folded away is never a surprise (a count length of its own, a rest after it, …) */
function changes(b) {
  const c = [];
  if ((b.type === 'reps' || b.type === 'boxing') && b.tempo > 0) c.push(`own count ${b.tempo} s`);
  if (b.type === 'reps') {
    if (+b.repPause) c.push(`breather ${b.repPause} s`);
    if (b.display === 'cue') c.push('word only');
    if (b.display === 'number') c.push('number only');
  }
  if (b.type === 'boxing') {
    const lo = +b.minGap || 0,
      hi = +b.maxGap || 0;
    if (lo !== 1 || hi !== 2) c.push(`${lo === hi ? lo : `${lo}–${hi}`} s extra`); // 1–2 s is what a new step has
    if ((+b.repeat || 1) > 1) c.push(`each call ×${+b.repeat}`);
    if (+b.poolPause) c.push(`${b.poolPause} s after all combos`);
    if (b.vfit === 'pace') c.push('tones when too fast');
    if (b.vfit === 'tones') c.push('tones only');
  }
  if (b.type !== 'rest' && +b.restAfter > 0) c.push(`rest after ${mmss(+b.restAfter)}`);
  return c;
}
// what's in the fold, when nothing in it is changed
const INSIDE = {
  reps: 'seconds per count, breather, rest after, rounds',
  timed: 'rest after, rounds',
  boxing: 'seconds per count, extra time, calls, rest after, rounds',
  seq: 'rest after, rounds',
  rest: 'rounds',
};
function moreTitle(b) {
  const c = changes(b);
  if (runsOf(b) !== 'all') c.push(WHERE[runsOf(b)]);
  // the fold's title (its one span: title and what's changed wrap as one line of text, the chevron stays at the end)
  return c.length
    ? `More settings <span class="mch">· ${esc(c.join(' · '))}</span>`
    : `More settings <span class="dh">· ${INSIDE[b.type]}</span>`;
}

/* the line under the name: kind, where it runs, how long, and what's changed under More settings */
function sumLine(b) {
  const d = bDur(b, cur);
  return [BT[b.type][1], WHERE[runsOf(b)], d == null ? 'as long as it takes' : mmss(d), ...changes(b)].join(' · ');
}

/* a list (combos, count words, a sequence's moves) as plain text to type, as before the redesign, or as chips or rows.
   Both edit the same field. Typing is the default (quickest for a whole list); this device remembers a switch to List
   for each kind of list (S.typeIn: false, rf2_set; true from when List was the default means the same as none). */
const HINT = {
  combos: {
    list: '',
    type: 'One combo per line. Moves split at spaces, dashes and commas; _ joins words, as in Roll_Step.',
  },
  cues: {
    list: 'Said instead of the numbers.',
    type: 'Said instead of the numbers: one per count, commas between them, as in Lift, Swing, Down.',
  },
  steps: {
    list: 'Said one after another.',
    type: 'Said one after another, one per line. Its own time with @6, @1.5 or @1:30; wait for a tap with @tap.',
  },
};
const typed = (field) => !(S.typeIn && S.typeIn[field] === false);
function setTyped(field, on) {
  const t = { ...(S.typeIn || {}) };
  if (on) delete t[field];
  else t[field] = false;
  S.typeIn = t;
  store(localStorage, 'rf2_set', JSON.stringify(S));
}
function asSwitch(b, field, label) {
  const on = typed(field) ? 'type' : 'list';
  return `<div class="seg lsw" role="radiogroup" aria-label="${label}: edit as">${[
    ['type', 'Type'],
    ['list', 'List'],
  ]
    .map(
      ([v, l]) =>
        `<button type="button" role="radio" id="${b.id}-${field}-as-${v}" aria-checked="${v === on}" class="${v === on ? 'on' : ''}" ${does('click:listAs', b.id, field, v)}>${l}</button>`,
    )
    .join('')}</div>`;
}
// the label row: the list's name (and for combos, how many), and at its end the Type / List switch, the same for every list
function listHead(b, field, label, hint = '') {
  const t = typed(field),
    name = `${label}${hint ? ` <span class="dh" id="${b.id}-${field}-n">${hint}</span>` : ''}`;
  return `<div class="shrow">${t ? `<label class="lbl2" for="${b.id}-${field}-tx">${name}</label>` : `<span class="lbl2">${name}</span>`}${asSwitch(b, field, label)}</div>`;
}
// as tall as what's typed in it (styles.css), the hint 4px under it
function typeBox(b, field) {
  return `<div><textarea id="${b.id}-${field}-tx" class="typed" rows="2" spellcheck="false" autocomplete="off" aria-describedby="${b.id}-${field}-h" ${does('input:setBV', b.id, field)}>${esc(b[field] || '')}</textarea><p class="fhint" id="${b.id}-${field}-h">${HINT[field].type}</p></div>`;
}
// the list as chips or rows, what it's for under it (as a field's hint)
const listed = (field, html) =>
  `<div class="lst">${html}${HINT[field].list ? `<p class="fhint">${HINT[field].list}</p>` : ''}</div>`;
/* a list with what belongs to it under it: how the count words fit the counts, Hear one for combos */
function list(b, field, label, hint, addLabel, after = '') {
  return `<div class="shgrp">${listHead(b, field, label, hint)}${typed(field) ? typeBox(b, field) : listed(field, chips(b, field, addLabel))}${after}</div>`;
}
function seqGroup(b) {
  return `<div class="shgrp">${listHead(b, 'steps', 'Moves')}${typed('steps') ? typeBox(b, 'steps') : listed('steps', seqRows(b))}<p class="fhint cuecount" id="sq-${b.id}">${seqInfo(b)}</p></div>`;
}
/* a fold: More settings, Moves per combo. Its title as a field's label, what's in it named after it, a chevron at
   the end; open, its parts follow as groups */
function fold(id, title, body, open, on = '') {
  return `<details class="fold" ${open ? 'open' : ''} ${on}><summary><span id="${id}">${title}</span>${svgi('down', 18)}</summary><div class="body">${body}</div></details>`;
}
// Delete, Remove, No rest: one look for taking something away (design/README.md): quiet, with a red bin and red words
const remove = (label, act, extra = '') =>
  `<button type="button" class="rm ib" ${extra} ${act}>${svgi('trash', 18)}${label}</button>`;

// a row of choices that look like a segmented control: radio buttons, one action each
function choice(label, id, opts, on, act) {
  return `<div><span class="lbl2" id="${id}-l">${label}</span><div class="seg" role="radiogroup" aria-labelledby="${id}-l">${opts
    .map(
      ([v, l]) =>
        `<button type="button" role="radio" id="${id}-${v}" aria-checked="${v === on}" class="${v === on ? 'on' : ''}" ${does(act[0], ...act.slice(1), v)}>${l}</button>`,
    )
    .join('')}</div></div>`;
}
// a choice from a list: its label above it, as every field has (design/README.md)
function line(b, k, label, opts, on) {
  return `<div><label for="${b.id}-${k}">${label}</label><select id="${b.id}-${k}" ${does('change:setBV', b.id, k)}>${opts
    .map(([v, l]) => `<option value="${v}" ${v === on ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></div>`;
}

// + Word, + Combo, + Move: one look for adding to a list, a quiet chip at its end
const addChip = (id, label, act) => `<button type="button" class="chip add" id="${id}" ${act}>+ ${label}</button>`;

/* chips: the combos of a boxing step, the words said instead of the count numbers in a reps step. Tap one to change or
   remove it; + adds one. */
function chips(b, field, addLabel) {
  const L = items(b, field),
    ed = EDIT && EDIT.field === field ? EDIT.i : -1;
  const list = L.map(
    (x, i) =>
      `<button type="button" class="chip${i === ed ? ' on' : ''}" id="${b.id}-${field}${i}" aria-expanded="${i === ed}" ${does('click:chipEdit', b.id, field, i)}>${field === 'cues' ? `<span class="muted">${i + 1}</span> ` : ''}${esc(x)}</button>`,
  ).join('');
  const editor =
    ed >= 0
      ? `<div class="chiped"><label for="${b.id}-${field}-ed">${field === 'cues' ? `Count ${ed + 1}` : `Combo ${ed + 1}`}</label><div class="row"><input id="${b.id}-${field}-ed" value="${esc(L[ed] || '')}" autocomplete="off" ${does('input:chipSet keydown:chipKey', b.id, field, ed)}><button type="button" class="ghost" ${does('click:chipDone', b.id, field, ed)}>OK</button><button type="button" class="rm" aria-label="Remove ${field === 'cues' ? 'this count' : 'this combo'}" ${does('click:chipDel', b.id, field, ed)}>${svgi('trash', 18)}</button></div></div>`
      : '';
  return `<div class="chips">${list}${addChip(`${b.id}-${field}-add`, addLabel, does('click:chipAdd', b.id, field))}</div>${editor}`;
}

/* a sequence's moves, one per row: the words, and a time chip (the step's Each move time, its own time, or wait for a
   tap). The routine stores them as before, one line each with an @ time when it has its own. */
function seqRows(b) {
  const each = +b.work > 0 ? +b.work : 3;
  const L = seqLines(b);
  const rows = L.map((x, i) => {
    const open = i === OPENSEQ,
      t = x.kind === 'tap' ? 'Tap' : mmss(x.kind === 'own' ? x.dur : each);
    let opts = '';
    if (open)
      opts = `<div class="seqopt">${choice(
        `Time for move ${i + 1}`,
        `${b.id}-sq${i}`,
        [
          ['same', `Each move`],
          ['own', 'Own time'],
          ['tap', 'Wait for a tap'],
        ],
        x.kind,
        ['click:seqKind', b.id, i],
      )}${x.kind === 'own' ? `<div><label for="${b.id}-sqd${i}">Its time</label><div class="durw"><input id="${b.id}-sqd${i}" class="dur" inputmode="decimal" autocomplete="off" data-min="0.1" data-v="${x.dur}" value="${mmss(x.dur)}" ${does('input:seqDur blur:durOut', b.id, i)}><button type="button" class="ds" tabindex="-1" data-d="-1" aria-label="Less">−</button><button type="button" class="ds" tabindex="-1" data-d="1" aria-label="More">+</button></div></div>` : ''}<div class="seqacts">${i > 0 ? `<button type="button" class="shq ib" ${does('click:seqMove', b.id, i)}>${svgi('up', 18)}Move up</button>` : ''}${remove('Remove', does('click:seqDel', b.id, i), `aria-label="Remove move ${i + 1}"`)}</div></div>`;
    return `<div class="seqrow${open ? ' open' : ''}"><input id="${b.id}-sq${i}t" aria-label="Move ${i + 1}" value="${esc(x.t)}" placeholder="${x.kind === 'own' && !x.t ? 'Silent pause' : ''}" ${does('input:seqText blur:seqBlur', b.id, i)}><button type="button" class="seqt${x.kind === 'same' ? '' : ' own'}" id="${b.id}-sq${i}c" aria-expanded="${open}" aria-label="Time for move ${i + 1}: ${x.kind === 'tap' ? 'waits for a tap' : t}" ${does('click:seqOpen', b.id, i)}>${t}</button></div>${opts}`;
  }).join('');
  return `<div class="seqrows">${rows}</div>${addChip(`${b.id}-sq-add`, 'Move', does('click:seqAdd', b.id))}`;
}
// a sequence's lines as the rows show them: kind same (the Each move time), own (dur s) or tap; words without the @ time
function seqLines(b) {
  const raw = (b.steps || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return seqSteps(b).map((x, i) => {
    if (x.tap) return { t: x.t, kind: 'tap' };
    if (x.bad) return { t: raw[i], kind: 'same' }; // a time it couldn't read stays in the words, as typed
    if (x.q) return { t: '', kind: 'own', dur: x.dur };
    return /@/.test(raw[i]) ? { t: x.t, kind: 'own', dur: x.dur } : { t: x.t, kind: 'same' };
  });
}
function seqText(L) {
  return L.map((x) =>
    x.kind === 'tap' ? `${x.t} @tap`.trim() : x.kind === 'own' ? `${x.t} @${+(+x.dur).toFixed(2)}`.trim() : x.t,
  ).join('\n');
}

/* the sheet's title: a step by its number among the steps, as in the outline and the preview; a rest is a rest */
function stepTitle(b) {
  if (b.type === 'rest') return 'Rest';
  return `Step ${cur.blocks.filter((x) => x.type !== 'rest').indexOf(b) + 1}`;
}

/* one step's sheet: its number, its name first (what you look for), with what it is under it; then for a timed step its
   cue and its length, and what else most steps change, always in view; the rest under More settings. Duplicate and Delete at the
   bottom, with the step's Position above them (the steps' order on a wide screen, where the timeline is the list) */
function stepSheet(b) {
  const i = cur.blocks.indexOf(b);
  const head = `<div class="shhead"><h2 id="edSheetT" class="shtitle" tabindex="-1">${stepTitle(b)}</h2><button class="ghost shclose" aria-label="Close" title="Close" ${does('click:edSheetClose')}>${svgi('x', 20)}</button></div>`;
  const named = `<div class="shtop"><div><label for="${b.id}-name">Name</label><input id="${b.id}-name" class="shname" value="${esc(b.name)}" ${does('input:setBV', b.id, 'name')}></div><p class="shsum" id="shSum">${sumLine(b)}</p></div>`;
  const rest = b.type !== 'rest' ? dur(b.id, 'restAfter', b.restAfter, 'Rest after') : '';
  const runs = choice('Runs in', `${b.id}-runs`, RUNS, runsOf(b), ['click:e2Runs', b.id]);
  // empty: the routine's own, which the field shows greyed
  const count = num(b.id, 'tempo', b.tempo > 0 ? b.tempo : '', 'Seconds per count', 0.05, 0.05, {
    unit: 's',
    ph: cur.sec || 1,
    hint: '· this step only',
  });
  let body = '',
    more = '',
    cue = '';
  if (b.type === 'reps') {
    body =
      `<div class="flds">${num(b.id, 'reps', b.reps, 'Reps', 1, 1)}${num(b.id, 'counts', b.counts, 'Counts per rep', 1, 1)}</div>` +
      choice(
        'Counting',
        `${b.id}-mode`,
        [
          ['guided', 'App counts'],
          ['tap', 'Tap to count'],
        ],
        b.mode === 'tap' ? 'tap' : 'guided',
        ['click:e2Set', b.id, 'mode'],
      ) +
      list(b, 'cues', 'Count words', '', 'Word', `<p class="fhint cuecount" id="cc_${b.id}">${cueInfo(b)}</p>`) +
      `<div id="vf-${b.id}">${vfNote(b)}</div>`;
    more =
      `<div class="flds">${count}${num(b.id, 'repPause', b.repPause, 'Breather between reps', 0.5, 0, { unit: 's' })}${rest}</div>` +
      `${line(
        b,
        'display',
        'Show',
        [
          ['both', 'Word and number'],
          ['cue', 'Word only'],
          ['number', 'Number only'],
        ],
        b.display || 'both',
      )}`;
  }
  if (b.type === 'timed') {
    cue = `<div><label for="${b.id}-cue">Cue <span class="dh">· said at the start</span></label><textarea id="${b.id}-cue" class="shcue" rows="2" ${does('input:setBV', b.id, 'cue')}>${esc(b.cue)}</textarea></div>`;
    body = dur(b.id, 'work', b.work, 'Length', 1);
    more = rest;
  }
  if (b.type === 'boxing') {
    body =
      dur(b.id, 'work', b.work, 'Length', 1) +
      list(
        b,
        'combos',
        'Combos',
        `· ${items(b, 'combos').length}`,
        'Combo',
        items(b, 'combos').length
          ? `<button type="button" class="shq ib" ${does('click:hearOne', b.id)}>${svgi('play', 18)}Hear one</button>`
          : '',
      ) +
      `<div id="vf-${b.id}">${vfNote(b)}</div>` +
      `${line(
        b,
        'order',
        'Order',
        [
          ['random', 'Random'],
          ['shuffle', 'Each once, shuffled'],
          ['sequence', 'In order'],
        ],
        b.order || 'random',
      )}` +
      fold(
        `${b.id}-pvT`,
        'Moves per combo',
        `<div class="pvrows" id="pv-${b.id}">${poolPreview(b.id)}</div>`,
        OPEN.has(b.id + '-pv'),
        does('toggle:combosToggle', b.id),
      );
    // the time a call gets, said once under the fields it's made of
    more =
      `<div class="flds">${count}${num(b.id, 'minGap', b.minGap, 'Extra time, at least', 0.5, 0, { unit: 's' })}${num(b.id, 'maxGap', b.maxGap, 'Extra time, at most', 0.5, 0, { unit: 's' })}<p class="fhint">Each call gets its moves × seconds per count, plus a random extra between these two.</p></div>` +
      `<div class="flds">${num(b.id, 'repeat', b.repeat || 1, 'Say each call', 1, 1, { unit: '×' })}${num(b.id, 'poolPause', b.poolPause || 0, 'Pause after all combos', 0.5, 0, { unit: 's' })}${rest}</div>` +
      `${line(
        b,
        'vfit',
        'Calls',
        [
          ['wait', 'Voice'],
          ['pace', 'Voice, tones when too fast'],
          ['tones', 'Tones only'],
        ],
        b.vfit === 'pace' || b.vfit === 'tones' ? b.vfit : 'wait',
      )}`;
  }
  if (b.type === 'seq') {
    body =
      dur(b.id, 'work', +b.work > 0 ? b.work : 3, 'Each move', 0.1) +
      seqGroup(b) +
      `<div id="vf-${b.id}">${vfNote(b)}</div>`;
    more = rest;
  }
  if (b.type === 'rest') body = dur(b.id, 'work', b.work, 'Length', 1);
  const moreFold = fold(
    `${b.id}-moreT`,
    moreTitle(b),
    more + runs,
    OPEN.has(b.id + '-more'),
    does('toggle:moreToggle', b.id),
  ).replace('class="fold"', 'class="fold more"');
  // the step's place in time, Position (not Order: a boxing step's Order is its combos'), a line like Show's, with ‹ and › as on the timeline (left is earlier), named Move earlier
  // and Move later for a screen reader and as a tooltip; at the start or end the arrow looks switched off (issue 151
  // review, point 3); the title's number follows the move
  const order = `<div class="shorder"><span class="lbl2" id="shOrdL">Position</span><div class="shmvs" role="group" aria-labelledby="shOrdL"><button type="button" class="shmv" id="shUp" aria-label="Move earlier" title="Move earlier" ${i <= 0 ? 'disabled' : ''} ${does('click:mv', i, -1)}>${svgi('left', 20)}</button><button type="button" class="shmv" id="shDown" aria-label="Move later" title="Move later" ${i >= cur.blocks.length - 1 ? 'disabled' : ''} ${does('click:mv', i, 1)}>${svgi('right', 20)}</button></div></div>`;
  const foot = `<div class="shfoot"><button type="button" class="shq ib" id="shDup" ${does('click:dup', i)}>${svgi('copy', 18)}Duplicate</button>${remove('Delete', does('click:e2Del', i))}</div>`;
  return head + `<div class="shbody">${named}${cue}${body}${moreFold}${order}</div>` + foot;
}
// the fold stays open while you change what's in it (the sheet is drawn again after some changes)
const OPEN = new Set();
function moreToggle(el, id) {
  if (el.open) OPEN.add(id + '-more');
  else OPEN.delete(id + '-more');
}
function combosToggle(el, id) {
  if (el.open) OPEN.add(id + '-pv');
  else OPEN.delete(id + '-pv');
}

/* what the chips and rows do; each returns where focus should go after the sheet is drawn again */
function chipEdit(b, field, i) {
  EDIT = EDIT && EDIT.field === field && EDIT.i === i ? null : { field, i };
  return EDIT ? `${b.id}-${field}-ed` : `${b.id}-${field}${i}`;
}
// a chip's new words; a chip just added (i past the end) is stored once it has words
function chipSet(b, field, i, v) {
  const L = items(b, field);
  L[Math.min(i, L.length)] = v.replace(field === 'cues' ? /,/g : /\n/g, ' ');
  return joinItems(field, L);
}
// Done: the chip again, or gone when it was left empty
function chipDone(b, field, i) {
  EDIT = null;
  return items(b, field)[i] ? `${b.id}-${field}${i}` : `${b.id}-${field}-add`;
}
function chipDel(b, field, i) {
  EDIT = null;
  return joinItems(
    field,
    items(b, field).filter((x, k) => k !== i),
  );
}
function chipAdd(b, field) {
  const L = items(b, field);
  EDIT = { field, i: L.length };
  return `${b.id}-${field}-ed`;
}
const seqOpen = (i) => (OPENSEQ = i === null ? -1 : OPENSEQ === i ? -1 : i);
function seqEdit(b, fn) {
  const L = seqLines(b);
  fn(L);
  return seqText(L);
}
function resetSheets() {
  EDIT = null;
  OPENSEQ = -1;
}
export {
  stepSheet,
  stepTitle,
  sumLine,
  moreTitle,
  moreToggle,
  combosToggle,
  setTyped,
  chipEdit,
  chipSet,
  chipDone,
  chipDel,
  chipAdd,
  seqOpen,
  seqEdit,
  seqLines,
  resetSheets,
  items,
};
