import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFractionalKelly,
  fitFromRank,
  normalizeCkMarket,
  rankCourtKingsBoard,
  scorePropRow,
} from '../site/court-kings/scoring.mjs';
import {
  buildTeamAnalyticsFromStats,
  createCourtKingsSlateService,
  extractSitePropCandidates,
  parseOddsPair,
} from '../site/court-kings/pipeline.mjs';

test('scoring math matches exact Over and Under formulas and ignores odds in ranking', () => {
  assert.equal(fitFromRank(1), -1);
  assert.equal(fitFromRank(30), 1);
  assert.equal(fitFromRank(15.5), 0);

  // Over worked check (Cam Spencer style Over 20.5 Pts + Reb vs #29 PG defense, fast opponent pace)
  const overScored = scorePropRow({
    id: 'over-1',
    player: 'EXAMPLE Guard A',
    team: 'MEM',
    opp: 'MIA',
    game: 'MIA @ MEM',
    gameKey: 'MIA-MEM',
    market: 'Pts + Reb',
    side: 'over',
    line: 20.5,
    decimalOdds: 2.0,
    dvpRank: 29,
    hits: 6,
    misses: 4,
    sampleSize: 10,
    avgMinutes: 30,
    comboPointsShare: 0.78,
    zones: {
      aboveArc: { fga: 104, oppRank: 28 },
      paint: { fga: 60, oppRank: 28 },
      midRange: { fga: 40, oppRank: 29 },
      rim: { fga: 37, oppRank: 5 },
    },
    paceL10: { team: 97.06, opp: 101.33 },
    recentStatAvg: 20.4,
  });

  assert.equal(overScored.breakdown.defenseDisplay, 18.6);
  assert.equal(overScored.breakdown.formDisplay, 2.3);
  assert.ok(overScored.breakdown.zonePts > 3.5 && overScored.breakdown.zonePts < 5.0);
  assert.ok(overScored.breakdown.pacePts > 4.5 && overScored.breakdown.pacePts <= 6.0);
  assert.ok(overScored.score > 78 && overScored.score < 83);

  // Changing price from +100 (2.00) to -250 (1.40) must NOT change score at all
  const repriced = scorePropRow({ ...overScored, decimalOdds: 1.4, americanOdds: '-250' });
  assert.equal(repriced.rawScore, overScored.rawScore);

  // Under worked check (tough #1 defense + slower opponent pace boosts Under)
  const underScored = scorePropRow({
    id: 'under-1',
    player: 'EXAMPLE Wing B',
    team: 'MIA',
    opp: 'MEM',
    game: 'MIA @ MEM',
    gameKey: 'MIA-MEM',
    market: '3-Pointers Made',
    side: 'under',
    line: 3.5,
    dvpRank: 1,
    hits: 7,
    misses: 3,
    sampleSize: 10,
    avgMinutes: 30,
    zones: {
      aboveArc: { fga: 150, oppRank: 1 },
      leftCorner: { fga: 30, oppRank: 10 },
      rightCorner: { fga: 30, oppRank: 12 },
      rim: { fga: 90, oppRank: 30 }, // Interior zone must be ignored for 3PM!
    },
    paceL10: { team: 101.33, opp: 97.06 },
  });

  assert.equal(underScored.breakdown.defenseDisplay, 20.0);
  assert.equal(underScored.breakdown.formDisplay, 4.6);
  assert.ok(underScored.breakdown.zonePts > 5.0, '3PM uses only 3PT zones and ignores #30 rim rank');
  assert.ok(underScored.breakdown.pacePts > 4.0, 'slower matchup pace boosts an Under');
  assert.ok(underScored.score > 82);
});

test('non-scoring props skip shot zones and missing inputs stay neutral without inventing data', () => {
  const reb = scorePropRow({
    id: 'reb-1',
    player: 'EXAMPLE Center',
    game: 'LAL @ MIN',
    market: 'Rebounds',
    side: 'over',
    line: 9.5,
  });
  assert.equal(reb.breakdown.zonesSkipped, true);
  assert.equal(reb.breakdown.defenseAvailable, false);
  assert.equal(reb.breakdown.paceAvailable, false);
  assert.equal(reb.score, 50.0);
});

test('dual-pass counterfactual ranking computes exact Rank Delta and honours all 8 filters', () => {
  const rows = [
    {
      id: 'slow-game-star',
      player: 'Alpha Scorer',
      team: 'LAC',
      opp: 'CHA',
      game: 'LAC @ CHA',
      gameKey: 'LAC-CHA',
      market: 'Points',
      side: 'over',
      line: 22.5,
      dvpRank: 27,
      hits: 7,
      misses: 3,
      sampleSize: 10,
      avgMinutes: 35,
      zones: { aboveArc: { fga: 120, oppRank: 25 } },
      paceL10: { team: 101.5, opp: 94.5 }, // Pace hurts Over (-3.5 change)
    },
    {
      id: 'fast-game-mover',
      player: 'Beta Mover',
      team: 'CHA',
      opp: 'LAC',
      game: 'LAC @ CHA',
      gameKey: 'LAC-CHA',
      market: 'Points',
      side: 'over',
      line: 18.5,
      dvpRank: 25,
      hits: 6,
      misses: 4,
      sampleSize: 10,
      avgMinutes: 35,
      zones: { aboveArc: { fga: 120, oppRank: 24 } },
      paceL10: { team: 94.5, opp: 101.5 }, // Pace helps Over (+3.5 change -> +6.0 cap)
    },
    {
      id: 'questionable-short',
      player: 'Gamma Questionable',
      team: 'GSW',
      opp: 'IND',
      game: 'GSW @ IND',
      gameKey: 'GSW-IND',
      market: 'Rebounds',
      side: 'over',
      line: 6.5,
      questionable: true,
      dvpRank: 28,
      hits: 4,
      misses: 2,
      sampleSize: 6,
      paceL10: { team: 98.0, opp: 102.0 },
    },
  ];

  const withPace = rankCourtKingsBoard(rows, { includePace: true, side: 'Over' });
  const beta = withPace.find(r => r.id === 'fast-game-mover');
  const alpha = withPace.find(r => r.id === 'slow-game-star');
  assert.ok(beta.rankDelta > 0, 'fast-game mover gains places when pace is added');
  assert.ok(alpha.rankDelta < 0, 'slow-game player drops places when pace is added');

  const alignedOnly = rankCourtKingsBoard(rows, { aligned: true, only: true, full: true, form: true });
  assert.deepEqual(alignedOnly.map(r => r.id), ['fast-game-mover']);
});

test('fractional Kelly sizing follows Court Kingz Master Bot quarter-Kelly rules', () => {
  // 3% edge at -110 (~1.9091) -> ~3.3% full Kelly -> ~0.82% quarter Kelly
  const k = computeFractionalKelly({ decimalOdds: 1.91, edgePct: 3, fraction: 0.25, bankroll: 1000 });
  assert.equal(k.valid, true);
  assert.ok(Math.abs(k.fullPct - 3.3) < 0.05);
  assert.ok(Math.abs(k.fractionPct - 0.82) < 0.05);
  assert.ok(Math.abs(k.stake - 8.24) < 0.1);
  assert.equal(k.warning, null);

  const full = computeFractionalKelly({ decimalOdds: 2.0, edgePct: 4, fraction: 1, bankroll: 500 });
  assert.ok(full.warning?.includes('Full Kelly is not recommended'));
});

test('automated daily pipeline merges site props, marks Coins eligibility, and derives pace + DvP from box stats', async () => {
  assert.equal(normalizeCkMarket('Alternate 3-Pointers Made'), 'fg3m');
  assert.deepEqual(parseOddsPair('+100'), { decimalOdds: 2, americanOdds: '+100' });
  assert.deepEqual(parseOddsPair('-125'), { decimalOdds: 1.8, americanOdds: '-125' });

  const candidates = extractSitePropCandidates({
    nowMs: Date.parse('2026-12-16T23:00:00Z'),
    researchDoc: {
      props: [
        { player: 'EXAMPLE Starter', team: 'MEM', game: 'MIA @ MEM', market: 'Points', side: 'over', line: 21.5, odds: 1.95, bookmaker: 'Sportsbet' },
      ],
    },
    testerCards: [
      { id: 'card-1', player: 'EXAMPLE Wing', game: 'GSW @ IND', market: 'Rebounds', line: 'Over 6.5', tipAEDT: '2026-12-17T11:00:00+11:00', exactSplits: { l10: { hit: 7, of: 10 } } },
    ],
    tiffanyMarkets: [
      { id: 'mk-99', status: 'open', player: 'EXAMPLE Guard', game: 'MIA @ MEM', tipUTC: '2026-12-17T01:00:00Z', market: '3PM', side: 'over', lineNum: 2.5, odds: 2.1 },
    ],
  });

  assert.equal(candidates.length, 3);
  assert.equal(candidates.find(c => c.player === 'EXAMPLE Starter').coinEligible, true);
  assert.equal(candidates.find(c => c.player === 'EXAMPLE Wing').coinEligible, false);
  assert.equal(candidates.find(c => c.marketId === 'mk-99').coinEligible, true);

  // Verify automated daily refresh service merges external scheduled slate + team pace
  const teams = ['MIA', 'MEM', 'GSW', 'IND'];
  const fakeStats = [];
  for (let g = 1; g <= 6; g++) {
    const away = teams[(g * 2) % 4], home = teams[(g * 2 + 1) % 4];
    fakeStats.push(
      {
        game: { id: 100 + g, date: `2026-12-0${g}`, status_state: 'final', postponed: false, postseason: false, home_team_id: 2, visitor_team_id: 1 },
        team: { id: 1, abbreviation: away },
        player: { id: 11, first_name: 'EXAMPLE', last_name: 'Starter', position: 'G' },
        min: '240:00', fga: 88, fta: 22, oreb: 10, turnover: 13, pts: 26, reb: 5, ast: 6, fg3m: 3, stl: 1, blk: 0,
      },
      {
        game: { id: 100 + g, date: `2026-12-0${g}`, status_state: 'final', postponed: false, postseason: false, home_team_id: 2, visitor_team_id: 1 },
        team: { id: 2, abbreviation: home },
        player: { id: 22, first_name: 'EXAMPLE', last_name: 'Defender', position: 'G' },
        min: '240:00', fga: 92, fta: 24, oreb: 9, turnover: 14, pts: 18, reb: 4, ast: 4, fg3m: 2, stl: 1, blk: 0,
      }
    );
  }
  const analytics = buildTeamAnalyticsFromStats(fakeStats);
  assert.ok(analytics.teamPace.get('MIA')?.l5 > 90);

  const mockFetch = async url => {
    const u = String(url);
    if (u.includes('espn.com')) {
      return {
        ok: true,
        json: async () => ({
          events: [{
            id: '401999001',
            date: '2026-12-17T01:00:00Z',
            status: { type: { state: 'pre' } },
            competitions: [{ competitors: [{ homeAway: 'away', team: { abbreviation: 'MIA' } }, { homeAway: 'home', team: { abbreviation: 'MEM' } }] }],
          }],
        }),
      };
    }
    if (u.includes('/v1/stats')) return { ok: true, json: async () => ({ data: fakeStats, meta: { next_cursor: null } }) };
    if (u.includes('/v1/games')) {
      return {
        ok: true,
        json: async () => ({
          data: [{ id: 555, datetime: '2026-12-17T01:00:00Z', status_state: 'scheduled', postponed: false, visitor_team: { id: 1, abbreviation: 'MIA' }, home_team: { id: 2, abbreviation: 'MEM' } }],
        }),
      };
    }
    if (u.includes('/v1/players/active')) {
      return {
        ok: true,
        json: async () => ({ data: [{ id: 11, first_name: 'EXAMPLE', last_name: 'Starter', position: 'PG', team: { abbreviation: 'MEM' } }] }),
      };
    }
    if (u.includes('/v2/odds/player_props')) {
      return {
        ok: true,
        json: async () => ({
          data: [{ player_id: 11, prop_type: 'points', line_value: '21.5', vendor: 'Fanatics', market: { type: 'over_under', over_odds: 105, under_odds: -125 } }],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const svc = createCourtKingsSlateService({
    getBdlKey: () => 'test-bdl-key',
    fetchImpl: mockFetch,
    now: () => new Date('2026-12-16T23:00:00Z'),
  });
  const kvStore = new Map([['research/latest', { props: [] }], ['blt/markets', []]]);
  const slate = await svc.buildSlate({ kv: { get: async k => kvStore.get(k) } });

  assert.equal(slate.games.length, 1);
  assert.equal(slate.games[0].espnGameId, '401999001');
  assert.equal(slate.games[0].propCount, 2);
  assert.equal(slate.props.length, 2, 'both Over and Under automated daily props built');
  assert.equal(slate.props[0].espnGameId, '401999001');
});

test('board UI avoids inline stopPropagation that blocks modal buttons and supports every filter & sort', async () => {
  const { readFileSync } = await import('node:fs');
  const boardSrc = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  assert.doesNotMatch(boardSrc, /onclick\s*=\s*["']event\.stopPropagation/, 'modal buttons must bubble to root click listener');
  assert.match(boardSrc, /data-act="backdrop-close"/);
  assert.match(boardSrc, /data-act="game-select"/);
  assert.match(boardSrc, /data-act="remove-chip"/);
  assert.match(boardSrc, /\/api\/court-kings\/headshot\?id=/);

  const sample = [
    { id: '1', player: 'Alpha Guard', team: 'CLE', opp: 'ORL', game: 'CLE @ ORL', gameKey: 'CLE-ORL', market: 'pts', side: 'over', line: 20.5, dvpRank: 28, hits: 8, misses: 2, sampleSize: 10, paceL10: { team: 96, opp: 102 }, paceL5: { team: 95, opp: 103 } },
    { id: '2', player: 'Beta Big', team: 'ORL', opp: 'CLE', game: 'CLE @ ORL', gameKey: 'CLE-ORL', market: 'reb', side: 'under', line: 9.5, dvpRank: 3, hits: 7, misses: 3, sampleSize: 10, paceL10: { team: 102, opp: 96 }, paceL5: { team: 103, opp: 95 } },
    { id: '3', player: 'Gamma Wing', team: 'SAC', opp: 'OKC', game: 'SAC @ OKC', gameKey: 'SAC-OKC', market: 'fg3m', side: 'over', line: 2.5, dvpRank: 15, hits: 5, misses: 5, sampleSize: 10, paceL10: { team: 100, opp: 98 }, paceL5: { team: 101, opp: 97 } },
  ];

  assert.equal(rankCourtKingsBoard(sample, { side: 'Both', game: 'CLE-ORL' }).length, 2);
  assert.equal(rankCourtKingsBoard(sample, { side: 'Both', market: 'reb' })[0].id, '2');
  assert.equal(rankCourtKingsBoard(sample, { side: 'Both', q: 'gamma' })[0].id, '3');
  assert.equal(rankCourtKingsBoard(sample, { side: 'Over', helps: true })[0].id, '1');
  assert.equal(rankCourtKingsBoard(sample, { side: 'Over', hurts: true })[0].id, '3');
  assert.equal(rankCourtKingsBoard(sample, { side: 'Both', sort: 'l10', dir: 'asc' })[0].id, '3');
});

