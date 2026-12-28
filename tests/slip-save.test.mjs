import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveSlip, normalizeSlipItem, slipShape, slipMissing, kellyUnits, kellySizes, pairPrice } from '../site/court-kings/slip-drawer.js';

const pick = (o = {}) => normalizeSlipItem({ id: 'p1', player: 'A Player', market: 'pts', marketLabel: 'Points', side: 'over', line: 20.5, game: 'DEN @ LAL', decimalOdds: 1.8, ...o });
function api(run, failPro) {
  const calls = [];
  return { calls, get: async (path) => path === 'account/my-coins' ? { pro: false } : { run }, post: async (path, body) => { calls.push([path, body.action || body.kind, body]); if (failPro && path === 'props/picks') throw new Error('Over your cap'); return {}; } };
}
const alt = (player, o = {}) => pick({ id: 'p' + player, player, isQueenAltLine: true, line: 14.5, ...o });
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
  const a = api(null); await save(a, { destination: 'pro', units: 1.5 });
  assert.equal(a.calls.length, 1);
  assert.equal(a.calls[0][0], 'props/picks');
  assert.equal(a.calls[0][2].odds, 1.8);
  assert.equal(a.calls[0][2].stakeValue, 1.5);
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
test('Pro never saves without a current price or on a lone ALT, and Both then saves nothing', async () => {
  for (const items of [[pick({ decimalOdds: null })], [pick({ oddsStale: true })], [alt('A')], [alt('A'), alt('B', { decimalOdds: null })]]) {
    for (const destination of ['pro', 'both']) {
      const a = api(null);
      await assert.rejects(save(a, { destination, items }), /needs? .*(price|leg)|one more leg/);
      assert.equal(a.calls.length, 0);
    }
  }
});
test('two ALT lines save to Pro as one pick, up to 2 units, at both prices multiplied', async () => {
  const sent = [], items = [alt('A', { id: 'a::alt-5.5', decimalOdds: 1.4 }), alt('B', { id: 'b::alt-7.5', decimalOdds: 1.5 })];
  const a = { get: async () => ({ pro: true }), post: async (path, body) => { sent.push([path, body]); return { acknowledgedDebitCoins: 40, balance: 960, nextStake: 19, pick: { odds: 2.1 } }; } };
  assert.equal(pairPrice(items), 2.1);
  await save(a, { destination: 'pro', items, units: 2 });
  assert.deepEqual([sent[0][0], sent[0][1].ids, sent[0][1].odds, sent[0][1].units], ['account/pro-pick', ['a::alt-5.5', 'b::alt-7.5'], 2.1, 2]);
  await assert.rejects(save(a, { destination: 'pro', items, units: 2.5 }), /most you can put on this is 2/);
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

test('one regular line, or two altered lines, and nothing else', async () => {
  assert.deepEqual([slipShape([pick()]).maxUnits, slipShape([alt('A'), alt('B')]).maxUnits], [2, 2]);
  assert.match(slipShape([alt('A')]).reason, /add one more leg \(ALT leg\)/);
  assert.match(slipShape([pick(), alt('B')]).reason, /one regular line, or two altered/);
  for (const items of [[alt('A')], [pick(), alt('B')]]) for (const destination of ['ladder', 'pro', 'both']) {
    const a = api(null); await assert.rejects(save(a, { items, destination })); assert.equal(a.calls.length, 0);
  }
  const a = api(null); await save(a, { items: [alt('A'), alt('B')], startCoins: 200 });
  assert.deepEqual(a.calls.map(c => c[1]), ['start', 'picks']);
});
test('nothing can be accepted until every chosen part is filled in with an allowed value', () => {
  const m = o => slipMissing({ items: [pick()], destination: 'both', units: 1, startCoins: 100, ...o });
  assert.equal(m({}), null);
  for (const startCoins of [null, 0, 75, 150, 500]) assert.match(m({ startCoins }), /50, 100 or 200/);
  for (const units of [null, 0, -1]) assert.match(m({ units }), /Enter your Pro Bettor units/);
  assert.match(m({ units: 2.1 }), /most you can put on this is 2/);
  assert.equal(m({ units: 2 }), null);
  assert.equal(m({ destination: 'ladder', units: null }), null);
  assert.equal(m({ destination: 'pro', startCoins: null }), null);
});
test('Kelly uses the member\'s own win chance, halves for Half, and never passes the unit limit', () => {
  const k = o => kellyUnits({ winPct: 52, decimalOdds: 2, mode: 'full', bankroll: 500, unitValue: 25, maxUnits: 1.5, ...o });
  assert.equal(k({}).units, 0.8);
  assert.equal(k({ mode: 'half' }).units, 0.4);
  assert.deepEqual([k({ winPct: 90 }).units, /limit is 1\.5/.test(k({ winPct: 90 }).note)], [1.5, true]);
  assert.match(k({ winPct: 40 }).note, /no bet/);
  for (const bad of [{ winPct: '' }, { winPct: 100 }, { decimalOdds: null }, { bankroll: null }, { unitValue: null }]) assert.equal(k(bad).units, null);
});
test('the server holds the same limits, and the old duplicate stake box is gone', () => {
  const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.match(server, /CK_MAX_UNITS = \{ single: 2, parlay: 2 \}/);
  assert.match(server, /units > maxUnits\) return deny\(400/);
  assert.match(server, /\[50,100,200\]\.includes\(Number\(b\.startCoins\)\)/);
  assert.doesNotMatch(readFileSync(new URL('../site/gemini/props-picks.js', import.meta.url), 'utf8'), /Stake this prop|% of Bankroll|ck-stake-modal/);
});

test('coins are only asked for when entering a ladder, never when one is already running', async () => {
  assert.match(slipMissing({ items: [pick()], destination: 'ladder', startCoins: null }), /50, 100 or 200/);
  assert.equal(slipMissing({ items: [pick()], destination: 'ladder', startCoins: null, ladderRunning: true }), null);
  const open = api({ finished: false, level: 2 }); assert.match((await save(open, { startCoins: null, ladderRunning: true })).message, /Level 2/);
  assert.deepEqual(open.calls.map(c => c[1]), ['picks']);
  const over = api({ finished: true, level: 10 });
  await assert.rejects(save(over, { startCoins: null, ladderRunning: true }), /coins to enter/);
  assert.equal(over.calls.length, 0, 'a ladder that ended meanwhile is never restarted with a made-up amount');
});

test('Kelly sizes: both on two altered lines; a single gets Half under $2.00 and Full too under $1.69', () => {
  assert.deepEqual(kellySizes([alt('A'), alt('B')]), ['half', 'full']);
  for (const [price, sizes] of [[1.4, 'half,full'], [1.68, 'half,full'], [1.69, 'half'], [1.99, 'half'], [2, ''], [2.4, '']]) assert.equal(kellySizes([pick({ decimalOdds: price })]).join(), sizes, String(price));
  for (const items of [[], [alt('A')], [pick({ decimalOdds: null })], [pick({ decimalOdds: 1.4, oddsStale: true })]]) assert.deepEqual(kellySizes(items), []);
});

test('the ladder slip shows three coin boxes, the Kelly tag in the header, and no moved notes', () => {
  const src = readFileSync(new URL('../site/court-kings/slip-drawer.js', import.meta.url), 'utf8');
  assert.match(src, /LADDER_START_COINS\.map\(c => `<button type="button" class="cks-slip-coin-box/);
  assert.doesNotMatch(src, /<select data-slip-act="start-coins"|These coins come off your balance|Every member can see your ladder picks/);
  assert.ok(src.indexOf('ck-slip-kelly-badge') < src.indexOf('<div class="cks-slip-title">'), 'Kelly tag comes first in the header');
  assert.match(readFileSync(new URL('../site/info.html', import.meta.url), 'utf8'), /These coins come off your balance\. A miss ends the ladder\./);
});
test('the slip heading shows only the basketball, with no crown beside it (owner, 27 Dec 2026)', async () => {
  const { readFileSync } = await import('node:fs'); const js = readFileSync(new URL('../site/court-kings/slip-drawer.js', import.meta.url), 'utf8'), at = js.indexOf('<strong>Court Kings Slip</strong>');
  assert.ok(at > 0); assert.doesNotMatch(js.slice(at - 260, at), /♛/);
});

test('the slip keeps only the saved amount and balance, with no extra lines (owner, 28 Dec 2026)', async () => {
  const { readFileSync } = await import('node:fs');
  const js = readFileSync(new URL('../site/court-kings/slip-drawer.js', import.meta.url), 'utf8');
  assert.match(js, /Saved to Pro Bettor: \$\{r\.acknowledgedDebitCoins\} Coins at \$\{r\.pick\.odds\}\. Balance \$\{r\.balance\} Coins\.`/);
  assert.doesNotMatch(js, /It settles itself|See it in My Bets|slip is empty\.<|No bookmaker connection|no real-money wager/);
});
