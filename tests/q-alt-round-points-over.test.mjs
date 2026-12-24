import test from 'node:test';
import assert from 'node:assert/strict';
import { findClosestQueenAltLine, resolveProspectiveQueenAltLine } from '../site/court-kings/queen-signal.mjs';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';

const SAMPLE_LOGS = [
  { stat: 19 },
  { stat: 20 },
  { stat: 14 },
  { stat: 9 },
  { stat: 24 },
  { stat: 29 },
  { stat: 31 },
  { stat: 18 },
  { stat: 13 },
  { stat: 8 },
];

test('Q-ALT-ROUND: points Over milestones ending in 0 or 5 (10/15/20/25/30+) step down by exact 1 point and preserve provenance', () => {
  const mkPq = (id, line, odds) => ({
    provider: 'BALLDONTLIE',
    quoteId: id,
    eventId: '21717864',
    playerId: '202',
    market: 'pts',
    side: 'over',
    line,
    decimalOdds: odds,
    quotedAt: '2026-12-24T09:30:00Z',
    expiresAt: Date.parse('2026-12-24T10:00:00Z'),
  });

  const candidates = [
    // 10+ (O9.5) and 9+ (O8.5)
    { line: 9.5, side: 'over', decimalOdds: 1.22, americanOdds: '-455', vendor: 'DraftKings', quoteId: 'q-10', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'milestone', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-10', 9.5, 1.22) },
    { line: 8.5, side: 'over', decimalOdds: 1.16, americanOdds: '-625', vendor: 'DraftKings', quoteId: 'q-9', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-9', 8.5, 1.16) },
    // 15+ (O14.5) and 14+ (O13.5)
    { line: 14.5, side: 'over', decimalOdds: 1.24, americanOdds: '-415', vendor: 'DraftKings', quoteId: 'q-15', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'milestone', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-15', 14.5, 1.24) },
    { line: 13.5, side: 'over', decimalOdds: 1.19, americanOdds: '-525', vendor: 'DraftKings', quoteId: 'q-14', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-14', 13.5, 1.19) },
    // 20+ (O19.5) and 19+ (O18.5)
    { line: 19.5, side: 'over', decimalOdds: 1.20, americanOdds: '-500', vendor: 'DraftKings', quoteId: 'q-20', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-20', 19.5, 1.20) },
    { line: 18.5, side: 'over', decimalOdds: 1.15, americanOdds: '-665', vendor: 'DraftKings', quoteId: 'q-19', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-19', 18.5, 1.15) },
    // 25+ (O24.5) and 24+ (O23.5)
    { line: 24.5, side: 'over', decimalOdds: 1.21, americanOdds: '-475', vendor: 'DraftKings', quoteId: 'q-25', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'milestone', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-25', 24.5, 1.21) },
    { line: 23.5, side: 'over', decimalOdds: 1.17, americanOdds: '-590', vendor: 'DraftKings', quoteId: 'q-24', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-24', 23.5, 1.17) },
    // 30+ (O29.5) and 29+ (O28.5)
    { line: 29.5, side: 'over', decimalOdds: 1.25, americanOdds: '-400', vendor: 'DraftKings', quoteId: 'q-30', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'milestone', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-30', 29.5, 1.25) },
    { line: 28.5, side: 'over', decimalOdds: 1.18, americanOdds: '-555', vendor: 'DraftKings', quoteId: 'q-29', eventId: '21717864', playerId: '202', market: 'pts', marketType: 'over_under', quotedAt: '2026-12-24T09:30:00Z', providerQuote: mkPq('q-29', 28.5, 1.18) },
  ];

  const ctx = {
    eventId: '21717864',
    playerId: '202',
    market: 'pts',
    preferredVendor: 'DraftKings',
    logs: SAMPLE_LOGS,
    nowMs: Date.parse('2026-12-24T09:40:00Z'),
    maxQuoteAgeMs: 30 * 60 * 1000,
  };

  // 10+ -> 9+ (main 13.5 * 0.70 = 9.45 -> nearest O9.5 [10+] -> steps down to O8.5 [9+])
  const r10 = findClosestQueenAltLine(13.5, candidates, ctx);
  assert.ok(r10);
  assert.equal(r10.line, 8.5);
  assert.equal(r10.quoteId, 'q-9');
  assert.equal(r10.providerQuote?.quoteId, 'q-9');
  assert.equal(r10.decimalOdds, 1.16);
  assert.equal(r10.l10.hits, 9); // all except 8 exceed 8.5

  // 15+ -> 14+ (main 20.5 * 0.70 = 14.35 -> nearest O14.5 [15+] -> steps down to O13.5 [14+])
  const r15 = findClosestQueenAltLine(20.5, candidates, ctx);
  assert.ok(r15);
  assert.equal(r15.line, 13.5);
  assert.equal(r15.quoteId, 'q-14');
  assert.equal(r15.providerQuote?.quoteId, 'q-14');

  // 20+ -> 19+ (main 28.5 * 0.70 = 19.95 -> nearest O19.5 [20+] -> steps down to O18.5 [19+])
  const r20 = findClosestQueenAltLine(28.5, candidates, ctx);
  assert.ok(r20);
  assert.equal(r20.line, 18.5);
  assert.equal(r20.quoteId, 'q-19');
  assert.equal(r20.providerQuote?.quoteId, 'q-19');
  assert.equal(r20.l10.hits, 5); // 19, 20, 24, 29, 31 > 18.5 (18 misses)

  // Decimal integer O19.0 also requires 20+ points to win (19 pushes) -> steps down to genuine O18.5 (19+)
  const r20Int = findClosestQueenAltLine(
    27.5, // 27.5 * 0.70 = 19.25 -> O19.0 is 0.25 away (closer than O18.5 at 0.75)
    [
      { line: 19.0, side: 'over', decimalOdds: 1.21, americanOdds: '-475', vendor: 'DraftKings', quoteId: 'q-o19-int', eventId: '21717864', playerId: '202', market: 'pts', quotedAt: '2026-12-24T09:30:00Z' },
      { line: 18.5, side: 'over', decimalOdds: 1.15, americanOdds: '-665', vendor: 'DraftKings', quoteId: 'q-o185', eventId: '21717864', playerId: '202', market: 'pts', quotedAt: '2026-12-24T09:30:00Z' },
    ],
    ctx
  );
  assert.ok(r20Int);
  assert.equal(r20Int.line, 18.5);
  assert.equal(r20Int.quoteId, 'q-o185');

  // 25+ -> 24+ (main 34.5 * 0.70 = 24.15 -> nearest O24.5 [25+] -> steps down to O23.5 [24+])
  const r25 = findClosestQueenAltLine(34.5, candidates, ctx);
  assert.ok(r25);
  assert.equal(r25.line, 23.5);
  assert.equal(r25.quoteId, 'q-24');
  assert.equal(r25.providerQuote?.quoteId, 'q-24');

  // 30+ -> 29+ (main 42.5 * 0.70 = 29.75 -> nearest O29.5 [30+] -> steps down to O28.5 [29+])
  const r30 = findClosestQueenAltLine(42.5, candidates, ctx);
  assert.ok(r30);
  assert.equal(r30.line, 28.5);
  assert.equal(r30.quoteId, 'q-29');
  assert.equal(r30.providerQuote?.quoteId, 'q-29');
});

test('Q-ALT-ROUND: missing, stale, or below-min-price exact 1-point-lower offer fails closed without substituting unrelated offers', () => {
  const nowMs = Date.parse('2026-12-24T09:40:00Z');
  const ctx = { eventId: '100', playerId: '1', market: 'pts', nowMs, maxQuoteAgeMs: 30 * 60 * 1000 };

  // O19.5 (20+) is nearest to 28.5 * 0.70 = 19.95; O17.5 (18+), O16.5 (17+), and O20.5 (21+) exist, but O18.5 (19+) is absent -> MUST return null (never substitute O17.5 or O20.5!)
  const missingExact = findClosestQueenAltLine(
    28.5,
    [
      { line: 20.5, side: 'over', decimalOdds: 1.28, vendor: 'DraftKings', quoteId: 'q-21', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
      { line: 19.5, side: 'over', decimalOdds: 1.22, vendor: 'DraftKings', quoteId: 'q-20', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
      { line: 17.5, side: 'over', decimalOdds: 1.14, vendor: 'DraftKings', quoteId: 'q-18', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
      { line: 16.5, side: 'over', decimalOdds: 1.10, vendor: 'DraftKings', quoteId: 'q-17', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
    ],
    ctx
  );
  assert.equal(missingExact, null, 'must never substitute O17.5 or O20.5 when O18.5 is absent');

  // O18.5 exists, but is stale (>30m old) -> fails freshness gate -> returns null
  const staleLower = findClosestQueenAltLine(
    28.5,
    [
      { line: 19.5, side: 'over', decimalOdds: 1.22, vendor: 'DraftKings', quoteId: 'q-20', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
      { line: 18.5, side: 'over', decimalOdds: 1.18, vendor: 'DraftKings', quoteId: 'q-19-stale', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T08:00:00Z' },
    ],
    ctx
  );
  assert.equal(staleLower, null, 'stale 1-pt-lower offer is rejected');

  // O18.5 exists, but fails min-price gate (<= 1.001) -> returns null
  const unpricedLower = findClosestQueenAltLine(
    28.5,
    [
      { line: 19.5, side: 'over', decimalOdds: 1.22, vendor: 'DraftKings', quoteId: 'q-20', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
      { line: 18.5, side: 'over', decimalOdds: 1.001, vendor: 'DraftKings', quoteId: 'q-19-low', eventId: '100', playerId: '1', market: 'pts', quotedAt: '2026-12-24T09:35:00Z' },
    ],
    ctx
  );
  assert.equal(unpricedLower, null, 'min-price-failing 1-pt-lower offer is rejected');
});

test('Q-ALT-ROUND: non-round points thresholds and ALL non-points / combination markets stay untouched', () => {
  // Non-round points thresholds: 18+ (O17.5), 19+ (O18.5), 22+ (O21.5), 23+ (O22.5)
  for (const [mainLine, expectedAlt] of [
    [25.0, 17.5], // 17.5 -> 18+
    [26.5, 18.5], // 18.5 -> 19+
    [30.5, 21.5], // 21.5 -> 22+
    [32.5, 22.5], // 22.5 -> 23+
  ]) {
    const res = findClosestQueenAltLine(
      mainLine,
      [
        { line: expectedAlt, side: 'over', decimalOdds: 1.22, vendor: 'DraftKings', quoteId: `pts-${expectedAlt}`, market: 'pts' },
        { line: expectedAlt - 1, side: 'over', decimalOdds: 1.16, vendor: 'DraftKings', quoteId: `pts-low-${expectedAlt}`, market: 'pts' },
      ],
      { market: 'pts' }
    );
    assert.ok(res);
    assert.equal(res.line, expectedAlt, `non-round points alt ${expectedAlt} stays unchanged`);
  }

  // Every non-points & combination market with 0/5-ending achieved thresholds (10+, 15+, 20+, 25+, 30+) MUST stay untouched!
  const nonPointsCases = [
    ['reb', 13.5, 9.5],  // 10+ rebounds
    ['ast', 13.5, 9.5],  // 10+ assists
    ['pa', 28.5, 19.5],  // 20+ P+A
    ['pr', 28.5, 19.5],  // 20+ P+R
    ['pra', 35.5, 24.5], // 25+ PRA
    ['ra', 20.5, 14.5],  // 15+ R+A
    ['fg3m', 6.5, 4.5],  // 5+ 3PM
    ['stl', 6.5, 4.5],   // 5+ Steals
    ['blk', 6.5, 4.5],   // 5+ Blocks
  ];
  for (const [mkt, mainLine, roundLine] of nonPointsCases) {
    const res = findClosestQueenAltLine(
      mainLine,
      // Note: no (roundLine - 1) candidate is even needed because non-points markets must never step down
      [{ line: roundLine, side: 'over', decimalOdds: 1.25, vendor: 'FanDuel', quoteId: `${mkt}-${roundLine}`, market: mkt }],
      { market: mkt }
    );
    assert.ok(res, `${mkt} market keeps round alt line without requiring 1-pt-lower offer`);
    assert.equal(res.line, roundLine, `${mkt} market line ${roundLine} untouched`);
    assert.equal(res.quoteId, `${mkt}-${roundLine}`);
  }
});

test('Q-ALT-ROUND: row.queenAltLine preselected bypass enforces identical contract and pipeline leaves regular/under/combo rows intact', async () => {
  // 1. Direct resolveProspectiveQueenAltLine unit checks
  const preselectedRoundPts = {
    line: 19.5,
    side: 'over',
    decimalOdds: 1.20,
    americanOdds: '-500',
    vendor: 'DraftKings',
    quoteId: 'pre-20',
    quotedAt: '2026-12-24T09:30:00Z',
    market: 'pts',
  };
  // Without O18.5 in candidates (even when O17.5 exists), preselected O19.5 cannot bypass Q-ALT-ROUND and fails closed
  assert.equal(
    resolveProspectiveQueenAltLine(
      28.5,
      preselectedRoundPts,
      [{ line: 17.5, side: 'over', decimalOdds: 1.14, vendor: 'DraftKings', quoteId: 'cand-18', market: 'pts' }],
      { market: 'pts' }
    ),
    null,
    'preselected 20+ (O19.5) points alt cannot bypass Q-ALT-ROUND and never substitutes O17.5'
  );

  // With genuine O18.5 in candidates, preselected O19.5 steps down to O18.5 and keeps O18.5 provenance
  const steppedPreselected = resolveProspectiveQueenAltLine(
    28.5,
    preselectedRoundPts,
    [
      {
        line: 18.5,
        side: 'over',
        decimalOdds: 1.16,
        americanOdds: '-625',
        vendor: 'DraftKings',
        quoteId: 'cand-19',
        quotedAt: '2026-12-24T09:31:00Z',
        market: 'pts',
        providerQuote: { provider: 'BALLDONTLIE', quoteId: 'cand-19', line: 18.5, decimalOdds: 1.16 },
      },
    ],
    { market: 'pts', logs: SAMPLE_LOGS }
  );
  assert.ok(steppedPreselected);
  assert.equal(steppedPreselected.line, 18.5);
  assert.equal(steppedPreselected.quoteId, 'cand-19');
  assert.equal(steppedPreselected.providerQuote?.quoteId, 'cand-19');

  // Non-round preselected pts (O17.5 = 18+) and round preselected PRA (O24.5 = 25+) stay intact
  const keptNonRoundPts = resolveProspectiveQueenAltLine(
    25.5,
    { line: 17.5, side: 'over', decimalOdds: 1.23, vendor: 'DraftKings', quoteId: 'pre-18', market: 'pts' },
    [],
    { market: 'pts' }
  );
  assert.equal(keptNonRoundPts?.line, 17.5);
  assert.equal(keptNonRoundPts?.quoteId, 'pre-18');

  const keptRoundPra = resolveProspectiveQueenAltLine(
    35.5,
    { line: 24.5, side: 'over', decimalOdds: 1.21, vendor: 'DraftKings', quoteId: 'pre-pra-25', market: 'pra' },
    [],
    { market: 'pra' }
  );
  assert.equal(keptRoundPra?.line, 24.5);
  assert.equal(keptRoundPra?.quoteId, 'pre-pra-25');

  // 2. End-to-end pipeline check (regular lines, unders, PRA 25+, PTS 10+->9+, PTS 15+ missing 14+ -> null)
  const mockFetch = async url => {
    const u = String(url);
    if (u.includes('site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          events: [
            {
              id: '401999111',
              date: '2026-12-25T00:00Z',
              status: { type: { state: 'pre' } },
              competitions: [
                {
                  competitors: [
                    { homeAway: 'away', team: { id: '2', abbreviation: 'BOS' } },
                    { homeAway: 'home', team: { id: '18', abbreviation: 'NYK' } },
                  ],
                },
              ],
            },
          ],
        }),
      };
    }
    if (u.includes('/teams/') && u.includes('/roster')) {
      const isBos = u.includes('/teams/2/');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          athletes: isBos
            ? [
                { id: '101', fullName: 'Alpha Scorer', position: { abbreviation: 'G' }, injuries: [] },
                { id: '102', fullName: 'Beta Wing', position: { abbreviation: 'F' }, injuries: [] },
              ]
            : [{ id: '103', fullName: 'Gamma Combo', position: { abbreviation: 'C' }, injuries: [] }],
        }),
      };
    }
    if (u.includes('propBets')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          pageCount: 1,
          items: [
            // Alpha Scorer PTS regular 13.5 (70% = 9.45 -> 10+ [O9.5] -> steps down to 9+ [O8.5])
            { id: 'reg-a-o', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/101' }, type: { name: 'Total Points' }, current: { target: { value: 13.5 } }, odds: { american: { value: '-110' }, decimal: { value: '1.91' } } },
            { id: 'reg-a-u', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/101' }, type: { name: 'Total Points' }, current: { target: { value: 13.5 } }, odds: { american: { value: '-110' }, decimal: { value: '1.91' } } },
            { id: 'ms-a-10', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/101' }, type: { name: 'Points Milestones' }, current: { target: { value: 10 } }, odds: { american: { value: '-450' }, decimal: { value: '1.22' }, total: { value: '10+' } } },
            { id: 'ms-a-9', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/101' }, type: { name: 'Points Milestones' }, current: { target: { value: 9 } }, odds: { american: { value: '-600' }, decimal: { value: '1.17' }, total: { value: '9+' } } },
            // Beta Wing PTS regular 20.5 (70% = 14.35 -> 15+ [O14.5], 14+ missing, 12+ present -> must be null!)
            { id: 'reg-b-o', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/102' }, type: { name: 'Total Points' }, current: { target: { value: 20.5 } }, odds: { american: { value: '-115' }, decimal: { value: '1.87' } } },
            { id: 'reg-b-u', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/102' }, type: { name: 'Total Points' }, current: { target: { value: 20.5 } }, odds: { american: { value: '-105' }, decimal: { value: '1.95' } } },
            { id: 'ms-b-15', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/102' }, type: { name: 'Points Milestones' }, current: { target: { value: 15 } }, odds: { american: { value: '-420' }, decimal: { value: '1.24' }, total: { value: '15+' } } },
            { id: 'ms-b-12', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/102' }, type: { name: 'Points Milestones' }, current: { target: { value: 12 } }, odds: { american: { value: '-800' }, decimal: { value: '1.13' }, total: { value: '12+' } } },
            // Gamma Combo PRA regular 35.5 (70% = 24.85 -> 25+ [O24.5] PRA -> must stay O24.5!)
            { id: 'reg-g-o', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/103' }, type: { name: 'Total Points, Rebounds, and Assists' }, current: { target: { value: 35.5 } }, odds: { american: { value: '-112' }, decimal: { value: '1.89' } } },
            { id: 'reg-g-u', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/103' }, type: { name: 'Total Points, Rebounds, and Assists' }, current: { target: { value: 35.5 } }, odds: { american: { value: '-108' }, decimal: { value: '1.93' } } },
            { id: 'ms-g-25', athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/103' }, type: { name: 'Points + Assists + Rebounds Milestones' }, current: { target: { value: 25 } }, odds: { american: { value: '-430' }, decimal: { value: '1.23' }, total: { value: '25+' } } },
          ],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const svc = createCourtKingsSlateService({
    fetchImpl: mockFetch,
    getBallDontLieKey: () => '',
    now: () => new Date('2026-12-24T12:00:00Z'),
  });
  const slate = await svc.buildSlate({ forceRefresh: true });

  const alphaOver = slate.props.find(p => p.player === 'Alpha Scorer' && p.side === 'over');
  const alphaUnder = slate.props.find(p => p.player === 'Alpha Scorer' && p.side === 'under');
  const betaOver = slate.props.find(p => p.player === 'Beta Wing' && p.side === 'over');
  const gammaOver = slate.props.find(p => p.player === 'Gamma Combo' && p.side === 'over');

  assert.equal(alphaOver?.line, 13.5, 'regular points Over line untouched');
  assert.equal(alphaOver?.queenAltLine?.line, 8.5, '10+ (O9.5) points alt stepped down to 9+ (O8.5)');
  assert.equal(alphaOver?.queenAltLine?.quoteId, 'ms-a-9');
  assert.equal(alphaUnder?.line, 13.5, 'regular points Under line untouched');
  assert.equal(alphaUnder?.queenAltLine, null, 'Under side never attaches alt Over line');

  assert.equal(betaOver?.line, 20.5, 'regular points Over line untouched when alt missing');
  assert.equal(betaOver?.queenAltLine, null, '15+ (O14.5) without 14+ (O13.5) fails closed and ignores 12+ (O11.5)');

  assert.equal(gammaOver?.line, 35.5, 'regular PRA Over line untouched');
  assert.equal(gammaOver?.queenAltLine?.line, 24.5, 'PRA 25+ (O24.5) combination market untouched by Q-ALT-ROUND');
});
