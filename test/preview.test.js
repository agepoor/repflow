import { describe, expect, it } from 'vitest';
import {
  canZoomIn,
  scaleDiffers,
  clockAt,
  fit,
  layout,
  minorTicks,
  onDrawing,
  partAt,
  rate,
  real,
  showAt,
  spans,
  ticks,
  zoomFit,
} from '../core/preview.js';
import { newBlock } from '../core/routine.js';
import { timeline } from '../core/timeline.js';

const routine = (blocks, extra = {}) => ({ id: 'r', name: 'R', rounds: 1, rest: 0, prep: 0, sec: 1, blocks, ...extra });
const timed = (id, work, extra = {}) => ({ id, type: 'timed', name: id, work, ...extra });

describe('spans: the tile timeline drawn to scale', () => {
  it('each part as long as it runs, one after another', () => {
    const P = timeline(routine([timed('A', 30), timed('B', 20)], { prep: 10 }));
    expect(spans(P)).toEqual({
      spans: [
        { at: 0, len: 10, run: 10 },
        { at: 10, len: 30, run: 30 },
        { at: 40, len: 20, run: 20 },
      ],
      all: 60,
    });
  });
  it('a part without a fixed length gets a short piece: a twentieth of the routine, at least 10 s', () => {
    const tap = { id: 'T', type: 'reps', name: 'T', reps: 5, counts: 1, mode: 'tap' };
    expect(spans(timeline(routine([timed('A', 30), tap]))).spans[1].len).toBe(10);
    expect(spans(timeline(routine([timed('A', 400), tap]))).spans[1].len).toBe(20);
  });
});

describe('partAt, clockAt, onDrawing: a moment of the preview', () => {
  const r = routine([
    timed('A', 30),
    { id: 'T', type: 'reps', name: 'T', reps: 5, counts: 1, mode: 'tap' },
    timed('B', 20),
  ]);
  const P = timeline(r),
    { spans: S } = spans(P);
  it('finds the part and how far into it', () => {
    expect(partAt(S, 0)).toEqual({ i: 0, off: 0 });
    expect(partAt(S, 35)).toEqual({ i: 1, off: 5 });
    expect(partAt(S, 45)).toEqual({ i: 2, off: 5 });
    expect(partAt(S, 999)).toEqual({ i: 2, off: 20 });
    expect(partAt([], 3)).toEqual({ i: -1, off: 0 });
  });
  it('the clock skips a part without a fixed length, as the run screen counts', () => {
    expect(clockAt(P[1], 5)).toBe(30);
    expect(clockAt(P[2], 5)).toBe(35);
  });
  it('a moment of the clock on the drawing counts that part in', () => {
    expect(onDrawing(P, S, 10)).toBe(10);
    expect(onDrawing(P, S, 35)).toBe(45);
    expect(onDrawing(P, S, 50)).toBe(60);
  });
});

describe('a minimum length: short parts stay readable and keep their real time (issue 240)', () => {
  // many short steps and rests: 5 s get ready, then 8 × (10 s work, 5 s rest), a 2 min step and a wait for a tap
  const blocks = [];
  for (let k = 0; k < 8; k++) blocks.push(timed(`S${k}`, 10, { restAfter: 5 }));
  blocks.push(timed('Long', 120), { id: 'T', type: 'reps', name: 'T', reps: 5, counts: 1, mode: 'tap' });
  const r = routine(blocks, { prep: 5 }),
    P = timeline(r);

  it('no part shorter than the minimum; the long ones as they are', () => {
    const { spans: S, all } = spans(P, 25);
    expect(S.every((s) => s.len >= 25)).toBe(true);
    expect(S.find((_, i) => P[i].label === 'Long').len).toBe(120);
    expect(all).toBe(S.reduce((a, s) => a + s.len, 0));
    // each still knows how long it runs
    expect(S.map((s) => s.run).slice(0, 3)).toEqual([5, 10, 5]);
  });
  it('the preview counts real time in a stretched part, and crosses it faster', () => {
    const { spans: S } = spans(P, 25),
      s = S[1]; // the first 10 s step, drawn 25 s long
    expect(rate(s)).toBe(2.5);
    expect(real(s, 12.5)).toBe(5);
    expect(clockAt(P[1], real(s, 12.5))).toBe(10);
    expect(showAt(r, P, 1, real(s, 12.5)).left).toBe(5);
  });
  it('a moment of the clock and the drawing map back and forth', () => {
    const { spans: S } = spans(P, 25);
    for (const T of [0, 3, 7, 12, 50, 100, 180]) {
      const { i, off } = partAt(S, onDrawing(P, S, T));
      expect(clockAt(P[i], real(S[i], off))).toBeCloseTo(T, 9);
    }
  });
  it('fitting a width: every part at least its share of the whole', () => {
    const m = fit(P, 64 / 1600),
      { spans: S, all } = spans(P, m);
    expect(Math.min(...S.map((s) => s.len)) / all).toBeCloseTo(64 / 1600, 9);
    expect(S.every((s) => s.len / all >= 64 / 1600 - 1e-9)).toBe(true);
    // too many parts for that share: none
    expect(fit(P, 1 / 10)).toBe(null);
    expect(fit([], 0.1)).toBe(0);
  });
  it('layout: fits the width when the parts have room, scrolls when there are too many, no tile under the minimum', () => {
    const tile = (d) => d.spans.map((s) => (s.len / d.all) * d.px);
    // 19 parts at 64 px need 1520 px of room
    const wide = layout(P, 1600, 64);
    expect(wide.px).toBe(1600);
    expect(Math.min(...tile(wide))).toBeGreaterThanOrEqual(64 - 1e-6);
    const phone = layout(P, 360, 64);
    expect(phone.px).toBeGreaterThan(360);
    expect(Math.min(...tile(phone))).toBeGreaterThanOrEqual(64 - 1e-6);
    // not on screen yet: as narrow as a phone's
    expect(layout(P, 0, 64).px).toBe(phone.px);
    // a short routine of long parts fills the width, nothing stretched
    const few = timeline(routine([timed('A', 60), timed('B', 90)]));
    expect(layout(few, 1600, 64).spans.map((s) => s.len)).toEqual([60, 90]);
  });
});

describe('a long routine on the timeline: Fit and zoom (issue 270)', () => {
  // a 25 min step among a dozen short ones, as in the issue
  const blocks = [timed('Warm up', 300)];
  for (let k = 0; k < 6; k++) blocks.push(timed(`S${k}`, 30, { restAfter: 15 }));
  blocks.push(timed('Long', 1500), timed('Cool down', 120));
  const P = timeline(routine(blocks)),
    tile = (d) => d.spans.map((s) => (s.len / d.all) * d.px);

  it('at Fit the whole routine is on screen, the long step as long as it runs next to the others', () => {
    const d = layout(P, 1280, 64);
    expect(d.px).toBe(1280);
    expect(Math.min(...tile(d))).toBeGreaterThanOrEqual(64 - 1e-6);
    // drawn to scale: the 25 min step five times the 5 min warm-up
    const len = (l) => d.spans[P.findIndex((p) => p.label === l)].len;
    expect(len('Long') / len('Warm up')).toBeCloseTo(5, 9);
    // and the steps after it still on screen: the last ends at the drawing's end
    const last = d.spans[d.spans.length - 1];
    expect(((last.at + last.len) / d.all) * d.px).toBeCloseTo(1280, 6);
  });
  it('each zoom in draws it twice as wide, no tile under the minimum, the same order', () => {
    const one = layout(P, 1280, 64),
      two = layout(P, 1280, 64, 2);
    expect(two.px).toBe(2 * one.px);
    expect(Math.min(...tile(two))).toBeGreaterThanOrEqual(64 - 1e-6);
    expect(two.spans.map((s) => s.run)).toEqual(one.spans.map((s) => s.run));
    // zooming out past Fit draws it at Fit
    expect(layout(P, 1280, 64, 0.5).px).toBe(1280);
  });
  it('zooms in only while it is under 8 px a second', () => {
    let z = 1;
    while (canZoomIn(P, 1280, 64, z)) z *= 2;
    const d = layout(P, 1280, 64, z);
    expect(z).toBeGreaterThan(1);
    expect(d.px / d.all).toBeLessThanOrEqual(8);
    expect(canZoomIn(P, 1280, 64, z)).toBe(false);
    // a two-minute routine is already wide enough at Fit
    expect(canZoomIn(timeline(routine([timed('A', 60), timed('B', 60)])), 1280, 64, 1)).toBe(false);
    expect(canZoomIn([], 1280, 64, 1)).toBe(false);
  });
});

describe('many parts: Fit shows the whole routine (issue 284)', () => {
  // 30 s get ready, then 10 rounds of 22 s, 22 s and a 10 s rest (none after the last): 30 parts, like the issue's
  const P = timeline(routine([timed('L', 22), timed('R', 22, { restAfter: 10 })], { prep: 30, rounds: 10, rest: 0 }));
  const tile = (d) => d.spans.map((s) => (s.len / d.all) * d.px);

  it('opens readable and scrolls; Fit fits the width with thinner parts, none under 24px', () => {
    expect(P.length).toBe(30);
    const open = layout(P, 1000, 64);
    expect(open.px).toBeGreaterThan(1000);
    expect(Math.min(...tile(open))).toBeGreaterThanOrEqual(64 - 1e-6);
    const z = zoomFit(P, 1000, 64);
    expect(z).toBeLessThan(1);
    const all = layout(P, 1000, 64, z);
    expect(all.px).toBeCloseTo(1000, 6);
    expect(Math.min(...tile(all))).toBeGreaterThanOrEqual(24 - 1e-6);
    // from there + goes back to the readable size
    expect(canZoomIn(P, 1000, 64, z)).toBe(true);
  });
  it('a phone too narrow even at 24px a part still scrolls, at that size', () => {
    const z = zoomFit(P, 343, 64),
      d = layout(P, 343, 64, z);
    expect(d.px).toBeCloseTo(1.25 * 30 * 24, 6);
    expect(Math.min(...tile(d))).toBeGreaterThanOrEqual(24 - 1e-6);
  });
  it('a routine that fits readable: Fit is where it opens', () => {
    expect(zoomFit(timeline(routine([timed('A', 60), timed('B', 90)])), 1000, 64)).toBe(1);
  });
});

describe('to scale: every second the same width (issue 288)', () => {
  // a 10 s rest between 30 s steps, and a 25 min step: readable, the rest is as wide as a step
  const P = timeline(
    routine([timed('A', 30, { restAfter: 10 }), timed('B', 30, { restAfter: 10 }), timed('Long', 1500)]),
  );
  const tile = (d) => d.spans.map((s) => (s.len / d.all) * d.px);

  it('each part as wide as its share of the routine, the whole routine on the width', () => {
    const d = layout(P, 1000, 64, 1, true);
    expect(d.px).toBe(1000);
    const w = tile(d);
    P.forEach((p, i) => expect(w[i]).toBeCloseTo((p.dur / 1580) * 1000, 6));
    // thinner than readable allows: a 10 s rest is 6px
    expect(Math.min(...w)).toBeLessThan(24);
    // a second is the same width everywhere: the ruler's marks evenly spaced
    const at = [0, 60, 120, 180].map((x) => (onDrawing(P, d.spans, x) / d.all) * d.px);
    expect(at[2] - at[1]).toBeCloseTo(at[1] - at[0], 6);
    expect(at[3] - at[2]).toBeCloseTo(at[1] - at[0], 6);
  });
  it('zooms in twice as wide, never out past the width; Fit is 1', () => {
    expect(layout(P, 1000, 64, 2, true).px).toBe(2000);
    expect(layout(P, 1000, 64, 0.5, true).px).toBe(1000);
    expect(zoomFit(P, 1000, 64, true)).toBe(1);
    expect(canZoomIn(P, 1000, 64, 1, true)).toBe(true);
  });
  it('a part without a fixed length keeps its short piece, so it can still be seen and picked', () => {
    const W = timeline(routine([timed('A', 60), { id: 'w', type: 'reps', name: 'Taps', reps: 10, mode: 'tap' }]));
    const d = layout(W, 1000, 64, 1, true);
    expect(d.spans.every((s) => s.len > 0)).toBe(true);
  });
  it('scaleDiffers: only when the readable size stretches a part or scrolls', () => {
    expect(scaleDiffers(P, 1000, 64)).toBe(true);
    expect(scaleDiffers(timeline(routine([timed('A', 60), timed('B', 90)])), 1000, 64)).toBe(false);
  });
});

describe('ticks: the ruler', () => {
  it('about ten marks or fewer, at round times', () => {
    expect(ticks(90)).toEqual([0, 30, 60]);
    expect(ticks(390)).toEqual([0, 60, 120, 180, 240, 300, 360]);
    expect(ticks(1500)).toEqual([0, 300, 600, 900, 1200]);
  });
  it('small marks between the labelled ones, never on one', () => {
    expect(minorTicks(70)).toEqual([10, 20, 40, 50]);
    expect(minorTicks(390).slice(0, 6)).toEqual([15, 30, 45, 75, 90, 105]);
    expect(minorTicks(1500).slice(0, 5)).toEqual([60, 120, 180, 240, 360]);
  });
});

describe('showAt: what the preview shows', () => {
  it('get ready names the first step; a rest names the next one', () => {
    const r = routine([timed('A', 30, { restAfter: 10 }), timed('B', 20)], { prep: 10 });
    const P = timeline(r);
    expect(showAt(r, P, 0, 3)).toEqual({ kind: 'Get ready', name: 'Get ready', line: 'Next: A', left: 7 });
    expect(showAt(r, P, 2, 0)).toEqual({ kind: 'Rest', name: 'Rest', line: 'Next: B', left: 10 });
    expect(showAt(r, P, 3, 19.5).line).toBe('');
    expect(showAt(r, P, 3, 19.5).left).toBe(1);
  });
  it('a timed step says its cue', () => {
    const r = routine([timed('Plank', 30, { cue: 'Elbows under shoulders' })]);
    expect(showAt(r, timeline(r), 0, 12)).toEqual({
      kind: 'Work',
      name: 'Plank',
      line: 'Elbows under shoulders',
      left: 18,
    });
  });
  it('reps: the rep and the count, or its word', () => {
    const b = { id: 'q', type: 'reps', name: 'Squats', reps: 3, counts: 2, cues: 'Down, Up', repPause: 1 };
    const r = routine([b]);
    expect(showAt(r, timeline(r), 0, 0).line).toBe('Rep 1 of 3 · Down');
    expect(showAt(r, timeline(r), 0, 1.5).line).toBe('Rep 1 of 3 · Up');
    expect(showAt(r, timeline(r), 0, 3.2).line).toBe('Rep 2 of 3 · Down');
    const n = routine([{ ...b, cues: '' }]);
    expect(showAt(n, timeline(n), 0, 7.5).line).toBe('Rep 3 of 3 · 2');
    const tap = routine([{ ...b, mode: 'tap' }]);
    expect(showAt(tap, timeline(tap), 0, 2)).toMatchObject({ line: '3 reps · tap to count', left: null });
  });
  it('boxing: the combos one after another', () => {
    const r = routine([{ id: 'x', type: 'boxing', name: 'Box', work: 60, combos: '1-2\n1-2-3', minGap: 1, maxGap: 1 }]);
    const P = timeline(r);
    expect(showAt(r, P, 0, 0).line).toBe('1 2');
    expect(showAt(r, P, 0, 3.5).line).toBe('1 2 3');
    expect(showAt(r, P, 0, 7.5).line).toBe('1 2');
  });
  it('a sequence: the move at that moment, a wait for a tap for its estimate (issue 248)', () => {
    const r = routine([{ id: 's', type: 'seq', name: 'Seq', work: 3, steps: 'Ready @4 @tap\nOne\nTwo @5\n@tap' }]);
    const P = timeline(r);
    expect(showAt(r, P, 0, 1).line).toBe('Ready');
    expect(showAt(r, P, 0, 5).line).toBe('One');
    expect(showAt(r, P, 0, 8).line).toBe('Two');
    expect(showAt(r, P, 0, 13)).toMatchObject({ line: 'Waits for a tap', left: 4 + 3 + 5 + 10 - 13 });
  });
  it('rest between rounds and a wait for a tap', () => {
    const r = routine([timed('A', 10)], { rounds: 2, rest: 30, hold: 'rounds' });
    const P = timeline(r);
    expect(showAt(r, P, 1, 0)).toEqual({ kind: 'Rest', name: 'Rest between rounds', line: 'Next: round 2', left: 30 });
    expect(showAt(r, P, 2, 0)).toEqual({ kind: 'Tap', name: 'Next round', line: 'Waits for a tap', left: null });
  });
});

describe('newBlock: the editor’s steps', () => {
  it('a new Reps step is short and plain', () => {
    expect(newBlock('reps', 'a')).toMatchObject({ id: 'a', type: 'reps', name: 'Reps', reps: 10, counts: 2 });
  });
});
