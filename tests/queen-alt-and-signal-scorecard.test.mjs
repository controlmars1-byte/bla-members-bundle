import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findClosestQueenAltLine, queenPicks, queenLeaders, queenResearchLabel, QUEEN_RULE_VERSION } from '../site/court-kings/queen-signal.mjs';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';
import { freezePregameQualifyingProps, gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { evaluatePreTipSignalSets } from '../king-signal.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
import { rankCourtKingsBoard } from '../site/court-kings/scoring.mjs';

test('findClosestQueenAltLine picks posted alt Over line closest to 30% reduction with real odds', () => {
  // 20.5 * 0.70 = 14.35 -> closest posted Over line is 14.5
  const alt = findClosestQueenAltLine(20.5, [
    { line: 20.5, side: 'over', decimalOdds: 1.91, americanOdds: '-110', bookmaker: 'DraftKings' },
    { line: 17.5, side: 'over', decimalOdds: 1.52, americanOdds: '-192', bookmaker: 'FanDuel' },
    { line: 14.5, side: 'over', decimalOdds: 1.31, americanOdds: '-320', bookmaker: 'FanDuel' },
    { line: 11.5, side: 'over', decimalOdds: 1.14, americanOdds: '-700', bookmaker: 'FanDuel' },
  ]);
  assert.ok(alt);
  assert.equal(alt.line, 14.5);
  assert.equal(alt.decimalOdds, 1.31);
  assert.equal(alt.americanOdds, '-320');
  assert.equal(alt.bookmaker, 'FanDuel');
  assert.equal(alt.reductionPct, 29.3);

  const label = queenResearchLabel({ side: 'over', line: 20.5, queenAltLine: alt });
  assert.match(label, /Queen Alt Line: Over 14\.5 · -320 \(1\.31\) · FanDuel/);

  // Fails closed when no lower posted line exists
  assert.equal(findClosestQueenAltLine(20.5, [{ line: 20.5, decimalOdds: 1.91 }]), null);
});

test('pipeline ingests BALLDONTLIE milestone & over_under alt lines alongside ESPN main lines without duplicating main board rows', async () => {
  const mockFetch = async url => {
    const u = String(url);
    if (u.includes('espn.com') && u.includes('/scoreboard')) {
      return {
        ok: true,
        json: async () => ({
          events: [{
            id: '401888111',
            date: '2026-12-24T01:00:00Z',
            status: { type: { state: 'pre' } },
            competitions: [{
              competitors: [
                { homeAway: 'away', team: { id: '13', abbreviation: 'LAL' } },
                { homeAway: 'home', team: { id: '6', abbreviation: 'DAL' } },
              ],
            }],
          }],
        }),
      };
    }
    if (u.includes('espn.com') && u.includes('/roster')) {
      const isDal = u.includes('/teams/6/');
      return {
        ok: true,
        json: async () => ({
          team: { abbreviation: isDal ? 'DAL' : 'LAL' },
          athletes: isDal
            ? [{ id: '3945274', fullName: 'Luka Doncic', position: { abbreviation: 'PG' }, injuries: [] }]
            : [],
        }),
      };
    }
    if (u.includes('sports.core.api.espn.com') && u.includes('/propBets')) {
      return {
        ok: true,
        json: async () => ({
          items: [
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 28.5 } }, odds: { american: { value: '-110' }, decimal: { value: 1.91 } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 28.5 } }, odds: { american: { value: '-110' }, decimal: { value: 1.91 } } },
          ],
        }),
      };
    }
    if (u.includes('/v1/stats')) return { ok: true, json: async () => ({ data: [], meta: { next_cursor: null } }) };
    if (u.includes('/v1/games')) {
      return {
        ok: true,
        json: async () => ({
          data: [{ id: 777, datetime: '2026-12-24T01:00:00Z', status_state: 'scheduled', postponed: false, visitor_team: { id: 14, abbreviation: 'LAL' }, home_team: { id: 7, abbreviation: 'DAL' } }],
        }),
      };
    }
    if (u.includes('/v1/players/active')) {
      return {
        ok: true,
        json: async () => ({
          data: [{ id: 132, first_name: 'Luka', last_name: 'Doncic', position: 'G', team: { abbreviation: 'DAL' } }],
          meta: { next_cursor: null },
        }),
      };
    }
    if (u.includes('/v2/odds/player_props')) {
      return {
        ok: true,
        json: async () => ({
          data: [
            // 28.5 * 0.70 = 19.95 -> milestone "20" (20+ = Over 19.5) is 0.45 away!
            { player_id: 132, prop_type: 'points', line_value: '25', vendor: 'FanDuel', market: { type: 'milestone', odds: -210 } },
            { player_id: 132, prop_type: 'points', line_value: '20', vendor: 'FanDuel', market: { type: 'milestone', odds: -420 } },
            { player_id: 132, prop_type: 'points', line_value: '15', vendor: 'FanDuel', market: { type: 'milestone', odds: -1100 } },
          ],
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const svc = createCourtKingsSlateService({
    getBdlKey: () => 'test-bdl-key',
    fetchImpl: mockFetch,
    now: () => new Date('2026-12-23T18:00:00Z'),
  });
  const slate = await svc.buildSlate({ kv: { get: async () => null } });
  const overProps = slate.props.filter(p => p.side === 'over');
  assert.equal(overProps.length, 1, 'keeps single main Over row on board');
  assert.ok(overProps[0].queenAltLine, 'attaches verified ~30% BDL alt line');
  assert.equal(overProps[0].queenAltLine.line, 19.5);
  assert.equal(overProps[0].queenAltLine.americanOdds, '-420');
  assert.equal(overProps[0].queenAltLine.bookmaker, 'FanDuel');
});

test('Top Prop Results 54-play Elite slate filters exclusively through 1 Signal at a time and grades Queen on ~30% Alt Lines', () => {
  const nowMs = Date.parse('2026-12-23T18:00:00Z');
  const tipISO = '2026-12-24T01:00:00Z';

  // Build 54 pre-tip qualifying Elite Over props:
  // - 4 matched to King Signal
  // - 3 matched to Queen Alt Lines (with ~30% reduced queenAltLine: Opening 20.5 -> Alt 14.5)
  // - 2 matched to Rebound Signal
  const makeLogs = val => Array.from({ length: 5 }, (_, i) => ({ date: `2026-12-1${i}`, stat: val, outcome: 'hit' }));
  const makeZones = () => ({ rim: { fga: 12, fgm: 8, oppFgPct: 66, oppRank: 28 } });
  const players = [];
  const props = [];

  for (let i = 1; i <= 54; i++) {
    const pName = `Elite Player ${i}`;
    players.push({
      id: 1000 + i,
      name: pName,
      team: 'BOS',
      GP: 25,
      MIN: i <= 15 ? 825 : 690, // 33.0 MPG for top 15; 27.6 for the rest: enough for Elite (27), not for the Signals (28)
      PTS: i <= 4 ? 750 : i <= 7 ? 520 : 220, // i=1..4 top PPG scorers, i=5..7 top 50 total PTS
      REB: i === 8 || i === 9 ? 300 : 80,
      AST: 80,
      STL: i === 10 ? 55 : 10,
      BLK: i === 11 ? 55 : 5,
      FG3M: 30,
      FG3A: 80,
    });
    const isReb = i === 8 || i === 9;
    props.push({
      id: `prop-${i}`,
      player: pName,
      team: 'BOS',
      opp: 'ORL',
      position: 'PG',
      game: 'BOS @ ORL',
      gameKey: 'BOS-ORL',
      tipISO,
      gameState: 'pre',
      market: isReb ? 'reb' : 'pts',
      side: 'over',
      line: isReb ? 9.5 : 20.5,
      decimalOdds: 1.91,
      americanOdds: '-110',
      dvpRank: isReb ? 27 : i > 20 ? 21 : 26,
      paceL10: isReb ? { team: 92, opp: 112 } : i > 20 ? { team: 100, opp: 100 } : { team: 99, opp: 103 },
      paceL5: isReb ? { team: 92, opp: 112 } : i > 20 ? { team: 100, opp: 100 } : { team: 99, opp: 103 },
      zones: makeZones(),
      logs: makeLogs(isReb ? 12 : 25),
      ...(i >= 5 && i <= 7
        ? {
            queenAltLine: {
              line: 14.5,
              targetLine: 14.35,
              reductionPct: 29.3,
              decimalOdds: 1.32,
              americanOdds: '-310',
              bookmaker: 'FanDuel',
              source: 'BALLDONTLIE',
            },
          }
        : {}),
    });
  }
  // Add filler lower-minute players so top-30 PPG excludes i=5..7
  for (let j = 55; j <= 90; j++) {
    players.push({
      id: 1000 + j,
      name: `Scorer Bench ${j}`,
      team: 'LAL',
      GP: 25,
      MIN: 500,
      PTS: 650,
      REB: 50,
      AST: 40,
      STL: 10,
      BLK: 5,
      FG3M: 20,
      FG3A: 60,
    });
  }

  const slate = { props, games: [{ gameKey: 'BOS-ORL', tipISO, state: 'pre' }], stale: false };
  const statsData = { status: 'fresh', season: '2026-27', players };
  const sigEval = evaluatePreTipSignalSets({ slate, statsData, nowMs });
  assert.equal(sigEval.evaluated, true);

  const frozen = freezePregameQualifyingProps({
    existingStore: { slateDate: '2026-12-23', entries: [], missingSnapshotGames: [] },
    slate,
    signalEvaluation: sigEval,
    nowMs,
  });
  assert.equal(frozen.entries.length, 54, 'all 54 Elite Over props freeze pre-tip');

  // Official Final: Player 5 scores 17 PTS -> MISS on Opening Over 20.5, but HIT on Queen Alt Over 14.5!
  const playersByKey = new Map();
  for (let i = 1; i <= 54; i++) {
    const key = `elite player ${i}`;
    playersByKey.set(key, {
      played: true,
      didNotPlay: false,
      minutes: 34,
      pts: i === 5 ? 17 : i <= 4 ? 26 : 18,
      reb: i === 8 ? 12 : 7,
      ast: 5,
      stl: 2,
      blk: 1,
      fgm: 8,
      fg3m: 2,
    });
  }
  const finals = new Map([
    ['BOS-ORL', { officialFinal: true, voidedGame: false, finalScoreLabel: 'BOS 112 · ORL 104 (Final)', playersByKey }],
  ]);

  const graded = gradeScorecardSnapshot(frozen, finals);
  assert.equal(graded.summary.total, 54);
  // Both lines per signal: Queen grades on its alt line and shows the regular line; King shows regular and "unavailable" alt when no real quote was saved.
  const qb = graded.signalsBreakdown.Queen;
  assert.equal(qb.summary.hits, 3);
  assert.equal(qb.regularSummary.hits, 0, 'players 5-7 scored 17-18 vs the regular 20.5');
  assert.equal(qb.regularSummary.misses, 3);
  const kb = graded.signalsBreakdown.King;
  assert.equal(kb.altSummary.total, 0);
  assert.equal(kb.altSummary.unavailable, kb.summary.total);
  assert.match(renderPropScorecardHtml({ scorecardData: graded, tab: 'all' }), /Alt line: 3-0[\s\S]*Regular line: 0-3/);
  assert.equal(graded.signalsAvailable, true);
  assert.equal(graded.signalsBreakdown.King.summary.total, 4);
  assert.equal(graded.signalsBreakdown.King.summary.hits, 4);
  assert.equal(graded.signalsBreakdown.Queen.summary.total, 3);
  assert.equal(graded.signalsBreakdown.Queen.summary.hits, 3, 'Queen Alt Lines grades 17 & 18 PTS as HIT against ~30% Alt Over 14.5');

  // Default All Elite view shows 54 total props
  const allHtml = renderPropScorecardHtml({ scorecardData: graded, tab: 'all', selectedSignal: '' });
  assert.match(allHtml, /ck-sc-count-total">54</);

  // Clicking King Signal exclusively filters to Elite + King Signal -> 54 changes to 4!
  const kingHtml = renderPropScorecardHtml({ scorecardData: graded, tab: 'all', selectedSignal: 'King' });
  assert.match(kingHtml, /ck-sc-count-total">4</);
  assert.match(kingHtml, /ck-sc-count-hits">4</);
  assert.match(kingHtml, /data-testid="ck-scorecard-signal-name">Kingz Prop</); // owner, 29 Dec 2026: only the tab name
  assert.doesNotMatch(kingHtml, /Show All/);

  // Clicking Queen Alt Lines exclusively filters to Elite + Queen Alt Lines -> 54 changes to 3 & displays Saved Alt Line: Over 14.5!
  const queenHtml = renderPropScorecardHtml({ scorecardData: graded, tab: 'all', selectedSignal: 'Queen' });
  assert.match(queenHtml, /ck-scorecard-signal-name">Queens Signal</);
  assert.match(queenHtml, /ck-sc-count-total">3</);
  assert.match(queenHtml, /ck-sc-count-hits">3</);
  assert.match(queenHtml, /Saved Alt Line:/);
  assert.match(queenHtml, /Over 14\.5/);
  assert.match(queenHtml, /Opening 20\.5/);
  assert.doesNotMatch(queenHtml, /Earlier Queen rule/);

  // Each new Queen entry keeps the real quote, when it was captured and which rule chose it. Other rows are untouched.
  const queenRows = frozen.entries.filter(e => e.signals.includes('Queen'));
  assert.equal(queenRows.length, 3);
  for (const e of queenRows) {
    assert.equal(e.queenRule, QUEEN_RULE_VERSION);
    assert.equal(e.queenQuoteCapturedAt, new Date(nowMs).toISOString());
    assert.equal(e.queenAltLine.line, 14.5);
    assert.equal(e.queenAltLine.decimalOdds, 1.32);
    assert.ok(e.greenIndicators.matchupGreen && Number.isFinite(e.originalRawScore));
  }
  assert.ok(frozen.entries.filter(e => !e.signals.includes('Queen')).every(e => !('queenRule' in e)));

  // The board and the freeze use one selector: same players, same quotes.
  const board = queenPicks(rankCourtKingsBoard(props, { includePace: true, paceWindow: 10, side: 'Over', market: 'all' }).map(r => ({ ...r, queenAltLine: r.queenAltLine || props.find(p => p.id === r.id).queenAltLine, nbaStats: { nbaPlayerId: 1000 + Number(r.id.split('-')[1]), seasonMpg: 33 } })), { leaders: queenLeaders(statsData), postedRows: props, nowMs });
  assert.deepEqual(board.map(r => r.id).sort(), queenRows.map(e => e.id).sort());

  // After tip nothing is recalculated, even if the quote changes.
  const later = structuredClone(slate);
  for (const p of later.props) if (p.queenAltLine) p.queenAltLine.line = 10.5;
  const afterTip = Date.parse(tipISO) + 60000;
  const kept = freezePregameQualifyingProps({ existingStore: frozen, slate: later, signalEvaluation: evaluatePreTipSignalSets({ slate: later, statsData, nowMs: afterTip }), nowMs: afterTip });
  assert.deepEqual(kept.entries, frozen.entries);

  // An older entry keeps its own result and is labelled; void and pending never count in the hit rate.
  const old = structuredClone(frozen);
  for (const e of old.entries) { delete e.queenRule; delete e.queenQuoteCapturedAt; }
  const oldGraded = gradeScorecardSnapshot(old, finals);
  assert.deepEqual(oldGraded.signalsBreakdown.Queen.summary, graded.signalsBreakdown.Queen.summary);
  assert.match(renderPropScorecardHtml({ scorecardData: oldGraded, tab: 'all', selectedSignal: 'Queen' }), /Earlier Queen rule/);
  playersByKey.get('elite player 5').pts = 9;
  playersByKey.get('elite player 6').didNotPlay = true;
  const mixed = gradeScorecardSnapshot(frozen, finals).signalsBreakdown.Queen.summary;
  assert.deepEqual([mixed.hits, mixed.misses, mixed.voids, mixed.hitRatePct], [1, 1, 1, 50]);
  assert.equal(gradeScorecardSnapshot(frozen, new Map()).signalsBreakdown.Queen.summary.hitRatePct, null);

  // A new entry with no American price never shows the regular line's price as if it were the alternate's.
  const noAmerican = structuredClone(frozen);
  for (const e of noAmerican.entries) if (e.queenRule) e.queenAltLine.americanOdds = null;
  assert.ok(gradeScorecardSnapshot(noAmerican, finals).signalsBreakdown.Queen.allResults.every(e => e.americanOdds === null && e.decimalOdds === 1.32));
});

test('dashboard Challenge Center removes in-page Rocket Ladder mount and routes directly to /challenge-center', () => {
  const bundle = readFileSync(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /challenge:"Rocket Ladder Challenge"/);
  assert.doesNotMatch(bundle, /\["ladder","Rocket Ladder Challenge"/);
  assert.match(bundle, /if\(\(c==="challenges"\|\|c==="ladder"\)&&window\.location\.pathname!=="\/index\.html"\)\{window\.location\.assign\("\/challenge-center"\);return\}/);
});

test('pending Queen keeps closest to 70% of regular per game, player and stat, independent of order', () => {
  const entries = [4.5, 2.5, 3.5, 2.5, 8.5, 5.5, 7.5, 2.5, 4.5].map((line, i) => ({
    id: String(i), player: i === 7 ? 'Other' : 'Jayson Tatum', gameKey: i === 8 ? 'B' : 'A',
    market: ['pts','pts','pts','pts','reb','ast','ast','pts','pts'][i],
    line: line + 2, queenAltLine: {line}, side:'over', signalsEvaluated:true, signals:['Queen'], originalScore:80
  }));
  for (const rows of [entries, [...entries].reverse()]) {
    const result = gradeScorecardSnapshot({entries: rows});
    const q = result.signalsBreakdown.Queen;
    assert.deepEqual(q.allResults.map(r=>r.id).sort(), ['0','4','5','7','8']);
    assert.equal(q.summary.pending, 5);
    assert.equal(result.allResults.length, entries.length);
  }
});

test('settlement and cached Queen totals keep Tatum 18.5 once, independent of outcome and order', async () => {
  const { guestSettledScorecard, guestSignalRecords } = await import('../site/court-kings/guest-settled-view.mjs');
  const entries = [18.5,19.5,19.5,16.5].map((line,i) => ({
    id:String(i), player:'Jayson Tatum', gameKey:'CLE-BOS', market:'pts', side:'over',
    line:[26.5,28.5,27.5,26.5][i], queenAltLine:{line}, signalsEvaluated:true,
    signals:['Queen'], originalScore:80, publicSettledEligible:true
  }));
  for (const pts of [22,17]) for(const order of [entries,[...entries].reverse()]) {
    const finals=new Map([['CLE-BOS',{officialFinal:true,playersByKey:new Map([['jayson tatum',{played:true,pts}]])}]]);
    const grade=rows=>gradeScorecardSnapshot({entries:rows},finals).signalsBreakdown.Queen;
    const q=grade(order);
    assert.deepEqual(q.allResults.map(r=>r.line),[18.5]);
    assert.equal(q.summary[pts===22?'hits':'misses'],1);
    assert.equal(q.regularSummary.misses,1);
    const legacy=order.map(row=>grade([row]).allResults[0]);
    const doc={slateDate:'2026-12-28',signalsBreakdown:{Queen:{available:true,allResults:legacy}}};
    assert.deepEqual(guestSettledScorecard(doc).allResults.map(r=>r.line),[18.5]);
    const totals=await guestSignalRecords({get:async()=>null},[doc.slateDate],async()=>doc,()=>[]);
    assert.equal(totals.queen.decided,1);
    assert.equal(entries.length,4);
  }
});
