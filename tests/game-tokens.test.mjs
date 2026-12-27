// Straight Shot tokens: the site adds them up from the shots, with the same rules the game shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playTokens, emptyTokens, seatsOf, rankTokens } from '../game-tokens.mjs';
const T0 = 1798300000000, seat = (level) => [{ key: 'follow:a@x', level }], G = (n) => ['g', n, 'follow:a@x'], shots = (kind, n = 1) => Array.from({ length: n }, () => ['s', kind]);
const run = (events, level = 10, from = null, at = T0) => playTokens(from, events, seat(level), at);
test('each game pays what its rules say, and first-try prizes are paid once', () => {
  assert.equal(run([G(1), ...shots('swish', 3), ['s', 'brick']]).tokens, 30);
  assert.equal(run([G(2), ['b'], ...shots('swish', 3), ['e'], ['s', 'roll'], ['b'], ['s', 'swish']]).tokens, 300 + 10 + 10);
  assert.equal(run([G(3), ['s', 'step'], ['s', 'step'], ['s', 'swish']]).tokens, 1000 + 50);
  assert.equal(run([G(4), ['s', 'bank'], ['s', 'swish']]).tokens, 25);
  assert.equal(run([G(5), ...shots('swish', 6)]).tokens, 110);
  assert.equal(run([G(6), ['s', 'wall'], ['s', 'roll']]).tokens, 100);
  assert.equal(run([G(7), ['s', 'swish'], ['s', 'chest'], ['s', 'chest']]).tokens, 110, 'the chest opens again only after another basket');
  assert.equal(run([G(8), ['s', 'rebound']]).tokens, 50);
  assert.equal(run([G(9), ['s', 'swish'], ['s', 'swish']]).tokens, 110);
  assert.equal(run([G(10), ...shots('swish', 5)]).tokens, 1000 + 30 + 100);
  const again = run([G(10), ['s', 'swish']], 10, run([G(10), ['s', 'swish']])); assert.equal(again.tokens, 1010, 'picking the game again does not give the big one again');
});
test('locked games, shots from another game and made-up totals are ignored', () => {
  assert.equal(run([G(6), ['s', 'wall']], 5).tokens, 0); assert.equal(run([G(1), ['s', 'wall'], ['s', 'chest'], ['s', 'rebound'], ['s', 'step'], ['s', 'jackpot']]).tokens, 0);
  assert.equal(playTokens(null, [['g', 6, 'someone-else'], ['s', 'wall'], ['s', 'swish']], [], T0).tokens, 10, 'with no ladder only the first game counts');
  assert.equal(run([['tokens', 999999], { tokens: 5 }, null, ['s'], ['g', 'x']]).tokens, 0);
});
test('shots can only count as fast as the game can be played', () => {
  let s = run([G(6), ...shots('wall', 79)]); assert.equal(s.tokens, 6000, 'a full bucket is 60 shots');
  s = run(shots('wall', 80), 10, s, T0 + 5000); assert.equal(s.tokens, 6500, 'then about one a second');
  assert.ok(run([G(2), ['b'], ...shots('swish', 40)]).tokens <= 20 * 100 + 20 * 10);
});
test('ladders are named and levelled the same way as on the court; the board ranks by tokens', () => {
  assert.deepEqual(seatsOf([{ target: 'tiffany_ai', joinedAt: 'j', joinedAtLevel: 4, wins: 3 }], { level: 2, entryId: 'e' }), [{ key: 'follow:tiffany_ai@j', level: 7 }, { key: 'own@e', level: 2 }]);
  assert.deepEqual(rankTokens([{ name: 'B', tokens: 5, best: 1 }, { name: 'A', tokens: 9, best: 1 }, { name: 'C', tokens: 0, best: 0 }]).map((r) => [r.name, r.rank]), [['A', 1], ['B', 2]]);
  assert.equal(emptyTokens().tokens, 0);
});
test('tokens never touch Play Coins, and the page sends shots, not totals', () => {
  const server = readFileSync(new URL('../game-tokens.mjs', import.meta.url), 'utf8'), page = readFileSync(new URL('../site/gemini/token-board.js', import.meta.url), 'utf8');
  assert.doesNotMatch(server, /blt|bankroll|kv/i); assert.doesNotMatch(page, /bankroll|ck:coins-change|\/api\/(?!ladder\/tokens)/); assert.match(page, /JSON\.stringify\(\{ events \}\)/);
});
test('names on the board are made safe', () => {
  const w = {}; new Function('window', 'document', readFileSync(new URL('../site/gemini/token-board.js', import.meta.url), 'utf8'))(w, undefined);
  const html = w.CKTokenBoard.rows({ me: { rank: 14, tokens: 5 }, players: 20, top: [{ rank: 1, id: 'ck:u1', name: '<img src=x>', tokens: 12345 }] });
  assert.doesNotMatch(html, /<img src=x>/); assert.match(html, /12,345/); assert.match(html, /profile\?member=ck%3Au1/); assert.match(html, /number 14 of 20/);
});
test('the board frame scales evenly: every edge is a share of its width, never fixed pixels', () => {
  const css = readFileSync(new URL('../site/gemini/street-arena.css', import.meta.url), 'utf8'), frame = css.match(/\.tb-frame\{[^}]*\}/)[0];
  assert.match(css, /\.tb\{container-type:inline-size/); assert.doesNotMatch(frame.match(/border-width:[^;]*;border-image:[^;]*;/)[0], /\dpx/);
});
