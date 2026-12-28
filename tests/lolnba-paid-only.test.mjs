import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import WebSocket from 'ws';

const MONTHLY = 'plan_prd0NULF05CV0', LIFETIME = 'plan_mf4OfqPB3FNgB', FREE = 'plan_uuDafwEap311V', OLD_FREE = 'plan_D5sWx7m44aqTI', OLD_MONTHLY = 'plan_eqnD51i2LEK8T';
// The real server on this computer only, with made-up accounts and a made-up Whop.
async function site(t, rows = [], extra = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'lolnba-paid-')), file = join(dir, 'whop.json'), say = (next, down = false) => writeFile(file, JSON.stringify({ rows: next, down })); await say(rows);
  const hold = net.createServer(); hold.listen(0, '127.0.0.1'); await once(hold, 'listening'); const port = hold.address().port, origin = `http://127.0.0.1:${port}`, random = () => randomBytes(32).toString('base64url'); await new Promise((r) => hold.close(r));
  const child = spawn(process.execPath, ['--import', new URL('./helpers-whop-mock.mjs', import.meta.url).href, 'server.mjs'], { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, PORT: String(port), SITE_ORIGIN: origin, SESSION_SECRET: random(), NODE_ENV: 'test', BLA_DATA_DIR: dir, TEST_WHOP_ROWS: file, WHOP_API_KEY: 'made-up', CK_SIGNUP_CHALLENGE: 'off', DATA_SEED: gzipSync(JSON.stringify({ kv: {}, career: { bets: [] } })).toString('base64'), ...extra } });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  let up = ''; child.stdout.on('data', (b) => { up += b; }); for (let i = 0; i < 400 && !up.includes('members server up'); i++) await wait(50); assert.match(up, /members server up/);
  const socket = (path, cookie) => new Promise((done) => { const ws = new WebSocket(origin.replace('http', 'ws') + path, { headers: { origin, ...(cookie ? { cookie } : {}) } }); ws.on('open', () => { ws.close(); done(101); }); ws.on('unexpected-response', (_, res) => { res.resume(); done(res.statusCode); }); ws.on('error', () => {}); });
  return { origin, say,
    async account(email) { const res = await fetch(`${origin}/api/auth/signup`, { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, displayName: `Racer ${email.split('@')[0]}`.slice(0, 20), password: random() }) }); assert.equal(res.status, 201, email); return res.headers.getSetCookie().map((x) => x.split(';')[0]).join('; '); },
    // [the game page, the race, poker]: true, 101, 101 when let in.
    async door(cookie) { const res = await fetch(`${origin}/game/index.html`, { headers: cookie ? { cookie } : {}, redirect: 'manual' }), got = (await res.text()).includes('id="btn-race"'); return [got, await socket('/api/lolnba/socket', cookie), await socket('/api/lobby-poker/socket', cookie)]; } };
}
const IN = [true, 101, 101], OUT = [false, 401, 401];

test('LOL NBA and its poker open for paid members only; a free trial keeps the rest of the site', { timeout: 60000 }, async (t) => {
  const s = await site(t, [], { WHOP_TEST_PAID_EMAILS: 'paid@race.example.com' }), paid = await s.account('paid@race.example.com'), trial = await s.account('trial@race.example.com');
  assert.deepEqual([await s.door(paid), await s.door(trial), await s.door(null)], [IN, OUT, OUT]);
  assert.ok(!(await fetch(`${s.origin}/game/main.js`, { headers: { cookie: trial }, redirect: 'manual' }).then((r) => r.text())).includes('connectLobby('), 'nor its files');
  const session = await fetch(`${s.origin}/api/session`, { headers: { cookie: trial } }); assert.equal(session.status, 200); assert.ok((await session.json()).roles.includes('member'), 'the rest of the site is unchanged');
});

test('switching the site-wide membership check off does not open the game', { timeout: 60000 }, async (t) => {
  const s = await site(t, [{ id: 'mem_1', user_id: 'user_1', mail: 'trialwhop@race.example.com', status: 'trialing', plan_id: MONTHLY }], { WHOP_MEMBERSHIP_GATE: '0' }), cookie = await s.account('trialwhop@race.example.com');
  assert.deepEqual([await s.door(cookie), await s.door(null)], [OUT, OUT]);
  const page = await fetch(`${s.origin}/game/index.html`, { headers: { cookie }, redirect: 'manual' }); assert.equal(page.status, 200, 'signed in but not paid: told so, not sent back to sign in');
});

test('a Whop membership counts only when it is really paid: trials and failed payments on any plan stay out', { timeout: 60000 }, async (t) => {
  const cases = [['monthly', 'active', MONTHLY, IN], ['lifetime', 'completed', LIFETIME, IN], ['oldmonthly', 'active', OLD_MONTHLY, IN],
    ['trialmonthly', 'trialing', MONTHLY, OUT], ['triallifetime', 'trialing', LIFETIME, OUT], ['trialnoplan', 'trialing', '', OUT], ['triallegacy', 'trialing', OLD_FREE, OUT], ['freeplan', 'active', FREE, OUT], ['oldfree', 'active', OLD_FREE, OUT], ['pastdue', 'past_due', MONTHLY, OUT], ['noplan', 'active', '', OUT]];
  const rows = cases.map(([name, status, plan_id], i) => ({ id: `mem_${i}`, user_id: `user_${i}`, mail: `${name}@race.example.com`, status, plan_id }));
  const s = await site(t, rows); for (const [name, status, plan, want] of cases) { const cookie = await s.account(`${name}@race.example.com`); assert.deepEqual(await s.door(cookie), want, `${name}: ${status} on ${plan || 'no plan'}`); }
});

test('when Whop cannot be asked, its last word is used, and without one the door stays shut', { timeout: 60000 }, async (t) => {
  const secret = 'ws_' + randomBytes(24).toString('hex'), s = await site(t, [], { WHOP_WEBHOOK_SECRET: secret }); await s.say([], true);
  const hook = async (type, email, status, plan) => { const body = JSON.stringify({ type, data: { status, plan_id: plan, user: { email } } }), id = 'msg_' + randomBytes(6).toString('hex'), at = String(Math.floor(Date.now() / 1000)); const sign = (key) => createHmac('sha256', key).update(`${id}.${at}.${body}`).digest('base64');
    const res = await fetch(`${s.origin}/api/whop/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': at, 'webhook-signature': `v1,${sign(secret)}` }, body }); return res.status; };
  assert.equal(await hook('membership.activated', 'ana@race.example.com', 'trialing', MONTHLY), 200); const ana = await s.account('ana@race.example.com'); assert.deepEqual(await s.door(ana), OUT, 'still on the trial');
  assert.equal(await hook('membership.updated', 'ana@race.example.com', 'active', MONTHLY), 200); assert.deepEqual(await s.door(ana), IN, 'in as soon as the membership is paid');
  assert.equal(await hook('membership.updated', 'ana@race.example.com', 'past_due', MONTHLY), 200); assert.deepEqual(await s.door(ana), OUT, 'out when the payment fails');
  assert.equal(await hook('payment.succeeded', 'ben@race.example.com', '', MONTHLY), 200); const ben = await s.account('ben@race.example.com'); assert.deepEqual(await s.door(ben), OUT, 'a payment notice alone does not say what the membership is');
});
