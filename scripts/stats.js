// `npm run stats [days]`: the usage counts (core/stats.js, issue 129) per day, for the last 30 days or the days given.
// Reads stats/ from the live database with the Firebase CLI, so it needs `npx firebase-tools login` once, as an
// account with access to the Firebase project; nobody else can read the counts (database.rules.json).
import { execFileSync } from 'node:child_process';
import { statsTable } from '../core/stats.js';
import { dk } from '../core/time.js';

const days = Number(process.argv[2]) || 30;
const out = execFileSync(
  'npx',
  ['--yes', 'firebase-tools@15.37.0', 'database:get', '/stats', '--project', 'workout-pacer'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' },
);
console.log(statsTable(JSON.parse(out || 'null'), dk(Date.now()), days));
