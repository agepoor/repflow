import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRESETS, TAP_EST, mig, norm } from '../core/routine.js';
import { build, rTot } from '../core/steps.js';
import { timeline, tlTotal } from '../core/timeline.js';

const timed = (id, work, extra = {}) => ({ id, type: 'timed', name: id, work, ...extra });
const routine = (blocks, extra = {}) => ({ id: 'r', name: 'R', rounds: 1, rest: 0, prep: 0, blocks, ...extra });
const kinds = (r) => timeline(r).map((p) => `${p.kind}:${p.bid || p.after || p.label}@${p.round}`);
// What build() plays: the time, and how many steps wait for a tap
// a sequence's own waits count by their estimate in the time; the other waits (Continue) are counted as taps
const played = (r) => ({ time: rTot(r), taps: build(r).filter((s) => s.type === 'wait' && !s.seq).length });

describe('timeline: the parts a routine runs, for the editor', () => {
  it('get ready, then each round, with rest between rounds but not after the last', () => {
    const r = routine([timed('A', 30), timed('B', 20)], { rounds: 2, rest: 60, prep: 10 });
    expect(kinds(r)).toEqual([
      'prep:Get ready@1',
      'work:A@1',
      'work:B@1',
      'round:Rest between rounds@1',
      'work:A@2',
      'work:B@2',
    ]);
    expect(timeline(r).map((p) => [p.start, p.dur])).toEqual([
      [0, 10],
      [10, 30],
      [40, 20],
      [60, 60],
      [120, 30],
      [150, 20],
    ]);
  });

  it('a Rest after belongs to its step, a Rest block to itself; no rest after the very last step', () => {
    const r = routine(
      [
        timed('A', 30, { restAfter: 15 }),
        { id: 'R1', type: 'rest', name: 'Breathe', work: 20 },
        timed('B', 20, { restAfter: 10 }),
      ],
      {
        rounds: 2,
      },
    );
    expect(kinds(r)).toEqual([
      'work:A@1',
      'rest:A@1',
      'rest:R1@1',
      'work:B@1',
      'rest:B@1',
      'work:A@2',
      'rest:A@2',
      'rest:R1@2',
      'work:B@2',
    ]);
    expect(timeline(r)[1]).toMatchObject({ kind: 'rest', after: 'A', dur: 15 });
    expect(timeline(r)[2]).toMatchObject({ kind: 'rest', bid: 'R1', label: 'Breathe', dur: 20 });
  });

  it('warm-ups only in round 1, finishers only in the last', () => {
    const r = routine([timed('W', 60, { firstOnly: true }), timed('A', 30), timed('F', 45, { lastOnly: true })], {
      rounds: 3,
    });
    expect(kinds(r)).toEqual(['work:W@1', 'work:A@1', 'work:A@2', 'work:A@3', 'work:F@3']);
  });

  it('reps counted by tapping have no fixed length; a sequence counts its taps at their estimate (issue 248)', () => {
    const r = routine([
      { id: 'P', type: 'reps', name: 'P', reps: 10, counts: 2, mode: 'tap' },
      { id: 'S', type: 'seq', name: 'S', work: 5, steps: 'Ready @tap\nOne\nTwo @10\nDone? @tap' },
    ]);
    const [p, s] = timeline(r);
    expect(p).toMatchObject({ kind: 'work', dur: null });
    expect(s).toMatchObject({ kind: 'work', dur: 15 + 2 * TAP_EST, est: true, start: 0 });
    expect(tlTotal(timeline(r))).toEqual({ time: 15 + 2 * TAP_EST, est: true, taps: 0, open: 1 });
    expect(tlTotal(timeline(routine([timed('A', 30)])))).toEqual({ time: 30, est: false, taps: 0, open: 0 });
  });

  it('Continue: wait for a tap before each next round, after its rest', () => {
    const r = routine([timed('A', 30), timed('B', 20)], { rounds: 3, rest: 60, hold: 'rounds' });
    expect(kinds(r)).toEqual([
      'work:A@1',
      'work:B@1',
      'round:Rest between rounds@1',
      'wait:Next round@2',
      'work:A@2',
      'work:B@2',
      'round:Rest between rounds@2',
      'wait:Next round@3',
      'work:A@3',
      'work:B@3',
    ]);
  });

  it('Continue: wait for a tap before every step but the first', () => {
    const r = routine([timed('A', 30, { restAfter: 10 }), timed('B', 20)], { rounds: 2, hold: 'blocks' });
    expect(kinds(r)).toEqual([
      'work:A@1',
      'rest:A@1',
      'wait:Next block@1',
      'work:B@1',
      'wait:Next round@2',
      'work:A@2',
      'rest:A@2',
      'wait:Next block@2',
      'work:B@2',
    ]);
  });

  it("a sequence that starts with a tap doesn't get a second one from Continue", () => {
    const seq = { id: 'S', type: 'seq', name: 'S', work: 5, steps: 'Ready @tap\nGo' };
    for (const hold of ['rounds', 'blocks']) {
      const r = routine([timed('A', 30), seq], { rounds: 2, hold });
      expect(tlTotal(timeline(r)).taps).toBe(played(r).taps);
    }
  });

  it('adds up to what the run plays: every preset and demo routine, with each Continue setting', () => {
    const demo = JSON.parse(readFileSync(new URL('../docs/screenshots/demo.json', import.meta.url), 'utf8')).routines;
    const all = [...PRESETS(), ...demo].map((r) => norm(mig(structuredClone(r))));
    expect(all.length).toBeGreaterThan(3);
    for (const r0 of all)
      for (const hold of [undefined, 'rounds', 'blocks']) {
        const r = { ...r0, hold };
        const t = tlTotal(timeline(r));
        expect({ name: r.name, hold, time: t.time, taps: t.taps }).toEqual({ name: r.name, hold, ...played(r) });
      }
  });
});
