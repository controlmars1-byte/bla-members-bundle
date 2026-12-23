import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CK_MARKETS,
  computeFractionalKelly,
  rankCourtKingsBoard,
  scorePropRow,
} from '../site/court-kings/scoring.mjs';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  LEADERBOARD_MARKETS,
  buildPlayerStatsFilterContext,
} from '../site/court-kings/player-stats.mjs';
import {
  BEGINNER_LEADERBOARD_NAMES,
  BEGINNER_MARKET_LABELS,
  CK_GLOSSARY,
  EXPERIENCE_MODE_KEY,
  ONBOARDING_DONE_KEY,
  beginnerLeaderboardLabel,
  beginnerMarketLabel,
  buildBeginnerConsiderations,
  buildUnderstandingThisPlayer,
  completeOnboarding,
  describeOpponentDefensePlain,
  describePlayingTimeChangePlain,
  describeRecentTargetHistory,
  explainTargetLine,
  getExperienceMode,
  isOnboardingCompleted,
  resetOnboardingForReplay,
  resolveInitialExperienceMode,
  setExperienceMode,
} from '../site/foundations/experience-mode.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('Experience mode defaults: brand-new member gets Beginner Mode; existing member retains Pro Mode', () => {
  const freshStore = makeMemoryStorage();
  assert.equal(resolveInitialExperienceMode(() => freshStore), 'beginner');
  assert.equal(isOnboardingCompleted(() => freshStore), false);

  const existingMemberStore = makeMemoryStorage({ 'ck.universal.props.v1': '[{"id":"p1"}]' });
  assert.equal(resolveInitialExperienceMode(() => existingMemberStore), 'pro');
  // Returning users with existing history are not interrupted by first-time onboarding
  assert.equal(isOnboardingCompleted(() => existingMemberStore), true);

  // Explicit choice overrides defaults and persists
  const fakeRoot = { dataset: {} };
  setExperienceMode('beginner', { root: fakeRoot, getStorage: () => existingMemberStore, dispatch: false });
  assert.equal(existingMemberStore.getItem(EXPERIENCE_MODE_KEY), 'beginner');
  assert.equal(getExperienceMode(fakeRoot, () => existingMemberStore), 'beginner');

  setExperienceMode('pro', { root: fakeRoot, getStorage: () => freshStore, dispatch: false });
  assert.equal(freshStore.getItem(EXPERIENCE_MODE_KEY), 'pro');
  assert.equal(resolveInitialExperienceMode(() => freshStore), 'pro');
});

test('First-time onboarding completes once and can be replayed from Settings', () => {
  const store = makeMemoryStorage();
  const fakeRoot = { dataset: {} };
  assert.equal(isOnboardingCompleted(() => store), false);

  completeOnboarding('beginner', { root: fakeRoot, getStorage: () => store });
  assert.equal(store.getItem(ONBOARDING_DONE_KEY), '1');
  assert.equal(isOnboardingCompleted(() => store), true);
  assert.equal(fakeRoot.dataset.ckMode, 'beginner');

  resetOnboardingForReplay(() => store);
  assert.equal(isOnboardingCompleted(() => store), false);
});

test('Simple-English vocabulary & glossary cover all 10 markets, 10 leaderboards, and rank distinction', () => {
  for (const m of CK_MARKETS) {
    assert.ok(BEGINNER_MARKET_LABELS[m.id], `missing beginner market label for ${m.id}`);
  }
  assert.equal(LEADERBOARD_MARKETS.length, 10);
  // Confirm zero duplicate 3PM presets
  assert.equal(LEADERBOARD_MARKETS.filter(m => m.code === '3PM').length, 1);
  for (const lb of LEADERBOARD_MARKETS) {
    assert.ok(BEGINNER_LEADERBOARD_NAMES[lb.code], `missing beginner leaderboard label for ${lb.code}`);
    assert.match(beginnerLeaderboardLabel(lb.code, 2027), /\(2027\)$/);
  }
  assert.ok(CK_GLOSSARY.ranks_distinction.body.includes('#1 allows the fewest'));
  assert.ok(CK_GLOSSARY.score.body.includes('NOT a percentage chance of winning'));
});

test('Plain-English translators respect Over/Under direction, pushes, missing games, and green/red role tones', () => {
  // Over 24.5 vs Under 24.5 target explanations
  const over245 = explainTargetLine({ side: 'over', line: 24.5, marketId: 'pts' });
  assert.match(over245.body, /at least 25 points scored/);
  const under245 = explainTargetLine({ side: 'under', line: 24.5, marketId: 'pts' });
  assert.match(under245.body, /24 points scored or fewer/);

  // Whole-number target push explanation
  const over24 = explainTargetLine({ side: 'over', line: 24, marketId: 'pts' });
  assert.match(over24.body, /at least 25 points scored/);
  assert.match(over24.body, /tie \(push\)/i);

  // Recent target history with pushes
  const hitText = describeRecentTargetHistory({
    side: 'over',
    line: 24,
    hits: 7,
    misses: 2,
    pushes: 1,
    sampleSize: 10,
  });
  assert.equal(hitText, 'Reached above this target in 7 of the last 10 games (1 finished right on 24).');

  const underHitText = describeRecentTargetHistory({
    side: 'under',
    line: 6.5,
    hits: 8,
    misses: 2,
    pushes: 0,
    sampleSize: 10,
  });
  assert.equal(underHitText, 'Finished below this target in 8 of the last 10 games.');

  // Opponent defense rank #3 -> third-fewest
  assert.equal(
    describeOpponentDefensePlain({ opp: 'BOS', dvpRank: 3 }),
    'BOS allows the third-fewest in this category against similar players (#3 of 30).'
  );
  assert.equal(describeOpponentDefensePlain({ opp: 'BOS', dvpRank: null }), null);

  // Playing time change + green Role Rising / red Role Falling bullets
  const risingRow = {
    player: 'Jalen Johnson',
    team: 'ATL',
    opp: 'BOS',
    market: 'pts',
    marketLabel: 'Points',
    side: 'over',
    line: 22.5,
    hits: 7,
    misses: 3,
    pushes: 0,
    sampleSize: 10,
    recentStatAvg: 25.1,
    dvpRank: 3,
    breakdown: { defenseAvailable: true, defensePts: -14, paceAvailable: true, paceChange: 1.4, pacePts: 2.8 },
    nbaStats: {
      gp: 24,
      seasonMarketAvg: 22.4,
      seasonMpg: 31.2,
      seasonMpgDisplay: '31.2',
      isFullLast5: true,
      recentMpg: 34.4,
      deltaMpg: 3.2,
      roleRising: true,
      roleFalling: false,
      smallSample: false,
      fg3aPerGame: 6.4,
      fg3mPerGame: 2.4,
      fg3Pct: 37.5,
    },
  };
  assert.match(describePlayingTimeChangePlain(risingRow.nbaStats), /Playing 3\.2 more minutes per game recently/);
  const risingBullets = buildBeginnerConsiderations(risingRow);
  assert.equal(risingBullets[0].tone, 'green');

  const fallingRow = {
    ...risingRow,
    nbaStats: {
      ...risingRow.nbaStats,
      recentMpg: 26.8,
      deltaMpg: -4.4,
      roleRising: false,
      roleFalling: true,
    },
  };
  const fallingBullets = buildBeginnerConsiderations(fallingRow);
  assert.equal(fallingBullets[0].tone, 'red');

  // Deterministic "Understanding this player" never fabricates unverified facts
  const summary = buildUnderstandingThisPlayer(risingRow).join(' ');
  assert.match(summary, /averaged 22\.4 points scored across 24 regular-season games, and 25\.1 across their last 10 tracked appearances/);
  assert.match(summary, /Playing 3\.2 more minutes per game recently/);
  assert.doesNotMatch(summary, /injury|coach|starter|guaranteed/i);
});

test('Mathematical equivalence: shared engine produces identical eligible players, scores, rankings, and Kelly stakes across modes', () => {
  const sampleProps = [
    {
      id: 'jokic-pts-o',
      player: 'Nikola Jokić',
      team: 'DEN',
      opp: 'LAL',
      game: 'DEN @ LAL',
      gameKey: 'DEN-LAL',
      position: 'C',
      verifiedPosition: 'C',
      market: 'pts',
      marketLabel: 'Points',
      side: 'over',
      line: 26.5,
      decimalOdds: 1.91,
      dvpRank: 24,
      dvpVerified: { teamsRanked: 30, unscaledRank: 24, oppGames: 18 },
      hits: 8,
      misses: 2,
      pushes: 0,
      sampleSize: 10,
      hitPct: 80,
      teamPace: 99.8,
      oppPace: 102.2,
    },
    {
      id: 'bench-reb-u',
      player: 'Bobby Portis Jr.',
      team: 'MIL',
      opp: 'BOS',
      game: 'MIL @ BOS',
      gameKey: 'MIL-BOS',
      position: 'PF',
      verifiedPosition: 'PF',
      market: 'reb',
      marketLabel: 'Rebounds',
      side: 'under',
      line: 7.5,
      decimalOdds: 1.87,
      dvpRank: 4,
      dvpVerified: { opp: 'BOS', position: 'PF', market: 'reb', season: '2026-27', teamsRanked: 30, unscaledRank: 4, oppGames: 19 },
      hits: 7,
      misses: 3,
      pushes: 0,
      sampleSize: 10,
      hitPct: 70,
      teamPace: 100.1,
      oppPace: 98.4,
    },
  ];
  const statsData = {
    season: '2026-27',
    seasonType: 'Regular Season',
    source: 'NBA.com Traditional',
    status: 'fresh',
    updated: '2026-12-17T03:00:00Z',
    players: [
      {
        id: 203999,
        name: 'Nikola Jokic',
        team: 'DEN',
        GP: 24,
        MIN: 876,
        PTS: 708,
        REB: 312,
        AST: 245,
        FG3M: 48,
        FG3A: 112,
        FG3_PCT: 0.429,
        STL: 34,
        BLK: 21,
        last5Mpg: 37.0,
        last5Games: 5,
        last10Ra: 23.0,
        last10Games: 10,
      },
      {
        id: 1626171,
        name: 'Bobby Portis',
        team: 'MIL',
        GP: 25,
        MIN: 615,
        PTS: 310,
        REB: 190,
        AST: 35,
        FG3M: 32,
        FG3A: 88,
        FG3_PCT: 0.364,
        STL: 14,
        BLK: 11,
        last5Mpg: 20.6,
        last5Games: 5,
        last10Ra: 9.1,
        last10Games: 10,
      },
    ],
  };

  const evaluateInMode = (mode, filters, side = 'Both') => {
    const fakeRoot = { dataset: { ckMode: mode } };
    assert.equal(getExperienceMode(fakeRoot), mode);
    const ctx = buildPlayerStatsFilterContext({
      statsData,
      slate: { props: sampleProps, games: [] },
      filters,
      now: new Date('2026-12-17T04:00:00Z'),
    });
    const pre = sampleProps.map(r => ctx.enrichRow(scorePropRow(r, { paceWindow: 10, includePace: true })));
    const allowed = new Set(pre.filter(r => ctx.matchesFilters(r, filters)).map(r => r.id));
    const ranked = rankCourtKingsBoard(sampleProps, {
      includePace: true,
      paceWindow: 10,
      side,
      idsOnly: allowed,
    });
    const kelly = computeFractionalKelly({ decimalOdds: 1.91, edgePct: 3.5, fraction: 0.25, bankroll: 500 });
    return {
      ids: ranked.map(r => r.id),
      scores: ranked.map(r => r.score),
      lines: ranked.map(r => r.line),
      ranks: ranked.map(r => r.displayRank),
      kellyStake: kelly.stake,
      labelSample: mode === 'beginner' ? beginnerMarketLabel('pts') : 'Points',
    };
  };

  for (const filterCase of [
    { ...DEFAULT_PLAYER_STATS_FILTERS },
    { ...DEFAULT_PLAYER_STATS_FILTERS, leaderboard: 'PTS' },
    { ...DEFAULT_PLAYER_STATS_FILTERS, minutesMin: 30 },
    { ...DEFAULT_PLAYER_STATS_FILTERS, underSignals: true, toughMatchup: true },
    { ...DEFAULT_PLAYER_STATS_FILTERS, roleMode: 'falling' },
  ]) {
    const beg = evaluateInMode('beginner', filterCase, filterCase.underSignals ? 'Under' : 'Both');
    const pro = evaluateInMode('pro', filterCase, filterCase.underSignals ? 'Under' : 'Both');
    assert.deepEqual(beg.ids, pro.ids);
    assert.deepEqual(beg.scores, pro.scores);
    assert.deepEqual(beg.lines, pro.lines);
    assert.deepEqual(beg.ranks, pro.ranks);
    assert.equal(beg.kellyStake, pro.kellyStake);
  }
});

test('UI & stylesheet invariants: ck-prism.css linked last after header-fit.css, zero sidebar inner scrollbar, Role Rising green & Role Falling red, propline box first in breakdown', () => {
  const indexHtml = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
  const stylesheetHrefs = [...indexHtml.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map(m => m[1]);
  assert.equal(stylesheetHrefs.at(-2), '/foundations/header-fit.css', 'header-fit.css precedes Prism Court drop-in theme');
  assert.equal(stylesheetHrefs.at(-1).split('?')[0], '/theme/ck-prism.css', 'ck-prism.css must remain the final stylesheet');

  const boardCss = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
  // Sidebar Filters & sorting has no inner scrollbar
  assert.match(boardCss, /\.cks-rail-filters-body\s*\{\s*max-height:\s*none;\s*overflow:\s*visible;/);
  // Role Rising is green and Role Falling is red
  assert.match(boardCss, /\.cks-warn-rising\s*\{[^}]*color:\s*var\(--cks-green\)/);
  assert.match(boardCss, /\.cks-warn-falling\s*\{[^}]*color:\s*var\(--cks-red\)/);

  const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');
  // Breakdown box order: Player header -> Propline/Understanding first box -> Last 10 appearances -> Shot zones -> Pace -> Defense -> Matchup score math
  const pHeader = boardJs.indexOf('ck-breakdown-player-header');
  const pLine = boardJs.indexOf('${propLineFirstBoxHtml}');
  const pLast10 = boardJs.indexOf('${last10BoxHtml}');
  const pZones = boardJs.indexOf('ck-breakdown-shotzones-under-last10');
  const pPace = boardJs.indexOf('ck-breakdown-pace-box');
  const pDef = boardJs.indexOf('ck-breakdown-defense-box');
  const pMath = boardJs.indexOf('ck-breakdown-math-box');
  assert.ok(
    pHeader > 0 && pHeader < pLine && pLine < pLast10 && pLast10 < pZones && pZones < pPace && pPace < pDef && pDef < pMath,
    'breakdown boxes place Propline card as the very first box above Last 10 appearances and Shot zones chart'
  );

  // Interactive 3D basketball and court stage are present
  assert.ok(boardJs.includes('ck-interactive-basketball'));
  assert.ok(boardJs.includes('data-act="pick-court-zone"'));
  assert.match(boardCss, /\.cks-court-deck\s*\{[^}]*rotateX\(21deg\)/);

  // Opponent Defensive Rank vs Player Production Rank note is rendered inside renderInfoDropdown
  assert.ok(boardJs.includes("renderInfoDropdown(\n        'pro-s05-info'"));
  assert.ok(boardJs.includes('Opponent Defensive Rank (#1 allows fewest) is distinct from Player Production Rank (#1 highest player total)'));

  // 3D Category tabs & smart paired companion filters live in left sidebar; top Statistic category dropdown removed
  assert.ok(!boardJs.includes('<div class="cks-markets"'), 'horizontal scrolling cks-markets strip removed from top of center board');
  assert.ok(!boardJs.includes('ck-top-statistic-category'), 'top Statistic category dropdown removed from center board');
  assert.ok(boardJs.includes('ck-sidebar-category-buttons') && boardJs.includes('cks-cat-3d-tab'), '3D Category tabs live in sidebar');
  assert.ok(boardJs.includes('ck-category-companion'), 'smart paired companion filters render directly under Category 3D tabs');

  // Unified COURT KINGZ Plus Jakarta Sans Variable font & enlarged copy
  const expCss = readFileSync(join(ROOT, 'site/foundations/experience.css'), 'utf8');
  assert.ok(boardCss.includes('"Plus Jakarta Sans Variable"'), 'board.css uses site Plus Jakarta Sans Variable font');
  assert.ok(expCss.includes('"Plus Jakarta Sans Variable"'), 'experience.css uses site Plus Jakarta Sans Variable font');
  assert.match(boardCss, /\.cks-bcard-consider\s*\{[^}]*font-size:\s*0\.89rem/);
  assert.match(expCss, /\.cks-info-drop-body\s*\{[^}]*font-size:\s*0\.87rem/);
  assert.match(boardCss, /\.cks-zone-readout\s*\{[^}]*font-size:\s*0\.87rem/);
});

test('Court Kings shortcuts bar has no label and Filters & sorting lists Sort by above Category', () => {
  const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');
  const boardCss = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');

  assert.doesNotMatch(boardJs, /cks-qs-label/);
  assert.doesNotMatch(boardJs, /Shortcuts:/);
  assert.doesNotMatch(boardJs, /Quick start:/);
  assert.match(boardJs, /class="cks-qs-chip/);
  assert.match(boardJs, /All upcoming games/);
  assert.match(boardJs, /Top 50 scorers/);
  assert.doesNotMatch(boardCss, /\.cks-qs-label/);

  const beginnerFilters = boardJs.slice(
    boardJs.indexOf('function renderBeginnerFiltersHtml'),
    boardJs.indexOf('function renderProFiltersHtml')
  );
  const proFilters = boardJs.slice(
    boardJs.indexOf('function renderProFiltersHtml'),
    boardJs.indexOf('function renderFiltersSectionsHtml')
  );
  for (const [label, html] of [['beginner', beginnerFilters], ['pro', proFilters]]) {
    const sortAt = html.indexOf("renderCollapsibleSection('s02', '07', 'Sort by'");
    const categoryAt = html.indexOf("renderCollapsibleSection('s01', '01', 'Category'");
    assert.ok(sortAt > 0 && categoryAt > sortAt, `${label} Filters & sorting lists Sort by directly above Category`);
    assert.match(html, /data-act="sort-select"/);
  }
});

test('Court Kings Prop breakdown header drops Back and the flick hint while keeping close paths', () => {
  const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');
  const boardCss = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');

  assert.doesNotMatch(boardJs, /Flick across to close/);
  assert.doesNotMatch(boardJs, /cks-swipe-hint/);
  assert.doesNotMatch(boardJs, /‹ Back/);
  assert.doesNotMatch(boardJs, /cks-drawer-close"/);
  assert.match(boardJs, /Prop breakdown/);
  assert.match(boardJs, /aria-label="Save to Watchlist"/);
  assert.match(boardJs, /data-act="close-drawer"/);
  assert.match(boardJs, /ev\.key === 'Escape'/);
  assert.match(boardJs, /window\.addEventListener\('keydown', onKeyDown\)/);
  assert.match(boardJs, /data-mobile-swipe-drawer="1"/);
  assert.match(boardJs, /popstate/);
  assert.doesNotMatch(boardCss, /\.cks-swipe-hint/);
  assert.doesNotMatch(boardCss, /\.cks-drawer-close \{/);
});

test('Court Kings keeps its lowercase Results shortcut and gives the new audit a clear heading and signal controls', () => {
  const boardJs = readFileSync(join(ROOT, 'site/court-kings/board.js'), 'utf8');
  const scorecardJs = readFileSync(join(ROOT, 'site/court-kings/scorecard.js'), 'utf8');
  const boardCss = readFileSync(join(ROOT, 'site/court-kings/board.css'), 'utf8');
  const helpJs = readFileSync(join(ROOT, 'site/foundations/experience-shell.js'), 'utf8');

  assert.match(boardJs, /data-testid="ck-open-scorecard-btn"[\s\S]*?>top-prop results<\/button>/);
  assert.match(boardJs, /title="View top-prop results"/);
  assert.match(boardJs, /aria-label="top-prop results"/);
  assert.doesNotMatch(boardJs, />Prop Scorecard<\/button>/);
  assert.match(scorecardJs, /id="cks-sc-heading"[^>]*aria-label="Top-Prop Results"/);
  assert.match(scorecardJs, /aria-label="Signal results for the selected slate"/);
  assert.match(scorecardJs, /'Rebound Signal'.*'Steal Signal'.*'Block Signal'.*'King Signal'.*'Queen Signal \+ Alt Lines'/);
  assert.doesNotMatch(scorecardJs, /data-act="scorecard-(?:grade|tab)"/);
  assert.match(boardCss, /\.cks-top-prop-results-btn,\s*\.cks-top-prop-results-heading\s*\{\s*text-transform:\s*none;/);
  assert.doesNotMatch(helpJs, /Prop Scorecard/);
  assert.match(helpJs, /top-prop results/);
});
