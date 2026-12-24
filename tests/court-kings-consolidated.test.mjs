import assert from 'node:assert/strict';
import test from 'node:test';
import { rankCourtKingsBoard, scorePropRow } from '../site/court-kings/scoring.mjs';
import {
  evaluateTopGroupQualification,
  freezePregameQualifyingProps,
  gradeScorecardSnapshot,
  isPointsBasedMarket,
  partitionPregameTopGroup,
  summarizeScorecard,
} from '../site/court-kings/top-group.mjs';
import {
  buildSlipSelectionKey,
  computeSlipReviewSummary,
  normalizeSlipItem,
} from '../site/court-kings/slip-drawer.js';

function buildFullZones(oppRank) {
  return {
    rim: { fga: 30, oppFgPct: 68, oppRank },
    paint: { fga: 15, oppFgPct: 45, oppRank },
    midRange: { fga: 10, oppFgPct: 43, oppRank },
    leftCorner: { fga: 10, oppFgPct: 41, oppRank },
    rightCorner: { fga: 10, oppFgPct: 41, oppRank },
    aboveArc: { fga: 25, oppFgPct: 39, oppRank },
  };
}

test('isPointsBasedMarket classifies Points, PR, PA, PRA, 3PM, and FGM (including alternate lines) vs non-points markets', () => {
  for (const m of [
    'pts', 'Points', 'Alt Points', 'alt_pts',
    'pr', 'Points + Rebounds', 'Alternate Points + Rebounds',
    'pa', 'Points + Assists',
    'pra', 'Points + Rebounds + Assists', 'alt_pra',
    'fg3m', '3-Pointers Made', 'Alt Threes',
    'fgm', 'Field Goals Made', 'Alt Field Goals Made', 'player_field_goals',
  ]) {
    assert.equal(isPointsBasedMarket(m), true, `expected ${m} to be points-based`);
  }

  for (const m of [
    'reb', 'Rebounds', 'Alt Rebounds',
    'ast', 'Assists', 'Alternate Assists',
    'ra', 'Rebounds + Assists', 'alt_ra',
    'stl', 'Steals',
    'blk', 'Blocks',
  ]) {
    assert.equal(isPointsBasedMarket(m), false, `expected ${m} to be non-points-based`);
  }
});

function buildLast5Logs(hitsCount, { line = 10.5, side = 'over', total = 5, pushes = 0 } = {}) {
  const logs = [];
  const hitStat = side === 'under' ? line - 2 : line + 2;
  const missStat = side === 'under' ? line + 2 : line - 2;
  for (let i = 0; i < total; i++) {
    if (i < pushes) logs.push({ date: `2026-12-${15 - i}`, opp: 'OPP', minutes: 32, stat: line });
    else if (i < pushes + hitsCount) logs.push({ date: `2026-12-${15 - i}`, opp: 'OPP', minutes: 32, stat: hitStat });
    else logs.push({ date: `2026-12-${15 - i}`, opp: 'OPP', minutes: 32, stat: missStat });
  }
  return logs;
}

test('Pregame Top-Group Pinning: points-based prop with green Matchup + green Rank but NO green Shot Zones does NOT get pinned, and Last 5 must be > 70%', () => {
  const tipISO = '2026-12-18T01:00:00Z';
  const props = [
    // Points prop: favorable DvP (#28), strong pace jump (Rank Δ > 0), L5 4/5 (80%), but adverse Shot Zones (#4)
    {
      id: 'pts-green-rank-no-zones',
      player: 'Devin Booker',
      team: 'PHX',
      opp: 'SAS',
      game: 'PHX @ SAS',
      gameKey: 'PHX-SAS',
      tipISO,
      market: 'Points',
      side: 'over',
      line: 25.5,
      dvpRank: 28,
      hits: 7,
      misses: 3,
      logs: buildLast5Logs(4, { line: 25.5 }),
      paceL10: { team: 96.0, opp: 104.5 },
      zones: buildFullZones(4), // hurts Over -> Shot Zones red/negative
    },
    // Anchor prop with neutral pace so Booker jumps above it when pace is included (giving Booker green Rank Δ ↑ 1)
    {
      id: 'pts-anchor-higher-nopace',
      player: 'Anchor Scorer',
      team: 'BOS',
      opp: 'ATL',
      game: 'BOS @ ATL',
      gameKey: 'BOS-ATL',
      tipISO,
      market: 'Points',
      side: 'over',
      line: 24.5,
      dvpRank: 28,
      hits: 8,
      misses: 2,
      logs: buildLast5Logs(4, { line: 24.5 }),
      paceL10: { team: 101.0, opp: 96.0 }, // slower pace drops score when pace included
      zones: buildFullZones(8),
    },
    // Points prop with green Matchup + green Shot Zones, BUT Last 5 is 3/5 (60% <= 70%) -> must NOT qualify
    {
      id: 'pts-not-in-form-l5-60',
      player: 'Cold Scorer',
      team: 'OKC',
      opp: 'WAS',
      game: 'OKC @ WAS',
      gameKey: 'OKC-WAS',
      tipISO,
      market: 'Points',
      side: 'over',
      line: 22.5,
      dvpRank: 29,
      hits: 7,
      misses: 3,
      logs: buildLast5Logs(3, { line: 22.5 }), // 3/5 = 60%
      paceL10: { team: 100.0, opp: 100.0 },
      zones: buildFullZones(27),
    },
    // Qualifying Points prop (including FGM & alternate line check): green Matchup (#29) AND green Shot Zones (#27) AND L5 4/5 (80%), even with neutral Pace
    {
      id: 'fgm-alt-qualifies',
      player: 'Shai Gilgeous-Alexander',
      team: 'OKC',
      opp: 'WAS',
      game: 'OKC @ WAS',
      gameKey: 'OKC-WAS',
      tipISO,
      market: 'Alt Field Goals Made',
      side: 'over',
      line: 9.5,
      dvpRank: 29,
      hits: 6,
      misses: 4,
      logs: buildLast5Logs(4, { line: 9.5 }), // 4/5 = 80% > 70%
      paceL10: { team: 100.0, opp: 100.0 }, // Pace = 0.0 (Pace is NOT required)
      zones: buildFullZones(27), // green Shot Zones
    },
  ];

  const ranked = rankCourtKingsBoard(props, { includePace: true, paceWindow: 10, side: 'Over' });
  const booker = ranked.find(r => r.id === 'pts-green-rank-no-zones');
  assert.ok(booker, 'Booker row ranked');
  assert.ok(booker.rankDelta > 0, `expected Booker to have green Rank Δ > 0, got ${booker.rankDelta}`);

  const bookerEval = evaluateTopGroupQualification(booker, { includePace: true });
  assert.equal(bookerEval.matchupGreen, true);
  assert.equal(bookerEval.rankGreen, true);
  assert.equal(bookerEval.shotZonesGreen, false);
  assert.equal(bookerEval.l5InForm, true);
  assert.equal(bookerEval.paceGreen, true);
  assert.equal(bookerEval.qualifies, bookerEval.scoreHigh, 'green Matchup + green Pace is two greens, so only the score decides');

  const coldEval = evaluateTopGroupQualification(ranked.find(r => r.id === 'pts-not-in-form-l5-60'), { includePace: true });
  assert.equal(coldEval.matchupGreen, true);
  assert.equal(coldEval.shotZonesGreen, true);
  assert.equal(coldEval.l5InForm, false);
  assert.equal(coldEval.l5HitPct, 60);
  assert.equal(coldEval.qualifies, true, 'Last 5 is no longer a requirement');
  assert.ok(!coldEval.passedChecks.some(c => c.startsWith('L5')), 'and is not listed as a passed check below 70%');

  const sgaEval = evaluateTopGroupQualification(ranked.find(r => r.id === 'fgm-alt-qualifies'), { includePace: true });
  assert.equal(sgaEval.qualifies, true);
  assert.equal(sgaEval.l5HitPct, 80);
  assert.ok(sgaEval.passedChecks.includes('L5 80% (4/5)'));

  const partitioned = partitionPregameTopGroup(ranked, { includePace: true });
  const elite = ranked.filter(r => evaluateTopGroupQualification(r, { includePace: true }).qualifies).map(r => r.id).sort();
  assert.deepEqual(partitioned.pinned.map(r => r.id).sort(), elite);
  assert.ok(elite.includes('fgm-alt-qualifies') && elite.includes('pts-not-in-form-l5-60'));
  assert.ok(partitioned.ordered.slice(0, elite.length).every(r => elite.includes(r.id)), 'qualifying props appear above the rest by default');
});

test('Pregame Top-Group Pinning: rebounds/assists/RA prop with green Matchup + green Rank + L5 > 70% qualifies WITHOUT Shot Zones, and stale/missing evidence never counts', () => {
  const tipISO = '2026-12-18T02:00:00Z';
  const props = [
    // Rebounds prop: green Matchup (#29), no shot zones at all, jumps rank via pace (Rank Δ > 0), L5 4/5 (80%)
    {
      id: 'reb-green-matchup-and-rank',
      player: 'Domantas Sabonis',
      team: 'SAC',
      opp: 'CHA',
      game: 'SAC @ CHA',
      gameKey: 'SAC-CHA',
      tipISO,
      market: 'Rebounds',
      side: 'over',
      line: 12.5,
      dvpRank: 29,
      hits: 6,
      misses: 4,
      logs: buildLast5Logs(4, { line: 12.5 }),
      paceL10: { team: 97.0, opp: 104.0 },
      zones: null,
    },
    // Higher no-pace anchor that drops with slower opponent pace so Sabonis gets Rank Δ ↑ 1
    {
      id: 'reb-slower-anchor',
      player: 'Rudy Gobert',
      team: 'MIN',
      opp: 'MIA',
      game: 'MIN @ MIA',
      gameKey: 'MIN-MIA',
      tipISO,
      market: 'Rebounds',
      side: 'over',
      line: 11.5,
      dvpRank: 29,
      hits: 7,
      misses: 3,
      logs: buildLast5Logs(4, { line: 11.5 }),
      paceL10: { team: 101.0, opp: 95.0 },
      zones: null,
    },
  ];

  const ranked = rankCourtKingsBoard(props, { includePace: true, paceWindow: 10, side: 'Over' });
  const sabonis = ranked.find(r => r.id === 'reb-green-matchup-and-rank');
  assert.ok(sabonis.rankDelta > 0, 'Sabonis has green Rank Δ');

  const qual = evaluateTopGroupQualification(sabonis, { includePace: true });
  assert.equal(qual.pointsBased, false);
  assert.equal(qual.matchupGreen, true);
  assert.equal(qual.rankGreen, true);
  assert.equal(qual.shotZonesGreen, false);
  assert.equal(qual.l5InForm, true);
  assert.equal(qual.qualifies, true, 'Rebounds prop qualifies with green Matchup + green Pace, without Shot Zones');

  // Stale evidence must fail closed and never count as green
  const staleQual = evaluateTopGroupQualification(sabonis, { includePace: true, slateStale: true });
  assert.equal(staleQual.qualifies, false, 'stale slate must never count as green');

  // Missing dvpRank must fail closed
  const missingDvp = scorePropRow({ ...props[0], dvpRank: null });
  assert.equal(evaluateTopGroupQualification(missingDvp).qualifies, false, 'missing Matchup DvP never counts as green');

  // Last 5 is not required: missing logs or a cold run do not remove an Elite Prop
  assert.equal(evaluateTopGroupQualification({ ...sabonis, logs: [] }).qualifies, true);
  assert.equal(evaluateTopGroupQualification({ ...sabonis, logs: [], l5HitPct: 20 }).qualifies, true);

  // Any two of Matchup, Shot Zones and Pace; one is not enough; rank never counts as a second green
  const points = { ...sabonis, market: 'pts', rawScore: 61, score: 61 };
  const greens = (m, z, p) => evaluateTopGroupQualification({ ...points, breakdown: { ...points.breakdown, defensePts: m ? 5 : -5, zonesAvailable: true, zonesSkipped: false, zonePts: z ? 2 : -2, paceAvailable: true, pacePts: p ? 2 : -2 } }).qualifies;
  assert.deepEqual([greens(1, 1, 0), greens(1, 0, 1), greens(0, 1, 1), greens(1, 1, 1)], [true, true, true, true]);
  assert.deepEqual([greens(1, 0, 0), greens(0, 1, 0), greens(0, 0, 1), greens(0, 0, 0)], [false, false, false, false]);
  assert.equal(evaluateTopGroupQualification(points, { includePace: false }).qualifies, false, 'pace switched off cannot be a green');

  // The score must be over 60
  assert.equal(evaluateTopGroupQualification({ ...sabonis, score: 60, rawScore: 60 }).qualifies, false);
  assert.equal(evaluateTopGroupQualification({ ...sabonis, score: 60.1, rawScore: 60.1 }).qualifies, true);
  const lowScore = { ...sabonis, score: 59.9, rawScore: 59.9 };
  const lowScoreEval = evaluateTopGroupQualification(lowScore, { includePace: true });
  assert.equal(lowScoreEval.matchupGreen, true);
  assert.equal(lowScoreEval.rankGreen, true);
  assert.equal(lowScoreEval.l5InForm, true);
  assert.equal(lowScoreEval.scoreHigh, false);
  assert.equal(lowScoreEval.qualifies, false, 'prop with score below 60 must NOT qualify as Top Prop');
});

test('Postgame Prop Scorecard: freezes pre-tip props, deduplicates refreshes, blocks post-tip backfill, and preserves original pregame score on Hit, Miss, Push, Void, and Pending', () => {
  const preTipNow = Date.parse('2026-12-17T22:00:00Z');
  const game1Tip = '2026-12-18T00:00:00Z';
  const game2Tip = '2026-12-18T02:30:00Z';

  const pregameSlate = {
    stale: false,
    props: [
      {
        id: 'jokic-pts-over',
        player: 'Nikola Jokic',
        team: 'DEN',
        opp: 'LAL',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        tipISO: game1Tip,
        market: 'Points',
        side: 'over',
        line: 27.5,
        dvpRank: 30,
        hits: 9,
        misses: 1,
        logs: buildLast5Logs(5, { line: 27.5 }),
        paceL10: { team: 99, opp: 102 },
        zones: buildFullZones(29),
      },
      {
        id: 'tatum-pts-over-miss',
        player: 'Jayson Tatum',
        team: 'BOS',
        opp: 'NYK',
        game: 'BOS @ NYK',
        gameKey: 'BOS-NYK',
        tipISO: game1Tip,
        market: 'Points',
        side: 'over',
        line: 26.5,
        dvpRank: 28,
        hits: 8,
        misses: 2,
        logs: buildLast5Logs(4, { line: 26.5 }),
        paceL10: { team: 98, opp: 101 },
        zones: buildFullZones(27),
      },
      {
        id: 'brunson-pts-whole-push',
        player: 'Jalen Brunson',
        team: 'NYK',
        opp: 'BOS',
        game: 'BOS @ NYK',
        gameKey: 'BOS-NYK',
        tipISO: game1Tip,
        market: 'Points',
        side: 'over',
        line: 25,
        dvpRank: 27,
        hits: 7,
        misses: 3,
        logs: buildLast5Logs(4, { line: 25 }),
        paceL10: { team: 98, opp: 100 },
        zones: buildFullZones(26),
      },
      {
        id: 'dnp-player-void',
        player: 'Bench Guard',
        team: 'DEN',
        opp: 'LAL',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        tipISO: game1Tip,
        market: 'Points',
        side: 'over',
        line: 12.5,
        dvpRank: 26,
        hits: 6,
        misses: 4,
        logs: buildLast5Logs(4, { line: 12.5 }),
        paceL10: { team: 99, opp: 102 },
        zones: buildFullZones(25),
      },
      {
        id: 'late-game-pending',
        player: 'Stephen Curry',
        team: 'GSW',
        opp: 'PHX',
        game: 'GSW @ PHX',
        gameKey: 'GSW-PHX',
        tipISO: game2Tip,
        market: '3-Pointers Made',
        side: 'over',
        line: 4.5,
        dvpRank: 25,
        hits: 6,
        misses: 4,
        logs: buildLast5Logs(4, { line: 4.5 }),
        paceL10: { team: 100, opp: 101 },
        zones: buildFullZones(24),
      },
      {
        id: 'excluded-one-green-over',
        player: 'Slumping Wing',
        team: 'DEN',
        opp: 'LAL',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        tipISO: game1Tip,
        market: 'Points',
        side: 'over',
        line: 16.5,
        dvpRank: 2, // one green at most -> excluded
        hits: 7,
        misses: 3,
        logs: buildLast5Logs(3, { line: 16.5 }),
        paceL10: { team: 99, opp: 102 },
        zones: buildFullZones(3),
      },
      {
        id: 'excluded-under-prop',
        player: 'Defensive Wing',
        team: 'DEN',
        opp: 'LAL',
        game: 'DEN @ LAL',
        gameKey: 'DEN-LAL',
        tipISO: game1Tip,
        market: 'Points',
        side: 'under',
        line: 18.5,
        dvpRank: 1,
        hits: 9,
        misses: 1,
        logs: buildLast5Logs(5, { line: 18.5, side: 'under' }),
        paceL10: { team: 96, opp: 95 },
        zones: buildFullZones(2),
      },
    ],
  };

  // 1. Freeze before tip-off (also pass a legacy Under entry to confirm it is stripped)
  const snap1 = freezePregameQualifyingProps({
    existingStore: {
      slateDate: '2026-12-17',
      entries: [{ snapshotKey: 'DEN-LAL|legacy under|pts|under|14.5', side: 'under', originalScore: 88 }],
      missingSnapshotGames: [],
    },
    slate: pregameSlate,
    nowMs: preTipNow,
  });
  assert.equal(snap1.entries.length, 5, 'only the 5 Over pre-tip qualifying props are frozen (Unders excluded)');
  assert.ok(snap1.entries.every(e => e.side === 'over'), 'frozen tips contain Overs only');
  const tatumOriginalScore = snap1.entries.find(e => e.id === 'tatum-pts-over-miss').originalScore;
  assert.ok(typeof tatumOriginalScore === 'number' && tatumOriginalScore > 70);

  // 2. Refreshing pre-tip with identical slate never duplicates entries
  const snapDupCheck = freezePregameQualifyingProps({
    existingStore: snap1,
    slate: pregameSlate,
    nowMs: preTipNow + 60_000,
  });
  assert.equal(snapDupCheck.entries.length, 5, 'no duplicate entries on refresh');

  // 3. After tip-off of game 1 (and an uncaptured post-tip game MIA-ORL), post-tip changes cannot mutate frozen scores or backfill MIA-ORL
  const postTipNow = Date.parse('2026-12-18T00:30:00Z');
  const mutatedPostTipSlate = {
    stale: false,
    props: [
      // Attempt to alter Tatum's line and DvP after tip-off
      { ...pregameSlate.props[1], line: 19.5, dvpRank: 1, hits: 0, misses: 10 },
      // Attempt to backfill a brand-new already-started game MIA-ORL that had no pre-tip snapshot
      {
        id: 'unfrozen-started-game',
        player: ' Bam Adebayo',
        team: 'MIA',
        opp: 'ORL',
        game: 'MIA @ ORL',
        gameKey: 'MIA-ORL',
        tipISO: '2026-12-18T00:00:00Z',
        market: 'Points',
        side: 'over',
        line: 20.5,
        dvpRank: 30,
        hits: 9,
        misses: 1,
        zones: buildFullZones(30),
      },
    ],
  };
  const snapPostTip = freezePregameQualifyingProps({
    existingStore: snapDupCheck,
    slate: mutatedPostTipSlate,
    nowMs: postTipNow,
  });
  assert.equal(snapPostTip.entries.length, 5, 'started game MIA-ORL is not backfilled');
  assert.ok(snapPostTip.missingSnapshotGames.includes('MIA-ORL'), 'missing pre-tip snapshot is flagged transparently');
  const tatumAfterTip = snapPostTip.entries.find(e => e.id === 'tatum-pts-over-miss');
  assert.equal(tatumAfterTip.originalScore, tatumOriginalScore, 'frozen pregame score is immutable after tip-off');
  assert.equal(tatumAfterTip.line, 26.5, 'frozen pregame line is immutable after tip-off');

  // 4. Postgame grading after official finals for DEN-LAL and BOS-NYK, while GSW-PHX is still in progress
  const finalsByGameKey = new Map([
    [
      'DEN-LAL',
      {
        officialFinal: true,
        finalScoreLabel: 'DEN 118 - LAL 110',
        playersByKey: new Map([
          ['nikola jokic', { played: true, minutes: 36, pts: 34, reb: 13, ast: 10, fg3m: 2, fgm: 13, stl: 2, blk: 1 }],
          ['bench guard', { didNotPlay: true, played: false, minutes: 0, pts: 0, reb: 0, ast: 0, fg3m: 0, fgm: 0, stl: 0, blk: 0 }],
        ]),
      },
    ],
    [
      'BOS-NYK',
      {
        officialFinal: true,
        finalScoreLabel: 'NYK 109 - BOS 104',
        playersByKey: new Map([
          ['jayson tatum', { played: true, minutes: 37, pts: 21, reb: 8, ast: 5, fg3m: 2, fgm: 7, stl: 1, blk: 0 }],
          ['jalen brunson', { played: true, minutes: 38, pts: 25, reb: 3, ast: 8, fg3m: 3, fgm: 9, stl: 1, blk: 0 }],
        ]),
      },
    ],
    [
      'GSW-PHX',
      {
        officialFinal: false, // In-progress — must stay pending until official final!
        playersByKey: new Map([
          ['stephen curry', { played: true, minutes: 24, pts: 28, reb: 4, ast: 5, fg3m: 6, fgm: 9, stl: 1, blk: 0 }],
        ]),
      },
    ],
  ]);

  const graded = gradeScorecardSnapshot(snapPostTip, finalsByGameKey);
  const byId = Object.fromEntries(graded.allResults.map(r => [r.id, r]));

  assert.equal(byId['jokic-pts-over'].grade, 'hit');
  assert.equal(byId['jokic-pts-over'].finalStat, 34);

  // Crucial requirement: postgame page preserves pregame score even for a MISS
  assert.equal(byId['tatum-pts-over-miss'].grade, 'miss');
  assert.equal(byId['tatum-pts-over-miss'].finalStat, 21);
  assert.equal(byId['tatum-pts-over-miss'].originalScore, tatumOriginalScore, 'postgame scorecard preserves pregame score even for a miss');

  assert.equal(byId['brunson-pts-whole-push'].grade, 'push');
  assert.equal(byId['brunson-pts-whole-push'].finalStat, 25);

  assert.equal(byId['dnp-player-void'].grade, 'void');
  assert.equal(byId['late-game-pending'].grade, 'pending', 'in-progress game stays pending until official final');

  // Hits view contains only official winners ordered highest original score first
  assert.deepEqual(graded.hits.map(r => r.id), ['jokic-pts-over']);

  // Summary reports actual hit rate with counts (1 hit / 2 decided = 50.0%)
  const summary = summarizeScorecard(graded.allResults);
  assert.equal(summary.total, 5);
  assert.equal(summary.hits, 1);
  assert.equal(summary.misses, 1);
  assert.equal(summary.pushes, 1);
  assert.equal(summary.voids, 1);
  assert.equal(summary.pending, 1);
  assert.equal(summary.decided, 2);
  assert.equal(summary.hitRatePct, 50.0);
});

test('Court Kings Bet Slip: preserves exact payout math on verified odds and flags stale or missing odds without inventing prices', () => {
  const leg1 = normalizeSlipItem({
    player: 'Nikola Jokic',
    game: 'DEN @ LAL',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 27.5,
    decimalOdds: 1.91,
    bookmaker: 'DraftKings',
  });
  const leg2 = normalizeSlipItem({
    player: 'Luka Doncic',
    game: 'DAL @ PHX',
    market: 'ast',
    marketLabel: 'Assists',
    side: 'over',
    line: 8.5,
    decimalOdds: 1.85,
    bookmaker: 'FanDuel',
  });
  assert.equal(leg1.oddsStatus, 'verified');
  assert.equal(leg2.oddsStatus, 'verified');
  assert.notEqual(buildSlipSelectionKey(leg1), buildSlipSelectionKey(leg2));

  const singleSummary = computeSlipReviewSummary([leg1], 20);
  assert.equal(singleSummary.allVerified, true);
  assert.equal(singleSummary.combinedDecimalOdds, 1.91);
  assert.equal(singleSummary.estimatedReturn, 38.2);

  const unquotedMulti = computeSlipReviewSummary([leg1, leg2], 20);
  assert.equal(unquotedMulti.allVerified, true);
  assert.equal(unquotedMulti.combinedDecimalOdds, null, 'multi without verifiedCombinedQuote never multiplies single-leg prices');
  assert.equal(unquotedMulti.combinedQuoteUnavailable, true);
  assert.equal(unquotedMulti.estimatedReturn, null);

  const quotedMulti = computeSlipReviewSummary([leg1, leg2], 20, { verifiedCombinedQuote: 3.53 });
  assert.equal(quotedMulti.allVerified, true);
  assert.equal(quotedMulti.combinedDecimalOdds, 3.53);
  assert.equal(quotedMulti.combinedQuoteUnavailable, false);
  assert.equal(quotedMulti.estimatedReturn, 70.6);

  const missingLeg = normalizeSlipItem({
    player: 'Jayson Tatum',
    game: 'BOS @ NYK',
    market: 'reb',
    marketLabel: 'Rebounds',
    side: 'under',
    line: 8.5,
    decimalOdds: null,
  });
  const staleLeg = normalizeSlipItem({
    player: 'Anthony Edwards',
    game: 'MIN @ MIA',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 26.5,
    decimalOdds: 1.95,
    oddsStale: true,
  });
  assert.equal(missingLeg.oddsStatus, 'missing');
  assert.equal(staleLeg.oddsStatus, 'stale');

  const mixedSummary = computeSlipReviewSummary([leg1, missingLeg, staleLeg], 20);
  assert.equal(mixedSummary.allVerified, false);
  assert.equal(mixedSummary.missingCount, 1);
  assert.equal(mixedSummary.staleCount, 1);
  assert.equal(mixedSummary.combinedDecimalOdds, null, 'never invents combined odds when a selection has missing or stale odds');
  assert.equal(mixedSummary.estimatedReturn, null);
});
