/* Light and dark mode. The app follows the phone (System, the default) or is set to one mode in Settings (S.mode, a
   device setting: each device can differ, like the volume). tokens.css holds both sets of colours; this only marks
   <html> with data-mode when the app is set to one, and points the browser's bar colour (the theme-color meta tags,
   one per phone mode) at that mode's background, since a meta tag can't read a CSS variable. */
import { S } from './storage.js';

const MODES = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];
const modeOf = () => (S.mode === 'light' || S.mode === 'dark' ? S.mode : 'system');

function applyMode() {
  const m = modeOf(),
    root = document.documentElement;
  if (m === 'system') delete root.dataset.mode;
  else root.dataset.mode = m;
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((el) => {
    if (!el.dataset.own) el.dataset.own = el.content; // what index.html says for that phone mode
    el.content = m === 'system' ? el.dataset.own : bg;
  });
}

export { MODES, modeOf, applyMode };
