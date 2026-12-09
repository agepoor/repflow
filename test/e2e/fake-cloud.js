/* Stand-in for cloud.js in the browser tests, so they can sync without Firebase: signed in to a test account that
   stores nothing, with the running workout (users/<uid>/run) kept by the test and shared by every browser context, each
   one a device (test/e2e/devices.test.js). The test serves this file in place of cloud.js and adds ppGetRun, ppSetRun and ppPut. */
import { runWins } from './core/merge.js'; // served as /cloud.js, so the same path as cloud.js's

let hooks = null;
export const now = () => Date.now();
export async function start(h) {
  hooks = h;
  window.ppRun = (v) => hooks.run(v); // the shared run changed (on this or another device)
  setTimeout(async () => {
    const email = 'test@example.com';
    h.user({ uid: 'test', email, name: '', providers: ['google.com'], methods: [{ id: 'google.com', label: email }] });
    h.conn(true);
    h.items({}, true);
    h.run(await window.ppGetRun());
  });
  return true;
}
// the account takes every item as sent; the test sees what it receives and can hold the answer (ppPut)
export const put = async (list) => {
  if (window.ppPut) await window.ppPut(list);
  return list;
};
// like cloud.js: a write only replaces a version this device knew about (#119)
export const setRun = async (v, seen) => {
  if (runWins(await window.ppGetRun(), v, seen)) await window.ppSetRun(v);
};
export const signOut = async () => hooks.user(null);
