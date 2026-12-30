// The real server with made-up accounts, for the LOL NBA tests.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

// The real server on this computer only, with made-up accounts and a made-up Whop.
export async function site(t, rows = [], extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'lolnba-paid-')), file = join(dir, 'whop.json'), say = (next, down = false) => writeFile(file, JSON.stringify({ rows: next, down })); await say(rows);
  const hold = net.createServer(); hold.listen(0, '127.0.0.1'); await once(hold, 'listening'); const port = hold.address().port, origin = `http://127.0.0.1:${port}`, random = () => randomBytes(32).toString('base64url'); await new Promise((r) => hold.close(r));
  const child = spawn(process.execPath, ['--import', new URL('./helpers-whop-mock.mjs', import.meta.url).href, 'server.mjs'], { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, PORT: String(port), SITE_ORIGIN: origin, SESSION_SECRET: random(), NODE_ENV: 'test', BLA_DATA_DIR: dir, TEST_WHOP_ROWS: file, WHOP_API_KEY: 'made-up', CK_SIGNUP_CHALLENGE: 'off', DATA_SEED: gzipSync(JSON.stringify({ kv: {}, career: { bets: [] } })).toString('base64'), ...extra } });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  let up = ''; child.stdout.on('data', (b) => { up += b; }); for (let i = 0; i < 400 && !up.includes('members server up'); i++) await wait(50); assert.match(up, /members server up/);
  const socket = (path, cookie, keep = false) => new Promise((done) => { const ws = new WebSocket(origin.replace('http', 'ws') + path, { headers: { origin, ...(cookie ? { cookie } : {}) } }); ws.on('open', () => { if (keep) return done(ws); ws.close(); done(101); }); ws.on('unexpected-response', (_, res) => { res.resume(); done(res.statusCode); }); ws.on('error', () => {}); });
  return { origin, say, socket, dir,
    async account(email) { const res = await fetch(`${origin}/api/auth/signup`, { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, displayName: `Racer ${email.split('@')[0]}`.slice(0, 20), password: random() }) }); assert.equal(res.status, 201, email); return res.headers.getSetCookie().map((x) => x.split(';')[0]).join('; '); },
    // [the game page, the race, poker]: true, 101, 101 when let in.
    async door(cookie) { const res = await fetch(`${origin}/game/index.html`, { headers: cookie ? { cookie } : {}, redirect: 'manual' }), got = (await res.text()).includes('id="btn-race"'); return [got, await socket('/api/lolnba/socket', cookie), await socket('/api/lobby-poker/socket', cookie)]; } };
}
