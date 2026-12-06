import { describe, expect, it } from 'vitest';
import { clockAt, onDrawing, partAt, showAt, spans, ticks } from '../core/preview.js';
import { newBlock, retype } from '../core/routine.js';
import { timeline } from '../core/timeline.js';

const routine = (blocks, extra = {}) => ({ id: 'r', name: 'R', rounds: 1, rest: 0, prep: 0, sec: 1, blocks, ...extra });
const timed = (id, work, extra = {}) => ({ id, type: 'timed', name: id, work, ...extra });

describe('spans: the tile timeline drawn to scale', () => {
  it('each part as long as it runs, one after another', () => {
    const P = timeline(routine([timed('A', 30), timed('B', 20)], { prep: 10 }));
    expect(spans(P)).toEqual({
      spans: [
        { at: 0, len: 10 },
        { at: 10, len: 30 },
        { at: 40, len: 20 },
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

describe('ticks: the ruler', () => {
  it('about ten marks or fewer, at round times', () => {
    expect(ticks(90)).toEqual([0, 30, 60]);
    expect(ticks(390)).toEqual([0, 60, 120, 180, 240, 300, 360]);
    expect(ticks(1500)).toEqual([0, 300, 600, 900, 1200]);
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

describe('newBlock and retype: the editor’s steps', () => {
  it('a new Reps step is short and plain', () => {
    expect(newBlock('reps', 'a')).toMatchObject({ id: 'a', type: 'reps', name: 'Reps', reps: 10, counts: 2 });
  });
  it('a step changed to another kind keeps its id, name, rounds, rest after and length', () => {
    const r = routine([]);
    const b = { ...newBlock('reps', 'a'), name: 'Squats', firstOnly: true, restAfter: 15, cues: 'Down, Up' };
    const t = retype(b, 'timed', r);
    expect(t).toEqual({
      id: 'a',
      type: 'timed',
      name: 'Squats',
      work: 20,
      cue: '',
      firstOnly: true,
      lastOnly: false,
      restAfter: 15,
    });
    expect(retype(t, 'rest', r)).toEqual({
      id: 'a',
      type: 'rest',
      name: 'Squats',
      work: 20,
      firstOnly: true,
      lastOnly: false,
      restAfter: 0,
    });
  });
  it("a default name becomes the new kind's; a tap reps step's length is the new kind's default", () => {
    const r = routine([]);
    expect(retype(newBlock('timed', 'a'), 'reps', r)).toMatchObject({ name: 'Reps', reps: 10 });
    expect(retype({ ...newBlock('reps', 'a'), mode: 'tap' }, 'timed', r)).toMatchObject({ name: 'Work', work: 30 });
  });
});
