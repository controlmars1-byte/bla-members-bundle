import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { slipRow, handRow, entryRow, ownLadderRows, copyRows, copySlipRows, copyUnitRow, groupBets } from '../my-bets.mjs';

const names = { PTS: 'Points' }, leg = (player, lineNum = 20.5) => ({ player, market: 'PTS', side: 'over', lineNum, tipUTC: '2026-12-26T01:00:00Z' });
const slip = (id, legs, status, payoutC = null) => ({ id, legs, odds: 1.5, stakeC: 1000, payoutC, status, createdAt: '2026-12-25T00:00:00Z', settledAt: status === 'open' ? null : '2026-12-26T04:00:00Z' });

test('singles, parlays and ladder picks are My Bets while pending and Results once decided', () => {
  const run = { finished: false, pick: { status: 'PENDING', postedAt: 'p2', level: 2, stake: 160, odds: 1.4, legs: [leg('Ladder Guy')] } };
  const log = [{ postedAt: 'p1', tipUTC: '2026-12-25T01:00:00Z', level: 1, status: 'MISS', odds: null, pickOdds: 1.6, stake: 100, legs: [leg('Old Pick')] }];
  const g = groupBets({ mine: [slipRow(slip('a', [leg('One')], 'open'), names), slipRow(slip('b', [leg('One'), leg('Two')], 'open'), names), slipRow(slip('c', [leg('Won')], 'won', 1500), names), slipRow(slip('d', [leg('Lost')], 'lost', 0), names), entryRow({ trackId: 'T1', label: 'By hand', legs: [], stake: 5, odds: 2, result: 'WON', pnl: 5, date: '2026-12-01' }), handRow({ id: 'pp1', player: 'Hand', market: 'Points', side: 'over', line: 9.5, units: 1, odds: 1.8, result: 'PENDING' }), ...ownLadderRows(run, log, names)] });
  assert.deepEqual(g.mine.map((r) => r.type).sort(), ['Ladder', 'Parlay', 'Single', 'Single']);
  assert.deepEqual(g.done.map((r) => [r.id, r.status, r.pnl]), [['c', 'HIT', 5], ['d', 'MISS', -10], ['own-p1', 'MISS', null], ['T1', 'HIT', 5]]);
  assert.deepEqual(g.mine.find((r) => r.id === 'a').legs, [{ player: 'One', pick: 'Over 20.5 Points' }]);
});

test('a result saved before leg details were kept shows no invented pick', () => {
  assert.deepEqual(ownLadderRows(null, [{ postedAt: 'x', tipUTC: '2026-12-20T00:00:00Z', level: 3, status: 'HIT', odds: 1.5 }], names)[0].legs, []);
});

test('Copy Bets count only from when the member joined', () => {
  const day = (d, date, outcome) => ({ day: d, date, outcome, odds: 1.5, legs: [{ player: 'P' + d, market: 'Points', line: 'Over 9.5' }] });
  const tiffany = { days: [day(5, '2026-12-20', 'HIT'), day(6, '2026-12-23', 'HIT'), day(7, '2026-12-24', 'LOST')], pendingSlot: { day: 8, placeholder: true, legs: [] } };
  assert.deepEqual(copyRows({ target: 'tiffany_ai', targetName: 'Tiffany', joinedAt: '2026-12-22T10:00:00Z', fromDay: 6 }, tiffany, names).map((r) => [r.level, r.status]), [[6, 'HIT'], [7, 'MISS']]);
  assert.deepEqual(copyRows({ target: 'tiffany_ai', joinedAt: '2026-12-22T10:00:00Z' }, tiffany, names).map((r) => r.level), [6, 7]);
  const run = { pick: { status: 'PENDING', postedAt: 'n', level: 2, stake: 900, odds: 1.4, legs: [leg('Now')] } };
  const log = [{ postedAt: 'o', tipUTC: '2026-12-20T00:00:00Z', status: 'HIT', level: 1 }];
  const rows = copyRows({ target: 'm1', targetName: 'Sam', joinedAt: '2026-12-25T00:00:00Z' }, { run, log }, names);
  assert.deepEqual(rows.map((r) => [r.type, r.who, r.status, r.stake]), [['Copy', 'Sam', 'PENDING', null]], "another member's stake is never shown");
  assert.equal(copyRows({ target: 'm1', joinedAt: '2026-12-26T02:00:00Z' }, { run, log }, names).length, 0, 'a game already started is not copied');
});

test('Copy Bets take the singles and two-leg parlays of a copied member, from when copying starts', () => {
  const at = (iso, x) => ({ ...x, createdAt: iso }), f = { target: 'm1', targetName: 'Sam', since: '2026-12-29T00:00:00Z' };
  const slips = [at('2026-12-29T01:00:00Z', slip('a', [leg('One')], 'open')), at('2026-12-29T02:00:00Z', slip('b', [leg('One'), leg('Two')], 'open')), at('2026-12-28T23:00:00Z', slip('c', [leg('Before')], 'open')), at('2026-12-29T03:00:00Z', slip('d', [leg('Won')], 'won', 1500))];
  const rows = copySlipRows(f, { slips }, names);
  assert.deepEqual(rows.map((r) => [r.kind, r.who, r.status, r.stake, r.pnl, r.legs.length]), [['Single', 'Sam', 'PENDING', null, null, 1], ['Parlay', 'Sam', 'PENDING', null, null, 2], ['Single', 'Sam', 'HIT', null, null, 1]], 'no stake or winnings are passed on');
  assert.equal(copySlipRows({ target: 'm1', since: '2026-12-01T00:00:00Z' }, { slips: [at('2026-12-27T00:00:00Z', slip('old', [leg('Old')], 'open'))] }, names).length, 0, 'bets placed before sharing began stay private');
  const g = groupBets({ copy: rows }); assert.equal(g.copy.length, 2); assert.equal(g.done.length, 1);
  const unit = { publishToMembers: true, postedAt: '2026-12-29T01:00:00Z', legs: [leg('Tee')], odds: 1.8 };
  assert.deepEqual(copyUnitRow({ target: 'tiffany_ai', since: '2026-12-29T00:00:00Z' }, unit, names).map((r) => [r.kind, r.status]), [['Single', 'PENDING']]);
  assert.deepEqual([copyUnitRow({ since: '2026-12-29T00:00:00Z' }, { ...unit, publishToMembers: false }, names), copyUnitRow({}, null, names)], [[], []]);
  const box = { }; vm.runInNewContext(readFileSync(new URL('../site/gemini/my-bets.js', import.meta.url), 'utf8'), Object.assign(box, { globalThis: box }));
  assert.match(box.CKMyBets.rowHtml(rows[0]), /<small>Sam · Single<\/small>/); assert.match(box.CKMyBets.rowHtml(rows[1]), /Sam · 2-leg parlay/);
});

test('the pictures only show in a box with no pending bets, and text is escaped', () => {
  const box = { }; vm.runInNewContext(readFileSync(new URL('../site/gemini/my-bets.js', import.meta.url), 'utf8'), Object.assign(box, { globalThis: box }));
  assert.deepEqual([...box.CKMyBets.freshCopies([{ id: 'a', copied: true, unread: true }, { id: 'b', unread: true }, { id: 'c', copied: true, unread: true }, { id: 'd', copied: true, unread: false }], ['c'])].map((i) => i.id), ['a'], 'one alert per new copied bet');
  const row = { type: 'Single', status: 'MISS', legs: [{ player: '<img>', pick: 'Over 1.5' }], odds: 1.5, stake: 10, unit: 'Coins', pnl: -10, at: '2026-12-26T04:00:00Z' };
  assert.match(box.CKMyBets.boxHtml([], 'None', '/a.webp'), /<img class="ckmb-art"/);
  const html = box.CKMyBets.boxHtml([row], 'None', '/a.webp');
  assert.doesNotMatch(html, /<img/); assert.match(html, /&lt;img&gt;/); assert.match(html, /Missed/); assert.match(html, /−10 Coins/);
  assert.match(readFileSync(new URL('../site/index.html', import.meta.url), 'utf8'), /src="\/gemini\/my-bets\.js[^"]*" defer/);
});

test('My Progress boxes: dollar signs, Weekly P&L, and no small text under the numbers', () => {
  const js = readFileSync(new URL('../site/gemini/progress-coins.js', import.meta.url), 'utf8'), info = readFileSync(new URL('../site/info.html', import.meta.url), 'utf8');
  assert.match(js, /tile\("Weekly P&L"/); assert.match(js, /tile\("Bankroll", usd\(/); assert.match(js, /usd\(p\.nextPayout\)/); assert.match(js, /tile\("Weekly hits"/); assert.match(js, /tile\("Weekly missed"/);
  assert.doesNotMatch(js, /My P&L"|ck-prog-note|No results yet|Tiffany AI/);
  assert.match(info, /How My Progress works/); assert.match(info, /The \$ sign means Play Coins\. They have no cash value/);
  assert.match(readFileSync(new URL('../server.mjs', import.meta.url), 'utf8'), /bltPeriodStart\("week", nowMs\)/);
});

test('leaderboards: 10-level strike rate, and weeks in a row in profit', async () => {
  const { ladderStrike, weeksUp } = await import('../site/leaderboard-rank.mjs');
  const hit = (level) => ({ status: 'HIT', level });
  assert.deepEqual(ladderStrike([hit(9), hit(10), { status: 'MISS', level: 3 }, { status: 'VOID', level: 10 }, hit(10)]), { ladderWins: 2, ladderRuns: 3, ladderStrike: 66.7 });
  assert.equal(ladderStrike([hit(3)]).ladderStrike, null, 'a ladder still going is not a result');
  const monday = (ms) => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString(); };
  const now = Date.parse('2026-12-23T00:00:00Z'), at = (day, net) => ({ at: `2026-12-${day}T01:00:00Z`, net });
  assert.equal(weeksUp([at('22', 1), at('15', 3), at('16', -1), at('08', 2), at('01', -5)], monday, now), 3);
  assert.equal(weeksUp([at('22', -1), at('15', 3)], monday, now), 1, 'a week still being played does not end the run');
  assert.equal(weeksUp([at('15', -3), at('08', 9)], monday, now), 0); assert.equal(weeksUp([], monday, now), 0);
});

test('the menu lists Top Prop Results right under Props, in the menu lettering', () => {
  const read = (f) => readFileSync(new URL('../site/gemini/' + f, import.meta.url), 'utf8');
  assert.deepEqual([...read('ck-nav.js').matchAll(/href: "[^"]+", label: "([^"]+)"/g)].map((m) => m[1]).slice(0, 4), ['Props', 'Top Prop Results', 'Challenge Center', 'Leaderboard']);
  assert.match(read('graffiti-art.js'), /"top prop results": "nav-top-prop-results"/); assert.match(read('graffiti-art.css'), /nav-top-prop-results-green\.webp/);
});

test('the Bets panel makes its own section when the app leaves it out, so it never opens empty', () => {
  const js = readFileSync(new URL('../site/gemini/my-bets.js', import.meta.url), 'utf8');
  assert.match(js, /function hostOf\(\)/); assert.match(js, /drawer\.append\(host\)/); assert.doesNotMatch(js, /getElementById\("bla-mybets"\)/);
});
