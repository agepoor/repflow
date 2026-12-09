import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dayLine,
  daysTxt,
  heatLevels,
  lastDone,
  nextUp,
  partAt,
  partTimes,
  partsOnIn,
  rDays,
  streakOf,
  todayCount,
  weekCount,
  weekDays,
} from '../core/schedule.js';

afterEach(() => vi.useRealTimers());
const at = (h, m = 0) => new Date(2026, 10, 19, h, m); // Thursday 19 November 2026

describe('parts of the day', () => {
  it('Midday from 12:00 and Evening from 17:00 by default', () => {
    expect(partTimes(undefined)).toEqual({ mid: 720, eve: 1020 });
    expect([at(11, 59), at(12), at(16, 59), at(17), at(23, 59)].map((d) => partAt(undefined, d))).toEqual([
      'am',
      'mid',
      'mid',
      'pm',
      'pm',
    ]);
  });

  it('custom times, and the defaults when they make no sense', () => {
    expect(partTimes({ mid: 660, eve: 1080 })).toEqual({ mid: 660, eve: 1080 });
    expect(partAt({ mid: 660, eve: 1080 }, at(11))).toBe('mid');
    expect(partTimes({ mid: 1080, eve: 660 })).toEqual({ mid: 720, eve: 1020 }); // evening before midday
    expect(partTimes({ mid: 0, eve: 600 })).toEqual({ mid: 720, eve: 1020 });
    expect(partTimes({ mid: 600, eve: 1440 })).toEqual({ mid: 720, eve: 1020 });
  });

  it('the guidance can be switched off', () => {
    expect([partsOnIn(undefined), partsOnIn({}), partsOnIn({ off: true })]).toEqual([true, true, false]);
  });
});

describe('nextUp: the routine to do next today', () => {
  const every = [0, 1, 2, 3, 4, 5, 6];
  const r = (id, when, extra = {}) => ({ id, when, days: every, ...extra });
  const list = [r('eve', 'pm'), r('any', ''), r('morning', 'am'), r('mid1', 'mid'), r('mid2', 'mid')];
  const up = (l, hist = [], parts) => {
    const x = nextUp(l, hist, parts, new Date(Date.now()));
    return x && x.id;
  };

  it('the current part first (in your order), then Anytime, then missed earlier parts, then later ones', () => {
    vi.useFakeTimers({ now: at(13) });
    expect(up(list)).toBe('mid1');
    expect(up(list.filter((x) => x.when !== 'mid'))).toBe('any');
    expect(up(list.filter((x) => x.when === 'am' || x.when === 'pm'))).toBe('morning');
    expect(up(list.filter((x) => x.when === 'pm'))).toBe('eve');
  });

  it('skips what is done today, not planned today, archived, or not logged', () => {
    vi.useFakeTimers({ now: at(13) });
    const hist = [{ rid: 'mid1', ts: at(9).getTime() }];
    expect(up(list, hist)).toBe('mid2');
    expect(
      up([r('a', 'mid', { days: [1] }), r('b', 'mid', { archived: true }), r('c', 'mid', { nolog: true })]),
    ).toBeNull();
  });

  it('a workout yesterday does not count as done today', () => {
    vi.useFakeTimers({ now: at(13) });
    expect(up([r('a', 'mid')], [{ rid: 'a', ts: at(13).getTime() - 24 * 3600e3 }])).toBe('a');
  });

  it('follows custom part times', () => {
    vi.useFakeTimers({ now: at(11) });
    expect(up(list, [], { mid: 600, eve: 1200 })).toBe('mid1');
    expect(up(list)).toBe('morning');
  });

  it('a routine added for today only counts; one skipped today does not', () => {
    vi.useFakeTimers({ now: at(13) });
    expect(up([r('a', 'mid', { days: [], add: ['2026-11-19'] })])).toBe('a');
    expect(up([r('a', 'mid', { skip: ['2026-11-19'] })])).toBeNull();
  });
});

describe("Up next's details: today, last done, this week", () => {
  const every = [0, 1, 2, 3, 4, 5, 6];
  const day = (n, h = 9) => new Date(2026, 10, n, h).getTime(); // November 2026; the 19th is a Thursday

  it('today: done so far out of the routines for today; skipped, unplanned, archived and not logged ones left out', () => {
    const list = [
      { id: 'a', days: every },
      { id: 'b', days: every },
      { id: 'c', days: [], add: ['2026-11-19'] },
      { id: 'd', days: every, skip: ['2026-11-19'] },
      { id: 'e', days: [1] },
      { id: 'f', days: every, archived: true },
      { id: 'g', days: every, nolog: true },
    ];
    const hist = [
      { rid: 'a', ts: day(19) },
      { rid: 'b', ts: day(18) },
    ];
    expect(todayCount(list, hist, at(13))).toEqual({ done: 1, total: 3 });
    expect(todayCount([], [], at(13))).toEqual({ done: 0, total: 0 });
  });

  it('last done: the day of its latest workout, or null when never done', () => {
    const hist = [
      { rid: 'a', ts: day(12) },
      { rid: 'a', ts: day(17, 20) },
      { rid: 'b', ts: day(18) },
    ];
    expect(lastDone({ id: 'a' }, hist)).toBe('2026-11-17');
    expect(lastDone({ id: 'z' }, hist)).toBeNull();
  });

  it('this week: days done since Monday out of the days planned; null without days', () => {
    const r = { id: 'a', days: [1, 3, 5] };
    const hist = [
      { rid: 'a', ts: day(13) }, // last week's Friday
      { rid: 'a', ts: day(16, 8) }, // Monday, twice
      { rid: 'a', ts: day(16, 19) },
      { rid: 'a', ts: day(18) },
      { rid: 'b', ts: day(17) },
    ];
    expect(weekCount(r, hist, at(13))).toEqual({ done: 2, planned: 3 });
    expect(weekCount({ id: 'a', days: [] }, hist, at(13))).toBeNull();
    expect(weekCount({ id: 'a' }, hist, at(13))).toBeNull();
  });
});

describe('days of the week', () => {
  it('Monday first, ranges of three or more', () => {
    expect(daysTxt({ days: [0, 1, 2, 3, 4, 5, 6] })).toBe('Every day');
    expect(daysTxt({ days: [5, 1, 2, 3, 4] })).toBe('Mon–Fri');
    expect(daysTxt({ days: [1, 3] })).toBe('Mon · Wed');
    expect(daysTxt({ days: [1, 2, 6, 0] })).toBe('Mon · Tue · Sat · Sun');
    expect(daysTxt({ days: [4, 5, 6, 0] })).toBe('Thu–Sun');
    expect(rDays({})).toEqual([]);
  });
});

describe('streaks', () => {
  const day = (d, h = 9) => ({ ts: new Date(2026, 10, d, h).getTime() });

  it('counts days in a row up to today, or up to yesterday while today is still open', () => {
    vi.useFakeTimers({ now: at(13) });
    expect(streakOf([day(17), day(18), day(19)])).toEqual({ cur: 3, best: 3, today: true });
    expect(streakOf([day(17), day(18)])).toEqual({ cur: 2, best: 2, today: false });
    expect(streakOf([day(16), day(17)])).toEqual({ cur: 0, best: 2, today: false });
  });

  it('several workouts on one day count once; Log only workouts not at all', () => {
    vi.useFakeTimers({ now: at(13) });
    expect(streakOf([day(19, 8), day(19, 12), day(18)])).toMatchObject({ cur: 2 });
    expect(streakOf([day(19), { ...day(18), streak: false }, day(17)])).toMatchObject({ cur: 1, best: 1 });
  });

  it('the best run can be in the past, across a month end', () => {
    vi.useFakeTimers({ now: at(13) });
    const oct = [29, 30, 31].map((d) => ({ ts: new Date(2026, 9, d, 9).getTime() }));
    expect(streakOf([...oct, day(1), day(19)])).toEqual({ cur: 1, best: 4, today: true });
  });
});

describe('weekDays: this week, day by day', () => {
  // Thursday 19 November 2026: the week runs Monday 16 to Sunday 22
  const today = '2026-11-19',
    w = (rid, d, h = 9, m = 10) => ({ rid, ts: new Date(2026, m, d, h).getTime(), name: 'Old ' + rid, color: 'red' }),
    mobility = { id: 'mob', days: [1, 2, 3, 4, 5], when: 'am' },
    boxing = { id: 'box', days: [2, 4], when: 'pm' },
    stretch = { id: 'str', days: [4] },
    day = (days, key) => days.find((x) => x.key === key);

  it('seven days, Monday first, each past, today or ahead', () => {
    const days = weekDays([], [], today);
    expect(days.map((x) => x.key)).toEqual([16, 17, 18, 19, 20, 21, 22].map((d) => `2026-11-${d}`));
    expect(days.map((x) => x.when)).toEqual(['past', 'past', 'past', 'today', 'ahead', 'ahead', 'ahead']);
    expect(days.every((x) => !x.items.length && dayLine(x) === 'Rest day')).toBe(true);
  });

  it('done, missed on a past day, still open today and ahead', () => {
    const days = weekDays([mobility, boxing], [w('mob', 16), w('box', 17, 19), w('mob', 19, 7)], today);
    expect(day(days, '2026-11-16')).toMatchObject({ done: 1, total: 1, missed: 0 });
    expect(day(days, '2026-11-17')).toMatchObject({ done: 1, total: 2, missed: 1 });
    expect(day(days, '2026-11-17').items.map((x) => [x.rid, x.state])).toEqual([
      ['mob', 'missed'],
      ['box', 'done'],
    ]);
    expect(dayLine(day(days, '2026-11-17'))).toBe('1 of 2 · 1 missed');
    const thu = day(days, today);
    expect(thu.items.map((x) => [x.rid, x.state])).toEqual([
      ['mob', 'done'],
      ['box', 'open'],
    ]);
    expect(thu.items[0].at).toBe(new Date(2026, 10, 19, 7).getTime());
    expect(dayLine(thu)).toBe('1 of 2');
    expect(dayLine(day(days, '2026-11-20'))).toBe('1 planned');
  });

  it('morning first, anytime last, then in the routines’ order', () => {
    const thu = day(weekDays([stretch, boxing, mobility], [], today), today);
    expect(thu.items.map((x) => x.rid)).toEqual(['mob', 'box', 'str']);
  });

  it('skipped at the end and not counted; added once and extras marked as added', () => {
    const r = [
      { ...mobility, skip: [today] },
      { ...boxing, add: ['2026-11-20'] },
    ];
    const days = weekDays(r, [w('box', 18)], today);
    const thu = day(days, today);
    expect(thu.items.map((x) => [x.rid, x.state])).toEqual([
      ['box', 'open'],
      ['mob', 'skipped'],
    ]);
    expect(dayLine(thu)).toBe('0 of 1 · 1 skipped');
    expect(day(days, '2026-11-20').items.find((x) => x.rid === 'box')).toMatchObject({ added: true, state: 'open' });
    // an extra: done on a day it isn't planned
    expect(day(days, '2026-11-18').items.find((x) => x.rid === 'box')).toMatchObject({ added: true, state: 'done' });
  });

  it('a workout of a routine that is gone (archived, deleted) shows as done, with its name and colour, last', () => {
    const thu = day(weekDays([mobility], [w('gone', 19, 7), w('gone', 19, 8)], today), today);
    expect(thu.items.map((x) => [x.rid, x.state])).toEqual([
      ['mob', 'open'],
      ['gone', 'done'],
    ]);
    expect(thu.items[1]).toMatchObject({ name: 'Old gone', color: 'red', count: 2 });
    expect(dayLine(thu)).toBe('1 of 2');
  });

  it('an earlier week shows only what was done: nothing planned, missed or skipped', () => {
    // the week of 9 November: mobility is on its days, done on Monday 9 only
    const days = weekDays([{ ...mobility, skip: ['2026-11-10'] }], [w('mob', 9)], today, '2026-11-09');
    expect(days[0]).toMatchObject({ key: '2026-11-09', when: 'past', doneOnly: true, done: 1, total: 1 });
    expect(dayLine(days[0])).toBe('1 done');
    expect(days.slice(1).every((x) => !x.items.length && dayLine(x) === 'Rest day')).toBe(true);
    expect(weekDays([], [], today).every((x) => !x.doneOnly)).toBe(true);
  });

  it('a skipped routine done anyway counts as done', () => {
    const thu = day(weekDays([{ ...boxing, skip: [today] }], [w('box', 19)], today), today);
    expect(thu.items[0].state).toBe('done');
    expect(dayLine(thu)).toBe('1 of 1');
  });

  it('No logging is listed but never counted', () => {
    const days = weekDays([{ ...stretch, nolog: true }], [], today);
    expect(day(days, today).items[0].state).toBe('nolog');
    expect(day(days, today)).toMatchObject({ done: 0, total: 0 });
    expect(dayLine(day(days, today))).toBe('No logging');
  });

  it('two workouts of one routine on a day count once, with the count kept', () => {
    const thu = day(weekDays([boxing], [w('box', 19, 8), w('box', 19, 18)], today), today);
    expect(thu.items[0]).toMatchObject({ state: 'done', count: 2, at: new Date(2026, 10, 19, 18).getTime() });
    expect(dayLine(thu)).toBe('1 of 1');
  });
});

describe('heatLevels', () => {
  const ts = (d, h = 9) => new Date(2026, 10, d, h).getTime();
  const lv = heatLevels([
    { ts: ts(16) },
    { ts: ts(17) },
    { ts: ts(17, 18) },
    { ts: ts(18) },
    { ts: ts(18, 12) },
    { ts: ts(18, 20) },
    { ts: ts(18, 21) },
    { ts: ts(19), streak: false },
    { ts: ts(20), streak: false },
    { ts: ts(20, 18) },
  ]);
  it('shades a day by how many workouts it had', () => {
    expect(lv('2026-11-15')).toBe('');
    expect(lv('2026-11-16')).toBe('l1');
    expect(lv('2026-11-17')).toBe('l2');
    expect(lv('2026-11-18')).toBe('l3');
  });
  it('marks a day with only Log only workouts apart, and counts it when one counted for the streak', () => {
    expect(lv('2026-11-19')).toBe('lo');
    expect(lv('2026-11-20')).toBe('l2');
  });
});
