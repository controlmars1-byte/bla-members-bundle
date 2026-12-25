import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bdlQuoteProvenance,
  readOnlyQuoteFields,
  normalizeOfficialActiveRosterSnapshot,
  normalizeOfficialScoreboardSnapshot,
  parseVerifiedPeriodSeconds,
  validateOfficialFinalAndQuarterMinutes,
} from '../site/court-kings/provider-quote-provenance.mjs';

const nowMs = Date.parse('2026-12-23T20:10:00Z');
const row = {
  id: 5002,
  game_id: 888,
  player_id: 132,
  vendor: 'FanDuel',
  updated_at: '2026-12-23T20:05:00Z',
  market: { type: 'over_under', over_odds: -110, under_odds: -115 },
  line_value: '21.5',
  prop_type: 'points',
};
const input = { line: 21.5, side: 'over', market: 'pts', decimalOdds: 1.91, nowMs };

const THIRTY_TEAMS = [
  'ATL', 'BOS', 'BKN', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GSW',
  'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NOP', 'NYK',
  'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SAC', 'SAS', 'TOR', 'UTA', 'WAS',
];

test('provider IDs and source date preserved, not settlement identity or funding eligibility', () => {
  const p = bdlQuoteProvenance(row, 888, input);
  assert.deepEqual(p, {
    source: 'BALLDONTLIE',
    quoteId: '5002',
    quotedAt: row.updated_at,
    providerEventId: '888',
    providerPlayerId: '132',
    vendor: 'FanDuel',
    market: 'pts',
    side: 'over',
    line: 21.5,
    decimalOdds: 1.91,
    rawLineValue:'21.5',rawAmericanOdds:-110,providerPropType:'points',providerMarketType:'over_under',
    expiresAt: Date.parse(row.updated_at) + 30 * 60 * 1000,
  });
  assert.equal(p.eventId, undefined);
  assert.equal(p.playerId, undefined);
  assert.equal(p.coinEligible, undefined);
  assert.equal(bdlQuoteProvenance(row,888,{...input,decimalOdds:1.92}),null);
  assert.equal(bdlQuoteProvenance(row,888,{...input,line:20.5}),null);
  assert.equal(bdlQuoteProvenance(row,888,{...input,market:'reb'}),null);
  assert.equal(readOnlyQuoteFields(p, nowMs).quoteId, '5002');
  assert.equal(readOnlyQuoteFields({...p,expiresAt:p.expiresAt+1000},nowMs).quoteId,null,'cache cannot extend lifetime');
});

test('never infer missing ID, event, vendor or timestamp; reject wrong event, future and stale quotes', () => {
  for (const change of [
    { id: null },
    { game_id: null },
    { game_id: 999 },
    { player_id: null },
    { vendor: '' },
    { updated_at: null },
    { updated_at: 'tomorrow' },
    { updated_at: '2026-12-23T20:11:00Z' },
    { updated_at: '2026-12-23T19:40:00Z' },
  ]) {
    const bad = { ...row, ...change };
    assert.equal(bdlQuoteProvenance(bad, 888, input), null);
  }
  assert.deepEqual(readOnlyQuoteFields(null, nowMs), { quoteId: null, quotedAt: null, providerQuote: null });
});

test('cache hydration cannot extend quote lifetime; sides retain exact identity', () => {
  const p = bdlQuoteProvenance(row, 888, { ...input, side: 'under', decimalOdds: 1.87 });
  assert.equal(p.side, 'under');
  assert.equal(p.decimalOdds, 1.87);
  assert.deepEqual(readOnlyQuoteFields(p, p.expiresAt), { quoteId: null, quotedAt: null, providerQuote: null });
  const milestone = { ...row, market: { type: 'milestone', odds: -390 } };
  assert.equal(bdlQuoteProvenance(milestone, 888, { ...input, side: 'under' }), null);
});

test('actual BDL fallback pipeline preserves exact source fields for both prices while unbound quotes stay read-only', async () => {
  const { createCourtKingsSlateService } = await import('../site/court-kings/pipeline.mjs');
  let clock = nowMs;
  const fake = async url => {
    const u = String(url);
    const ok = data => ({ ok: true, status: 200, json: async () => data });
    if (u.includes('balldontlie.io') && u.includes('/v1/games')) {
      return ok({
        data: [
          {
            id: 888,
            datetime: '2026-12-24T03:00:00Z',
            status_state: 'scheduled',
            visitor_team: { abbreviation: 'DEN' },
            home_team: { abbreviation: 'LAL' },
          },
        ],
      });
    }
    if (u.includes('balldontlie.io') && u.includes('/v1/players/active')) {
      return ok({
        data: [{ id: 132, first_name: 'Test', last_name: 'Player', position: 'G', team: { abbreviation: 'LAL' } }],
        meta: { next_cursor: null },
      });
    }
    if (u.includes('balldontlie.io') && u.includes('/v2/odds/player_props')) {
      return ok({ data: [row, { ...row, id: 5003, updated_at: undefined, line_value: '14' }] });
    }
    return ok({ events: [], data: [], items: [], meta: { next_cursor: null } });
  };
  const svc = createCourtKingsSlateService({
    fetchImpl: fake,
    getBdlKey: () => 'fixture-key',
    now: () => new Date(clock),
    ttlMs: 1,
  });
  const kv = { get: async () => null };
  let slate = await svc.buildSlate({ kv, forceRefresh: true });
  for (const side of ['over', 'under']) {
    const p = slate.props.find(p => p.side === side);
    assert.ok(p);
    assert.equal(p.coinEligible, false);
    assert.equal(p.quoteId, '5002');
    assert.equal(p.providerQuote.side, side);
    assert.equal(p.providerQuote.decimalOdds, p.decimalOdds);
    assert.equal(p.providerQuote.providerEventId, '888');
    assert.equal(p.providerQuote.providerPlayerId, '132');
    assert.equal(p.providerQuote.eventId, undefined);
  }
  const over = slate.props.find(p => p.side === 'over');
  assert.ok(over.queenAltLine, 'display-only alt with missing time remains visible');
  assert.equal(over.queenAltLine.quoteId, null);
  assert.equal(over.queenAltLine.quotedAt, null);
  clock = Date.parse(row.updated_at) + 30 * 60 * 1000 + 1;
  slate = await svc.buildSlate({ kv, forceRefresh: true });
  assert.ok(slate.props.length);
  assert.ok(slate.props.every(p => !p.quoteId && !p.providerQuote && !p.coinEligible));
});

test('mixed ESPN + BDL slate attaches genuine BDL providerQuote to matching regular and alt lines without synthetic ESPN fallback', async () => {
  const { createCourtKingsSlateService } = await import('../site/court-kings/pipeline.mjs');
  let clock = Date.parse('2026-12-24T09:22:56.000Z');
  const fake = async url => {
    const u = String(url);
    const ok = data => ({ ok: true, status: 200, json: async () => data });
    if (u.includes('site.api.espn.com') && u.includes('/scoreboard')) {
      return ok({
        events: [
          {
            id: '401999001',
            date: '2026-12-25T17:00:00Z',
            status: { type: { state: 'pre' } },
            competitions: [
              {
                id: '401999001',
                competitors: [
                  { homeAway: 'away', team: { id: '24', abbreviation: 'SAS' } },
                  { homeAway: 'home', team: { id: '18', abbreviation: 'NYK' } },
                ],
              },
            ],
          },
        ],
      });
    }
    if (u.includes('sports.core.api.espn.com') && u.includes('/propBets')) {
      return ok({
        items: [
          // Matching regular 8.5 PTS pair (will also be returned by BDL)
          {
            athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
            type: { name: 'Total Points' },
            current: { target: { value: 8.5 } },
            odds: { american: { value: '-115' } },
          },
          {
            athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
            type: { name: 'Total Points' },
            current: { target: { value: 8.5 } },
            odds: { american: { value: '-111' } },
          },
          // Unmatched ESPN-only 4.5 AST pair (no BDL quote -> MUST keep providerQuote null, never synthetic!)
          {
            athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
            type: { name: 'Total Assists' },
            current: { target: { value: 4.5 } },
            odds: { american: { value: '-120' } },
          },
          {
            athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9001' },
            type: { name: 'Total Assists' },
            current: { target: { value: 4.5 } },
            odds: { american: { value: '-110' } },
          },
        ],
      });
    }
    if (u.includes('site.api.espn.com') && u.includes('/roster')) {
      if (u.includes('/teams/18/roster')) {
        return ok({
          team: { abbreviation: 'NYK' },
          athletes: [{ id: '9001', fullName: 'Fixture Wing', position: { abbreviation: 'SF' } }],
        });
      }
      return ok({ team: { abbreviation: 'BOS' }, athletes: [] });
    }
    if (u.includes('balldontlie.io') && u.includes('/v1/games')) {
      return ok({
        data: [
          {
            id: 7771,
            datetime: '2026-12-25T17:00:00Z',
            status_state: 'scheduled',
            visitor_team: { abbreviation: 'SAS' },
            home_team: { abbreviation: 'NYK' },
          },
        ],
      });
    }
    if (u.includes('balldontlie.io') && u.includes('/v1/players/active')) {
      return ok({
        data: [{ id: 901, first_name: 'Fixture', last_name: 'Wing', position: 'F', team: { abbreviation: 'NYK' } }],
        meta: { next_cursor: null },
      });
    }
    if (u.includes('balldontlie.io') && u.includes('/v2/odds/player_props')) {
      // Simulate 19-second pacing advance before BDL responds (like live Render autopilot)
      clock = Date.parse('2026-12-24T09:23:16.000Z');
      return ok({
        data: [
          {
            id: 88001,
            game_id: 7771,
            player_id: 901,
            vendor: 'draftkings',
            updated_at: '2026-12-24T09:23:15.769Z',
            prop_type: 'points',
            line_value: '8.5',
            market: { type: 'over_under', over_odds: -115, under_odds: -108 },
          },
          {
            id: 88002,
            game_id: 7771,
            player_id: 901,
            vendor: 'draftkings',
            updated_at: '2026-12-24T09:23:15.769Z',
            prop_type: 'points',
            line_value: '6',
            market: { type: 'milestone', odds: -340 },
          },
        ],
      });
    }
    return ok({ events: [], data: [], items: [], meta: { next_cursor: null } });
  };

  const svc = createCourtKingsSlateService({
    fetchImpl: fake,
    getBdlKey: () => 'fixture-key',
    now: () => new Date(clock),
    ttlMs: 60000,
  });
  const slate = await svc.buildSlate({ kv: { get: async () => null }, forceRefresh: true });
  const ptsOver = slate.props.find(p => p.market === 'pts' && p.side === 'over');
  const ptsUnder = slate.props.find(p => p.market === 'pts' && p.side === 'under');
  const astOver = slate.props.find(p => p.market === 'ast' && p.side === 'over');

  assert.ok(ptsOver?.providerQuote, 'regular Over on ESPN+BDL slate receives genuine BDL providerQuote');
  assert.equal(ptsOver.providerQuote.quoteId, '88001');
  assert.equal(ptsOver.providerQuote.providerEventId, '7771');
  assert.equal(ptsOver.providerQuote.providerPlayerId, '901');
  assert.equal(ptsOver.decimalOdds, ptsOver.providerQuote.decimalOdds);
  assert.equal(ptsOver.coinEligible, false);

  assert.ok(ptsUnder);
  assert.equal(ptsUnder.providerQuote ?? null,null,'mismatching live BDL price is not substituted into the ESPN display');
  assert.equal(ptsUnder.americanOdds,'-111');

  assert.ok(ptsOver.queenAltLine?.providerQuote, 'alt Over receives genuine BDL milestone providerQuote');
  assert.equal(ptsOver.queenAltLine.providerQuote.quoteId, '88002');
  assert.equal(ptsOver.queenAltLine.line, 5.5);

  assert.ok(astOver);
  assert.equal(astOver.providerQuote ?? null, null, 'unmatched ESPN prop never gets synthetic providerQuote');
  assert.equal(astOver.quoteId ?? null, null);
});

test('official NBA 30-team active roster, 10-digit scoreboard, final boxscore, and exact quarter-minutes validation', () => {
  const capturedAt = Date.parse('2026-12-24T09:20:00Z');
  const rowSet = [];
  let pid = 1000;
  for (const tri of THIRTY_TEAMS) {
    for (let i = 0; i < 12; i += 1) {
      pid += 1;
      rowSet.push([pid, `Player ${pid}`, 1, 1610612700 + THIRTY_TEAMS.indexOf(tri), tri]);
    }
  }
  // Inactive / waived row should be omitted cleanly, never marked active
  rowSet.push([99999, 'Waived Veteran', 0, 0, '']);

  const validRawRoster = {
    parameters: { LeagueID: '00', Season: '2026-27', IsOnlyCurrentSeason: '1' },
    resultSets: [
      {
        name: 'CommonAllPlayers',
        headers: ['PERSON_ID', 'DISPLAY_FIRST_LAST', 'ROSTERSTATUS', 'TEAM_ID', 'TEAM_ABBREVIATION'],
        rowSet,
      },
    ],
  };

  const roster = normalizeOfficialActiveRosterSnapshot(validRawRoster, { season: '2026-27', capturedAt });
  assert.ok(roster);
  assert.equal(roster.source, 'NBA:official-current-roster');
  assert.equal(roster.complete, true);
  assert.equal(roster.teamsCount, 30);
  assert.equal(roster.rows.length, 360);
  assert.ok(roster.rows.every(r=>r.traded===null&&r.currentTeamVerified===true),'active roster does not invent trade status');
  assert.equal(roster.rows.some(r => r.id === 99999), false);

  // Reject season-totals substitute (LeagueDashPlayerStats) and incomplete <30-team response
  assert.equal(
    normalizeOfficialActiveRosterSnapshot(
      { ...validRawRoster, resultSets: [{ name: 'LeagueDashPlayerStats', headers: [], rowSet: [] }] },
      { season: '2026-27', capturedAt }
    ),
    null
  );
  assert.equal(
    normalizeOfficialActiveRosterSnapshot(
      {
        ...validRawRoster,
        resultSets: [{ ...validRawRoster.resultSets[0], rowSet: rowSet.slice(0, 120) }],
      },
      { season: '2026-27', capturedAt }
    ),
    null
  );

  // Official 10-digit scoreboard vs rejected 9-digit ESPN ID
  const sb = normalizeOfficialScoreboardSnapshot(
    {
      scoreboard: {
        games: [
          {
            gameId: '0022600010',
            awayTeam: { teamTricode: 'SAS' },
            homeTeam: { teamTricode: 'NYK' },
            gameTimeUTC: '2026-12-25T17:00:00Z',
            gameStatus: 1,
          },
        ],
      },
    },
    { capturedAt }
  );
  assert.ok(sb);
  assert.equal(sb.source, 'NBA:official-scoreboard');
  assert.equal(sb.rows[0].gameId, '0022600010');
  assert.equal(
    normalizeOfficialScoreboardSnapshot(
      {
        scoreboard: {
          games: [
            {
              gameId: '401909097',
              awayTeam: { teamTricode: 'SAS' },
              homeTeam: { teamTricode: 'NYK' },
              gameTimeUTC: '2026-12-25T17:00:00Z',
              gameStatus: 1,
            },
          ],
        },
      },
      { capturedAt }
    ),
    null
  );

  // Exact period seconds & official final boxscore validation
  assert.equal(parseVerifiedPeriodSeconds('PT08M15.00S'), 495);
  assert.equal(parseVerifiedPeriodSeconds('PT00M00.00S'), 0);
  assert.equal(parseVerifiedPeriodSeconds('0:00'), 0);
  assert.equal(parseVerifiedPeriodSeconds('0'), null, 'ambiguous whole-minute 0 rejected');

  const makePeriodBox = (q4MinP1) => ({
    gameId: '0022600010',
    gameStatus: 3,
    homeTeam: {
      score: 118,
      players: [{ personId: 1001, played: '1', statistics: { minutes: q4MinP1, points: 14, reboundsTotal: 8, assists: 5 } }],
    },
    awayTeam: {
      score: 95,
      players: [{ personId: 1002, played: '0', statistics: { minutes: 'PT00M00.00S', points: 0, reboundsTotal: 0, assists: 0 } }],
    },
  });

  const finalCheck = validateOfficialFinalAndQuarterMinutes(makePeriodBox('PT32M00.00S'), {
    expectedGameId: '0022600010',
    periodBoxes: {
      1: {...makePeriodBox('PT10M00.00S'),period:1},
      2: {...makePeriodBox('PT11M00.00S'),period:2},
      3: {...makePeriodBox('PT11M00.00S'),period:3},
      4: {...makePeriodBox('PT00M00.00S'),period:4},
    },
  });
  assert.ok(finalCheck);
  assert.equal(finalCheck.source, 'NBA:official-boxscore');
  assert.equal(finalCheck.finalMargin, 23);
  assert.deepEqual(finalCheck.quarterMinutesByPlayer.get('1001'), {
    q1ToQ3Seconds: 1920,
    q4Seconds: 0,
    quarters: { 1: 600, 2: 660, 3: 660, 4: 0 },
    verified: true,
  });

  // Ambiguous whole-minute "0" in Q4 fails quarterMinutes verification closed
  const ambigCheck = validateOfficialFinalAndQuarterMinutes(makePeriodBox('PT32M00.00S'), {
    expectedGameId: '0022600010',
    periodBoxes: {
      1: {...makePeriodBox('PT10M00.00S'),period:1},
      2: {...makePeriodBox('PT11M00.00S'),period:2},
      3: {...makePeriodBox('PT11M00.00S'),period:3},
      4: {...makePeriodBox('0'),period:4},
    },
  });
  assert.equal(ambigCheck.quarterMinutesByPlayer.has('1001'), false);
  const repeated=validateOfficialFinalAndQuarterMinutes(makePeriodBox('PT32M00.00S'),{expectedGameId:'0022600010',periodBoxes:{1:makePeriodBox('PT08M00.00S'),2:makePeriodBox('PT08M00.00S'),3:makePeriodBox('PT08M00.00S'),4:makePeriodBox('PT08M00.00S')}});
  assert.equal(repeated.quarterMinutesByPlayer.has('1001'),false,'same full-game ID does not establish quarter identity');
});
