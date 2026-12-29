import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { site } from './helpers-lolnba-site.mjs';

const MONTHLY = 'plan_prd0NULF05CV0', LIFETIME = 'plan_mf4OfqPB3FNgB', FREE = 'plan_uuDafwEap311V', OLD_FREE = 'plan_D5sWx7m44aqTI', OLD_MONTHLY = 'plan_eqnD51i2LEK8T';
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
  const page = await fetch(`${s.origin}/game/index.html`, { headers: { cookie }, redirect: 'manual' }); assert.equal(page.status, 200, 'signed in but not paid: told so, not sent back to sign in'); assert.match(await page.text(), /LOL NBA is for paid members/);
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
  const open = await s.socket('/api/lolnba/socket', ana, true); let started = false; open.on('message', (raw) => { if (/"state":"(queued|racing)"/.test(raw)) started = true; });
  assert.equal(await hook('membership.updated', 'ana@race.example.com', 'past_due', MONTHLY), 200); assert.deepEqual(await s.door(ana), OUT, 'out when the payment fails');
  open.send(JSON.stringify({ t: 'join', avatar: 'nix-orbit' })); const [code] = await once(open, 'close'); assert.deepEqual([code, started], [4003, false], 'a page that was already open is closed too');
  assert.equal(await hook('payment.succeeded', 'ben@race.example.com', '', MONTHLY), 200); const ben = await s.account('ben@race.example.com'); assert.deepEqual(await s.door(ben), OUT, 'a payment notice alone does not say what the membership is');
});
