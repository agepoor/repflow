/* What a routine's settings say, in the three lines of the editor's settings-and-notes card: when it's planned, how it
   runs (get ready, sound, logging), and its notes. */
import { logMode } from './routine.js';
import { WHEN, daysTxt, partOf } from './schedule.js';
import { mmss } from './time.js';

/** @typedef {import('./routine.js').Routine} Routine */

// in plain words (issue 151 review, point 10)
const LOG = { streak: 'logged, counts for streaks', log: 'logged, not for streaks', off: 'not logged' };

/**
 * The card's lines. `when`: part of day (only while parts of the day are on) and days; `more`: get ready, sound and
 * logging; `notes`: the notes in quotes, or '' without any.
 * @param {Routine} r
 * @param {{ parts: boolean }} o parts: whether parts of the day are on (Settings)
 * @returns {{ when: string, more: string, notes: string }}
 */
function aboutRoutine(r, o) {
  const part = o.parts ? partOf(r) : '';
  const when = [part && WHEN[part], daysTxt(r) || 'Any day'].filter(Boolean).join(' · ');
  const more = [
    r.prep > 0 ? `Get ready ${mmss(r.prep)}` : 'No get ready',
    r.snd ? 'own sound' : 'sound from Settings',
    LOG[logMode(r)],
  ].join(' · ');
  const n = (r.notes || '').trim();
  return { when, more, notes: n ? `“${n}”` : '' };
}

export { aboutRoutine };
