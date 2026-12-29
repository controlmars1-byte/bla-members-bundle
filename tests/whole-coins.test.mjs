import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../site/' + p, import.meta.url), 'utf8');
const mod = { exports: {} };
vm.runInNewContext(read('gemini/ladder-hud.js'), { module: mod, window: {}, globalThis: {} });
const { whole, hudModel } = mod.exports;

test('Play Coins show as whole numbers; the model and the ledger keep the exact amount', () => {
  assert.equal(whole('1,053.17 coins'), '1,053 coins');
  assert.equal(whole('+84.60 coins'), '+85 coins');
  assert.equal(whole('\u221212.40 coins'), '\u221212 coins');
  assert.equal(whole('+0.00 coins'), '0 coins');
  assert.equal(whole('Unavailable'), 'Unavailable');
  assert.equal(hudModel({ official: null, follow: { startCoins: 50, coins: 78.13, wins: 1, currentLevel: 2 } }).profit, '+28.13 coins', 'the model is unchanged');
});

test('every rounded figure keeps its exact amount in the hover text', () => {
  assert.match(read('gemini/ck-leaderboard-preview.js'), /title="\$\{exact\} Play Coins">\$\{Math\.round\(n\)/);
  assert.match(read('gemini/my-coins.js'), /title = num\(value\) \+ " Play Coins"/);
  assert.doesNotMatch(read('gemini/my-coins.js'), /data-coins-list|Recent activity|balance " \+ num\(t\.next\)/, 'Settings no longer paints a Recent activity list');
  assert.match(read('challenge-center.html'), /el\.title = 'Exact: ' \+ exact/);
  for (const f of ['gemini/bot.js', 'gemini/challenge-ladder.js']) assert.match(read(f), /toFixed\(2\)\)\} Play Coins">/);
});
