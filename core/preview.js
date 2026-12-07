/* The editor's preview and tile timeline (issue 151): where each part of the timeline sits when drawn to scale, the ruler's
   marks, and what the silent preview shows at a moment of the routine, as the run screen would: what kind of step, its
   name, what it says right then and the time left. A part without a fixed length (a wait for a tap, reps counted by
   tapping) gets a short piece of its own, so it can be seen and picked; the clock skips it. */
import { seqSteps } from './routine.js';
import { callTxt, moves } from './steps.js';

/** @typedef {import('./routine.js').Routine} Routine */
/** @typedef {import('./timeline.js').Part} Part */
/** @typedef {{ at: number, len: number }} Span where a part sits on the tile timeline, in s of the drawing */

/**
 * Each part's place on the tile timeline: its own length, or a short piece (a twentieth of the routine, at least 10 s)
 * for a part without one. `all` is the drawing's length.
 * @param {Part[]} parts
 * @returns {{ spans: Span[], all: number }}
 */
function spans(parts) {
  const fixed = parts.reduce((a, p) => a + (p.dur || 0), 0),
    unit = Math.max(10, fixed / 20);
  let at = 0;
  const out = parts.map((p) => {
    const len = p.dur == null ? unit : p.dur;
    const s = { at, len };
    at += len;
    return s;
  });
  return { spans: out, all: at };
}

/**
 * The part at a moment of the drawing (s), and how far into it.
 * @param {Span[]} sp
 * @param {number} t
 * @returns {{ i: number, off: number }} i: -1 when there are no parts
 */
function partAt(sp, t) {
  let i = sp.length - 1;
  while (i > 0 && sp[i].at > t) i--;
  return i < 0 ? { i, off: 0 } : { i, off: Math.max(0, Math.min(sp[i].len, t - sp[i].at)) };
}

/**
 * The routine's clock at a part and an offset into it: the time with a fixed length so far, as the run screen counts it
 * (a part without a fixed length doesn't move it).
 * @param {Part} p
 * @param {number} off
 */
function clockAt(p, off) {
  return p.start + Math.min(off, p.dur || 0);
}

/**
 * A moment of the clock (s of fixed time) on the drawing: the same place, with the pieces for parts without a fixed
 * length counted in.
 * @param {Part[]} parts
 * @param {Span[]} sp
 * @param {number} T
 */
function onDrawing(parts, sp, T) {
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.dur != null && T < p.start + p.dur) return sp[i].at + Math.max(0, T - p.start);
  }
  const l = sp[sp.length - 1];
  return l ? l.at + l.len : 0;
}

// the ruler's labelled marks' step (s)
const tickStep = (total) => [30, 60, 120, 300, 600].find((s) => total / s <= 10) || 600;

/**
 * The ruler's marks under the tiles: every 30 s, 1, 2, 5 or 10 min, whichever keeps them about ten or fewer.
 * @param {number} total s of fixed time
 * @returns {number[]} s, from 0, each before the end
 */
function ticks(total) {
  const step = tickStep(total);
  const out = [];
  for (let t = 0; t < total; t += step) out.push(t);
  return out;
}
/**
 * The ruler's small marks between the labelled ones, as on a video editor's ruler: every 10 s between 30 s marks, 15 s
 * between 1 min marks, 30 s between 2 min marks, then a fifth of 5 and 10 min.
 * @param {number} total s of fixed time
 * @returns {number[]} s, each before the end, none on a labelled mark
 */
function minorTicks(total) {
  const step = tickStep(total),
    d = step / (step === 30 ? 3 : step <= 120 ? 4 : 5);
  const out = [];
  for (let t = d; t < total; t += d) if (t % step) out.push(t);
  return out;
}

/**
 * What the preview shows at a part, `off` s into it. kind: the run screen's label (Get ready, Work, Rest, Tap); name:
 * the step; line: what it says right then (the count, the combo, the move, the cue, or what comes next); left: whole s
 * left in the part, null when it has no fixed length.
 * @param {Routine} r
 * @param {Part[]} parts
 * @param {number} i the part
 * @param {number} off
 * @returns {{ kind: string, name: string, line: string, left: number | null }}
 */
function showAt(r, parts, i, off) {
  const p = parts[i];
  if (!p) return { kind: '', name: '', line: '', left: null };
  const left = p.dur == null ? null : Math.max(0, Math.ceil(p.dur - off - 1e-9));
  const next = parts.slice(i + 1).find((x) => x.kind === 'work');
  const then = next ? `Next: ${next.label}` : 'Then done';
  if (p.kind === 'prep') return { kind: 'Get ready', name: 'Get ready', line: then, left };
  if (p.kind === 'wait') return { kind: 'Tap', name: p.label, line: 'Waits for a tap', left };
  if (p.kind === 'round') return { kind: 'Rest', name: p.label, line: `Next: round ${p.round + 1}`, left };
  if (p.kind === 'rest') return { kind: 'Rest', name: p.label, line: then, left };
  const b = r.blocks.find((x) => x.id === p.bid);
  return { kind: 'Work', name: p.label, line: b ? saying(r, b, off) : '', left };
}

// what a step says `off` s into it
function saying(r, b, off) {
  if (b.type === 'timed') return b.cue || '';
  if (b.type === 'reps') {
    const reps = Math.max(1, b.reps | 0),
      counts = Math.max(1, b.counts | 0);
    if (b.mode === 'tap') return `${reps} reps · tap to count`;
    const tempo = b.tempo > 0 ? b.tempo : r.sec || 1,
      per = counts * tempo + (+b.repPause || 0),
      rep = Math.min(reps, Math.floor(off / per) + 1),
      c = Math.min(counts, Math.floor((off - (rep - 1) * per) / tempo) + 1),
      cues = (b.cues || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    return `Rep ${rep} of ${reps} · ${cues[c - 1] || c}`;
  }
  if (b.type === 'boxing') {
    // the combos in order, each as long as its moves plus the middle of its extra time (the workout picks them at random)
    const L = (b.combos || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
    if (!L.length) return '';
    const cl = b.tempo > 0 ? b.tempo : r.sec || 1,
      g = (Math.max(0, +b.minGap || 0) + Math.max(0, +b.maxGap || 0)) / 2,
      len = L.map((l) => moves(l) * cl + g),
      cycle = len.reduce((a, x) => a + x, 0);
    let t = cycle > 0 ? off % cycle : 0,
      k = 0;
    while (k < L.length - 1 && t >= len[k]) t -= len[k++];
    return callTxt(L[k]);
  }
  if (b.type === 'seq') {
    const L = seqSteps(b).filter((x) => !x.tap);
    let t = off;
    for (const x of L) {
      if (t < x.dur) return x.t;
      t -= x.dur;
    }
    return L.length ? L[L.length - 1].t : '';
  }
  return '';
}

export { spans, partAt, clockAt, onDrawing, ticks, minorTicks, showAt };
