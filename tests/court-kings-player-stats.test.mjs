import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  LEADERBOARD_MARKETS,
  buildLowPer36Lookup,
  buildPlayerStatsFilterContext,
  computeFullProductionRanks,
  computeRecentAppearances,
  computeSeasonLeaders,
  createPlayerMatcher,
  evaluatePlayer3pa,
  evaluatePlayerLast10Ra,
  evaluatePlayerRole,
  evaluateToughMatchup,
  formatMpgDisplay,
  labelYear,
  regularSeason,
  seasonRankLabel,
  SEASON_RANK_PRESETS,
  computePerGameLeaders,
} from '../site/court-kings/player-stats.mjs';
import {
  createPlayerStatsService,
  nbaGameLogsUrl,
  nbaTotalsUrl,
  parseNbaGameLogs,
  parseNbaTotals,
} from '../site/court-kings/nba-stats-server.mjs';
import { computeFractionalKelly, rankCourtKingsBoard, scorePropRow } from '../site/court-kings/scoring.mjs';

const SEASON = '2026-27';
const DAY = new Date('2026-12-17T01:00:00Z');
const HEADERS = [
  'PLAYER_ID', 'PLAYER_NAME', 'TEAM_ABBREVIATION',
  'GP', 'MIN', 'PTS', 'REB', 'AST', 'FG3M', 'FG3A', 'FG3_PCT', 'STL', 'BLK',
];
const LOG_HEADERS = [
  'SEASON_YEAR', 'PLAYER_ID', 'GAME_ID', 'GAME_DATE', 'WL', 'MIN', 'REB', 'AST',
];

const CLUBS = 'ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' ');

const makeTotalsPayload = (rowSet, last = 0, headers = HEADERS) => ({
  parameters: {
    LeagueID: '00',
    Season: SEASON,
    SeasonType: 'Regular Season',
    PerMode: 'Totals',
    MeasureType: 'Base',
    LastNGames: last,
    TeamID: 0,
  },
  resultSets: [{ name: 'LeagueDashPlayerStats', headers, rowSet }],
});

const makeLogsPayload = rowSet => ({
  parameters: {
    LeagueID: '00',
    SeasonYear: SEASON,
    SeasonType: 'Regular Season',
    PerMode: 'Totals',
    MeasureType: 'Base',
  },
  resultSets: [{ name: 'PlayerGameLogs', headers: LOG_HEADERS, rowSet }],
});

const PLAYERS = Array.from({ length: 65 }, (_, idx) => {
  const id = idx + 1;
  const gp = 10 + (id % 15);
  const fg3m = (id * 7) % 45;
  const fg3a = fg3m * 3 + (id % 9);
  return {
    id,
    name: `Player ${idx}`,
    team: CLUBS[idx % 30],
    GP: gp,
    MIN: 240 + idx * 5,
    PTS: 420 - idx * 4,
    REB: idx * 5,
    AST: (idx * 23) % 130,
    FG3M: fg3m,
    FG3A: fg3a,
    FG3_PCT: fg3a > 0 ? fg3m / fg3a : null,
    STL: idx % 19,
    BLK: (idx + 3) % 17,
    last5Mpg: 26,
    last5Games: 5,
    last5Complete: true,
    last10Ra: 7.5,
    last10Games: 10,
  };
});

const FORMULAS = {
  PTS: p => p.PTS,
  REB: p => p.REB,
  AST: p => p.AST,
  '3PM': p => p.FG3M,
  PRA: p => p.PTS + p.REB + p.AST,
  PR: p => p.PTS + p.REB,
  PA: p => p.PTS + p.AST,
  RA: p => p.REB + p.AST,
  STL: p => p.STL,
  BLK: p => p.BLK,
};

test('exact 10 Top 50 leaderboards exist without duplicate 3PM preset and rank by season totals with competition ties', () => {
  assert.deepEqual(LEADERBOARD_MARKETS.map(m => m.code), Object.keys(FORMULAS));
  assert.equal(LEADERBOARD_MARKETS.filter(m => m.code === '3PM').length, 1);

  for (const [code, calcTotal] of Object.entries(FORMULAS)) {
    const shuffled = [...PLAYERS].reverse();
    const actual = computeSeasonLeaders(shuffled, code);
    const expected = [...PLAYERS]
      .sort((a, b) => calcTotal(b) - calcTotal(a) || a.id - b.id)
      .slice(0, 50);

    assert.equal(actual.length, 50, `${code} Top 50 length`);
    assert.deepEqual(actual.map(p => p.id), expected.map(p => p.id), `${code} IDs ordered by total then NBA ID`);
    actual.forEach((row, idx) => {
      assert.equal(row.total, calcTotal(expected[idx]));
      assert.equal(row.average, calcTotal(expected[idx]) / expected[idx].GP);
      const firstTieIdx = expected.findIndex(x => calcTotal(x) === row.total);
      assert.equal(row.rank, firstTieIdx + 1, `${code} competition rank 1,2,2,4`);
    });
  }

  // Opponent defense rank (#1 fewest allowed) vs Player production rank (#1 highest total)
  const fullPtsRanks = computeFullProductionRanks(PLAYERS, 'PTS');
  assert.equal(fullPtsRanks.get(1).rank, 1, 'highest scorer has #1 player production rank');
  assert.equal(fullPtsRanks.get(65).rank, 65, 'lowest scorer has highest numerical production rank');
});

test('side-panel season presets: confirmed order, labels and cutoffs, per game, with Blocks also inside the rebound list', () => {
  assert.deepEqual(SEASON_RANK_PRESETS.map(p => p.label), [
    'Top 50 Points, Rebounds & Assists', 'Top 50 Points & Rebounds', 'Top 50 Point Scorers', 'Top 50 Points & Assists', 'Top 30 Assists & Rebounds',
    'Top 30 Rebounders', 'Top 20 Assists', 'Top 20 Three-Pointers Made', 'Top 10 Steals', 'Top 15 Blocks']);
  for (const p of SEASON_RANK_PRESETS) assert.ok(p.label.startsWith(`Top ${p.top} `) && !/\d{4}/.test(p.label));
  // Per game, not totals: fewer games but a higher average ranks first; equal averages share a rank.
  const mk = (id, GP, avg) => ({ id, GP, PTS: avg * GP, REB: avg * GP, AST: avg * GP, FG3M: avg * GP, STL: avg * GP, BLK: avg * GP });
  assert.deepEqual(computePerGameLeaders([mk(1, 40, 10), mk(2, 5, 20), mk(3, 10, 10), mk(4, 0, 99)], 'PTS').map(p => [p.id, p.rank]), [[2, 1], [1, 2], [3, 2]]);
  const players = Array.from({ length: 80 }, (_, i) => mk(i + 1, 10, 80 - i));
  for (const { code, top } of SEASON_RANK_PRESETS) assert.equal(computePerGameLeaders(players, code).length, top, code);
  // Blocks: shot blockers ranked 1-15 first, then only those who are also top 30 rebounders. Nobody ranked 16th moves up.
  const blockers = players.map(p => ({ ...p, REB: p.id === 2 || p.id === 15 ? 0 : p.REB }));
  assert.deepEqual(computePerGameLeaders(blockers, 'BLK').map(p => p.id), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(computePerGameLeaders(blockers, 'BLK').at(-1).rank, 14);
  assert.deepEqual(computePerGameLeaders([{ id: 1, GP: 5, PTS: 50, REB: null, AST: 10 }], 'PRA'), []);
  assert.deepEqual(computePerGameLeaders(players, 'FGM'), []);
});

test('traded players consolidate once, preserve verified current club when provided, and reject conflicting totals', () => {
  const stintA = [7, 'Traded Guard', 'SAS', 10, 260, 120, 40, 51, 22, 60, 0.367, 7, 2];
  const stintB = [7, 'Traded Guard', 'NYK', 3, 78, 30, 7, 3, 6, 18, 0.333, 4, 0];
  const combinedTot = [7, 'Traded Guard', '2TM', 13, 338, 150, 47, 54, 28, 78, 28 / 78, 11, 2];

  const withTot = parseNbaTotals(makeTotalsPayload([stintA, stintB, stintB, combinedTot]), SEASON);
  const splitOnly = parseNbaTotals(makeTotalsPayload([stintB, stintA, stintA]), SEASON);
  assert.equal(withTot.length, 1);
  assert.equal(splitOnly.length, 1);
  assert.equal(withTot[0].GP, 13);
  assert.equal(withTot[0].PTS, 150);
  assert.equal(splitOnly[0].PTS, 150);
  assert.equal(splitOnly[0].FG3A, 78);
  assert.equal(computeSeasonLeaders(withTot, 'PRA')[0].total, 251);

  const withCurrentTeam = makeTotalsPayload(
    [[...stintA, 1], [...stintB, 1], [7, 'Traded Guard', 'NYK', 13, 338, 150, 47, 54, 28, 78, 28 / 78, 11, 2, 2]],
    0,
    [...HEADERS, 'TEAM_COUNT']
  );
  const parsedCurrent = parseNbaTotals(withCurrentTeam, SEASON);
  assert.equal(parsedCurrent.length, 1);
  assert.equal(parsedCurrent[0].team, 'NYK');
  assert.equal(parsedCurrent[0].GP, 13);

  assert.throws(
    () => parseNbaTotals(makeTotalsPayload([stintA, [...stintA.slice(0, -1), 99]]), SEASON),
    /Conflicting/
  );
});

test('optional FGM comes from the existing Traditional payload and preserves legacy ranks, trades and missing values', () => {
  const headers = [...HEADERS, 'FGM'];
  const first = [7, 'Traded Guard', 'SAS', 10, 260, 120, 40, 51, 22, 60, 0.367, 7, 2];
  const second = [7, 'Traded Guard', 'NYK', 3, 78, 30, 7, 3, 6, 18, 0.333, 4, 0];
  const combined = [7, 'Traded Guard', '2TM', 13, 338, 150, 47, 54, 28, 78, 28 / 78, 11, 2];
  const read = rows => parseNbaTotals(makeTotalsPayload(rows, 0, headers), SEASON)[0];
  const legacy = parseNbaTotals(makeTotalsPayload([first]), SEASON)[0];
  assert.equal(legacy.FGM, null);
  const full = read([[...first, 42], [...second, 10], [...second, 10], [...combined, 52]]);
  assert.equal(full.FGM, 52, 'official combined total is not doubled');
  assert.equal(read([[...first, 42], [...second, 10], [...second, 10]]).FGM, 52, 'sum distinct stints only');
  assert.equal(read([[...first, 42], [...second, null]]).FGM, null, 'missing stint prevents partial total');
  const conflict = read([[...first, 42], [...first, 43]]);
  assert.equal(conflict.FGM, null, 'conflicting optional field is discarded');
  assert.equal(conflict.PTS, legacy.PTS, 'existing points remain available');
  for (const invalid of [null, -1, 3.5, '42', 21]) assert.equal(read([[...first, invalid]]).FGM, null);
  assert.deepEqual(computeSeasonLeaders([full], 'PRA').map(p => p.total), [251]);
  assert.deepEqual(LEADERBOARD_MARKETS.map(m => m.code), Object.keys(FORMULAS), 'no shared leaderboard/filter changes');
});

test('missing statistics never become zeros, partial combos, or false minutes signals', () => {
  const missing = parseNbaTotals(
    makeTotalsPayload([[8, 'Partial Box', 'NYK', 10, null, 100, null, 40, 10, null, null, 0, 0]]),
    SEASON
  );
  assert.equal(missing[0].MIN, null);
  assert.equal(missing[0].REB, null);
  assert.equal(missing[0].FG3A, null);
  assert.equal(computeSeasonLeaders(missing, 'PRA').length, 0);
  assert.equal(computeSeasonLeaders(missing, 'PR').length, 0);
  assert.equal(computeSeasonLeaders(missing, 'STL')[0].total, 0);
  assert.equal(evaluatePlayer3pa(missing[0]).available, false);

  const ctx = buildPlayerStatsFilterContext({
    statsData: { season: SEASON, status: 'fresh', players: missing },
    slate: { props: [{ id: 'p1', player: 'Partial Box', team: 'NYK', market: 'pts', side: 'under', line: 10.5 }] },
    filters: { ...DEFAULT_PLAYER_STATS_FILTERS, underSignals: true },
  });
  const enriched = ctx.enrichRow({ id: 'p1', player: 'Partial Box', team: 'NYK', market: 'pts', side: 'under', line: 10.5 });
  assert.equal(ctx.matchesFilters(enriched), false);
});

test('minutes boundaries (26.9, 27.0, 27.9, 27.999, 28.0, 29.9, 29.999, 30.0) use unrounded math and Under Signals never returns an Over', () => {
  const mpgValues = [26.9, 27.0, 27.9, 27.999, 28.0, 29.9, 29.999, 30.0];
  const boundaryPlayers = mpgValues.map((mpg, i) => ({
    ...PLAYERS[i],
    id: i + 1,
    name: `Boundary ${i + 1}`,
    team: 'BOS',
    GP: 10,
    MIN: mpg * 10,
  }));
  const props = boundaryPlayers.flatMap(p =>
    ['under', 'over'].map(side => ({
      id: `${p.id}-${side}`,
      player: p.name,
      team: 'BOS',
      market: 'pts',
      side,
      line: 14.5,
    }))
  );
  const runFilter = filters => {
    const ctx = buildPlayerStatsFilterContext({
      statsData: { season: SEASON, status: 'fresh', players: boundaryPlayers },
      slate: { props },
      filters: { ...DEFAULT_PLAYER_STATS_FILTERS, ...filters },
    });
    return props.map(pr => ctx.enrichRow(pr)).filter(pr => ctx.matchesFilters(pr));
  };

  // 27+ MPG inclusive: 27.0, 27.9, 27.999, 28.0, 29.9, 29.999, 30.0 -> IDs 2..8
  const min27 = runFilter({ minutesMin: 27 });
  assert.deepEqual([...new Set(min27.map(r => r.nbaStats.nbaPlayerId))], [2, 3, 4, 5, 6, 7, 8]);

  // 30+ MPG inclusive: only 30.0 -> ID 8 (29.999 excluded!)
  const min30 = runFilter({ minutesMin: 30 });
  assert.deepEqual([...new Set(min30.map(r => r.nbaStats.nbaPlayerId))], [8]);

  // Under 28 MPG · Under Signals: strictly < 28 (26.9, 27.0, 27.9, 27.999 -> IDs 1..4) AND never Over
  const underRes = runFilter({ underSignals: true });
  assert.deepEqual(underRes.map(r => r.nbaStats.nbaPlayerId), [1, 2, 3, 4]);
  assert.ok(underRes.every(r => r.side === 'under'), 'Under Signals must never include an Over prop');

  // Overlap: 27.0, 27.9, 27.999 appear in BOTH 27+ MPG and Under Signals
  const both27AndUnder = runFilter({ minutesMin: 27, underSignals: true });
  assert.deepEqual(both27AndUnder.map(r => r.nbaStats.nbaPlayerId), [2, 3, 4]);

  // Display rounding never misrepresents eligibility below 27 / 28 / 30
  assert.equal(formatMpgDisplay(27.999), '27.999');
  assert.equal(formatMpgDisplay(29.999), '29.999');
  assert.equal(formatMpgDisplay(27.96), '27.96');
  assert.equal(formatMpgDisplay(28.0), '28.0');
});

test('Last 5 MPG uses 5 most recent actual player appearances excluding DNPs/missed games, labels 3-4G partial, and marks <3G unavailable', () => {
  // Mandatory exact scenario: [24, DNP, 28, 30, DNP, 26, 32] => 28.0 MPG
  const exactScenario = computeRecentAppearances([
    { MIN: 24, WL: 'W' },
    { MIN: null, status: 'DNP - Coach Decision', dnp: true },
    { MIN: 28, WL: 'L' },
    { MIN: 30, WL: 'W' },
    { MIN: 'DNP', missed: true },
    { MIN: 26, WL: 'W' },
    { MIN: 32, WL: 'L' },
  ]);
  assert.equal(exactScenario.last5Complete, true);
  assert.equal(exactScenario.last5Games, 5);
  assert.equal(exactScenario.last5Mpg, 28.0);

  // Also test parseNbaGameLogs looking back past missed dates
  const logsPayload = makeLogsPayload([
    [SEASON, 501, '0022600107', '2026-12-15T00:00:00', 'W', 24, 5, 4],
    [SEASON, 501, '0022600105', '2026-12-11T00:00:00', 'L', 28, 6, 3],
    [SEASON, 501, '0022600104', '2026-12-09T00:00:00', 'W', 30, 4, 5],
    [SEASON, 501, '0022600102', '2026-12-05T00:00:00', 'W', 26, 7, 2],
    [SEASON, 501, '0022600101', '2026-12-03T00:00:00', 'L', 32, 8, 6],
    // Partial 4-appearance player
    [SEASON, 502, '0022600107', '2026-12-15T00:00:00', 'W', 20, 3, 2],
    [SEASON, 502, '0022600105', '2026-12-11T00:00:00', 'W', 22, 4, 1],
    [SEASON, 502, '0022600103', '2026-12-07T00:00:00', 'L', 24, 2, 3],
    [SEASON, 502, '0022600101', '2026-12-03T00:00:00', 'W', 26, 5, 2],
    // 2-appearance player -> Unavailable
    [SEASON, 503, '0022600107', '2026-12-15T00:00:00', 'W', 18, 2, 1],
    [SEASON, 503, '0022600105', '2026-12-11T00:00:00', 'L', 20, 3, 1],
  ]);
  const parsedLogs = parseNbaGameLogs(logsPayload, SEASON);
  assert.equal(parsedLogs.get(501).last5Mpg, 28.0);
  assert.equal(parsedLogs.get(501).last5Complete, true);

  assert.equal(parsedLogs.get(502).last5Mpg, 23.0);
  assert.equal(parsedLogs.get(502).last5Games, 4);
  assert.equal(parsedLogs.get(502).last5Complete, false);
  assert.equal(parsedLogs.get(502).last5Partial, true);

  assert.equal(parsedLogs.get(503).last5Mpg, null);
  assert.equal(parsedLogs.get(503).last5Complete, false);
});

test('Role Rising, Minutes increasing, Role Falling, Stable Minutes, and Hide Rising from Under Signals obey exact boundaries', () => {
  const mkPlayer = (seasonMpg, last5Mpg, last5Games = 5, gp = 12) => ({
    id: 10, name: 'Role Test', team: 'MIA', GP: gp, MIN: seasonMpg * gp,
    last5Mpg, last5Games, last5Complete: last5Games === 5,
  });

  const rising3 = evaluatePlayerRole(mkPlayer(24.0, 27.0, 5)); // +3.0 exact
  assert.equal(rising3.roleRising, true);
  assert.equal(rising3.warningLabel, 'ROLE RISING');

  const risingCross28 = evaluatePlayerRole(mkPlayer(26.5, 28.2, 5)); // +1.7 but L5 >= 28 while season < 28
  assert.equal(risingCross28.roleRising, true);
  assert.equal(risingCross28.warningLabel, 'ROLE RISING');

  const inc25 = evaluatePlayerRole(mkPlayer(22.0, 24.5, 5)); // +2.5
  assert.equal(inc25.roleRising, false);
  assert.equal(inc25.warningLabel, 'Minutes increasing');
  assert.equal(inc25.stableMinutes, true);

  const falling3 = evaluatePlayerRole(mkPlayer(31.0, 28.0, 5)); // -3.0 exact
  assert.equal(falling3.roleFalling, true);
  assert.equal(falling3.stableMinutes, false);
  assert.equal(falling3.warningLabel, 'Role Falling');

  const partialSurge = evaluatePlayerRole(mkPlayer(20.0, 31.0, 4)); // 4G partial cannot pass as full L5
  assert.equal(partialSurge.isPartialRecent, true);
  assert.equal(partialSurge.isFullLast5, false);
  assert.equal(partialSurge.roleRising, false);
});

test('3PA volume uses FG3A (not FG3M) and enforces 10-game minimum on standard presets plus custom min/max', () => {
  const highVol = { ...PLAYERS[0], id: 1, name: 'High Shooter', team: 'GSW', GP: 12, FG3M: 24, FG3A: 84 }; // 7.0 3PA/G, 2.0 3PM/G
  const lowGames = { ...PLAYERS[1], id: 2, name: 'Short Sample', team: 'BOS', GP: 8, FG3M: 20, FG3A: 64 }; // 8.0 3PA/G but GP=8
  const lowVol = { ...PLAYERS[2], id: 3, name: 'Rim Runner', team: 'CLE', GP: 15, FG3M: 6, FG3A: 30 }; // 2.0 3PA/G
  const pool = [highVol, lowGames, lowVol];
  const props = pool.map(p => ({ id: String(p.id), player: p.name, team: p.team, market: 'fg3m', side: 'over', line: 2.5 }));

  const run3pa = f => {
    const ctx = buildPlayerStatsFilterContext({
      statsData: { season: SEASON, status: 'fresh', players: pool },
      slate: { props },
      filters: { ...DEFAULT_PLAYER_STATS_FILTERS, ...f },
    });
    return props.map(pr => ctx.enrichRow(pr)).filter(pr => ctx.matchesFilters(pr)).map(r => r.id);
  };

  assert.deepEqual(run3pa({ threePaMode: '6.0+' }), ['1']);
  assert.deepEqual(run3pa({ threePaMode: '6.5+' }), ['1']);
  assert.deepEqual(run3pa({ threePaMode: 'under3.5' }), ['3']);
  assert.deepEqual(run3pa({ threePaMode: 'custom', threePaMin: '6.8', threePaMax: '7.5' }), ['1']);
});

test('Tough Matchup requires verified 30-team unscaled coverage, >=10 opp games, exact opponent, position, market, and season', () => {
  const baseProp = {
    id: 'tm-1',
    player: 'Role Wing',
    team: 'BOS',
    opp: 'ORL',
    verifiedPosition: 'SF',
    market: 'pts',
    isScoringMarket: true,
    side: 'under',
    line: 12.5,
    breakdown: { paceAvailable: true, paceChange: -0.4, zonesAvailable: true, zoneWeightedRank: 9.2 },
    dvpVerified: {
      opp: 'ORL',
      position: 'SF',
      market: 'pts',
      season: SEASON,
      oppGames: 14,
      teamsRanked: 30,
      unscaledRank: 5,
      scaled: false,
    },
  };

  assert.equal(evaluateToughMatchup(baseProp, 'standard', SEASON).eligible, true);
  assert.equal(evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, unscaledRank: 9 } }, 'standard', SEASON).eligible, false);
  assert.equal(evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, unscaledRank: 9 } }, 'expanded10', SEASON).eligible, true);
  assert.equal(evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, unscaledRank: 9 } }, 'strict', SEASON).eligible, true);
  assert.equal(
    evaluateToughMatchup({ ...baseProp, breakdown: { ...baseProp.breakdown, zoneWeightedRank: 16.0 } }, 'strict', SEASON).eligible,
    false
  );

  // Partial league scaled to 30 teams MUST fail as unavailable
  const partialTeams = evaluateToughMatchup(
    { ...baseProp, dvpVerified: { ...baseProp.dvpVerified, teamsRanked: 24, scaled: true } },
    'standard',
    SEASON
  );
  assert.equal(partialTeams.eligible, false);
  assert.equal(partialTeams.status, 'unavailable');

  // Fewer than 10 opponent games MUST fail as unavailable
  const lowOppGames = evaluateToughMatchup(
    { ...baseProp, dvpVerified: { ...baseProp.dvpVerified, oppGames: 9 } },
    'standard',
    SEASON
  );
  assert.equal(lowOppGames.eligible, false);
  assert.equal(lowOppGames.status, 'unavailable');

  // Substituted position (F instead of SF) or market (pra instead of pts) or wrong season MUST fail as unavailable
  assert.equal(
    evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, position: 'F' } }, 'standard', SEASON).status,
    'unavailable'
  );
  assert.equal(
    evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, market: 'pra' } }, 'standard', SEASON).status,
    'unavailable'
  );
  assert.equal(
    evaluateToughMatchup({ ...baseProp, dvpVerified: { ...baseProp.dvpVerified, season: '2025-26' } }, 'standard', SEASON).status,
    'unavailable'
  );
});

test('player identity matcher handles diacritics, punctuation, suffixes, and rejects wrong teams, wrong IDs, and ambiguous names', () => {
  const roster = [
    { ...PLAYERS[0], id: 203999, name: 'Nikola Jokić', team: 'DEN' },
    { ...PLAYERS[1], id: 1629023, name: 'P.J. Washington', team: 'DAL' },
    { ...PLAYERS[2], id: 1626171, name: 'Bobby Portis Jr.', team: 'MIA' },
    { ...PLAYERS[3], id: 202710, name: 'Jimmy Butler', team: 'GSW' },
  ];
  const match = createPlayerMatcher(roster);
  assert.equal(match({ player: 'Nikola Jokic', team: 'DEN' })?.id, 203999);
  assert.equal(match({ player: 'PJ Washington', team: 'DAL' })?.id, 1629023);
  assert.equal(match({ player: 'Bobby Portis', team: 'MIA' })?.id, 1626171);
  assert.equal(match({ player: 'Jimmy Butler III', team: 'GS' })?.id, 202710);

  // Wrong team, wrong explicit nbaPlayerId, or TOT suffix-fallback fail closed
  assert.equal(match({ player: 'Bobby Portis', team: 'NYK' }), null);
  assert.equal(match({ player: 'Nikola Jokic', team: 'DEN', nbaPlayerId: 999999 }), null);
  assert.equal(createPlayerMatcher([{ ...roster[2], team: 'TOT' }])({ player: 'Bobby Portis', team: 'MIA' }), null);

  // Ambiguous namesakes on same team fail closed
  const dupMatcher = createPlayerMatcher([roster[2], { ...roster[2], id: 777777 }]);
  assert.equal(dupMatcher({ player: 'Bobby Portis', team: 'MIA' }), null);
});

test('Melbourne calendar label rolls at midnight AEDT while statistical season stays 2026-27 and Today slate preserves league rank', () => {
  const before = new Date('2026-12-31T12:59:59Z');
  const after = new Date('2026-12-31T13:00:00Z');
  assert.equal(labelYear(before), '2026');
  assert.equal(labelYear(after), '2027');
  assert.equal(seasonRankLabel('PTS'), 'Top 50 Point Scorers');
  assert.equal(regularSeason(before), '2026-27');
  assert.equal(regularSeason(after), '2026-27');

  // A player on Melbourne day 2026-12-17 keeps their league rank
  const p13 = PLAYERS[12];
  const slate = {
    games: [
      { gameKey: `${p13.team}-NYK`, away: p13.team, home: 'NYK', tipISO: '2026-12-16T14:00:00Z' }, // 2026-12-17 01:00 AEDT
      { gameKey: 'BOS-MIA', away: 'BOS', home: 'MIA', tipISO: '2026-12-17T15:00:00Z' }, // 2026-12-18 02:00 AEDT
    ],
    props: [
      { id: 'today-13', player: p13.name, team: p13.team, gameKey: `${p13.team}-NYK`, tipISO: '2026-12-16T14:00:00Z', market: 'pts', side: 'over', line: 21.5 },
      { id: 'tmrw-2', player: PLAYERS[1].name, team: 'BOS', gameKey: 'BOS-MIA', tipISO: '2026-12-17T15:00:00Z', market: 'pts', side: 'over', line: 26.5 },
    ],
  };
  const ctx = buildPlayerStatsFilterContext({
    statsData: { season: SEASON, status: 'fresh', players: [PLAYERS[0], { ...PLAYERS[1], team: 'BOS' }, ...PLAYERS.slice(2)] },
    slate,
    filters: { ...DEFAULT_PLAYER_STATS_FILTERS, leaderboard: 'PTS', todayOnly: true },
    now: DAY,
  });
  const matched = slate.props.map(pr => ctx.enrichRow(pr)).filter(pr => ctx.matchesFilters(pr));
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, 'today-13');
  // The preset ranks per game across the whole league, so today's slate never changes the number.
  const perGame = PLAYERS.map(p => p.PTS / p.GP).filter(v => v > p13.PTS / p13.GP).length + 1;
  assert.equal(perGame, 39);
  assert.equal(matched[0].nbaStats.leaderRank, perGame, 'Today slate preserves the league-wide per-game rank');
});

test('Last 10 RA requires 10 verified appearances and Low Per-36 requires 15+ GP, 300+ MIN, and bottom 25% of position cohort', () => {
  const completeRa = evaluatePlayerLast10Ra({ ...PLAYERS[5], GP: 14, REB: 70, AST: 42, last10Ra: 9.4, last10Games: 10 });
  assert.equal(completeRa.available, true);
  assert.equal(completeRa.last10Ra, 9.4);
  assert.ok(Math.abs(completeRa.deltaRa - (9.4 - 8.0)) < 1e-9);

  const partialRa = evaluatePlayerLast10Ra({ ...PLAYERS[5], GP: 9, REB: 45, AST: 27, last10Ra: null, last10Games: 0 });
  assert.equal(partialRa.available, false);

  const posMap = new Map(PLAYERS.slice(0, 8).map(p => [p.id, 'G']));
  const cohort = PLAYERS.slice(0, 8).map((p, i) => ({ ...p, GP: 16, MIN: 360, PTS: (i + 1) * 40 }));
  const per36Map = buildLowPer36Lookup(cohort, 'PTS', posMap);
  assert.equal(per36Map.get(1).isBottom25, true);
  assert.equal(per36Map.get(2).isBottom25, true);
  assert.equal(per36Map.get(3).isBottom25, false);
});

test('server NBA stats service coalesces concurrent calls, caches 6h, respects 429 Retry-After with stale timestamp, and leaves 0-100 scoring untouched', async () => {
  assert.equal(new URL(nbaTotalsUrl(SEASON)).hostname, 'stats.nba.com');
  assert.equal(new URL(nbaGameLogsUrl(SEASON)).hostname, 'stats.nba.com');

  const leaguePayload = makeTotalsPayload(
    PLAYERS.map((p, i) => [p.id, p.name, CLUBS[i % 30], p.GP, p.MIN, p.PTS, p.REB, p.AST, p.FG3M, p.FG3A, p.FG3_PCT, p.STL, p.BLK])
  );
  const logsPayload = makeLogsPayload(
    [0, 1, 2, 3, 4].map(g => [SEASON, 1, `002260000${g}`, `2026-12-1${g}T00:00:00`, 'W', 30, 5, 4])
  );

  let now = +DAY;
  let calls = 0;
  const store = new Map();
  const kv = { get: async k => store.get(k), set: async (k, v) => store.set(k, v) };
  const fetchFn = async url => {
    calls++;
    if (calls <= 2) {
      return url.includes('playergamelogs') ? Response.json(logsPayload) : Response.json(leaguePayload);
    }
    return new Response('', { status: 429, headers: { 'retry-after': '7200' } });
  };

  const svc = createPlayerStatsService({ clock: () => now, fetchFn });
  const [r1, r2, r3] = await Promise.all([svc(kv), svc(kv), svc(kv)]);
  assert.equal(calls, 2, 'concurrent opens coalesce into 1 totals + 1 game-logs request');
  assert.equal(r1.status, 'fresh');
  assert.equal(r2.players.length, 65);
  assert.equal(r3.players[0].last5Mpg, 30);

  // Advance 6 hours -> rate-limited 429 keeps last verified snapshot as stale with original timestamp
  now += 6 * 3600_000;
  const stale = await svc(kv);
  assert.equal(stale.status, 'stale');
  assert.equal(stale.updated, +DAY);

  // Restarted service reads persisted retryAt from kv and does not hammer NBA.com during Retry-After window
  now += 3600_000;
  const afterRestart = await createPlayerStatsService({ clock: () => now, fetchFn })(kv);
  assert.equal(afterRestart.status, 'stale');
  assert.equal(calls, 3);

  // Existing 0-100 scoring & Kelly calculations remain 100% unchanged
  const sampleProp = { market: 'pts', side: 'over', line: 24.5, dvpRank: 28, hits: 7, misses: 3, paceL10: { team: 98, opp: 102 } };
  const scoredBefore = scorePropRow(sampleProp);
  assert.equal(rankCourtKingsBoard([sampleProp], { side: 'Over' })[0].score, scoredBefore.score);
  assert.equal(computeFractionalKelly({ decimalOdds: 2.0, edgePct: 4, fraction: 0.25, bankroll: 1000 }).stake, 10);

  // UI stays integrated inside existing board without a separate Player Stats nav tab
  const boardSrc = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  assert.doesNotMatch(boardSrc, /data-view="stats"/, 'must not create a separate Player Stats navigation tab');
  assert.match(boardSrc, /'Season top players'/);
  assert.doesNotMatch(boardSrc, /How Top 50 works|Regular Season TOTALS|Complete Top 50/);
  assert.match(boardSrc, /Under Signals & tough matchups/);
});
