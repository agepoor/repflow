/* The new editor's step sheets (issue 153): one per kind of step, as drawn for the redesign. The name and a summary line
   on top; the step's length and Rest after first; then what the step says (combos and count words as chips, a
   sequence's moves one per row with a time chip); choices as one-line rows; the rarely changed timing folded away;
   Runs in, and Move, Duplicate and Remove at the bottom. Every field writes through the old editor's setB, so the
   routine format is the one it always was. */
import { does } from './actions.js';
import { bDur, seqSteps } from '../core/routine.js';
import { mmss } from '../core/time.js';
import { BT, cueInfo, cur, dur, num, poolPreview, seqInfo, vfNote } from './editor.js';
import { COLORS, esc, info, svgi } from './html.js';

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

/* the line under the name: kind, where it runs, how long */
function sumLine(b) {
  const d = bDur(b, cur);
  return `${BT[b.type][1]} · ${WHERE[runsOf(b)]} · ${d == null ? 'as long as it takes' : mmss(d)}`;
}

// a row of choices that look like a segmented control: radio buttons, one action each
function choice(label, id, opts, on, act) {
  return `<div><span class="lbl2" id="${id}-l">${label}</span><div class="seg" role="radiogroup" aria-labelledby="${id}-l">${opts
    .map(
      ([v, l]) =>
        `<button type="button" role="radio" id="${id}-${v}" aria-checked="${v === on}" class="${v === on ? 'on' : ''}" ${does(act[0], ...act.slice(1), v)}>${l}</button>`,
    )
    .join('')}</div></div>`;
}
// a choice as one quiet line: its name on the left, a dropdown on the right
function line(b, k, label, opts, on) {
  return `<div class="shline"><label for="${b.id}-${k}">${label}</label><select id="${b.id}-${k}" ${does('change:setBV', b.id, k)}>${opts
    .map(([v, l]) => `<option value="${v}" ${v === on ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></div>`;
}

/* chips: the combos of a boxing step, the words said instead of the count numbers in a reps step. Tap one to change or
   remove it; + adds one. */
function chips(b, field, label, hint, addLabel) {
  const L = items(b, field),
    ed = EDIT && EDIT.field === field ? EDIT.i : -1;
  const list = L.map(
    (x, i) =>
      `<button type="button" class="chip${i === ed ? ' on' : ''}" id="${b.id}-${field}${i}" aria-expanded="${i === ed}" ${does('click:chipEdit', b.id, field, i)}>${field === 'cues' ? `<span class="muted">${i + 1}</span> ` : ''}${esc(x)}</button>`,
  ).join('');
  const editor =
    ed >= 0
      ? `<div class="chiped"><label for="${b.id}-${field}-ed">${field === 'cues' ? `Count ${ed + 1}` : `Combo ${ed + 1}`}</label><div class="row"><input id="${b.id}-${field}-ed" value="${esc(L[ed] || '')}" autocomplete="off" ${does('input:chipSet keydown:chipKey', b.id, field, ed)}><button type="button" class="ghost" ${does('click:chipDone', b.id, field, ed)}>OK</button><button type="button" class="ghost danger" aria-label="Remove ${field === 'cues' ? 'this count' : 'this combo'}" ${does('click:chipDel', b.id, field, ed)}>${svgi('trash', 18)}</button></div></div>`
      : '';
  return `<div class="shgrp"><div class="shrow"><span class="lbl2">${label} <span class="dh">${hint}</span></span>${field === 'combos' && L.length ? `<button type="button" class="ghost ib hear" ${does('click:hearOne', b.id)}>${svgi('play', 14)}Hear one</button>` : ''}</div><div class="chips">${list}<button type="button" class="chip add" id="${b.id}-${field}-add" ${does('click:chipAdd', b.id, field)}>+ ${addLabel}</button></div>${editor}</div>`;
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
          ['same', `Each move ${mmss(each)}`],
          ['own', 'Its own time'],
          ['tap', 'Wait for a tap'],
        ],
        x.kind,
        ['click:seqKind', b.id, i],
      )}${x.kind === 'own' ? `<div><label for="${b.id}-sqd${i}">This move <span class="dh"></span></label><div class="durw"><input id="${b.id}-sqd${i}" class="dur" inputmode="decimal" autocomplete="off" data-min="0.1" data-v="${x.dur}" value="${mmss(x.dur)}" ${does('input:seqDur blur:durOut', b.id, i)}><button type="button" class="ds" tabindex="-1" data-d="-1" aria-label="Less">−</button><button type="button" class="ds" tabindex="-1" data-d="1" aria-label="More">+</button></div></div>` : ''}<div class="row">${i > 0 ? `<button type="button" class="ghost ib" ${does('click:seqMove', b.id, i)}>${svgi('up', 18)}Move up</button>` : ''}<button type="button" class="ghost ib danger" ${does('click:seqDel', b.id, i)}>${svgi('trash', 18)}Remove move</button></div></div>`;
    return `<div class="seqrow"><input id="${b.id}-sq${i}t" aria-label="Move ${i + 1}" value="${esc(x.t)}" placeholder="${x.kind === 'own' && !x.t ? 'Silent pause' : ''}" ${does('input:seqText blur:seqBlur', b.id, i)}><button type="button" class="chip${x.kind === 'same' ? '' : ' own'}" id="${b.id}-sq${i}c" aria-expanded="${open}" aria-label="Time for move ${i + 1}: ${x.kind === 'tap' ? 'waits for a tap' : t}" ${does('click:seqOpen', b.id, i)}>${t}</button></div>${opts}`;
  }).join('');
  return `<div class="shgrp"><span class="lbl2">Moves <span class="dh">· said one after another</span></span><div class="seqrows">${rows}</div><button type="button" class="chip add" id="${b.id}-sq-add" ${does('click:seqAdd', b.id)}>+ Move</button><div class="cuecount" id="sq-${b.id}">${seqInfo(b)}</div></div>`;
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

/* one step's sheet */
function stepSheet(b) {
  const i = cur.blocks.indexOf(b),
    [ic, kind, col] = BT[b.type];
  const head = `<div class="shhead"><h2 id="edSheetT" class="sr">${esc(kind)}</h2><span class="olic" style="color:${COLORS[col]}">${ic}</span><input id="${b.id}-name" class="shname" aria-label="Step name" value="${esc(b.name)}" ${does('input:setBV', b.id, 'name')}><button class="ghost shclose" aria-label="Close" title="Close" ${does('click:edSheetClose')}>${svgi('x', 20)}</button></div><p class="shsum" id="shSum">${sumLine(b)}</p>`;
  const rest = b.type !== 'rest' ? dur(b.id, 'restAfter', b.restAfter, 'Rest after') : '';
  const rsec = `Routine (${cur.sec || 1} s)`;
  let body = '';
  if (b.type === 'reps')
    body =
      `<div class="grid">${num(b.id, 'reps', b.reps, 'Reps', 1, 1)}${num(b.id, 'counts', b.counts, 'Counts per rep', 1, 1)}${rest}</div>` +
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
      chips(b, 'cues', 'Count words', '· said instead of the numbers', 'Word') +
      `<div class="cuecount" id="cc_${b.id}">${cueInfo(b)}</div>` +
      `<div class="shlines">${line(
        b,
        'display',
        'Show',
        [
          ['both', 'Word and number'],
          ['cue', 'Word only'],
          ['number', 'Number only'],
        ],
        b.display || 'both',
      )}${info(b.id + '-tm', `Timing · ${b.tempo > 0 ? b.tempo : cur.sec || 1} s a count${+b.repPause ? `, ${b.repPause} s breather` : ''}`, `<div class="grid"><div><label for="${b.id}-tempo">Count length (s)</label><input id="${b.id}-tempo" type="number" step="0.05" min="0.05" value="${b.tempo > 0 ? b.tempo : ''}" data-rsec placeholder="${rsec}" ${does('input:setB0', b.id, 'tempo')}></div>${num(b.id, 'repPause', b.repPause, 'Breather between reps (s)', 0.5)}</div>`)}</div><div id="vf-${b.id}">${vfNote(b)}</div>`;
  if (b.type === 'timed')
    body =
      `<div class="grid">${dur(b.id, 'work', b.work, 'Duration', 1)}${rest}</div>` +
      `<div><label for="${b.id}-cue">Said at the start <span class="dh">· optional</span></label><input id="${b.id}-cue" value="${esc(b.cue)}" ${does('input:setBV', b.id, 'cue')}></div>`;
  if (b.type === 'boxing')
    body =
      `<div class="grid">${dur(b.id, 'work', b.work, 'Duration', 1)}${rest}</div>` +
      chips(b, 'combos', 'Combos', `· ${items(b, 'combos').length}`, 'Combo') +
      `<div id="vf-${b.id}">${vfNote(b)}</div>` +
      `<div class="shlines">${line(
        b,
        'order',
        'Order',
        [
          ['random', 'Random'],
          ['shuffle', 'Each once, shuffled'],
          ['sequence', 'In order'],
        ],
        b.order || 'random',
      )}${line(
        b,
        'vfit',
        'Calls',
        [
          ['wait', 'Voice'],
          ['pace', 'Voice, tones when too fast'],
          ['tones', 'Tones only'],
        ],
        b.vfit === 'pace' || b.vfit === 'tones' ? b.vfit : 'wait',
      )}${info(
        b.id + '-tm',
        `Timing · ${b.tempo > 0 ? b.tempo : cur.sec || 1} s a move, ${+b.minGap || 0}–${+b.maxGap || 0} s extra`,
        `<div class="grid"><div><label for="${b.id}-tempo">Count length (s)</label><input id="${b.id}-tempo" type="number" step="0.05" min="0.05" value="${b.tempo > 0 ? b.tempo : ''}" data-rsec placeholder="${rsec}" ${does('input:setB0', b.id, 'tempo')}></div>${num(b.id, 'minGap', b.minGap, 'Extra s (min)', 0.5, 0)}${num(b.id, 'maxGap', b.maxGap, 'Extra s (max)', 0.5, 0)}${num(b.id, 'repeat', b.repeat || 1, 'Repeat each call ×', 1, 1)}${num(b.id, 'poolPause', b.poolPause || 0, 'Pause after all combos (s)', 0.5)}</div><p class="muted fs-sm">Time per call = moves × count length + a random extra between min and max.</p>`,
      )}${info(b.id + '-pv', 'Moves per combo', `<div id="pv-${b.id}">${poolPreview(b.id)}</div>`)}</div>`;
  if (b.type === 'seq')
    body =
      `<div class="grid">${dur(b.id, 'work', +b.work > 0 ? b.work : 3, 'Each move', 0.1)}${rest}</div>` +
      seqRows(b) +
      `<div id="vf-${b.id}">${vfNote(b)}</div>`;
  if (b.type === 'rest') body = `<div class="grid">${dur(b.id, 'work', b.work, 'Rest', 1)}</div>`;
  const runs = choice('Runs in', `${b.id}-runs`, RUNS, runsOf(b), ['click:e2Runs', b.id]);
  const foot = `<div class="shfoot"><button type="button" class="ghost" id="shUp" aria-label="Move up" ${i <= 0 ? 'disabled' : ''} ${does('click:mv', i, -1)}>${svgi('up', 18)}</button><button type="button" class="ghost" id="shDown" aria-label="Move down" ${i >= cur.blocks.length - 1 ? 'disabled' : ''} ${does('click:mv', i, 1)}>${svgi('down', 18)}</button><span class="grow"></span><button type="button" class="ghost ib" id="shDup" ${does('click:dup', i)}>${svgi('copy', 17)}Duplicate</button><button type="button" class="ghost ib danger" ${does('click:rm', i)}>${svgi('trash', 18)}Remove</button></div>`;
  return head + `<div class="shbody">${body}${runs}</div>` + foot;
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
  sumLine,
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
