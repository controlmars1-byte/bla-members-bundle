import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { averageMinutes, evaluateTopGroupQualification, freezePregameQualifyingProps, MIN_SEASON_MPG } from '../site/court-kings/top-group.mjs';
import { splitByMinutesRule } from '../site/court-kings/minutes-rule.mjs';
import { getGradedScorecardFromKv, getWeekResults } from '../site/court-kings/scorecard-server.mjs';
import { renderRemovedNote, renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const nowMs = Date.parse('2026-12-27T00:00:00Z'), tipISO = '2026-12-27T03:00:00Z';
const logs = minutes => Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${10 + i}`, stat: 25, minutes }));
const row = over => ({ id: 'p1', player: 'Sample Man', playerKey: 'sample man', team: 'DEN', opp: 'LAL', game: 'DEN @ LAL', gameKey: 'DEN-LAL', tipISO, market: 'pts', side: 'over', line: 15.5, score: 90, dvpRank: 30, rankDelta: 5, verifiedPosition: 'PG', paceL10: { team: 104, opp: 104 }, source: 'BALLDONTLIE',
  zones: Object.fromEntries(['rim', 'paint', 'mid', 'corner3', 'atb3'].map(z => [z, { fga: 20, fgm: 10, oppFgPct: 50, oppRank: 30 }])),
  dvpVerified: { opp: 'LAL', position: 'PG', market: 'pts', season: '2026-27', oppGames: 30, teamsRanked: 30, unscaledRank: 30, scaled: false }, logs: logs(34), ...over });

test('average minutes: season first, recent games only without it, unknown stays unknown', () => {
  assert.equal(MIN_SEASON_MPG, 27);
  assert.equal(averageMinutes({ nbaStats: { seasonMpg: 20.6 }, logs: logs(40) }), 20.6);
  assert.equal(averageMinutes({ logs: logs(31) }), 31);
  assert.equal(averageMinutes({ logs: logs(31).slice(0, 2) }), null);
  assert.equal(averageMinutes({}), null);
  assert.equal(evaluateTopGroupQualification({ logs: logs(null) }).minutesOk, false);
});

test('Elite is saved at 27.0 and over only, from the season average', () => {
  const freeze = (mpg, existingStore = null, over = {}) => freezePregameQualifyingProps({ existingStore, slate: { props: [row(over)] }, nowMs, signalEvaluation: { evaluated: true, idsBySignal: new Map(), mpgById: new Map(mpg === null ? [] : [['p1', mpg]]) } }).entries;
  assert.deepEqual([26.99, 27, 34].map(m => freeze(m).length), [0, 1, 1]);
  assert.equal(freeze(27.456)[0].seasonMpg, 27.46, 'the average is saved with the pick');
  const saved = { slateDate: '2026-12-26', entries: freeze(34) };
  assert.equal(freeze(20, saved).length, 0, 'before tip-off an under-27 player comes off');
  assert.equal(freeze(null, saved, { logs: logs(null) }).length, 1, 'a stats outage does not wipe a saved pick');
});

const entry = (id, player, playerKey) => ({ snapshotKey: 'k' + id, player, playerKey, espnPlayerId: String(id), espnGameId: '401', gameKey: 'OKC-MIN', game: 'OKC @ MIN', market: 'pts', marketLabel: 'Points', side: 'over', line: 10.5, originalScore: 65, signals: ['Queen'], signalsEvaluated: true, queenAltLine: { line: 8.5 } });
const doc = { slateDate: '2026-12-25', entries: [entry(1, 'Jared McCain', 'jared mccain'), entry(2, 'Bennett Stirtz', 'bennett stirtz'), entry(3, 'Derrick Jones Jr.', 'derrick jones jr')] };
const status = { type: { completed: true, state: 'post', name: 'STATUS_FINAL' } };
const fetchImpl = async url => /dates=20261225/.test(url) ? Response.json({ events: [{ id: '401', competitions: [{ status, competitors: [{ homeAway: 'away', team: { abbreviation: 'OKC' }, score: '114' }, { homeAway: 'home', team: { abbreviation: 'MIN' }, score: '107' }] }] }] })
  : /event=401/.test(url) ? Response.json({ boxscore: { players: [{ statistics: [{ keys: ['minutes', 'points'], athletes: [['1', 'Jared McCain', '20'], ['2', 'Bennett Stirtz', '2'], ['3', 'Derrick Jones Jr.', '14']].map(([id, displayName, p]) => ({ athlete: { id, displayName }, stats: ['30', p] })) }] }] } }) : Response.json({ events: [] });

test('25 Dec: under-27 players come out, hits as well as misses, and the page says so; the saved picks are untouched', async () => {
  const before = JSON.stringify(doc);
  const kv = { get: async k => k.endsWith('index') ? { dates: ['2026-12-25'] } : k.endsWith('2026-12-25') ? doc : null, set: async () => assert.fail('nothing is rewritten') };
  const g = await getGradedScorecardFromKv({ kv, requestedDate: '2026-12-25', fetchImpl, nowMs });
  assert.deepEqual(g.allResults.map(r => r.player), ['Jared McCain']);
  assert.equal(g.signalsBreakdown.Queen.summary.total, 1);
  assert.deepEqual(g.removedAfter, { count: 2, hits: 2, decided: 3 });
  assert.doesNotMatch(JSON.stringify(g), /minutesRule|Stirtz/, 'neither the rule nor the players leave the server');
  const w = await getWeekResults({ kv, fetchImpl, nowMs });
  assert.deepEqual([w.all, w.leftOut], [{ hits: 1, misses: 0 }, { hits: 1, misses: 1 }]);
  assert.equal(JSON.stringify(doc), before);
  const html = renderPropScorecardHtml({ scorecardData: g, week: w });
  assert.match(html, /2 picks were taken out after the games\. Before that: 2 of 3 hit\./); assert.doesNotMatch(html, /27\+? ?min|minutes rule|under 27/i);
  assert.doesNotMatch(html, /Players averaging 27\+ minutes only/); assert.doesNotMatch(html, /earlier results \(.*\) were taken out after the games/);
  assert.equal(html.split('data-week=').length - 1, 4);
});

test('days saved under the rule need no note', () => {
  assert.equal(splitByMinutesRule({ ...doc, slateDate: '2026-12-27' }).leftOut, null);
  assert.equal(renderRemovedNote(undefined), '');
});

test('the way back from a signal always counts the whole day', () => {
  const rows = [{ player: 'A', market: 'pts', side: 'over', line: 1, grade: 'hit', signals: ['King'] }, { player: 'B', market: 'pts', side: 'over', line: 1, grade: 'miss', signals: [] }];
  const html = renderPropScorecardHtml({ selectedSignal: 'King', scorecardData: { slateDate: '2026-12-25', availableDates: ['2026-12-25'], allResults: rows, signalsAvailable: true, signalsBreakdown: { King: { available: true, allResults: [rows[0]], summary: {} } } } });
  assert.match(html, /data-act="scorecard-signal"\s+data-signal="King"[^>]*aria-pressed="true"/); // tapping the active card again goes back to all
  assert.match(readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8'), /if \(state\.scorecardTab === 'all'\) \{ state\.scorecardSignal = ''; state\.scorecardGrade = 'all'; \}/);
});
