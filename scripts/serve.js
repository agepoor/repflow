// Local server, two ways:
// - `npm run dev` (node scripts/serve.js): the app straight from the repo with live reload, so a change shows on save
//   without a build, a push or a preview deploy. The offline worker is replaced by one that clears its caches and
//   steps aside, so stale code never shows; offline is tested with the build.
// - `node scripts/serve.js --build`: runs build.sh into _site and serves that as built, offline worker included. The
//   browser tests use it. On Windows it finds Git's bash, which often isn't on the PATH.
// Both send the hosting headers from firebase.json, so a security-policy violation shows here before a deploy.
// --port <n> (or PORT) picks the port; 8000 by default.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const BUILT = args.includes('--build');
const PORT = Number(args[args.indexOf('--port') + 1] || process.env.PORT) || 8000;
const DIR = BUILT ? join(ROOT, '_site') : ROOT;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};
// Cache-Control is left out: here nothing is cached, so every reload gets the files as they are now
const HEADERS = Object.fromEntries(
  JSON.parse(readFileSync(join(ROOT, 'firebase.json'), 'utf8'))
    .hosting.headers.filter((h) => h.source === '**')
    .flatMap((h) => h.headers)
    .filter((h) => h.key !== 'Cache-Control')
    .map((h) => [h.key, h.value]),
);
const RELOAD = '<script type="module" src="/__dev/reload.js"></script>';
// A CSS change swaps the stylesheets in place, so an open sheet or a running workout stays put; anything else reloads
const RELOAD_JS = `const es = new EventSource('/__dev/events');
es.onmessage = (e) => {
  if (!e.data.endsWith('.css')) return location.reload();
  for (const l of document.querySelectorAll('link[rel=stylesheet]')) l.href = l.href.replace(/\\?.*$/, '') + '?' + Date.now();
};`;
// Takes over from an offline worker an earlier build left behind, empties its caches, then handles no requests
const DEV_SW = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).then(() => self.clients.claim())));`;

function bash() {
  const git = join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'bin', 'bash.exe');
  return process.platform === 'win32' && existsSync(git) ? git : 'bash';
}

if (BUILT) {
  const r = spawnSync(bash(), ['build.sh', '_site'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const clients = new Set();

function send(res, status, type, body) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...HEADERS });
  res.end(body);
}

// The icons and fonts are kept as base64 in the repo (build.sh decodes them): from the repo, decode on request
function encoded(name) {
  for (const dir of ['icons', 'fonts']) {
    const f = join(ROOT, dir, name + '.b64');
    if (existsSync(f)) return Buffer.from(readFileSync(f, 'utf8'), 'base64');
  }
  return null;
}

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!BUILT && path === '/__dev/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (!BUILT && path === '/__dev/reload.js') return send(res, 200, TYPES['.js'], RELOAD_JS);
  if (!BUILT && path === '/sw.js') return send(res, 200, TYPES['.js'], DEV_SW);

  const file = normalize(join(DIR, path.endsWith('/') ? path + 'index.html' : path));
  // Only the app's own files: not the dev tools, git or hidden files
  const parts = relative(DIR, file).split(sep);
  if (parts[0] === '..' || parts.some((p) => p === 'node_modules' || p.startsWith('.'))) {
    return send(res, 404, TYPES['.txt'], 'Not found');
  }
  const type = TYPES[extname(file)] || 'application/octet-stream';
  if (existsSync(file) && statSync(file).isFile()) {
    let body = readFileSync(file);
    if (!BUILT && extname(file) === '.html') body = body.toString('utf8').replace('</body>', `${RELOAD}</body>`);
    return send(res, 200, type, body);
  }
  const decoded = !BUILT && path.lastIndexOf('/') === 0 && encoded(path.slice(1));
  if (decoded) return send(res, 200, type, decoded);
  send(res, 404, TYPES['.txt'], 'Not found');
}).listen(PORT, '127.0.0.1', () =>
  console.log(`PunchPace ${BUILT ? 'build' : 'dev server, live reload'}: http://localhost:${PORT}/`),
);

// Tell open pages when a file they use changes; editors often write a file in several steps, so wait a moment
let timer;
if (!BUILT) {
  watch(ROOT, { recursive: true }, (_event, name) => {
    if (!name || /^(node_modules|_site|\.git|test-results|playwright-report|coverage)[\\/]/.test(name)) return;
    if (!/\.(html|css|js|json|svg|webmanifest)$/.test(name)) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const c of clients) c.write(`data: ${name.replaceAll('\\', '/')}\n\n`);
    }, 80);
  });
}
