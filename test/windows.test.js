import { describe, expect, it } from 'vitest';
import { WIPE_KEY, appKeys, isCopy, latest, playsHere, restoreAs, runWhere, storageChange } from '../core/windows.js';

describe('storageChange: what another window changed', () => {
  it('a wipe, or all storage cleared, means start over', () => {
    expect(storageChange(WIPE_KEY)).toBe('wipe');
    expect(storageChange(null)).toBe('wipe');
  });
  it.each(['rf2_routines', 'rf2_set', 'rf2_meta', 'rf2_hist', 'rf2_hdel'])('%s is data to read again', (k) =>
    expect(storageChange(k)).toBe('data'),
  );
  it.each(['rf2_sync', 'rf2_synced'])('%s is sync state to read again', (k) => expect(storageChange(k)).toBe('sync'));
  it.each(['rf2_run', 'rf2_dev', 'rf2_uid', 'rf2_acct', 'rf2_wkm', 'rf2_vfit', 'rf_routines', 'other'])(
    '%s is nothing this window keeps',
    (k) => expect(storageChange(k)).toBeNull(),
  );
});

describe('appKeys: what Reset all removes', () => {
  it('keeps the rf2_ and old rf_ keys, nothing else', () =>
    expect(
      appKeys([
        'rf2_routines',
        'rf2_vfit',
        'rf2_uid',
        'rf_routines',
        'rf_gist',
        'rf',
        'rf2',
        'other',
        'firebase:x',
        'RF2_set',
      ]),
    ).toEqual(['rf2_routines', 'rf2_vfit', 'rf2_uid', 'rf_routines', 'rf_gist']));
  it('skips missing keys', () => expect(appKeys([null, undefined, 'rf2_set'])).toEqual(['rf2_set']));
});

describe('playsHere: only one window of a device plays a workout (#79)', () => {
  const v = { sid: 's', by: 'dev', w: 'win1' };
  it('the window the device saved as the one that plays', () => expect(playsHere(v, 'dev', 'win1')).toBe(true));
  it('not another window of the same device', () => expect(playsHere(v, 'dev', 'win2')).toBe(false));
  it('not a window of another device, even with the same window code', () =>
    expect(playsHere(v, 'other', 'win1')).toBe(false));
  it('not when no window is known to play it (closed, or known only from the account)', () => {
    expect(playsHere({ sid: 's', by: 'dev', w: null }, 'dev', 'win1')).toBe(false);
    expect(playsHere({ sid: 's', by: 'dev' }, 'dev', 'win1')).toBe(false);
  });
  it('not without a workout', () => expect(playsHere(null, 'dev', 'win1')).toBe(false));
});

describe('restoreAs: a saved workout when a window opens or reloads (#79)', () => {
  const now = 1e12;
  const d = { sid: 's', by: 'dev', w: 'win1', u: now - 1000, end: null };
  it('plays it when this window saved it and reloaded, and no other window plays it', () =>
    expect(restoreAs(d, 'dev', 'win1', true, null, now)).toBe('play'));
  it('plays one saved before windows had codes', () =>
    expect(restoreAs({ ...d, w: undefined }, 'dev', 'win2', false, null, now)).toBe('play'));
  it('follows, without sound, one another window saved and that window didn’t answer: closed, or in the background', () =>
    expect(restoreAs(d, 'dev', 'win2', true, null, now)).toBe('follow'));
  it('follows one with its own code when it didn’t reload: a duplicated tab, whose original may answer late', () =>
    expect(restoreAs(d, 'dev', 'win1', false, null, now)).toBe('follow'));
  it('keeps it for another open window that plays it, also when this window saved it last', () => {
    const live = { sid: 's', by: 'dev', w: 'win2' };
    expect(restoreAs(d, 'dev', 'win1', true, live, now)).toBe('keep');
    expect(restoreAs(d, 'dev', 'win3', false, live, now)).toBe('keep');
  });
  it('drops one that ended, is from another device, is over 12 hours old, or is broken', () => {
    expect(restoreAs({ ...d, end: 'stop' }, 'dev', 'win1', true, null, now)).toBe('drop');
    expect(restoreAs({ ...d, by: 'other' }, 'dev', 'win1', true, null, now)).toBe('drop');
    expect(restoreAs({ ...d, u: now - 13 * 3600e3 }, 'dev', 'win1', true, null, now)).toBe('drop');
    expect(restoreAs({ ...d, sid: '' }, 'dev', 'win1', true, null, now)).toBe('drop');
    expect(restoreAs(null, 'dev', 'win1', true, null, now)).toBe('drop');
  });
});

describe('isCopy: a duplicated tab has the same window code; the younger page is the copy (#79)', () => {
  const me = { win: 'w1', i: 'pageB', b: 2000 };
  it('the sender has my code and opened earlier: I am the copy', () =>
    expect(isCopy(me, { s: 'w1', i: 'pageA', b: 1000 })).toBe(true));
  it('the sender has my code and opened later: it is the copy, not me', () =>
    expect(isCopy(me, { s: 'w1', i: 'pageC', b: 3000 })).toBe(false));
  it('opened at the same moment: the page ids decide, the same way on both sides', () => {
    expect(isCopy(me, { s: 'w1', i: 'pageA', b: 2000 })).toBe(true);
    expect(isCopy({ win: 'w1', i: 'pageA', b: 2000 }, { s: 'w1', i: 'pageB', b: 2000 })).toBe(false);
  });
  it('another code, my own message, or a message without the page fields: no copy', () => {
    expect(isCopy(me, { s: 'w2', i: 'pageA', b: 1000 })).toBe(false);
    expect(isCopy(me, { s: 'w1', i: 'pageB', b: 1000 })).toBe(false);
    expect(isCopy(me, { s: 'w1' })).toBe(false);
    expect(isCopy(me, null)).toBe(false);
  });
});

describe('latest: which workout running elsewhere to show', () => {
  const win = { sid: 'a', u: 5, w: 'win2' };
  it('the latest change', () => {
    expect(latest([win, { sid: 'b', u: 9 }])).toEqual({ sid: 'b', u: 9 });
    expect(
      latest([
        { sid: 'a', u: 9, w: 'win2' },
        { sid: 'a', u: 5 },
      ]),
    ).toEqual({ sid: 'a', u: 9, w: 'win2' });
  });
  it('on a tie the first: another window, which knows which window plays it', () =>
    expect(latest([win, { sid: 'a', u: 5 }])).toBe(win));
  it('skips what is missing', () => {
    expect(latest([null, win])).toBe(win);
    expect(latest([null, null])).toBeNull();
  });
});

describe('runWhere: where a workout plays, as the user reads it (#79)', () => {
  const me = { id: 'dev', name: 'Windows PC', win: 'win1' };
  it('in another window of this device', () =>
    expect(runWhere({ by: 'dev', dn: 'Windows PC', w: 'win2' }, me)).toBe('in another window'));
  it('on this device: in this window, or no window plays it', () => {
    expect(runWhere({ by: 'dev', w: 'win1' }, me)).toBe('on this device');
    expect(runWhere({ by: 'dev', w: null }, me)).toBe('on this device');
    expect(runWhere({ by: 'dev' }, me)).toBe('on this device');
  });
  it('on another device, by its name', () => {
    expect(runWhere({ by: 'other', dn: 'Android phone', w: 'win1' }, me)).toBe('on Android phone');
    expect(runWhere({ by: 'other', dn: 'Windows PC' }, me)).toBe('on Windows PC (another browser or app)');
  });
});
