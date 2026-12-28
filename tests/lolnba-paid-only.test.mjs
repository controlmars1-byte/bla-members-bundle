import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

// The real server on this computer only, with made-up accounts: one paid, one on the free trial, and a visitor.
test('LOL NBA and its poker open for paid members only; a free trial keeps the rest of the site', { timeout: 60000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'lolnba-paid-')), hold = net.createServer(); hold.listen(0, '127.0.0.1'); await once(hold, 'listening');
  const port = hold.address().port, origin = `http://127.0.0.1:${port}`, random = () => randomBytes(32).toString('base64url'); await new Promise((r) => hold.close(r));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, PORT: String(port), SITE_ORIGIN: origin, SESSION_SECRET: random(), NODE_ENV: 'test', BLA_DATA_DIR: dir, DATA_SEED: gzipSync(JSON.stringify({ kv: {}, career: { bets: [] } })).toString('base64'), WHOP_TEST_PAID_EMAILS: 'paid@race.example.com', CK_SIGNUP_CHALLENGE: 'off' } });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  let up = ''; child.stdout.on('data', (b) => { up += b; }); for (let i = 0; i < 400 && !up.includes('members server up'); i++) await wait(50); assert.match(up, /members server up/);
  async function account(email) {
    const res = await fetch(`${origin}/api/auth/signup`, { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, displayName: `Racer ${email.split('@')[0]}`, password: random() }) });
    assert.equal(res.status, 201, email); return res.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
  }
  const paid = await account('paid@race.example.com'), trial = await account('trial@race.example.com');
  const socket = (path, cookie) => new Promise((done) => { const ws = new WebSocket(origin.replace('http', 'ws') + path, { headers: { origin, ...(cookie ? { cookie } : {}) } }); ws.on('open', () => { ws.close(); done(101); }); ws.on('unexpected-response', (_, res) => { res.resume(); done(res.statusCode); }); ws.on('error', () => {}); });
  const page = async (cookie) => { const res = await fetch(`${origin}/game/index.html`, { headers: cookie ? { cookie } : {}, redirect: 'manual' }); return [res.status, (await res.text()).includes('id="btn-race"')]; };
  assert.deepEqual(await page(paid), [200, true]); assert.equal((await page(trial))[1], false, 'the trial account never gets the game page'); assert.deepEqual(await page(null), [302, false]);
  for (const path of ['/api/lolnba/socket', '/api/lobby-poker/socket']) assert.deepEqual([await socket(path, paid), await socket(path, trial), await socket(path, null)], [101, 401, 401], path);
  assert.notEqual((await fetch(`${origin}/game/main.js`, { headers: { cookie: trial }, redirect: 'manual' }).then((r) => r.text())).includes('connectLobby('), true, 'nor its files');
  const session = await fetch(`${origin}/api/session`, { headers: { cookie: trial } }); assert.equal(session.status, 200); assert.ok((await session.json()).roles.includes('member'), 'the rest of the site is unchanged');
});
