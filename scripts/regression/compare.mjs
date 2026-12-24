/**
 * Regression check: runs an older version of the backend and your current files side by side
 * on identical temporary data, and reports every API answer that differs.
 *
 *   npm run regression                        compare current files with origin/dev
 *   npm run regression -- --base=<git ref>    compare with another branch or commit
 *   npm run regression -- --all              list every difference, not just the first 40
 *   npm run regression -- --head-env=KEY=VAL  extra env for the current version (repeatable)
 *
 * Needs Docker. Both versions run from temporary copies with made-up settings: .env, your
 * databases, uploads/ and mail are never used. Exit code 0 = same behaviour.
 */
import { spawn, execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { createRequire } from 'node:module';
import { USERS, PASSWORD, STEPS, EXTRA_GETS, params, seedSql } from './scenario.mjs';

const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { io } = require('socket.io-client');
const run = promisify(execFile);

const REPO = path.resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const opt = (name) => args.filter((a) => a.startsWith(`--${name}=`)).map((a) => a.slice(name.length + 3));
const BASE = opt('base')[0] ?? 'origin/dev';
const HEAD_ENV = Object.fromEntries(opt('head-env').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]));

const LIMIT = args.includes('--all') ? Infinity : 40;

const TAG = `hr-regression-${process.pid}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-regression-'));
const children = [];
const containers = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cleanup() {
  for (const c of children) c.kill('SIGKILL');
  if (containers.length) try { execFileSync('docker', ['rm', '-f', '-v', ...containers], { stdio: 'ignore' }); } catch { /* already gone */ }
  fs.rmSync(TMP, { recursive: true, force: true });
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { cleanup(); process.exit(130); });

async function until(what, fn, ms = 60_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { return await fn(); } catch (e) { last = e; await sleep(400); }
  }
  throw new Error(`${what} did not become ready: ${last?.message}`);
}

const freePort = () => new Promise((res) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
});

async function container(name, image, port, env = [], cmd = []) {
  const id = `${TAG}-${name}`;
  containers.push(id);
  const host = await freePort();
  await run('docker', ['run', '-d', '--rm', '--name', id, '-p', `127.0.0.1:${host}:${port}`, ...env.flatMap((e) => ['-e', e]), image, ...cmd]);
  return host;
}

/* ── the two versions ─────────────────────────────────────── */

function copySource(side) {
  const dir = path.join(TMP, side);
  fs.mkdirSync(dir);
  if (side === 'base') {
    execFileSync('sh', ['-c', 'git -C "$1" archive "$2" | tar -x -C "$3"', 'sh', REPO, BASE, dir]);
  } else {
    const files = execFileSync('git', ['-C', REPO, 'ls-files', '-co', '--exclude-standard', '-z'], { maxBuffer: 1e8 }).toString().split('\0');
    for (const f of files) {
      if (!f || f === 'node_modules' || !fs.existsSync(path.join(REPO, f))) continue;
      fs.cpSync(path.join(REPO, f), path.join(dir, f));
    }
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'));
  return dir;
}

function start(cwd, env, script) {
  const log = [];
  const p = spawn(process.execPath, ['--import', 'tsx', script], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', (d) => log.push(String(d)));
  p.stderr.on('data', (d) => log.push(String(d)));
  children.push(p);
  return { p, log, exit: new Promise((r) => p.on('exit', r)) };
}

/* ── normalising: hide only what legitimately differs between two runs ── */

const SECRET_KEYS = /^(token|temptoken|secret|otpauth|qr|backup_?codes)/i;
function clean(x, key = '') {
  if (Array.isArray(x)) return x.map((i) => clean(i, key));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clean(v, k)]));
  if (typeof x !== 'string') return x;
  if (SECRET_KEYS.test(key)) return '<secret>';
  return x
    // Only timestamps close to now are hidden, so a timezone shift still shows up.
    .replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)?/g, (s, _ms, zone) => {
      const t = Date.parse(s.replace(' ', 'T') + (zone ? '' : 'Z'));
      return Math.abs(t - Date.now()) < 10 * 60_000 ? '<now>' : s;
    })
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<jwt>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/\b[0-9a-f]{24}\b/g, '<mongo-id>')
    .replace(/\d{13}(-\d+)?/g, '<stamp>');
}

const ELAPSED = /second|duration|elapsed|minutes|hours/i;
function diff(a, b, at = '', key = '') {
  if (typeof a === 'number' && typeof b === 'number' && ELAPSED.test(key) && Math.abs(a - b) <= 5) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = diff(a[k], b[k], `${at}.${k}`, k);
      if (d) return d;
    }
    return null;
  }
  return Object.is(a, b) ? null : `${at || 'answer'}: ${short(a)} → ${short(b)}`;
}
const short = (x) => (x === undefined ? '(missing)' : JSON.stringify(x).slice(0, 120));

/* ── driving one version ──────────────────────────────────── */

function client(port) {
  const tokens = {};
  let ip = 0;
  async function call(role, method, url, body) {
    // The login limiter counts per IP, so every call gets its own.
    ip += 1;
    const headers = { 'x-forwarded-for': `10.9.${ip >> 8}.${ip & 255}`, 'user-agent': 'regression' };
    if (tokens[role]) headers.authorization = `Bearer ${tokens[role]}`;
    let payload;
    if (body?.__file) {
      const { __file: f, ...fields } = body;
      payload = new FormData();
      for (const [k, v] of Object.entries(fields)) payload.append(k, String(v));
      payload.append(f.field, new Blob([f.text], { type: f.type }), f.name);
    } else if (body !== undefined) {
      headers['content-type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`http://127.0.0.1:${port}/api${url}`, { method, headers, body: payload, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: data };
  }
  return { call, tokens };
}

/** Real-time inbox: who receives what, and that bad tokens are refused. */
async function sockets(port, tokens, call) {
  const seen = {};
  const connect = (name, token) => new Promise((resolve) => {
    const s = io(`http://127.0.0.1:${port}`, { path: '/ws/inbox', transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
    seen[name] = [];
    s.onAny((event, data) => { if (event.startsWith('dm:')) seen[name].push([event, clean(data)]); });
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => { seen[name].push(['refused', e.message]); resolve(s); });
  });
  const open = await Promise.all([connect('lead', tokens.lead), connect('other', tokens.other), connect('bad token', 'nope')]);
  await sleep(300);
  await call('employee', 'POST', '/inbox/dms/2/messages', { content: 'live hello' });
  await sleep(700);
  open.forEach((s) => s.close());
  return seen;
}

async function drive(port, routes) {
  const { call, tokens } = client(port);
  const out = [];
  const record = (name, r, expect) => out.push({ name: clean(name), status: r.status, body: clean(r.body), expect });

  for (const [role, email] of Object.entries(USERS)) {
    const r = await call('nobody', 'POST', '/auth/login', { email, password: PASSWORD });
    tokens[role] = r.body.token;
    record(`login as ${role}`, r, 200);
  }
  const v = {};
  v.prefs = [];
  const prefs = await call('employee', 'GET', '/notifications/preferences');
  const list = Array.isArray(prefs.body) ? prefs.body : prefs.body?.preferences ?? prefs.body?.data ?? [];
  if (list[0]) v.prefs = [{ type: list[0].type ?? list[0].key, enabled: false }];

  for (const [role, method, url, body, o = {}] of STEPS) {
    const u = typeof url === 'function' ? url(v) : url;
    const r = await call(role, method, u, typeof body === 'function' ? body(v) : body);
    for (const [k, get] of Object.entries(o.save ?? {})) v[k] = get(r.body ?? {});
    record(`${role} ${method} ${u}`, r, o.expect ?? '2xx');
  }

  const live = await sockets(port, tokens, call);
  out.push({ name: 'live messages', status: 200, body: live, expect: 200, live });

  const map = params(v);
  const urls = routes.map(({ prefix, route }) =>
    (prefix + route).replace(/:(\w+)/g, (_, p) => map[`${prefix} ${p}`] ?? map[p] ?? `missing-${p}`).replace(/(.)\/$/, '$1'));
  const gets = [...urls, ...EXTRA_GETS];
  for (const role of ['admin', 'lead', 'employee', 'nobody']) {
    for (let i = 0; i < gets.length; i += 6) {
      const batch = gets.slice(i, i + 6);
      const rs = await Promise.all(batch.map((u) => call(role, 'GET', u)));
      rs.forEach((r, j) => record(`${role} GET ${batch[j]}`, r));
    }
  }
  return out;
}

/** Every GET route in src/routes, so new endpoints are covered without editing this script. */
function findGetRoutes(dir) {
  const mods = path.join(dir, 'src/routes/modules');
  const index = fs.readFileSync(path.join(mods, 'index.ts'), 'utf8');
  const files = Object.fromEntries([...index.matchAll(/import (\w+) from '\.\/([\w.]+)'/g)].map((m) => [m[1], m[2]]));
  const routes = [];
  for (const [, prefix, name] of index.matchAll(/path: '([^']+)',\s*router: (\w+)/g)) {
    const src = fs.readFileSync(path.join(mods, `${files[name]}.ts`), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [, route] of src.matchAll(/router\.get\(\s*["'`]([^"'`]+)["'`]/g)) {
      // Talks to Google; everything else is local.
      if (prefix === '/google' && /auth-url|callback/.test(route)) continue;
      routes.push({ prefix, route });
    }
  }
  return routes;
}

/* ── main ─────────────────────────────────────────────────── */

async function main() {
  const t0 = Date.now();
  const say = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s] ${m}`);
  const sha = execFileSync('git', ['-C', REPO, 'rev-parse', '--short', BASE]).toString().trim();
  say(`Comparing current files with ${BASE} (${sha})`);

  const dirs = { base: copySource('base'), head: copySource('head') };
  const [sqlPort, mongoPort, minioPort] = await Promise.all([
    container('mysql', 'mysql:8', 3306, ['MYSQL_ROOT_PASSWORD=test'], ['--innodb-buffer-pool-size=64M', '--performance-schema=OFF', '--skip-log-bin']),
    container('mongo', 'mongo:7', 27017, [], ['--wiredTigerCacheSizeGB', '0.25']),
    container('minio', 'minio/minio:latest', 9000, ['MINIO_ROOT_USER=regression', 'MINIO_ROOT_PASSWORD=regression'], ['server', '/data']),
  ]);
  const connect = (database) => mysql.createConnection({ host: '127.0.0.1', port: sqlPort, user: 'root', password: 'test', database });
  // The first login goes through the container's own client (TLS); MySQL then accepts plain ones.
  await until('MySQL', () => run('docker', ['exec', `${TAG}-mysql`, 'mysql', '-h127.0.0.1', '-uroot', '-ptest', '-e', 'SELECT 1']), 45_000);
  await until('MinIO', async () => { if (!(await fetch(`http://127.0.0.1:${minioPort}/minio/health/live`)).ok) throw new Error('starting'); });
  say('Temporary databases ready');

  const env = (side, port) => ({
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'development',
    // Not UTC on purpose, so code that relies on the server's own timezone stands out.
    TZ: 'Asia/Kathmandu', PORT: String(port),
    DB_HOST: '127.0.0.1', DB_PORT: String(sqlPort), DB_USER: 'root', DB_PASSWORD: 'test', DB_NAME: `hr_${side}`,
    JWT_SECRET: 'regression', TWO_FACTOR_ENCRYPTION_KEY: 'ab'.repeat(32),
    FRONTEND_URL: 'http://app.test', API_BASE_URL: 'http://api.test/api',
    MONGODB_URI: `mongodb://127.0.0.1:${mongoPort}/hr_${side}`,
    MINIO_ENDPOINT: '127.0.0.1', MINIO_PORT: String(minioPort), MINIO_ACCESS_KEY: 'regression', MINIO_SECRET_KEY: 'regression',
    MINIO_AUDIO_BUCKET: `${side}-audio`, MINIO_TRACKER_BUCKET: `${side}-tracker`, MINIO_ISSUE_ATTACHMENTS_BUCKET: `${side}-issues`,
    ...(side === 'head' ? HEAD_ENV : {}),
  });

  const hash = bcrypt.hashSync(PASSWORD, 4);
  const sides = await Promise.all(['base', 'head'].map(async (side) => {
    const port = await freePort();
    // Both databases use the current migrations: older ones cannot build an empty database.
    const mig = start(dirs.head, env(side, port), 'src/db/migrate.ts');
    if (await mig.exit) throw new Error(`Migrating the ${side} database failed:\n${mig.log.join('')}`);
    const c = await connect(`hr_${side}`);
    for (const q of seedSql(hash)) await c.query(q);
    await c.end();
    const app = start(dirs[side], env(side, port), 'index.ts');
    await until(`The ${side} app`, async () => {
      if (app.p.exitCode !== null) throw new Error(app.log.join('').slice(-1500));
      if (!(await fetch(`http://127.0.0.1:${port}/api/health`)).ok) throw new Error('not healthy');
    }, 40_000);
    return { port, app };
  }));
  say('Both versions running');

  const routes = findGetRoutes(dirs.base);
  const [base, head] = await Promise.all(sides.map((s) => drive(s.port, routes)));
  say(`Compared ${base.length} answers (${routes.length} read routes × 4 users, ${STEPS.length} write actions, live chat)`);

  const ok = (r) => (r.expect === '2xx' ? r.status >= 200 && r.status < 300 : r.expect === undefined || r.status === r.expect);
  const broken = base.filter((r) => !ok(r));
  const live = base.find((r) => r.live).live;
  if (!live.lead.length || live.other.length || live['bad token'][0]?.[0] !== 'refused') broken.push({ name: 'live messages', status: JSON.stringify(live), expect: 'only the lead gets the DM' });
  const changed = base.flatMap((b, i) => {
    const h = head[i];
    const d = b.status !== h.status ? `status ${b.status} → ${h.status} ${Array.isArray(h.body) ? `(${h.body.length} items) ` : ''}${short(h.body)}` : diff(b.body, h.body);
    return d ? [`${b.name}\n      ${d}`] : [];
  });
  const errors = [...new Set(base.filter((r) => r.status >= 500).map((r) => `${r.status} ${r.name.replace(/^\w+ /, '')}`))];

  if (errors.length) console.log(`\nAlready failing in ${BASE} (not caused by your changes):\n  ${errors.join('\n  ')}`);
  if (broken.length) console.log(`\n⚠ These actions did not work even in ${BASE}, so they test nothing — fix scripts/regression/scenario.mjs:\n  ${broken.map((r) => `${r.name}: got ${r.status}, expected ${r.expect} ${short(r.body)}`).join('\n  ')}`);
  if (changed.length) {
    console.log(`\n✘ ${changed.length} answers changed:\n  ${changed.slice(0, LIMIT).join('\n  ')}${changed.length > LIMIT ? `\n  … and ${changed.length - LIMIT} more (--all shows every one)` : ''}`);
    const log = sides[1].app.log.join('').split('\n').filter((l) => /error/i.test(l)).slice(0, 10);
    if (log.length) console.log(`\nErrors logged by the current version:\n  ${log.join('\n  ')}`);
  } else console.log('\n✔ No answers changed.');
  say('Done');
  return changed.length ? 1 : broken.length ? 2 : 0;
}

let code = 3;
try { code = await main(); } catch (e) { console.error(`\n✘ The check itself failed: ${e.message}`); } finally { cleanup(); }
process.exit(code);
