/* The editor's timeline: a routine as the parts it runs, in order, each with its block, round, start and length. Built
   from the blocks rather than from build() (core/steps.js), because the editor needs to know which block each part
   belongs to, and a sequence is one part here, not one per line. Follows the same rules as build(), and the tests check
   that both add up to the same time. */
import { bDur, holdMode, inRound, seqSteps } from './routine.js';

/** @typedef {import('./routine.js').Routine} Routine */
/** @typedef {import('./routine.js').Block} Block */
/**
 * One part of the timeline. kind: prep (get ready), work (a step), rest (a Rest block, or a step's Rest after: then
 * after is that step's id), round (rest between rounds), wait (waits for a tap: Continue in the routine's settings).
 * dur: s, or null when it has no fixed length (a wait, reps counted by tapping). est: dur includes an estimate (a line
 * of a sequence that waits for a tap, issue 248).
 * @typedef {object} Part
 * @property {'prep' | 'work' | 'rest' | 'round' | 'wait'} kind
 * @property {number} round 1-based
 * @property {string} label
 * @property {string} [bid] the block it shows (work, and a Rest block)
 * @property {string} [after] a Rest after: the block it follows
 * @property {number} start s from the start, counting only parts with a fixed length
 * @property {number | null} dur
 * @property {boolean} [est]
 */

/**
 * @param {Routine} r
 * @returns {Part[]}
 */
function timeline(r) {
  /** @type {Part[]} */
  const out = [];
  let t = 0;
  const P = (/** @type {Omit<Part, 'start'>} */ p) => {
    out.push({ ...p, start: t });
    t += p.dur || 0;
  };
  const hm = holdMode(r),
    n = Math.max(1, r.rounds | 0);
  if (r.prep > 0) P({ kind: 'prep', round: 1, label: 'Get ready', dur: r.prep });
  let held = 0; // the round of the last work part, for Continue: every block
  for (let k = 1; k <= n; k++) {
    const last = k === n;
    const bl = r.blocks.filter((b) => inRound(b, k === 1, last));
    bl.forEach((b, bi) => {
      if (b.type === 'rest') P({ kind: 'rest', round: k, label: b.name || 'Rest', bid: b.id, dur: +b.work || 0 });
      else {
        const L = b.type === 'seq' ? seqSteps(b) : null;
        // Continue: every block waits for a tap before each work step but the first; a sequence that starts with its
        // own tap needs only that one (build() drops a wait that comes right before another).
        if (hm === 'blocks' && held && !startsWithTap(b))
          P({ kind: 'wait', round: k, label: k !== held ? 'Next round' : 'Next block', dur: null });
        held = k;
        const est = !!L && L.some((x) => x.tap);
        P({ kind: 'work', round: k, label: b.name, bid: b.id, dur: bDur(b, r), ...(est ? { est } : {}) });
      }
      if (b.restAfter > 0 && b.type !== 'rest' && !(last && bi === bl.length - 1))
        P({ kind: 'rest', round: k, label: 'Rest', after: b.id, dur: b.restAfter });
    });
    if (!last && r.rest > 0) P({ kind: 'round', round: k, label: 'Rest between rounds', dur: r.rest });
    if (!last && hm === 'rounds' && !startsWithTap(r.blocks.filter((b) => inRound(b, false, k + 1 === n))[0]))
      P({ kind: 'wait', round: k + 1, label: 'Next round', dur: null });
  }
  return out;
}

// A sequence whose first line waits for a tap: a Continue wait right before it would ask for two taps in a row
const startsWithTap = (/** @type {Block} */ b) => !!b && b.type === 'seq' && !!(seqSteps(b)[0] || {}).tap;

/**
 * The timeline's totals: the time with a fixed or estimated length (est: some of it estimated), and how many parts
 * wait for a tap or have no fixed length.
 * @param {Part[]} parts
 * @returns {{ time: number, est: boolean, taps: number, open: number }}
 */
function tlTotal(parts) {
  /** @type {{ time: number, est: boolean, taps: number, open: number }} */
  const zero = { time: 0, est: false, taps: 0, open: 0 };
  return parts.reduce(
    (a, p) => ({
      time: a.time + (p.dur || 0),
      est: a.est || !!p.est,
      taps: a.taps + (p.kind === 'wait' ? 1 : 0),
      open: a.open + (p.kind !== 'wait' && p.dur == null ? 1 : 0),
    }),
    zero,
  );
}

export { timeline, tlTotal };
