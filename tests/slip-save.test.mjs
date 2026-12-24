import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveSlip, normalizeSlipItem } from '../site/court-kings/slip-drawer.js';

const pick = (o = {}) => normalizeSlipItem({ id: 'p1', player: 'A Player', market: 'pts', marketLabel: 'Points', side: 'over', line: 20.5, game: 'DEN @ LAL', decimalOdds: 1.8, ...o });
function api(run, failPro) {
  const calls = [];
  return { calls, get: async (path) => path === 'account/my-coins' ? { pro: false } : { run }, post: async (path, body) => { calls.push([path, body.action || body.kind, body]); if (failPro && path === 'props/picks') throw new Error('Over your cap'); return {}; } };
}
const save = (a, o = {}) => saveSlip({ ...a, items: [pick()], destination: 'ladder', units: 1, startCoins: 50, ...o });

test('a member with no ladder starts one, then saves the pick', async () => {
  const a = api(null), r = await save(a);
  assert.deepEqual(a.calls.map(c => c[1]), ['start', 'picks']);
  assert.equal(a.calls[0][2].startCoins, 50);
  assert.match(r.message, /started with 50/);
});
test('a finished ladder resets; an open one only gets the pick', async () => {
  const a = api({ finished: true, level: 10 }); await save(a);
  assert.deepEqual(a.calls.map(c => c[1]), ['reset', 'picks']);
  const b = api({ finished: false, level: 3 }); assert.match((await save(b)).message, /Level 3/);
  assert.deepEqual(b.calls.map(c => c[1]), ['picks']);
});
test('Pro really saves, with the real price', async () => {
  const a = api(null); await save(a, { destination: 'pro', units: 2 });
  assert.equal(a.calls.length, 1);
  assert.equal(a.calls[0][0], 'props/picks');
  assert.equal(a.calls[0][2].odds, 1.8);
  assert.equal(a.calls[0][2].stakeValue, 2);
});
test('on the Coins ledger, Pro sends only the prop, and a lost reply is retried with the same key', async () => {
  const sent = []; let fail = true, next = null;
  const a = { get: async () => ({ pro: true }), post: async (path, body) => { sent.push([path, body]); if (fail) { fail = false; throw new Error('Network lost'); } return { acknowledgedDebitCoins: 50, balance: 950, nextStake: 47.5, pick: { odds: 1.8 } }; } };
  await assert.rejects(save(a, { destination: 'pro' }), /Network lost/);
  const r = await save(a, { destination: 'pro', onStake: (v) => { next = v; } });
  assert.equal(sent[0][0], 'account/pro-pick');
  assert.equal(sent[0][1].idempotencyKey, sent[1][1].idempotencyKey);
  assert.deepEqual(Object.keys(sent[0][1]).sort(), ['id', 'idempotencyKey', 'odds', 'units']);
  assert.equal(next, 47.5);
  assert.match(r.message, /50 Coins at 1\.8\. Balance 950/);
  await save(a, { destination: 'pro' });
  assert.notEqual(sent[2][1].idempotencyKey, sent[1][1].idempotencyKey);
});
test('Pro never saves without a current price or with two picks, and Both then saves nothing', async () => {
  for (const items of [[pick({ decimalOdds: null })], [pick({ oddsStale: true })], [pick(), pick({ player: 'B' })]]) {
    for (const destination of ['pro', 'both']) {
      const a = api(null);
      await assert.rejects(save(a, { destination, items }), /Pro Bettor needs/);
      assert.equal(a.calls.length, 0);
    }
  }
});
test('Both says plainly when only the ladder part saved', async () => {
  const r = await save(api(null, true), { destination: 'both' });
  assert.equal(r.proFailed, true);
  assert.match(r.message, /Pro Bettor was not saved: Over your cap/);
});
test('the official ladder result check is owner only', () => {
  const src = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  const route = src.split('route === "ladder/verify-official"')[1].slice(0, 900);
  assert.ok(route.indexOf('!isAdmin(user)') > 0 && route.indexOf('!isAdmin(user)') < route.indexOf('ckLoadOfficialLadder'));
});
