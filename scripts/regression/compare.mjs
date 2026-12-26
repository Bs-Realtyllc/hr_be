/**
 * Regression check: runs an older version of the backend and your current files side by side
 * on identical temporary data, and reports every API answer that differs.
 *
 *   npm run regression                        compare current files with origin/dev
 *   npm run regression -- --base=<git ref>    compare with another branch or commit
 *   npm run regression -- --all              list every difference, not just the first 40
 *   npm run regression -- --head-env=KEY=VAL  extra env for the current version (repeatable)
 *
 * The current files run twice: normally, and with MULTI_TENANT on. The second time there is also
 * a decoy company: the check fails if any data, chat or file of one company reaches the other.
 * Last, those companies are served from one shared address, where the login decides the company.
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
import http from 'node:http';
import { createRequire } from 'node:module';
import { USERS, PASSWORD, STEPS, EXTRA_GETS, params, seedSql, day, BOT_STANDUP, HIRED } from './scenario.mjs';

const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { authenticator } = require('otplib');
const { io } = require('socket.io-client');
const { mongo } = require('mongoose');
const { Client: Minio } = require('minio');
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

/** A mail server that delivers nothing and keeps every message, readable, in `inbox`. */
async function mailServer() {
  const inbox = [];
  const read = (raw, to) => {
    const split = raw.indexOf('\r\n\r\n');
    const head = raw.slice(0, split).replace(/\r\n[ \t]+/g, ' ');
    const body = raw.slice(split + 4);
    const header = (name) => head.match(new RegExp(`^${name}: (.*)$`, 'im'))?.[1].trim() ?? '';
    const encoding = header('Content-Transfer-Encoding').toLowerCase();
    const text = encoding === 'base64' ? Buffer.from(body, 'base64').toString()
      : encoding === 'quoted-printable' ? Buffer.from(body.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString()
      : body;
    return { to: to.sort().join(), from: header('From'), subject: header('Subject'), text: text.replace(/\s+/g, ' ').trim() };
  };
  const server = net.createServer((socket) => {
    let buffer = '';
    let data = false;
    let to = [];
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('latin1');
      for (;;) {
        const end = buffer.indexOf(data ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (data ? 5 : 2));
        if (data) { inbox.push(read(part.replace(/^\.\./gm, '.'), to)); data = false; to = []; socket.write('250 ok\r\n'); continue; }
        const command = part.slice(0, 4).toUpperCase();
        if (command === 'RCPT') to.push(part.match(/<(.*?)>/)[1]);
        if (command === 'DATA') data = true;
        socket.write({ EHLO: '250-test\r\n250 AUTH PLAIN\r\n', AUTH: '235 ok\r\n', DATA: '354 go\r\n', QUIT: '221 bye\r\n' }[command] ?? '250 ok\r\n');
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server.unref();
  return { inbox, port: server.address().port };
}

/** Stands in for the Discord bot and n8n, and keeps what it is sent. */
async function outsideServer() {
  const received = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; }).on('end', () => {
      received.push({ to: req.url, token: req.headers['x-internal-token'], body: JSON.parse(body) });
      res.setHeader('content-type', 'application/json').end('{}');
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server.unref();
  return { received, url: `http://127.0.0.1:${server.address().port}` };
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

function start(cwd, env, script, scriptArgs = []) {
  const log = [];
  const p = spawn(process.execPath, ['--import', 'tsx', script, ...scriptArgs], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', (d) => log.push(String(d)));
  p.stderr.on('data', (d) => log.push(String(d)));
  children.push(p);
  return { p, log, exit: new Promise((r) => p.on('exit', r)) };
}

/* ── normalising: hide only what legitimately differs between two runs ── */

const SECRET_KEYS = /^(token|temptoken|secret|otpauth|qr|backup_?codes)/i;
function clean(x, key = '') {
  if (Array.isArray(x)) return settle(x.map((i) => clean(i, key)));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clean(v, k)]));
  if (typeof x !== 'string') return x;
  if (SECRET_KEYS.test(key)) return '<secret>';
  return x
    .replace(/\/\S*hr-regression-\w+\/(base|head)\//g, '<app>/')
    // Only timestamps close to now are hidden, so a timezone shift still shows up.
    .replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)?/g, (s, _ms, zone) => {
      const t = Date.parse(s.replace(' ', 'T') + (zone ? '' : 'Z'));
      return Math.abs(t - Date.now()) < 10 * 60_000 ? '<now>' : s;
    })
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<jwt>')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>')
    .replace(/token=[0-9a-f]{64}/g, 'token=<secret>')
    .replace(/(Temporary password: <strong>)[^<]+/g, '$1<secret>')
    .replace(/\b[0-9a-f]{24}\b/g, '<mongo-id>')
    .replace(/\d{13}(-\d+|_[a-z0-9]+(?=\.))?/g, '<stamp>');
}

/** Rows created moments apart may share a created_at second, which leaves their order to chance. */
function settle(rows) {
  const isNew = (r) => r?.created_at === '<now>' && typeof r.id === 'number';
  const sorted = rows.filter(isNew).sort((a, b) => a.id - b.id);
  return rows.map((r) => (isNew(r) ? sorted.shift() : r));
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

function client(port, tenant = 'gitgi') {
  const tokens = {};
  let ip = 0;
  async function call(role, method, url, body, extraHeaders = {}) {
    // The login limiter counts per IP, so every call gets its own.
    ip += 1;
    const headers = { 'x-forwarded-for': `10.9.${ip >> 8}.${ip & 255}`, 'user-agent': 'regression', ...extraHeaders };
    if (tenant) headers['x-tenant-slug'] = tenant;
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
    const res = await fetch(`http://127.0.0.1:${port}${url.startsWith('/uploads/') ? '' : '/api'}${url}`, { method, headers, body: payload, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body: data, location: res.headers.get('location'), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }
  return { call, tokens };
}

/** Real-time inbox: who receives what, and that bad tokens are refused. */
async function sockets(port, tokens, call) {
  const seen = {};
  const connect = (name, token) => new Promise((resolve) => {
    const s = io(`http://127.0.0.1:${port}`, { path: '/ws/inbox', transports: ['websocket'], auth: { token }, extraHeaders: { 'x-tenant-slug': 'gitgi' }, reconnection: false, forceNew: true });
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

/** Turns 2FA on for one user, then logs in with it. Also follows a signed file link. */
async function tokenFlows(call, tokens, record) {
  const login = () => call('nobody', 'POST', '/auth/login', { email: USERS.other, password: PASSWORD });
  const setup = await call('other', 'POST', '/auth/2fa/setup', {});
  record('2FA setup', setup, 200);
  const code = () => authenticator.generate(setup.body.secret);
  tokens.twoFactorCode = code;
  record('2FA enable', await call('other', 'POST', '/auth/2fa/enable', { secret: setup.body.secret, code: code() }), 200);
  const { body: { tempToken } } = await login();
  record('2FA login with a wrong code', await call('nobody', 'POST', '/auth/2fa/verify', { tempToken, code: 'abcdef' }), 400);
  const done = await call('nobody', 'POST', '/auth/2fa/verify', { tempToken, code: code() });
  record('2FA login', done, 200);
  tokens.afterTwoFactor = done.body.token;
  record('profile after a 2FA login', await call('afterTwoFactor', 'GET', '/profile'), 200);

  const link = await call('admin', 'GET', '/inbox/audio/voice-1/refresh-url');
  const fileLink = new URL(link.body.url).pathname.replace(/^\/api/, '') + new URL(link.body.url).search;
  record('signed file link', await call('nobody', 'GET', fileLink));
  record('signed file link for another file', await call('nobody', 'GET', fileLink.replace('voice-1', 'voice-2')), 403);
  tokens.pendingTwoFactor = (await login()).body.tempToken;
  record('password-only login is not a login', await call('pendingTwoFactor', 'GET', '/leaves'), 401);

  const pathOf = (url) => { const u = new URL(url); return u.pathname.replace(/^\/api/, '') + u.search; };
  const audio = await call('employee', 'POST', '/inbox/dms/audio', { __file: { field: 'audio', name: 'a.webm', type: 'audio/webm', text: 'voice data' } });
  record('voice message upload', audio, 200);
  record('voice message playback', await call('nobody', 'GET', pathOf(audio.body.presignedUrl)), 200);
  const shot = await call('lead', 'POST', '/tracker/segments', {
    __file: { field: 'screenshot', name: 's.jpg', type: 'image/jpeg', text: 'screenshot data' },
    windowStart: new Date(Date.now() - 60_000).toISOString(), windowEnd: new Date().toISOString(), activeSeconds: 50, idleSeconds: 10,
  });
  record('tracker screenshot upload', shot, 201);
  record('tracker screenshot view', await call('nobody', 'GET', pathOf(shot.body.screenshotUrl)), 200);
  const forged = await call('employee', 'GET', `/inbox/audio/${encodeURIComponent('employee-doc:1')}/refresh-url`);
  record('voice message link used on a private document', await call('nobody', 'GET', `/profile/employee-docs/1/file${new URL(forged.body.url).search}`), 403);
  tokens.fileLink = fileLink;
}

/** With MULTI_TENANT on: the right company or none, and nothing written to anyone else. */
async function checkIsolation(port, connect, tokens, stores) {
  const problems = [];
  const login = { email: USERS.admin, password: PASSWORD };
  for (const [tenant, expected] of [['decoy', 401], ['unknown', 404], [null, 400]]) {
    const { status } = await client(port, tenant).call('nobody', 'POST', '/auth/login', login);
    if (status !== expected) problems.push(`login for company "${tenant}": got ${status}, expected ${expected}`);
  }
  // Everything issued by gitgi must be useless at the decoy company.
  const decoy = client(port, 'decoy');
  decoy.tokens.gitgi = tokens.admin;
  decoy.tokens.old = jwt.sign({ id: 1, role: 'admin' }, 'regression'); // from before MULTI_TENANT was on
  const refused = async (what, r) => { const { status } = await r; if (status !== 401) problems.push(`${what} at another company: got ${status}, expected 401`); };
  await refused('gitgi login', decoy.call('gitgi', 'GET', '/employees'));
  await refused('login without a company', decoy.call('old', 'GET', '/employees'));
  await refused('gitgi pending 2FA', decoy.call('nobody', 'POST', '/auth/2fa/verify', { tempToken: tokens.pendingTwoFactor, code: '000000' }));
  await refused('gitgi file link', decoy.call('nobody', 'GET', tokens.fileLink));
  const socket = await new Promise((resolve) => {
    const s = io(`http://127.0.0.1:${port}`, { path: '/ws/inbox', transports: ['websocket'], auth: { token: tokens.admin }, extraHeaders: { 'x-tenant-slug': 'decoy' }, reconnection: false, forceNew: true });
    s.on('connect', () => { s.close(); resolve('connected'); });
    s.on('connect_error', (e) => resolve(e.message));
  });
  if (socket !== 'Invalid token') problems.push(`gitgi login on the decoy company's live chat: ${socket}`);
  await sleep(1500); // request logs are written once a second
  const count = async (c, table) => (await c.query('SELECT COUNT(*) n FROM ??', [table]))[0][0].n;
  const [c, own] = await Promise.all([connect('hr_decoy'), connect('hr_on')]);
  const [tables] = await c.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'hr_decoy'");
  // Filled by the migrations themselves, or by the refused requests above.
  const expected = { __drizzle_migrations: null, company_settings: 1, leave_types: 6, sign_in_domains: 4, work_policy: 1, login_history: 1, access_log: null, operation_log: null };
  for (const { t } of tables) {
    const n = await count(c, t);
    if (expected[t] !== null && n !== (expected[t] ?? 0)) problems.push(`decoy company has ${n} rows in ${t}, expected ${expected[t] ?? 0}`);
  }
  if (!(await count(c, 'access_log'))) problems.push('the decoy company is missing its own request logs');
  if (tables.length < 60) problems.push('the decoy database was not migrated');
  if ((await count(own, 'access_log')) < 500) problems.push('request logs are missing from the real company');
  await Promise.all([c.end(), own.end()]);
  if (await stores.chatCount('hr_decoy')) problems.push('chat or tracker data was written to the decoy company');
  if (!(await stores.chatCount('hr_on'))) problems.push('chat data is missing from the real company');
  if ((await stores.objects()).some((o) => o.startsWith('decoy/'))) problems.push('files were stored in the decoy company folder');
  if (fs.existsSync(stores.decoyUploads)) problems.push('uploads were written to the decoy company folder');
  return problems;
}

/**
 * Two companies with the same employee ids, channel ids and emails, both in use. Whatever one
 * does live must reach its own people and nobody at the other, and files must not open there.
 */
async function checkNeighbours(port, connect, stores, hash) {
  const problems = [];
  const must = (ok, what) => { if (!ok) problems.push(what); };
  const c = await connect('hr_decoy');
  for (const q of seedSql(hash)) await c.query(q);
  await c.end();

  const company = async (slug) => {
    const { call, tokens } = client(port, slug);
    for (const role of ['admin', 'lead', 'employee']) tokens[role] = (await call('nobody', 'POST', '/auth/login', { email: USERS[role], password: PASSWORD })).body.token;
    const seen = [];
    const join = (role) => new Promise((resolve, reject) => {
      const s = io(`http://127.0.0.1:${port}`, { path: '/ws/inbox', transports: ['websocket'], auth: { token: tokens[role] }, extraHeaders: { 'x-tenant-slug': slug }, reconnection: false, forceNew: true });
      s.onAny((event, data) => { if (event !== 'presence:snapshot') seen.push([event, JSON.stringify(data) ?? '']); });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });
    return { slug, call, seen, join, secret: `only for ${slug}` };
  };
  const gitgi = await company('gitgi');
  const decoy = await company('decoy');
  // Created in the same order as in STEPS, so both companies have the same channel ids.
  const category_id = (await decoy.call('admin', 'POST', '/inbox/categories', { name: 'General', position: 1 })).body.id;
  const create = async (name, type) => (await decoy.call('admin', 'POST', '/inbox/channels', { name, type, category_id })).body.id;
  const channel = await create('town-hall', 'text');
  const voice = await create('Standup', 'voice');
  const own = JSON.stringify((await gitgi.call('admin', 'GET', '/inbox/channels')).body);
  for (const id of [channel, voice]) must(own.includes(`"id":${id},`), `both companies should have a channel ${id}`);

  for (const x of [gitgi, decoy]) {
    x.lead = await x.join('lead');
    x.employee = await x.join('employee');
    for (const s of [x.lead, x.employee]) s.emit('join-channel', String(channel));
  }
  await sleep(600);

  for (const [from, to] of [[decoy, gitgi], [gitgi, decoy]]) {
    from.seen.length = 0;
    to.seen.length = 0;
    from.employee.emit('typing:start', String(channel));
    from.employee.emit('message:send', { channelId: channel, content: from.secret });
    from.employee.emit('dm:send', { toUserId: 2, content: from.secret });
    from.employee.emit('presence:set', 'dnd');
    from.employee.emit('voice:join', voice);
    await from.call('employee', 'POST', `/inbox/channels/${channel}/messages`, { content: from.secret });
    await from.call('employee', 'POST', '/inbox/dms/2/messages', { content: from.secret });
    await from.call('employee', 'PUT', '/inbox/presence', { status: 'online' });
    await from.call('employee', 'POST', '/clock/in', { lat: 27.7172, lng: 85.324, latitude: 27.7172, longitude: 85.324 });
    await from.call('employee', 'POST', '/clock/pause', { reason: 'lunch' });
    await sleep(500);
    from.employee.close();
    await sleep(from === decoy ? 5200 : 1000); // once past the 5 s typing timer
    const got = new Set(from.seen.map(([event]) => event));
    for (const event of ['typing:update', 'message:new', 'dm:new', 'presence:update', `voice:presence:${voice}`, ...(from === decoy ? ['clock:sync'] : [])]) must(got.has(event), `${from.slug} did not receive its own live event ${event}`);
    must(from.seen.some(([e, d]) => e === 'presence:update' && d.includes('offline')), `${from.slug} was not told that its employee went offline`);
    must(!to.seen.length, `${to.slug} received live events from ${from.slug}: ${[...new Set(to.seen.map((e) => e.join(' ')))].join(', ')}`);
    from.employee = await from.join('employee');
    from.employee.emit('join-channel', String(channel));
    await sleep(1000); // its own "online" must arrive before the other direction starts
  }
  for (const x of [gitgi, decoy]) { x.lead.close(); x.employee.close(); }

  for (const [x, other] of [[gitgi, decoy], [decoy, gitgi]]) {
    for (const url of [`/inbox/channels/${channel}/messages`, '/inbox/dms/2/messages']) {
      const text = JSON.stringify((await x.call('employee', 'GET', url)).body);
      must(text.includes(x.secret), `${x.slug} ${url} is missing its own messages`);
      must(!text.includes(other.secret), `${x.slug} ${url} shows messages from ${other.slug}`);
    }
  }

  const up = (field, type, text, name, extra = {}) => ({ __file: { field, name, type, text }, ...extra });
  const linkPath = (url) => { const u = new URL(url); return u.pathname.replace(/^\/api/, '') + u.search; };
  for (const x of [gitgi, decoy]) {
    x.files = {
      photo: (await x.call('employee', 'POST', '/profile/photo', up('photo', 'image/png', x.secret, 'p.png'))).body.filename,
      pan: (await x.call('employee', 'PATCH', '/profile/docs/pan', up('panFront', 'image/png', x.secret, 'p.png'))).body.documents[0].filename,
      audio: (await x.call('employee', 'POST', '/inbox/dms/audio', up('audio', 'audio/webm', x.secret, 'a.webm'))).body.key,
    };
    await x.call('admin', 'POST', '/form-layout/template?type=employee', up('file', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', x.secret, 'c.docx'));
  }
  const audio = async (x, key) => {
    const link = await x.call('employee', 'GET', `/inbox/audio/${encodeURIComponent(key)}/refresh-url`);
    return link.body.url ? x.call('nobody', 'GET', linkPath(link.body.url)) : link;
  };
  for (const [x, other] of [[gitgi, decoy], [decoy, gitgi]]) {
    const reads = (files) => ({
      photo: x.call('nobody', 'GET', `/uploads/profile/photo/${files.photo}`),
      'PAN card': x.call('employee', 'GET', `/uploads/profile/PAN/${files.pan}`),
      'voice message': audio(x, files.audio),
    });
    for (const [what, r] of Object.entries(reads(x.files))) must((await r).body === x.secret, `${x.slug} cannot open its own ${what}`);
    for (const [what, r] of Object.entries(reads(other.files))) must((await r).status >= 400, `${x.slug} can open a ${what} of ${other.slug}`);
    must((await x.call('nobody', 'GET', '/form-layout/template?type=employee')).body === x.secret, `${x.slug} does not get its own contract template`);
  }
  // The original company has no folder of its own, so it must not reach into the others'.
  must((await audio(gitgi, `decoy/${decoy.files.audio}`)).status >= 400, 'gitgi can open a decoy voice message through its folder');
  for (const climb of ['..%2f', '%2e%2e/', '..%2f..%2f..%2f']) {
    const r = await gitgi.call('employee', 'GET', `/uploads/${climb}uploads-tenants/decoy/profile/PAN/${decoy.files.pan}`);
    must(r.body !== decoy.secret, `gitgi can open decoy files with ${climb}`);
  }
  must(fs.existsSync(path.join(stores.decoyUploads, 'profile/PAN', decoy.files.pan)), 'decoy files are not in the decoy folder');
  must((await stores.objects()).includes(`decoy/${decoy.files.audio}`), 'decoy voice messages are not in the decoy folder');
  return problems;
}

/** Creates a company with the real script while the app is running, and logs in to it. */
async function checkNewCompany(port, connect, create, inbox, received) {
  const problems = [];
  const must = (ok, what) => { if (!ok) problems.push(what); };
  const root = await connect('hr_master');
  const names = async (q) => (await root.query(q))[0].map((r) => Object.values(r)[0]);

  // Stops halfway, because this database user is taken: nothing may be left behind.
  await root.query("CREATE USER 't_half_made'@'%' IDENTIFIED BY 'x'");
  const [half, made] = await Promise.all([
    create('half-made', 'Half', 'Hal Half', 'hal@half.com'),
    create('acme-corp', "Acme & Sons' Co", 'Amy Admin', 'Amy@acme.com'),
  ]);
  must(half.code !== 0, 'creating a company should fail when its database user already exists');
  must(!(await names("SHOW DATABASES LIKE 'hr\\_tenant\\_half%'")).length, 'a failed company left its database behind');
  must((await names("SELECT user FROM mysql.user WHERE user = 't_half_made'")).length === 1, "a failed company removed a database user it didn't create");
  must(!(await names("SELECT slug FROM tenants WHERE slug = 'half-made'")).length, 'a failed company was listed anyway');
  const password = made.log.match(/First password .*: (\S+)/)?.[1];
  if (made.code !== 0 || !password) return [...problems, `creating a company failed: ${made.log}`];

  const { call, tokens } = client(port, 'acme-corp');
  const login = (email, pw = password) => call('nobody', 'POST', '/auth/login', { email, password: pw });
  const ok = await login('amy@acme.com');
  must(ok.status === 200, `the new admin cannot log in: ${ok.status} ${short(ok.body)}`);
  must((await login(USERS.admin, PASSWORD)).status === 403, "gitgi's email domain is accepted at the new company");
  must((await client(port).call('nobody', 'POST', '/auth/login', { email: 'amy@acme.com', password })).status === 403, "the new company's admin is accepted at gitgi");
  tokens.admin = ok.body.token;
  const get = async (url) => (await call('admin', 'GET', url)).body;
  must((await get('/company')).name === "Acme & Sons' Co", 'the new company has the wrong name');
  const publicName = async (c) => JSON.stringify((await c.call('nobody', 'GET', '/company/public')).body);
  must((await publicName({ call })) === JSON.stringify({ name: "Acme & Sons' Co", is_gitgi: false }), `the new company's login page would show: ${await publicName({ call })}`);
  must((await publicName(client(port))) === JSON.stringify({ name: 'Test Co', is_gitgi: true }), `gitgi's login page would show: ${await publicName(client(port))}`);
  must(JSON.stringify((await get('/sign-in-domains')).map((d) => d.domain)) === '["acme.com"]', 'the new company should only accept its own email domain');
  const added = await call('admin', 'POST', '/employees', { name: 'Ben Builder', email: 'ben@acme.com', role: 'employee', department: 'Site', designation: 'Builder', employee_type: 'full-time', start_date: day(0) });
  must(added.status < 300, `the new company cannot add an employee: ${short(added.body)}`);
  const sent = await call('admin', 'POST', '/inbox/dms/2/messages', { content: 'first message' });
  must(sent.status < 300, `the new company cannot chat: ${short(sent.body)}`);
  must((await call('admin', 'POST', '/clock/in', { lat: 27.7, lng: 85.3, latitude: 27.7, longitude: 85.3 })).status < 300, 'the new admin cannot clock in');

  // The bot, n8n and job portal belong to gitgi: their passwords must not work here, and nothing may be sent there.
  const before = received.length;
  const outside = [
    ['POST', '/discord/standup-submit', { ...BOT_STANDUP, discordName: 'Ben Builder' }, { 'x-internal-token': 'bot-secret' }],
    ['POST', '/webhooks/job_portal/receive', { ...HIRED, threadId: 't-2' }, { 'x-webhook-secret': 'job-secret' }],
    ['GET', '/webhooks/month-end-report', undefined, { 'x-webhook-secret': 'month-secret' }],
  ];
  for (const [method, url, body, headers] of outside) {
    const { status } = await call('nobody', method, url, body, headers);
    must(status === 404, `gitgi's outside service can use ${url} at the new company: got ${status}`);
  }
  must((await call('admin', 'POST', '/standups', { employee_id: 1, workedOn: 'a', completed: 'b', inProgress: 'c', nextUp: 'd', blockers: 'none', links: 'none' })).status < 300, 'the new company cannot submit a standup');
  await sleep(300);
  must(received.length === before, `the new company's data was sent to gitgi's ${received.slice(before).map((r) => r.to).join(', ')}`);

  // Google comes back to one shared address; the state decides whose calendar it is.
  const stateOf = async (c, role) => new URL((await c.call(role, 'GET', '/google/auth-url')).body.url).searchParams.get('state');
  const gitgi = client(port);
  const state = await stateOf({ call }, 'admin');
  const back = async (s) => (await gitgi.call('nobody', 'GET', `/google/callback?error=access_denied${s ? `&state=${s}` : ''}`)).location;
  must((await back(state)) === `${'https://acme-corp.example.test'}/profile?tab=integrations&google=cancelled`, `Google returns to the wrong company: ${await back(state)}`);
  const [h, p] = state.split('.');
  const forged = [`${h}.${p}.AAAA`, jwt.sign({ purpose: 'google_connect', tenant: 'acme-corp' }, 'guess'), tokens.admin];
  for (const s of forged) must((await back(s))?.endsWith('google=error'), 'Google can be connected with a state we did not issue');
  must((await back()) === null, 'Google can be connected without a state');

  // Links must open the new company's own site, never gitgi's.
  const site = 'https://acme-corp.example.test';
  const voice = await call('admin', 'POST', '/inbox/dms/audio', { __file: { field: 'audio', name: 'a.webm', type: 'audio/webm', text: 'hi' } });
  must(voice.body.presignedUrl?.startsWith(`${site}/api/inbox/audio/`), `wrong file link: ${voice.body.presignedUrl}`);
  await call('admin', 'POST', '/inbox/dms/2/messages', { content: `__audio__:3:${voice.body.key}` });
  must(JSON.stringify((await get('/inbox/dms/2/messages'))).includes(`${site}/api/inbox/audio/`), 'wrong file link in chat');
  await call('nobody', 'POST', '/auth/forgot-password', { email: 'ben@acme.com' });
  await sleep(500);
  const mails = inbox.filter((m) => /@acme\.com/.test(m.to)).map((m) => m.text);
  must(mails.some((t) => t.includes(`${site}/reset-password?token=`)), 'the reset email does not link to the new company');
  must(mails.some((t) => t.includes("added to Acme & Sons' Co") && t.includes(`${site}/login`)), 'the welcome email does not name and link to the new company');
  must(!mails.some((t) => /gitgi|app\.test/i.test(t)), `an email of the new company mentions gitgi: ${mails.find((t) => /gitgi|app\.test/i.test(t))}`);
  const allowed = async (slug, origin) => {
    const headers = { origin, 'x-tenant-slug': slug };
    const [plain, preflight, socket] = await Promise.all([
      fetch(`http://127.0.0.1:${port}/api/company`, { headers }),
      fetch(`http://127.0.0.1:${port}/api/company`, { method: 'OPTIONS', headers: { ...headers, 'access-control-request-method': 'GET' } }),
      fetch(`http://127.0.0.1:${port}/ws/inbox/?EIO=4&transport=polling`, { headers }),
    ]);
    return [plain, preflight, socket].map((r) => r.headers.get('access-control-allow-origin') === origin).join();
  };
  must((await allowed('acme-corp', site)) === 'true,true,true', "the new company's own site is not allowed to call the API");
  must((await allowed('gitgi', 'http://app.test')) === 'true,true,true', "gitgi's site is not allowed to call the API");
  must((await allowed('acme-corp', 'http://app.test')) === 'false,false,false', "gitgi's site may call the new company's API");

  const own = await connect('hr_tenant_acme_corp');
  const [codes] = await own.query('SELECT name, employee_id FROM employees ORDER BY id');
  must(JSON.stringify(codes.map((e) => e.employee_id)) === '["ACMECORP-001","ACMECORP-002"]', `wrong employee IDs: ${JSON.stringify(codes)}`);
  await own.end();
  // Its database user must not see any other company, even one whose name only differs by the "_".
  await root.query('CREATE DATABASE `hr_tenant_acmeXcorp`');
  const [grants] = await root.query("SHOW GRANTS FOR 't_acme_corp'@'%'");
  must(grants.length === 2, `unexpected database rights: ${JSON.stringify(grants)}`);
  await sleep(1500); // the app can no longer log in after this, so let it write its request logs first
  await root.query("ALTER USER 't_acme_corp'@'%' IDENTIFIED BY 'peek'");
  const peek = await connect(undefined, 't_acme_corp', 'peek');
  const visible = (await peek.query('SHOW DATABASES'))[0].map((r) => Object.values(r)[0]).filter((d) => !/_schema$/.test(d));
  must(visible.join() === 'hr_tenant_acme_corp', `the new company's database user can see: ${visible.join(', ')}`);
  await Promise.all([peek.end(), root.end()]);

  const again = await create('acme-corp', 'Copy', 'Amy Admin', 'amy@acme.com');
  must(again.code !== 0 && /already exists/.test(again.log), 'the same slug could be used twice');
  return problems;
}

/**
 * All companies at one address: the login decides the company. Runs after the checks above, so
 * the decoy has the same people and passwords as gitgi.
 */
async function checkSharedAddress(port, site, connect, create, inbox, gitgiTokens) {
  const problems = [];
  const must = (ok, what) => { if (!ok) problems.push(`one address: ${what}`); };
  const { call, tokens } = client(port, null);
  const login = (email, password = PASSWORD, company) => call('nobody', 'POST', '/auth/login', { email, password, company });
  const publicInfo = async (role, query = '') => JSON.stringify((await call(role, 'GET', `/company/public${query}`)).body);

  // One after the other: both use the same address, which the list must allow.
  const made = [await create('beta-one', 'Beta One', 'Bea Beta', 'bea@beta.com'), await create('beta-two', 'Beta Two', 'Bo Beta', 'bo@betatwo.com')];
  const passwords = made.map((m) => m.log.match(/First password .*: (\S+)/)?.[1]);
  if (made.some((m) => m.code !== 0)) return [`one address: creating a company failed: ${made.map((m) => m.log).join('')}`];
  const decoyPassword = 'Decoy!pass123';
  const db = await connect('hr_decoy');
  await db.query('UPDATE employees SET password_hash = ? WHERE email = ?', [bcrypt.hashSync(decoyPassword, 4), USERS.lead]);

  // Who gets in, and where.
  must((await publicInfo('nobody')) === JSON.stringify({ name: null, is_gitgi: false, shared: true }), `the login page shows ${await publicInfo('nobody')}`);
  const choice = await login(USERS.admin);
  must(choice.status === 200 && choice.body.requiresCompany && !choice.body.token && choice.body.companies.map((c) => c.slug).join() === 'gitgi,decoy', `same email and password at two companies: ${short(choice.body)}`);
  must((await login(USERS.admin, PASSWORD, 'beta-one')).status === 401, 'a company without this account can be picked');
  const sessions = {
    gitgi: await login(USERS.admin, PASSWORD, 'gitgi'),
    decoy: await login(USERS.admin, PASSWORD, 'decoy'),
    gitgiLead: await login(USERS.lead),
    decoyLead: await login(USERS.lead, decoyPassword),
    beta: await login('bea@beta.com', passwords[0]),
  };
  for (const [name, r] of Object.entries(sessions)) {
    must(r.status === 200 && r.body.token, `${name} cannot log in: ${short(r.body)}`);
    tokens[name] = r.body.token;
    const slug = { gitgiLead: 'gitgi', decoyLead: 'decoy', beta: 'beta-one' }[name] ?? name;
    must(r.cookie === `company=${slug}`, `${name} got the cookie ${r.cookie}`);
    must(JSON.parse(await publicInfo(name)).slug === slug, `${name} is logged in at ${await publicInfo(name)}`);
  }
  must((await login(USERS.lead, 'wrong')).status === 401, 'a wrong password is not refused');
  must((await login('nobody@beta.com', 'wrong')).status === 401, 'an unknown account is not refused');
  must((await login('someone@unknown.com')).status === 403, 'an unknown email domain is not refused');
  must((await login('bea@beta.com', passwords[1])).status === 401, "another company's password works");

  // Nothing in a request can move a login to another company.
  const names = async (role, query = '', headers) => JSON.stringify((await call(role, 'GET', `/employees${query}`, undefined, headers)).body);
  const betaOnly = await names('beta');
  must(betaOnly.includes('Bea Beta') && !betaOnly.includes('Asha Admin') && !betaOnly.includes('Bo Beta'), `beta-one sees the wrong people: ${short(betaOnly)}`);
  must((await names('beta', '?company=gitgi', { 'x-tenant-slug': 'gitgi', cookie: 'company=gitgi' })) === betaOnly, 'a request can pick another company than its login');
  tokens.forged = jwt.sign({ id: 1, role: 'admin', tenant: 'gitgi' }, 'guess');
  tokens.gone = jwt.sign({ id: 1, role: 'admin', tenant: 'gone-co' }, 'regression');
  tokens.old = jwt.sign({ id: 1, role: 'admin' }, 'regression');
  tokens.elsewhere = gitgiTokens.admin; // from when each company had its own address
  for (const [role, status] of [['forged', 401], ['gone', 401], ['old', 401], ['nobody', 401], ['elsewhere', 200]]) {
    const got = (await call(role, 'GET', '/employees')).status;
    must(got === status, `${role} token: got ${got}, expected ${status}`);
  }

  // 2FA: the code is checked at the company that asked for it.
  const pending = await login(USERS.other, PASSWORD, 'gitgi');
  must(pending.body.requiresTwoFactor, `2FA was not asked for: ${short(pending.body)}`);
  const verified = await call('nobody', 'POST', '/auth/2fa/verify', { tempToken: pending.body.tempToken, code: gitgiTokens.twoFactorCode() });
  must(verified.status === 200 && verified.cookie === 'company=gitgi', `2FA login failed: ${short(verified.body)}`);

  // Forgotten password: one link per account, and each changes only its own.
  inbox.length = 0;
  must((await call('nobody', 'POST', '/auth/forgot-password', { email: USERS.lead })).status === 200, 'forgot password failed');
  await sleep(500);
  const links = inbox.map((m) => m.text.match(/password reset for your (.+?) account/)?.[1]).filter(Boolean);
  must(links.sort().join() === 'Decoy,GITGI', `reset emails were sent for ${links.join()}`);
  const [[reset]] = await db.query('SELECT token FROM password_reset_tokens WHERE used_at IS NULL ORDER BY id DESC LIMIT 1');
  must(reset.token.startsWith('decoy.'), 'the reset link does not say its company');
  must((await call('nobody', 'POST', '/auth/reset-password', { token: reset.token.replace('decoy.', 'gitgi.'), new_password: 'Changed!123' })).status === 400, 'a reset link works at another company');
  must((await call('nobody', 'POST', '/auth/reset-password', { token: reset.token, new_password: 'Changed!123' })).status === 200, 'the reset link does not work');
  must((await login(USERS.lead, 'Changed!123')).body.token && (await publicInfo('gitgiLead')).includes('"gitgi"'), 'the new password does not work');
  must((await login(USERS.lead)).body.token, 'resetting one account changed the other');

  // Files: photos by cookie, documents by login, voice messages by their signed link.
  const up = (field, type, text, name) => ({ __file: { field, name, type, text } });
  const pathOf = (url) => { const u = new URL(url); return u.pathname.replace(/^\/api/, '') + u.search; };
  const photo = (await call('beta', 'POST', '/profile/photo', up('photo', 'image/png', 'beta only', 'p.png'))).body.filename;
  const pan = (await call('beta', 'PATCH', '/profile/docs/pan', up('panFront', 'image/png', 'beta only', 'p.png'))).body.documents?.[0].filename;
  const voice = (await call('beta', 'POST', '/inbox/dms/audio', up('audio', 'audio/webm', 'beta only', 'a.webm'))).body;
  const open = async (role, url, cookie) => (await call(role, 'GET', url, undefined, cookie ? { cookie } : {})).body;
  must((await open('nobody', `/uploads/profile/photo/${photo}`, 'x=1; company=beta-one')) === 'beta only', 'a photo does not open');
  for (const c of ['company=gitgi', 'company=decoy', undefined]) must((await open('nobody', `/uploads/profile/photo/${photo}`, c)) !== 'beta only', `a photo opens with ${c}`);
  must((await open('beta', `/uploads/profile/PAN/${pan}`)) === 'beta only', 'a document does not open');
  must((await open('gitgi', `/uploads/profile/PAN/${pan}`, 'company=beta-one')) !== 'beta only', "another company's document opens");
  must((await open('nobody', `/uploads/profile/PAN/${pan}`, 'company=beta-one')) !== 'beta only', 'a document opens without a login');
  must(voice.presignedUrl?.startsWith(`${site}/api/`) && (await open('nobody', pathOf(voice.presignedUrl))) === 'beta only', `a voice message does not open: ${voice.presignedUrl}`);

  // Pages without a login: the link or the email domain says which company.
  must((await call('nobody', 'GET', '/form-layout/template?type=employee&company=decoy')).body === 'only for decoy', "the onboarding form shows another company's contract");
  must((await call('nobody', 'GET', '/form-layout/template?type=employee')).body === 'only for gitgi', 'an onboarding link without a company should be for gitgi');
  must((await publicInfo('nobody', '?company=beta-one')).includes('Beta One'), 'the onboarding form does not show its company');
  await call('nobody', 'POST', '/onboard/request-access', { name: 'Cy New', email: 'cy@betatwo.com', role: 'admin' });
  const two = await connect('hr_tenant_beta_two');
  must((await two.query("SELECT 1 FROM employee_onboarding_profile WHERE email = 'cy@betatwo.com'"))[0].length === 1, 'an access request did not reach the company of its email domain');
  await two.end();

  // Outside services keep working for gitgi, and stay closed to the others.
  const bot = (query, role = 'nobody') => call(role, 'POST', `/discord/standup-submit${query}`, BOT_STANDUP, { 'x-internal-token': 'bot-secret' });
  must((await bot('')).status !== 404, "gitgi's Discord bot no longer works");
  must((await bot('?company=decoy')).status === 404, "gitgi's Discord bot reaches another company");
  const { url } = (await call('beta', 'GET', '/google/auth-url')).body;
  const back = await call('nobody', 'GET', `/google/callback?error=access_denied&state=${new URL(url).searchParams.get('state')}`);
  must(back.location === `${site}/profile?tab=integrations&google=cancelled`, `Google returns to ${back.location}`);
  const cors = await fetch(`http://127.0.0.1:${port}/api/company`, { headers: { origin: 'https://evil.test' } });
  must(cors.headers.get('access-control-allow-origin') !== 'https://evil.test', 'any website may call the API');

  // Live chat.
  const seen = { gitgiLead: [], decoyLead: [] };
  const join = (role, token = tokens[role]) => new Promise((resolve) => {
    const s = io(`http://127.0.0.1:${port}`, { path: '/ws/inbox', transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
    s.onAny((event, data) => { if (event === 'dm:new') seen[role]?.push(JSON.stringify(data)); });
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => { s.refused = e.message; resolve(s); });
  });
  const open2 = await Promise.all([join('gitgiLead'), join('decoyLead'), join('forged'), join('old'), join('none', undefined)]);
  must(open2.slice(0, 2).every((s) => s.connected) && open2.slice(2).every((s) => s.refused), `live chat let in: ${open2.map((s) => s.refused ?? 'connected').join(', ')}`);
  await call('decoy', 'POST', '/inbox/dms/2/messages', { content: 'decoy live' });
  await sleep(700);
  must(seen.decoyLead.length === 1 && !seen.gitgiLead.length, `live message reached ${JSON.stringify(seen)}`);
  open2.forEach((s) => s.close());

  // One company's database going down must not lock out the others.
  await sleep(1200); // request logs are written once a second
  await db.query("ALTER USER 't_beta_two'@'%' ACCOUNT LOCK");
  await db.query("SELECT CONCAT('KILL ', id) AS k FROM information_schema.processlist WHERE user = 't_beta_two'").then(([rows]) => Promise.all(rows.map((x) => db.query(x.k))));
  must((await login('bea@beta.com', passwords[0])).body.token, 'a company that is down locks out the others');
  must((await login('bo@betatwo.com', passwords[1])).status === 503, 'the people of a company that is down are not told to try again');
  await db.end();
  return problems;
}

async function drive(port, routes, inbox, received) {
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
    if (o.wait) await sleep(o.wait);
    const u = typeof url === 'function' ? url(v) : url;
    const r = await call(role, method, u, typeof body === 'function' ? body(v) : body, o.headers);
    for (const [k, get] of Object.entries(o.save ?? {})) v[k] = get(r.body ?? {});
    record(`${role} ${method} ${u}`, r, o.expect ?? '2xx');
  }

  const live = await sockets(port, tokens, call);
  out.push({ name: 'live messages', status: 200, body: live, expect: 200, live });

  await tokenFlows(call, tokens, record);
  await sleep(800); // some emails are sent after the answer
  out.push({ name: 'emails', status: 200, body: inbox.map((m) => JSON.stringify(clean(m))).sort(), expect: 200, mails: inbox.length });
  out.push({ name: 'sent to Discord and n8n', status: 200, body: received.map((r) => clean(r)), expect: 200, sent: received.length });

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
  out.tokens = tokens;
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

  const dirs = { base: copySource('base'), off: copySource('head') };
  dirs.on = dirs.off;
  const [sqlPort, mongoPort, minioPort] = await Promise.all([
    container('mysql', 'mysql:8', 3306, ['MYSQL_ROOT_PASSWORD=test'], ['--innodb-buffer-pool-size=64M', '--performance-schema=OFF', '--skip-log-bin']),
    container('mongo', 'mongo:7', 27017, [], ['--wiredTigerCacheSizeGB', '0.25']),
    container('minio', 'minio/minio:latest', 9000, ['MINIO_ROOT_USER=regression', 'MINIO_ROOT_PASSWORD=regression'], ['server', '/data']),
  ]);
  const connect = (database, user = 'root', password = 'test') => mysql.createConnection({ host: '127.0.0.1', port: sqlPort, user, password, database, ssl: { rejectUnauthorized: false } });
  // The first login goes through the container's own client (TLS); MySQL then accepts plain ones.
  await until('MySQL', () => run('docker', ['exec', `${TAG}-mysql`, 'mysql', '-h127.0.0.1', '-uroot', '-ptest', '-e', 'SELECT 1']), 45_000);
  await until('MinIO', async () => { if (!(await fetch(`http://127.0.0.1:${minioPort}/minio/health/live`)).ok) throw new Error('starting'); });
  say('Temporary databases ready');

  const mail = { base: await mailServer(), off: await mailServer(), on: await mailServer() };
  const outside = { base: await outsideServer(), off: await outsideServer(), on: await outsideServer() };
  const env = (side, port) => ({
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'development',
    // Not UTC on purpose, so code that relies on the server's own timezone stands out.
    TZ: 'Asia/Kathmandu', PORT: String(port),
    DB_HOST: '127.0.0.1', DB_PORT: String(sqlPort), DB_USER: 'root', DB_PASSWORD: 'test', DB_NAME: `hr_${side}`,
    JWT_SECRET: 'regression', TWO_FACTOR_ENCRYPTION_KEY: 'ab'.repeat(32),
    FRONTEND_URL: 'http://app.test', API_BASE_URL: 'http://app.test/api',
    GOOGLE_CLIENT_ID: 'google-id', GOOGLE_CLIENT_SECRET: 'google-secret', GOOGLE_REDIRECT_URI: 'http://app.test/api/google/callback',
    HTTPS_PROXY: 'http://127.0.0.1:1', // so nothing can reach the real Google
    DISCORD_BOT_URL: outside[side].url, DISCORD_INTERNAL_TOKEN: 'bot-secret', WEBHOOK_SECRET_JOB_PORTAL: 'job-secret',
    WEBHOOK_TRIGGER_SECRET: 'month-secret', HMAC_SECRET: 'hmac', WEBHOOK_URL_N8N: outside[side].url,
    MAIL_HOST: '127.0.0.1', MAIL_PORT: String(mail[side].port), MAIL_USER: 'x', MAIL_PASS: 'x', MAIL_FROM: 'hr@app.test',
    MONGODB_URI: `mongodb://127.0.0.1:${mongoPort}/hr_${side}`,
    MINIO_ENDPOINT: '127.0.0.1', MINIO_PORT: String(minioPort), MINIO_ACCESS_KEY: 'regression', MINIO_SECRET_KEY: 'regression',
    MINIO_AUDIO_BUCKET: `${side}-audio`, MINIO_TRACKER_BUCKET: `${side}-tracker`, MINIO_ISSUE_ATTACHMENTS_BUCKET: `${side}-issues`,
    ...(side === 'base' ? {} : HEAD_ENV),
  });

  const hash = bcrypt.hashSync(PASSWORD, 4);
  // The database name is wrong on purpose: with MULTI_TENANT on it must never be used.
  const tenantEnv = { MULTI_TENANT: 'true', DB_NAME: 'must_not_be_used', TENANT_URL_PATTERN: 'https://{slug}.example.test', MASTER_DB_NAME: 'hr_master', TENANT_SECRET_KEY: 'cd'.repeat(32) };
  const script = async (what, ...a) => {
    const s = start(...a);
    if (await s.exit) throw new Error(`${what} failed:\n${s.log.join('')}`);
  };

  const sides = await Promise.all(['base', 'off', 'on'].map(async (side) => {
    const port = await freePort();
    // Both databases use the current migrations: older ones cannot build an empty database.
    await script(`Migrating the ${side} database`, dirs.off, env(side, port), 'src/db/migrate.ts');
    const c = await connect(`hr_${side}`);
    for (const q of seedSql(hash)) await c.query(q);
    let appEnv = env(side, port);
    if (side === 'on') {
      const setup = { ...appEnv, ...tenantEnv, DB_NAME: 'hr_on' };
      await script('Creating the master database', dirs.on, setup, 'src/db/migrate-master.ts');
      await script('Registering the company', dirs.on, setup, 'src/db/register-tenant.ts', ['gitgi', 'GITGI']);
      await c.query('CREATE DATABASE hr_decoy');
      await c.query(`INSERT INTO hr_master.tenants (slug, name, url, db_host, db_port, db_name, db_user, db_password, mongo_db, storage_folder, employee_code_prefix)
        SELECT 'decoy', 'Decoy', 'http://decoy.test', db_host, db_port, 'hr_decoy', db_user, db_password, 'hr_decoy', 'decoy', 'DECOY-' FROM hr_master.tenants`);
      appEnv = { ...appEnv, ...tenantEnv };
    }
    await c.end();
    const app = start(dirs[side], appEnv, 'index.ts');
    await until(`The ${side} app`, async () => {
      if (app.p.exitCode !== null) throw new Error(app.log.join('').slice(-1500));
      if (!(await fetch(`http://127.0.0.1:${port}/api/health`)).ok) throw new Error('not healthy');
    }, 40_000);
    return { port, app };
  }));
  say('All versions running');

  const routes = findGetRoutes(dirs.base);
  const [base, ...heads] = await Promise.all(sides.map((s, i) => drive(s.port, routes, mail[['base', 'off', 'on'][i]].inbox, outside[['base', 'off', 'on'][i]].received)));
  const chat = await new mongo.MongoClient(`mongodb://127.0.0.1:${mongoPort}`).connect();
  const files = new Minio({ endPoint: '127.0.0.1', port: minioPort, useSSL: false, accessKey: 'regression', secretKey: 'regression' });
  const stores = {
    decoyUploads: path.join(dirs.on, 'uploads-tenants/decoy'),
    async chatCount(name) {
      const db = chat.db(name);
      const counts = await Promise.all((await db.listCollections().toArray()).map((x) => db.collection(x.name).countDocuments()));
      return counts.reduce((a, b) => a + b, 0);
    },
    async objects() {
      const all = [];
      for (const kind of ['audio', 'tracker', 'issues']) for await (const o of files.listObjectsV2(`on-${kind}`, '', true)) all.push(o.name);
      return all;
    },
  };
  const leaks = await checkIsolation(sides[2].port, connect, heads[1].tokens, stores);
  const create = async (...a) => {
    const s = start(dirs.on, { ...env('on', sides[2].port), ...tenantEnv }, 'src/db/create-tenant.ts', a);
    return { code: await s.exit, log: s.log.join('') };
  };
  const [neighbours, newCompany] = await Promise.all([
    checkNeighbours(sides[2].port, connect, stores, hash),
    checkNewCompany(sides[2].port, connect, create, mail.on.inbox, outside.on.received),
  ]);
  leaks.push(...neighbours, ...newCompany);

  // The other versions are done; stop them to make room for this one.
  await sleep(1200); // their request logs are written once a second
  for (const { app } of sides) app.p.kill();
  const master = await connect('hr_master');
  await master.query("DELETE FROM tenants WHERE slug = 'acme-corp'"); // its password was changed above, and the app checks every company at the start
  await master.end();
  const site = 'https://hr.example.test';
  const sharedPort = await freePort();
  const sharedEnv = { ...env('on', sharedPort), ...tenantEnv, TENANT_URL_PATTERN: site, FRONTEND_URL: site };
  const shared = start(dirs.on, sharedEnv, 'index.ts');
  await until('The app with one shared address', async () => {
    if (shared.p.exitCode !== null) throw new Error(shared.log.join('').slice(-1500));
    if (!(await fetch(`http://127.0.0.1:${sharedPort}/api/health`)).ok) throw new Error('not healthy');
  }, 40_000);
  const createShared = async (...a) => {
    const s = start(dirs.on, sharedEnv, 'src/db/create-tenant.ts', a);
    return { code: await s.exit, log: s.log.join('') };
  };
  leaks.push(...await checkSharedAddress(sharedPort, site, connect, createShared, mail.on.inbox, heads[1].tokens));
  await chat.close();
  say(`Compared ${base.length} answers (${routes.length} read routes × 4 users, ${STEPS.length} write actions, 2FA, file links, live chat, ${base.find((r) => r.mails).mails} emails, ${base.find((r) => r.sent).sent} messages to Discord and n8n)`);

  const ok = (r) => (r.expect === '2xx' ? r.status >= 200 && r.status < 300 : r.expect === undefined || r.status === r.expect);
  const broken = base.filter((r) => !ok(r));
  const live = base.find((r) => r.live).live;
  if (!live.lead.length || live.other.length || live['bad token'][0]?.[0] !== 'refused') broken.push({ name: 'live messages', status: JSON.stringify(live), expect: 'only the lead gets the DM' });
  // Welcome emails had gitgi's name and address in the code; now they come from the company list.
  const listed = (t) => t.replaceAll('https://hr.gitgi.com', 'http://app.test').replaceAll('added to gitgi.com', 'added to GITGI');
  const compare = (head) => base.flatMap((b, i) => {
    if (b.mails && head === heads[1]) b = { ...b, body: b.body.map(listed).sort() };
    let h = head[i];
    // With MULTI_TENANT on, Google is also given the company to come back to.
    if (head === heads[1] && b.name.endsWith('/google/auth-url') && h.body?.url) h = { ...h, body: { url: h.body.url.replace(/&state=<jwt>/, '') } };
    const d = b.status !== h.status ? `status ${b.status} → ${h.status} ${Array.isArray(h.body) ? `(${h.body.length} items) ` : ''}${short(h.body)}` : diff(b.body, h.body);
    return d ? [`${b.name}\n      ${d}`] : [];
  });
  const errors = [...new Set(base.filter((r) => r.status >= 500).map((r) => `${r.status} ${r.name.replace(/^\w+ /, '')}`))];

  if (errors.length) console.log(`\nAlready failing in ${BASE} (not caused by your changes):\n  ${errors.join('\n  ')}`);
  if (broken.length) console.log(`\n⚠ These actions did not work even in ${BASE}, so they test nothing — fix scripts/regression/scenario.mjs:\n  ${broken.map((r) => `${r.name}: got ${r.status}, expected ${r.expect} ${short(r.body)}`).join('\n  ')}`);
  let failed = leaks.length > 0;
  heads.forEach((head, i) => {
    const mode = `MULTI_TENANT ${i ? 'on' : 'off'}`;
    const changed = compare(head);
    if (!changed.length) return console.log(`\n✔ ${mode}: no answers changed.`);
    failed = true;
    console.log(`\n✘ ${mode}: ${changed.length} answers changed:\n  ${changed.slice(0, LIMIT).join('\n  ')}${changed.length > LIMIT ? `\n  … and ${changed.length - LIMIT} more (--all shows every one)` : ''}`);
  });
  const log = sides.slice(1).flatMap((s, i) => s.app.log.join('').split('\n').filter((l) => /No company selected|must_not_be_used|Failed to flush|Job failed|another run holds the lock/.test(l)).map((l) => `${i ? 'on' : 'off'}: ${l}`));
  if (log.length) { failed = true; console.log(`\n✘ Errors in the app's log:\n  ${[...new Set(log)].slice(0, 10).join('\n  ')}`); }
  console.log(leaks.length ? `\n✘ Companies:\n  ${leaks.join('\n  ')}` : '✔ Two companies side by side: no data, chat or file reached the other one. A newly created company works. All of it also works at one shared address.');
  say('Done');
  return failed ? 1 : broken.length ? 2 : 0;
}

let code = 3;
try { code = await main(); } catch (e) { console.error(`\n✘ The check itself failed: ${e.message}`); } finally { cleanup(); }
process.exit(code);
