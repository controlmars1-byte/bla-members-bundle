import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveOfficialFinalsForDate, attachScorecardContext, getGradedScorecardFromKv } from '../site/court-kings/scorecard-server.mjs';
import { gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
import { analyzeStamps } from '../site/court-kings/scorecard-stamps.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
import { exactSeconds, quarterRecords, createBdlQuarterMinutes } from '../bdl-quarter-minutes.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const keys = ['minutes', 'points', 'rebounds', 'assists'];
const team = (abbr, homeAway, score) => ({ homeAway, team: { abbreviation: abbr }, score: String(score) });
let day = 10;
// One finished game: `sb` is the scoreboard score, `box` what the event's own box-score header says.
async function finals({ sb = [100, 121], box = sb, completed = true, headerId = '401000001', slateDate = null } = {}) {
  const date = slateDate || `2026-11-${day++}`;
  const comp = s => [team('DEN', 'away', s[0]), team('LAL', 'home', s[1])];
  const type = { state: completed ? 'post' : 'in', completed, name: completed ? 'STATUS_FINAL' : 'STATUS_IN_PROGRESS' };
  const fetchImpl = async url => ({ ok: true, json: async () => String(url).includes('scoreboard')
    ? { events: [{ id: '401000001', date: date + 'T22:00:00Z', competitions: [{ status: { type }, competitors: comp(sb) }] }] }
    : { header: { id: headerId, competitions: [{ id: headerId, status: { type }, competitors: comp(box) }] },
        boxscore: { players: [{ statistics: [{ keys, athletes: [
          { athlete: { id: '11', displayName: 'Hit Man' }, stats: ['30', '25', '5', '5'] },
          { athlete: { id: '12', displayName: 'Miss Man' }, stats: ['28', '9', '5', '5'] },
          { athlete: { id: '13', displayName: 'Push Man' }, stats: ['28', '15', '5', '5'] },
          { athlete: { id: '14', displayName: 'Dnp Man' }, didNotPlay: true, stats: [] }] }] }] } } });
  return { date, map: await resolveOfficialFinalsForDate(date, { fetchImpl }), fetchImpl };
}
const entry = (id, name, over = {}) => ({ publicSettledEligible:true, snapshotKey: 'k' + id, player: name, playerKey: name.toLowerCase(), espnPlayerId: String(id), espnGameId: '401000001',
  gameKey: 'DEN-LAL', game: 'DEN @ LAL', market: 'pts', marketLabel: 'Points', side: 'over', line: 15, originalScore: 70, signals: ['King'], signalsEvaluated: true, ...over });
const store = { slateDate: '2026-12-01', entries: [entry(11, 'Hit Man'), entry(12, 'Miss Man'), entry(13, 'Push Man'), entry(14, 'Dnp Man')] };
const ghost = { gameId: '401000001', playerId: '12', q1ToQ3Seconds: 1680, q4Seconds: 0, source: 'balldontlie_box_quarter' };
const quarters = new Map([['401000001', new Map([['12', ghost]])]]);

test('20+ stamps misses only; hits are never stamped; 19 stamps nothing; the full record never moves', async () => {
  for (const [sb, stamped] of [[[100, 120], true], [[120, 100], true], [[100, 119], false]]) {
    const { map } = await finals({ sb });
    const before = gradeScorecardSnapshot(store, map);
    const after = attachScorecardContext(before, map);
    assert.deepEqual(after.summary, before.summary);
    assert.deepEqual(after.allResults.map(r => [r.grade, r.finalStat, r.line, r.originalScore]), before.allResults.map(r => [r.grade, r.finalStat, r.line, r.originalScore]));
    const a = analyzeStamps(after.allResults);
    const flag = g => a.flags(after.allResults.find(r => r.grade === g)).blowout;
    assert.equal(flag('hit'), null, 'a hit is never stamped, even in a blowout');
    assert.equal(flag('miss'), stamped ? 20 : null, 'only misses are stamped in a blowout');
    assert.equal(flag('void'), null, 'a player who did not play is not stamped');
    assert.deepEqual([a.raw.hits, a.raw.misses, a.raw.hitRatePct], [1, 1, 50]);
    assert.deepEqual([a.excluded.hits, a.excluded.misses, a.analyticNonBlowout.decided], stamped ? [1, 1, 0] : [0, 0, 2]);
  }
});

test('the margin fails closed unless both official sources agree on the same finished event', async () => {
  for (const bad of [{ box: [100, 119] }, { headerId: '401999999' }, { sb: ['', 121] }, { sb: ['0', 121] }]) {
    const { map } = await finals(bad);
    const a = analyzeStamps(attachScorecardContext(gradeScorecardSnapshot(store, map), map).allResults);
    assert.equal(a.blowoutGames, 0, JSON.stringify(bad));
    assert.equal(a.missingMarginCount, 2);
  }
  const { map: live } = await finals({ completed: false });
  assert.equal(analyzeStamps(attachScorecardContext(gradeScorecardSnapshot(store, live), live).allResults).raw.pending, 4);
  // A row saved against another event or matchup never borrows this game's score.
  const { map } = await finals();
  for (const wrong of [{ espnGameId: '401000002' }, { gameKey: 'LAL-DEN' }]) {
    const doc = { ...store, entries: [entry(11, 'Hit Man', wrong)] };
    assert.equal(attachScorecardContext(gradeScorecardSnapshot(doc, map), map).allResults[0].verifiedScore, undefined);
  }
  // A text label alone is never read as a verified score.
  assert.equal(analyzeStamps([{ snapshotKey: 'x', grade: 'hit', finalScoreLabel: 'DEN 90 - LAL 130' }]).blowoutGames, 0);
});

test('page: both stamps can share a card, text stays, counts and method are stated, signals use the same rule', async () => {
  const { map } = await finals();
  const data = attachScorecardContext(gradeScorecardSnapshot(store, map), map, quarters);
  for (const selectedSignal of ['', 'King']) {
    const html = renderPropScorecardHtml({ scorecardData: data, tab: 'all', selectedSignal });
    const card = html.split('<article').find(x => x.includes('Miss Man'));
    assert.match(card, /cks-stamps is-both/);
    assert.match(card, /stamp-blowout\.webp[\s\S]*stamp-q4-ghosted\.webp/);
    for (const text of ['Miss Man', 'Over 15', 'Final: 9', 'MISS', 'won by 21', '0:00 in the 4th quarter']) assert.ok(card.includes(text), text);
    assert.equal(html.split('data-stamp="blowout"').length - 1, 1, 'only the miss is stamped');
    assert.match(html, /data-testid="ck-scorecard-hitrate"[^>]*>50\.0%/, 'the main hit rate is still the raw one');
    assert.match(html, /ck-live-rate">50\.0%[\s\S]*ck-live-hits">1 hit<[\s\S]*ck-live-misses">1 miss</);
    assert.doesNotMatch(html, /Blowout-adjusted|Without blowouts/, 'the old box is gone');
  }
  assert.doesNotMatch(read('site/court-kings/scorecard-stamps.mjs'), /sportsbook|injur|benched|rigged|refund/i, 'no motive or cause is claimed');
});

// ── Fourth-quarter minutes ──
const g = { id: 9, a: 1, h: 2, date: '2026-12-01', season: 2026, period: 4 };
const identity = { away: 'DEN', home: 'LAL', players: [{ id: '12', name: 'miss man', team: 'LAL' }] };
const row = (id, min, last = 'P' + id) => ({ player: { id, first_name: id === 50 ? 'Miss' : 'X', last_name: id === 50 ? 'Man' : last }, team: { id: 2 }, min,
  game: { id: 9, date: g.date, season: 2026, home_team_id: 2, visitor_team_id: 1 } });
const five = [61, 62, 63, 64, 65].map(i => row(i, '12:00'));
const seconds = (full, fourth, over = {}) => quarterRecords({ espnGameId: '401000001', identity, game: { ...g, ...over }, full, fourth }).get('12')?.q4Seconds;

test('ghosted needs exact proof of zero seconds; everything short of proof stays unknown', () => {
  assert.deepEqual([exactSeconds('0:00'), exactSeconds('07:32'), exactSeconds('0'), exactSeconds('30'), exactSeconds(null), exactSeconds('')], [0, 452, null, null, null, null]);
  const full = [row(50, '28:00')];
  assert.equal(seconds(full, [row(50, '0:00')]), 0);
  assert.equal(seconds(full, five), 0, 'team-mates fill every second of the quarter');
  assert.equal(seconds(full, [row(50, '0:01')]), 1);
  assert.equal(seconds(full, [row(50, '0')]), undefined, 'a rounded zero is not proof');
  assert.equal(seconds(full, five.slice(1)), undefined, 'a missing row is not proof');
  assert.equal(seconds([row(50, '28')], [row(50, '0:00')]), undefined, 'rounded total');
  assert.equal(seconds(full, [row(50, '0:00')], { period: 5 }), undefined, 'overtime');
  assert.equal(seconds(full, [row(50, '0:00'), row(50, '1:00')]), undefined, 'duplicate rows');
  assert.equal(seconds([row(50, '28:00'), { ...row(51, '5:00'), game: { id: 8 } }], five), undefined, 'mixed games');
});

test('the reader uses official IDs, asks once per finished game and gives nothing when a source fails', async () => {
  const calls = [];
  const summary = { header: { id: '401000001', competitions: [{ id: '401000001', date: '2026-12-01T03:00Z', competitors: [team('DEN', 'away', 90), team('LAL', 'home', 120)] }] } };
  const make = (over = {}) => createBdlQuarterMinutes('k', { request: async url => {
    const u = String(url); calls.push(u);
    const body = u.includes('espn') ? summary : u.includes('/v1/games') ? { data: [{ id: 9, date: '2026-12-01', datetime: '2026-12-01T03:00:00Z', season: 2026, postponed: false, status_state: 'final', period: 4,
      visitor_team: { id: 1, abbreviation: 'DEN' }, home_team: { id: 2, abbreviation: 'LAL' }, ...over }], meta: {} } : { data: five, meta: {} };
    return { ok: true, json: async () => body };
  } });
  const reader = make();
  await reader(['401000001', '401000001', 'bad']); await reader(['401000001']);
  assert.equal(calls.length, 4, 'identity, schedule, full game and fourth quarter, then cached');
  assert.ok(calls.some(u => /period=4/.test(u)) && calls.some(u => /period=0/.test(u)));
  assert.equal((await make({ status_state: 'in_progress' })(['401000001'])).size, 0);
  assert.equal((await createBdlQuarterMinutes('k', { request: async () => { throw new Error('down'); } })(['401000001'])).size, 0);
  assert.equal((await createBdlQuarterMinutes('', { request: async () => assert.fail('no key, no call') })(['401000001'])).size, 0);
  // A quarter source that breaks never breaks the results page.
  const { date, fetchImpl } = await finals();
  const kv = { get: async k => (k.endsWith('index') ? { dates: [date] } : { ...store, slateDate: date }), set: async () => {} };
  const out = await getGradedScorecardFromKv({ kv, requestedDate: date, fetchImpl, quarterMinutes: () => { throw new Error('down'); } });
  assert.deepEqual([out.ok, out.summary.hits, out.allResults[0].verifiedScore.finalMargin], [true, 1, 21]);
});

test('guest results retain cached verified stamps without network or snapshot writes', async () => {
 const {date}=await finals();
 const kv={get:async k=>k.endsWith('index')?{dates:[date]}:{...store,slateDate:date},set:async()=>assert.fail('guest snapshot write')};
 const data=await getGradedScorecardFromKv({kv,requestedDate:date,cachedOnly:true,fetchImpl:async()=>assert.fail('guest provider lookup'),quarterMinutes:()=>quarters});
 const projected=guestSettledScorecard(data);
 assert.deepEqual(projected.allResults.map(x=>x.grade).sort(),['hit','miss']);
 const a=analyzeStamps(projected.allResults);
 assert.equal(a.blowoutGames,1);
 assert.equal(a.flags(projected.allResults.find(x=>x.grade==='miss')).ghosted,true);
 assert.equal(a.raw.hitRatePct,50);
 const cold=await getGradedScorecardFromKv({kv,requestedDate:'2026-12-30',cachedOnly:true,fetchImpl:async()=>assert.fail('cold guest provider lookup')});
 assert.equal(guestSettledScorecard(cold).allResults.length,0);
});

test('scope: only the results page uses the stamps; settlement, Ladder and Coins do not', () => {
  for (const f of ['site/ladder-auto-settle.mjs', 'site/court-kings/top-group.mjs', 'site/court-kings/board.js', 'site/gemini/my-coins.js']) {
    assert.doesNotMatch(read(f), /blowout-analytics|scorecard-stamps|verifiedScore|quarterRecord/, f);
  }
  const server = read('server.mjs');
  assert.equal(server.split('quarterMinutes: ckQuarterMinutes').length - 1, 1);
  // Both guest views share a single cache-only day reader.
  assert.equal(server.split('quarterMinutes: ckCachedQuarterMinutes').length - 1, 1);
  assert.match(server, /const readDay = requestedDate => [^;]*getGradedScorecardFromKv\(\{[^}]*cachedOnly: true, quarterMinutes: ckCachedQuarterMinutes\s*\}\)/);
  for (const reader of ['newestCompletedGuestScorecard', 'guestSignalRecords']) {
    assert.equal(server.split('await ' + reader + '(kv2, dates, readDay,').length - 1, 1);
  }
  assert.doesNotMatch(server, /blowout/i);
});

test('ghosted leaves only its own labelled number, on Top Prop Results only, hits and misses alike', async () => {
  const { map } = await finals({ sb: [100, 110] });
  const both = new Map([['401000001', new Map([['11', { ...ghost, playerId: '11' }], ['12', ghost]])]]);
  for (const [q, hits, decided, rate] of [[quarters, 1, 1, 100], [both, 0, 0, null]]) {
    const data = attachScorecardContext(gradeScorecardSnapshot(store, map), map, q);
    const a = analyzeStamps(data.allResults);
    assert.deepEqual([a.alsoGhosted.hits, a.alsoGhosted.decided, a.alsoGhosted.hitRatePct], [hits, decided, rate]);
    assert.deepEqual([a.raw.hits, a.raw.misses, a.analyticNonBlowout.decided], [1, 1, 2], 'full record and blowout view do not move');
    const page = selectedSignal => renderPropScorecardHtml({ scorecardData: data, tab: 'all', selectedSignal });
    assert.match(page(''), /ck-scorecard-hitrate"[^>]*>50\.0%/);
  }
});

test('a cold guest retains an archived Queen result without a member visit', async () => {
  const date = '2026-12-28';
  const now = Date.parse('2026-12-29T12:00:00Z');
  const { fetchImpl } = await finals({ slateDate: date });
  const { archiveRecentGuestScorecards } = await import('../site/court-kings/scorecard-server.mjs?archiver');
  const cold = await import('../site/court-kings/scorecard-server.mjs?cold');
  const { guestSignalRecords, newestCompletedGuestScorecard } = await import('../site/court-kings/guest-settled-view.mjs');
  const values = new Map([
    ['court-kings/scorecard/v1/index', {dates:[date]}],
    ['court-kings/scorecard/v1/' + date, {slateDate:date, entries:[
      entry(11, 'Hit Man', {signals:['Queen'], queenRule:true, queenAltLine:{line:10.5}})
    ]}]
  ]);
  const kv = { get: async k => values.get(k), set: async (k,v) => values.set(k, structuredClone(v)) };
  const read = requestedDate => cold.getGradedScorecardFromKv({kv, requestedDate, nowMs:now, cachedOnly:true, fetchImpl:assert.fail});
  const tally = () => guestSignalRecords(kv,[date],read,()=>[]);
  assert.equal((await tally()).queen.hits,0);
  await archiveRecentGuestScorecards(kv,now,fetchImpl);
  assert.equal((await tally()).queen.hits,1);
  assert.equal((await newestCompletedGuestScorecard(kv,[date],read)).signalsBreakdown.Queen.summary.hits,1);
  await archiveRecentGuestScorecards(kv,now,assert.fail);
});
