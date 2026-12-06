import { describe, expect, it } from 'vitest';
import { aboutRoutine } from '../core/about.js';

const base = { id: 'a', name: 'X', rounds: 1, prep: 10, blocks: [] };

describe('aboutRoutine: the editor card that sums up a routine’s settings', () => {
  it('says the part of day and the days', () => {
    expect(aboutRoutine({ ...base, when: 'am', days: [1, 3, 5] }, { parts: true }).when).toBe(
      'Morning · Mon · Wed · Fri',
    );
  });
  it('leaves the part of day out when parts of the day are off', () => {
    expect(aboutRoutine({ ...base, when: 'am', days: [1, 3, 5] }, { parts: false }).when).toBe('Mon · Wed · Fri');
  });
  it('says any day when no days are set', () => {
    expect(aboutRoutine(base, { parts: true }).when).toBe('Any day');
  });
  it('says every day when all seven are set', () => {
    expect(aboutRoutine({ ...base, days: [0, 1, 2, 3, 4, 5, 6] }, { parts: false }).when).toBe('Every day');
  });
  it('says get-ready, sound and logging', () => {
    expect(aboutRoutine(base, { parts: true }).more).toBe(
      'Get ready 0:10 · sound from Settings · logged, counts for streaks',
    );
    expect(aboutRoutine({ ...base, prep: 0, snd: {}, streak: false }, { parts: true }).more).toBe(
      'No get ready · own sound · logged, not for streaks',
    );
    expect(aboutRoutine({ ...base, nolog: true }, { parts: true }).more).toBe(
      'Get ready 0:10 · sound from Settings · not logged',
    );
  });
  it('quotes the notes, trimmed, and is empty without them', () => {
    expect(aboutRoutine({ ...base, notes: ' Breathe out. ' }, { parts: true }).notes).toBe('“Breathe out.”');
    expect(aboutRoutine({ ...base, notes: '   ' }, { parts: true }).notes).toBe('');
    expect(aboutRoutine(base, { parts: true }).notes).toBe('');
  });
});
