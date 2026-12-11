/* The editor's preview and tile timeline (issue 151): where each part of the timeline sits on the drawing, the ruler's
   marks, and what the silent preview shows at a moment of the routine, as the run screen would: what kind of step, its
   name, what it says right then and the time left. A part without a fixed length (a Continue wait, reps counted by
   tapping) gets a short piece of its own, so it can be seen and picked; the clock skips it. Every part is drawn at least
   a minimum length (issue 240), so a short step can still be read and tapped: it keeps its real time, and the preview
   crosses it faster (`rate`) so it still plays at its real pace. Drawn to scale instead (issue 288), every second is the
   same width and a short part can be a thin strip. */
import { seqSteps } from './routine.js';
import { callTxt, moves } from './steps.js';

/** @typedef {import('./routine.js').Routine} Routine */
/** @typedef {import('./timeline.js').Part} Part */
/**
 * Where a part sits on the tile timeline (at, len: s of the drawing), and how long the preview plays it (run: its own
 * length, or the short piece for a part without one).
 * @typedef {{ at: number, len: number, run: number }} Span
 */

// how long the preview plays each part: its own length, or a twentieth of the routine (at least 10 s) for one without
function runs(parts) {
  const fixed = parts.reduce((a, p) => a + (p.dur || 0), 0),
    unit = Math.max(10, fixed / 20);
  return parts.map((p) => (p.dur == null ? unit : p.dur));
}

/**
 * Each part's place on the tile timeline: as long as it runs (`runs`), but never shorter than `min`. `all` is the
 * drawing's length.
 * @param {Part[]} parts
 * @param {number} [min] s of the drawing
 * @returns {{ spans: Span[], all: number }}
 */
function spans(parts, min = 0) {
  let at = 0;
  const out = runs(parts).map((run) => {
    const len = Math.max(run, min);
    const s = { at, len, run };
    at += len;
    return s;
  });
  return { spans: out, all: at };
}

/**
 * The shortest length that makes every part at least `share` of the whole drawing, when the drawing fits a width: the
 * parts shorter than it are drawn at it, which makes the whole longer. null when there are too many parts for that.
 * @param {Part[]} parts
 * @param {number} share 0 to 1
 * @returns {number | null} s of the drawing
 */
function fit(parts, share) {
  const d = runs(parts).sort((a, b) => a - b);
  if (!d.length || !(share > 0)) return 0;
  let rest = d.reduce((a, x) => a + x, 0);
  // the k shortest parts at the minimum m, the others as they are: m = share × (k × m + the others)
  for (let k = 0; k < d.length; k++) {
    if (share * k >= 1) return null;
    const m = (share * rest) / (1 - share * k);
    if (m <= d[k]) return m;
    rest -= d[k];
  }
  return null;
}

// at the readable size, room for at least this many times the parts' minimum widths, so a drawing of many short parts
// still shows which are longer (issue 270): fewer parts than that fill the width, more scroll
const ROOM = 1.25;
// zoomed in no further than this many px a second: a minute is then wider than most screens
const MAX_PXS = 8;
// zoomed out to see the whole routine, a part is drawn no narrower than this (px): still a target WCAG 2.5.8 allows
const FLOOR = 24;

// the readable drawing's width: the view's, or wider when the parts need more room at `minPx`
const readable = (n, width, minPx) => Math.max(width, ROOM * n * minPx);

/**
 * The tile timeline in a view `width` px wide. At `zoom` 1, where it opens, every part is at least `minPx` wide so its
 * name and time can be read (issue 240), and the whole routine fits the width however long it is (issue 270): only a
 * routine with too many parts scrolls. Zoomed in (2, 4, …) it is that many times as wide. Zoomed out (under 1, down to
 * `zoomFit`) it is narrower, its shortest parts thinner, never under FLOOR px, so a routine of many parts fits the
 * width too. To scale (`scale`, issue 288) no part has a minimum: every second is the same width, at zoom 1 the
 * whole routine fits the width, and zoomed in it is that many times as wide. px: the drawing's width.
 * @param {Part[]} parts
 * @param {number} width px, 0 when it isn't on screen
 * @param {number} minPx
 * @param {number} [zoom] 1: readable
 * @param {boolean} [scale] every second the same width
 * @returns {{ spans: Span[], all: number, px: number }}
 */
function layout(parts, width, minPx, zoom = 1, scale = false) {
  if (scale) return { ...spans(parts), px: width * Math.max(1, zoom) };
  const n = parts.length,
    px = Math.max(Math.max(width, ROOM * n * FLOOR), readable(n, width, minPx) * zoom),
    // the narrowest part: minPx, or less when zoomed out, keeping ROOM
    least = n ? Math.min(minPx, px / (ROOM * n)) : minPx;
  // always found: ROOM leaves every part less than its share of the drawing
  const m = fit(parts, least / px) ?? 0;
  return { ...spans(parts, m), px };
}

/**
 * The zoom that shows the whole routine (Fit): 1 when it fits at the readable size, under 1 when it only fits with
 * thinner parts, or as far as FLOOR allows.
 * @param {Part[]} parts
 * @param {number} width px
 * @param {number} minPx
 * @param {boolean} [scale] to scale: it always fits at 1
 */
function zoomFit(parts, width, minPx, scale = false) {
  if (scale) return 1;
  const n = parts.length;
  return Math.max(width, ROOM * n * FLOOR) / readable(n, width, minPx);
}

/**
 * Whether zooming in once more is still worth it: back to the readable size from a zoom under 1, or twice as wide
 * while that stays under MAX_PXS px a second.
 * @param {Part[]} parts
 * @param {number} width px
 * @param {number} minPx
 * @param {number} zoom the zoom now
 * @param {boolean} [scale] to scale
 */
function canZoomIn(parts, width, minPx, zoom, scale = false) {
  if (zoom < 1) return parts.length > 0;
  const d = layout(parts, width, minPx, zoom * 2, scale);
  return d.all > 0 && d.px / d.all <= MAX_PXS;
}

/**
 * Whether drawing the timeline to scale would look any different from the readable size (issue 288): a part drawn
 * longer than it runs, or a drawing wider than the view. When it wouldn't, the switch isn't shown.
 * @param {Part[]} parts
 * @param {number} width px
 * @param {number} minPx
 */
function scaleDiffers(parts, width, minPx) {
  const d = layout(parts, width, minPx);
  return d.px > width + 0.5 || d.spans.some((s) => s.len > s.run + 1e-9);
}

/**
 * How far into a part the preview is, in its own time, from how far into its place on the drawing.
 * @param {Span} s
 * @param {number} off s of the drawing
 */
function real(s, off) {
  return s.len ? (off * s.run) / s.len : 0;
}
/**
 * How fast the preview's playhead crosses a part: s of the drawing per s of its own time (more than 1 when the part is
 * drawn longer than it runs).
 * @param {Span} s
 */
function rate(s) {
  return s.run ? s.len / s.run : 1;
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
 * The routine's clock at a part and an offset into it (s of its own time, `real`): the time with a fixed length so far, as the run screen counts it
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
    // a part drawn longer than it runs: the moment at its share of the part
    if (p.dur != null && T < p.start + p.dur) return sp[i].at + Math.max(0, T - p.start) * rate(sp[i]);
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
 * What the preview shows at a part, `off` s into it (its own time, `real`). kind: the run screen's label (Get ready, Work, Rest, Tap); name:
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
    const L = seqSteps(b);
    let t = off;
    for (const x of L) {
      if (t < x.dur) return x.tap && !x.t ? 'Waits for a tap' : x.t;
      t -= x.dur;
    }
    return L.length ? L[L.length - 1].t : '';
  }
  return '';
}

export {
  spans,
  fit,
  layout,
  canZoomIn,
  scaleDiffers,
  zoomFit,
  real,
  rate,
  partAt,
  clockAt,
  onDrawing,
  ticks,
  minorTicks,
  showAt,
};
