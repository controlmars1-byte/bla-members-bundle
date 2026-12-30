import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluatePreTipSignalSets } from '../king-signal.mjs';
import { selectStatLeaderSignal } from '../site/court-kings/scorecard-signals.mjs';
import { freezePregameQualifyingProps, gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';

const makeLogs = val => Array.from({ length: 5 }, (_, i) => ({ date: `2026-12-1${i}`, stat: val, outcome: 'hit' }));
const makeZones = () => ({
  rim: { fga: 12, fgm: 8, oppFgPct: 66, oppRank: 28 },
  aboveArc: { fga: 10, fgm: 4, oppFgPct: 41, oppRank: 28 },
});

test('Rebound, Steal, and Block Signals enforce exact standalone markets (reb, stl, blk) and reject 3PM and combo markets', () => {
  const nowMs = Date.parse('2026-12-23T18:00:00Z');
  const tipISO = '2026-12-24T01:00:00Z';

  const players = [
    // Player 1: Top-50 Rebounder (34 MPG), posted on 3PM (fg3m) AND Pts+Reb (pr) -> MUST NOT match Rebound Signal!
    { id: 201, name: 'Tatum Proxy', team: 'BOS', GP: 25, MIN: 850, PTS: 650, REB: 240, AST: 120, STL: 20, BLK: 15, FG3M: 75, FG3A: 190 },
    // Player 2: Top-50 Rebounder (30 MPG), posted on standalone Rebounds (reb) -> MUST match Rebound Signal!
    { id: 202, name: 'Giddey Proxy', team: 'CHI', GP: 25, MIN: 750, PTS: 360, REB: 215, AST: 160, STL: 22, BLK: 10, FG3M: 30, FG3A: 90 },
    // Player 3: Top-50 Steals leader (34 MPG), posted on Pts+Reb (pr) and 3PM (fg3m) -> MUST NOT match Steal Signal!
    { id: 203, name: 'Bridges Proxy', team: 'NYK', GP: 25, MIN: 850, PTS: 460, REB: 110, AST: 90, STL: 52, BLK: 12, FG3M: 55, FG3A: 145 },
    // Player 4: Top-50 Steals leader (31 MPG), posted on standalone Steals (stl) -> MUST match Steal Signal!
    { id: 204, name: 'Steal Specialist', team: 'OKC', GP: 25, MIN: 775, PTS: 410, REB: 110, AST: 100, STL: 54, BLK: 14, FG3M: 40, FG3A: 105 },
    // Player 5: Top-50 Blocks leader (31 MPG), posted on Pts+Reb+Ast (pra) AND standalone Blocks (blk) -> ONLY blk matches Block Signal!
    { id: 205, name: 'Rim Protector', team: 'SAS', GP: 25, MIN: 775, PTS: 550, REB: 260, AST: 90, STL: 25, BLK: 85, FG3M: 45, FG3A: 130 },
  ];

  const baseProp = {
    team: 'BOS',
    opp: 'ORL',
    position: 'PF',
    game: 'BOS @ ORL',
    gameKey: 'BOS-ORL',
    tipISO,
    gameState: 'pre',
    side: 'over',
    decimalOdds: 1.91,
    americanOdds: '-110',
    dvpRank: 27,
    paceL10: { team: 96, opp: 108 },
    paceL5: { team: 96, opp: 108 },
    zones: makeZones(),
  };

  const props = [
    // Negative cross-market controls
    { ...baseProp, id: 'tatum-3pm', player: 'Tatum Proxy', market: 'fg3m', line: 2.5, logs: makeLogs(4) },
    { ...baseProp, id: 'tatum-pr', player: 'Tatum Proxy', market: 'pr', line: 33.5, logs: makeLogs(38) },
    { ...baseProp, id: 'tatum-ra', player: 'Tatum Proxy', market: 'ra', line: 12.5, logs: makeLogs(15) },
    { ...baseProp, id: 'bridges-pr', player: 'Bridges Proxy', team: 'NYK', market: 'pr', line: 18.5, logs: makeLogs(23) },
    { ...baseProp, id: 'bridges-3pm', player: 'Bridges Proxy', team: 'NYK', market: 'fg3m', line: 2.5, logs: makeLogs(4) },
    { ...baseProp, id: 'rim-pra', player: 'Rim Protector', team: 'SAS', market: 'pra', line: 36.5, logs: makeLogs(42) },
    // Filler neutral-pace props around rawScore ~76 so pace-boosted standalone reb/stl/blk rows climb rank (rankDelta > 0)
    ...Array.from({ length: 12 }, (_, idx) => ({
      ...baseProp,
      id: `filler-${idx}`,
      player: `Bench ${idx}`,
      market: 'pts',
      line: 15.5,
      dvpRank: 27,
      paceL10: { team: 100, opp: 100 },
      paceL5: { team: 100, opp: 100 },
      logs: makeLogs(17),
    })),
    // Positive standalone market controls
    { ...baseProp, id: 'giddey-reb', player: 'Giddey Proxy', team: 'CHI', market: 'reb', line: 6.5, logs: makeLogs(9) },
    { ...baseProp, id: 'spec-stl', player: 'Steal Specialist', team: 'OKC', market: 'stl', line: 1.5, logs: makeLogs(3) },
    { ...baseProp, id: 'rim-blk', player: 'Rim Protector', team: 'SAS', market: 'blk', line: 2.5, logs: makeLogs(4) },
  ];

  const slate = { props, games: [{ gameKey: 'BOS-ORL', tipISO, state: 'pre' }], stale: false };
  const statsData = { status: 'fresh', season: '2026-27', players };

  const sigEval = evaluatePreTipSignalSets({ slate, statsData, nowMs });
  assert.equal(sigEval.evaluated, true);

  const rebSet = sigEval.idsBySignal.get('Rebound');
  const stlSet = sigEval.idsBySignal.get('Steal');
  const blkSet = sigEval.idsBySignal.get('Block');

  // Positive controls pass
  assert.equal(rebSet.has('giddey-reb'), true, 'standalone reb prop from Top-50 28+ MPG rebounder qualifies');
  assert.equal(stlSet.has('spec-stl'), true, 'standalone stl prop from Top-50 28+ MPG steal leader qualifies');
  assert.equal(blkSet.has('rim-blk'), true, 'standalone blk prop from Top-50 28+ MPG shot blocker qualifies');

  // Cross-market negative controls excluded
  for (const wrongId of ['tatum-3pm', 'tatum-pr', 'tatum-ra', 'rim-pra']) {
    assert.equal(rebSet.has(wrongId), false, `Rebound Signal must exclude ${wrongId}`);
  }
  for (const wrongId of ['bridges-pr', 'bridges-3pm', 'tatum-3pm']) {
    assert.equal(stlSet.has(wrongId), false, `Steal Signal must exclude ${wrongId}`);
  }
  assert.equal(blkSet.has('rim-pra'), false, 'Block Signal must exclude combo pra market');

  // Unknown stat code fails closed
  assert.deepEqual(selectStatLeaderSignal([], players, { includePace: true, slateStale: false }, 'UNKNOWN'), []);

  // Freeze & verify wrong-market prior tags never leak into standalone Signal breakdowns while Elite membership is preserved
  const frozen = freezePregameQualifyingProps({
    existingStore: { slateDate: '2026-12-23', entries: [], missingSnapshotGames: [] },
    slate,
    signalEvaluation: sigEval,
    nowMs,
  });

  // Simulate a legacy cross-market tag on tatum-3pm and bridges-pr inside frozen storage
  const mutatedStore = structuredClone(frozen);
  for (const entry of mutatedStore.entries) {
    if (entry.id === 'tatum-3pm') entry.signals = ['Rebound'];
    if (entry.id === 'bridges-pr') entry.signals = ['Steal'];
  }
  const graded = gradeScorecardSnapshot(mutatedStore, new Map());
  assert.ok(graded.allResults.some(e => e.id === 'tatum-3pm'), 'tatum-3pm retains original Elite Props eligibility');
  assert.ok(graded.allResults.some(e => e.id === 'bridges-pr'), 'bridges-pr retains original Elite Props eligibility');
  assert.deepEqual(
    graded.signalsBreakdown.Rebound.allResults.map(e => e.id),
    ['giddey-reb'],
    'gradeScorecardSnapshot excludes cross-market 3PM from Rebound Signal'
  );
  assert.deepEqual(
    graded.signalsBreakdown.Steal.allResults.map(e => e.id),
    ['spec-stl'],
    'gradeScorecardSnapshot excludes cross-market Pts+Reb from Steal Signal'
  );
  assert.deepEqual(
    graded.signalsBreakdown.Block.allResults.map(e => e.id),
    ['rim-blk'],
    'gradeScorecardSnapshot includes standalone blk only'
  );
});

test('board syncs standalone signal category tabs, renders 2 straight chart lines without zig-zag polyline, and serves SIGNAL RESULTS masthead', () => {
  const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../site/court-kings/board.css', import.meta.url), 'utf8');
  const masthead = readFileSync(new URL('../site/court-kings/scorecard-art/Top-Prop-Results-Masthead.webp', import.meta.url));

  // Category tab sync for Rebound, Block, and Steal Signals
  assert.match(board, /const sigMarketMap = \{ reboundSignal: 'reb', blockSignal: 'blk', stealSignal: 'stl' \};/);

  // Two straight horizontal lines on Last 10 candle chart, no zig-zag top polyline, direct Add-to-Slip button
  assert.match(board, /cks-l10-line is-main/);
  assert.match(board, /cks-l10-line is-alt/);
  assert.doesNotMatch(board, /<svg class="cks-breakdown-trend"/);
  assert.match(board, /data-testid="ck-chart-add-slip"/);

  // Prop Breakdown King Signal badge centering placed strictly before locked desktop Pro anchor block
  const badgeIdx = css.indexOf('.cks-drawer.cks-breakdown-royal .cks-drawer-hero-top > .cks-king-badge');
  const anchorIdx = css.indexOf('/* Anchor the original King graphic');
  assert.ok(badgeIdx > 0 && badgeIdx < anchorIdx, 'King badge centering precedes locked desktop Pro anchor comment');

  // Masthead WebP header integrity
  assert.equal(masthead.subarray(0, 4).toString(), 'RIFF');
  assert.equal(masthead.subarray(8, 12).toString(), 'WEBP');
});
