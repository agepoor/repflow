/* The editor's preview (issue 151): the routine played without a sound on a clock of its own, showing what the run screen
   would at the playhead: what kind of step, its name, the time left in it and what it says right then. Play runs it at
   its real pace; a tap on the timeline or opening a step moves the playhead there. It never makes a sound, and stops
   when the editor closes. What it shows comes from core/preview.js. */
import { clockAt, partAt, showAt, spans } from '../core/preview.js';
import { mmss } from '../core/time.js';
import { svgi } from './html.js';

let RT = null; // the routine
let P = []; // its timeline's parts (core/timeline.js)
let SP = []; // where each sits on the drawing
let ALL = 0; // the drawing's length (s)
let TOTAL = 0; // the routine's fixed time (s)
let T = 0; // the playhead, s of the drawing
let RAF = 0,
  LAST = 0;
let MOVED = null; // the timeline's playhead and scroll follow (ui/outline.js)

const COL = { Work: 'var(--rc)', Rest: 'var(--step-rest)', 'Get ready': 'var(--step-prep)', Tap: 'var(--text-muted)' };

/* the routine changed: the same moment again, as far as it still exists */
function pvSet(r, parts, total, moved) {
  RT = r;
  P = parts;
  ({ spans: SP, all: ALL } = spans(parts));
  TOTAL = total;
  MOVED = moved;
  T = Math.min(T, ALL);
  draw();
}
const playing = () => !!RAF;
// the playhead as a share of the drawing, for the timeline
const pvShare = () => (ALL ? T / ALL : 0);
const drawing = () => ({ spans: SP, all: ALL });

/* to a moment of the drawing (s) */
function pvSeek(t) {
  T = Math.max(0, Math.min(ALL, t));
  draw();
}
/* to the start of a part */
function pvSeekPart(i) {
  if (SP[i]) pvSeek(SP[i].at);
}
function pvToggle() {
  if (RAF) return pvStop();
  if (!ALL) return;
  if (T >= ALL) T = 0; // at the end: from the start again
  LAST = performance.now();
  RAF = requestAnimationFrame(tick);
  draw();
}
function pvStop() {
  if (RAF) cancelAnimationFrame(RAF);
  RAF = 0;
  draw();
}
/* back to the start, stopped: a routine just opened */
function pvReset() {
  pvStop();
  T = 0;
}
function tick(now) {
  // the editor closed, or the page was hidden for a while: stop rather than jump ahead
  if (!document.getElementById('edit').classList.contains('on')) return pvStop();
  T += Math.max(0, Math.min(0.25, (now - LAST) / 1000)); // a frame can be stamped before Play was pressed
  LAST = now;
  if (T >= ALL) {
    T = ALL;
    RAF = 0;
  } else RAF = requestAnimationFrame(tick);
  draw();
}

// what the number says: seconds under a minute, as on the run screen; a part without a fixed length waits for a tap
const big = (s) => (s == null ? 'Tap' : s >= 60 ? mmss(s) : String(s));
// "Step 3 · Right knee": a step by its number among the steps (rests aren't numbered), anything else by its name
function where(p) {
  if (!p) return '';
  if (p.kind !== 'work') return p.label;
  const n = RT.blocks.filter((b) => b.type !== 'rest').findIndex((b) => b.id === p.bid) + 1;
  return `Step ${n} · ${p.label}`;
}

function draw() {
  if (!RT) return;
  const { i, off } = partAt(SP, T),
    p = P[i];
  const s = p ? showAt(RT, P, i, off) : { kind: '', name: 'No steps yet', line: 'Add one below', left: null };
  pvKind.textContent = s.kind;
  pvKind.style.setProperty('--pc', COL[s.kind] || 'var(--text-muted)');
  pvName.textContent = s.name;
  pvBig.textContent = p ? big(s.left) : '';
  pvLine.textContent = s.line;
  // the clock: whole seconds, as the run screen counts
  pvAt.textContent = mmss(Math.floor(p ? clockAt(p, off) : 0));
  pvAll.textContent = mmss(TOTAL);
  pvWhere.textContent = where(p);
  const on = !!RAF;
  // the button only when it changes, not every frame
  if (pvPlay.dataset.playing !== String(on) || !pvPlay.firstChild) {
    pvPlay.dataset.playing = String(on);
    pvPlay.innerHTML = svgi(on ? 'pause' : 'play', 18);
    pvPlay.setAttribute('aria-label', on ? 'Pause preview' : 'Play preview');
  }
  pvPlay.disabled = !ALL;
  if (MOVED) MOVED(pvShare(), on, pvAt.textContent);
}

export { pvSet, pvSeek, pvSeekPart, pvToggle, pvStop, pvReset, pvShare, playing, drawing };
