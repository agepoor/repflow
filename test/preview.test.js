import { describe, expect, it } from 'vitest';
import {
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
  it('layout: fits a computer screen, scrolls on a phone, no tile under the minimum', () => {
    const wide = layout(P, 1600, 64, 2.5);
    expect(wide.px).toBe(1600);
    expect(wide.spans.every((s) => (s.len / wide.all) * wide.px >= 64 - 1e-6)).toBe(true);
    const phone = layout(P, 360, 64, 2.5);
    expect(phone.px).toBeCloseTo(phone.all * 2.5, 9);
    expect(phone.spans.every((s) => s.len * 2.5 >= 64 - 1e-6)).toBe(true);
    // not on screen yet: as on a phone
    expect(layout(P, 0, 64, 2.5).all).toBe(phone.all);
    // a short routine of long parts still fills the width, nothing stretched
    const few = timeline(routine([timed('A', 60), timed('B', 90)]));
    expect(layout(few, 1600, 64, 2.5).spans.map((s) => s.len)).toEqual([60, 90]);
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
  it('a sequence: the move at that moment, skipping the ones that wait for a tap', () => {
    const r = routine([{ id: 's', type: 'seq', name: 'Seq', work: 3, steps: 'Ready @tap\nOne\nTwo @5' }]);
    const P = timeline(r);
    expect(showAt(r, P, 0, 1).line).toBe('One');
    expect(showAt(r, P, 0, 4).line).toBe('Two');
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
