import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import WebSocket from 'ws';

const start = (env) => spawn(process.execPath, ['qa/lolnba-test-host.mjs'], { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, ...env } });

test('the private test copy refuses to start with any of the real site\'s settings, and never prints them', async () => {
  for (const key of ['DATABASE_URL', 'WHOP_API_KEY', 'SESSION_SECRET', 'CK_ANYTHING']) { const child = start({ [key]: 'do-not-print', PORT: '1' }); let out = ''; child.stderr.on('data', (d) => { out += d; }); const [code] = await once(child, 'exit'); assert.equal(code, 1, key); assert.match(out, new RegExp(key)); assert.doesNotMatch(out, /do-not-print/); }
});

test('each phone gets its own paid racer, a trial is refused, and nothing else is served', { timeout: 60000 }, async (t) => {
  const hold = net.createServer(); hold.listen(0, '127.0.0.1'); await once(hold, 'listening'); const port = hold.address().port, origin = `http://localhost:${port}`; await new Promise((r) => hold.close(r));
  const child = start({ PORT: String(port) }); t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } }); let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.resume(); for (let i = 0; i < 400 && !out.includes('members server up'); i++) await wait(50);
  const get = (path, cookie, more = {}) => fetch(origin + path, { redirect: 'manual', headers: cookie ? { cookie } : {}, ...more }), enter = async (path, method = 'POST') => { const res = await get(path, null, { method }); assert.equal(res.status, 303); assert.equal(res.headers.get('location'), '/game/index.html', 'straight into the lobby'); return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '); };
  const socket = (cookie) => new Promise((done) => { const ws = new WebSocket(origin.replace('http', 'ws') + '/api/lolnba/socket', { headers: { origin, cookie } }); ws.on('open', () => { ws.close(); done(101); }); ws.on('unexpected-response', (_, res) => { res.resume(); done(res.statusCode); }); ws.on('error', () => {}); });
  const one = await enter('/', 'GET'), two = await enter('/test/start'), trial = await enter('/test/trial'), name = async (cookie) => (await (await get('/api/session', cookie)).json()).name;
  assert.deepEqual([await name(one), await name(two), await name(trial)], ['Test Racer 1', 'Test Racer 2', 'Free Trial 1']); assert.deepEqual([await socket(one), await socket(two), await socket(trial)], [101, 101, 401]);
  const again = await get('/', one); assert.deepEqual([again.status, again.headers.get('location'), again.headers.getSetCookie().length], [302, '/game/index.html', 0], 'a phone keeps its racer');
  assert.match(await (await get('/game/index.html', one)).text(), /id="btn-race"[\s\S]*test\/readout\.js/); const no = await (await get('/game/index.html', trial)).text(); assert.match(no, /LOL NBA is for paid members/); assert.doesNotMatch(no, /btn-race/);
  for (const path of ['/leaderboard', '/api/auth/signup', '/api/auth/login', '/test/in/api/auth/login', '/admin', '/api/profile', '/server.mjs']) assert.equal((await get(path, one)).status, 404, path);
  assert.equal((await get('/')).headers.get('x-robots-tag'), 'noindex, nofollow'); assert.doesNotMatch(out, /password|bl_session/i);
});
