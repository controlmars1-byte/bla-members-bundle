import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { currentChallengeName, summarizeAiPerformance } from '../site/court-kings/ai-hub.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const noComments = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([;}\s])\/\/ .*$/gm, '$1');

test('no page, script, TV remote or notification shows the old name', () => {
  const pages = readdirSync(new URL('../site/', import.meta.url)).filter(f => f.endsWith('.html')).map(f => `site/${f}`);
  const scripts = ['site/gemini', 'site/court-kings', 'site/foundations', 'site/tv-pairing', 'site/tv-tracker'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url)).filter(f => /\.(m?js|html)$/.test(f)).map(f => `${d}/${f}`));
  for (const f of [...pages, ...scripts, 'site/assets/member-notification-topics.js', 'site/assets/index-e710ec1d32.js', 'site/public-shell.js', 'site/ladder-level-cards.mjs', 'site/ladder-official.mjs']) {
    // Two old labels in the Props slip builder are being changed with the open Props work; no others are allowed.
    if (f === 'site/court-kings/board.js') { assert.ok((noComments(read(f)).match(/rocket ladder/gi) || []).length <= 2, f); continue; }
    assert.doesNotMatch(noComments(read(f)).replace(/\/Rocket Ladder\(\?: Challenge\)\?\/g/g, ''), /rocket ladder|Ladder Challenge Challenge/i, f);
  }
});

test('saved entries keep their words but show and count under the new name', () => {
  assert.equal(currentChallengeName('Rocket Ladder Challenge'), 'Ladder Challenge');
  assert.equal(currentChallengeName('Rocket Ladder level 5 (verified win)'), 'Ladder Challenge level 5 (verified win)');
  const saved = ['Rocket Ladder Challenge', 'Ladder Challenge'].map((challenge, i) => ({ id: String(i), challenge, status: 'pending', unitCoins: 1 }));
  assert.equal(summarizeAiPerformance({ startingCoins: 100, unitCoins: 1, unitPct: 1, hardBudgetCoins: 10 }, saved).rocketCount, 2);
});

test('links, internal names and saved ledger wording are unchanged', () => {
  const server = read('server.mjs');
  assert.equal(server.split('reason: `Rocket Ladder level').length - 1, 2);
  for (const keep of ['ref: "rocket:" + trackId', '`rocket/${id}`', '`rocket/verified/${id}`']) assert.ok(server.includes(keep), keep);
  assert.match(read('site/leaderboard.html'), /id="rocket-leaderboard-header"[\s\S]*data-lb-tab="rocket"/);
  assert.match(read('site/assets/member-notification-topics.js'), /"rocket-challenge": \{ label: "Ladder Challenge updates"/);
});
