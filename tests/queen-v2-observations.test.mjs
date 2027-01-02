import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCourtKingsSlateService, observedGameOffers } from '../site/court-kings/pipeline.mjs';
import { createPlayerStatsService } from '../site/court-kings/nba-stats-server.mjs';
import { matchObservedQuotes, queenV2ForMember } from '../queen-v2-bridge.mjs';
import { rankCourtKingsBoard } from '../site/court-kings/scoring.mjs';
import { queenPicks, queenBoxPicks, queenSource, queenBoxAlt, queenResearchLabel } from '../site/court-kings/queen-signal.mjs';
import { standardSlate, standardSlateInParts } from '../weekly-access.mjs';

const instant = Date.parse('2026-12-23T18:00:00Z'), tip = '2026-12-24T01:00:00Z';
const season='2026-27';
const clubs='ATL BOS BKN CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' ');
const parameters={LeagueID:'00',Season:season,SeasonType:'Regular Season',PerMode:'Totals',MeasureType:'Base',LastNGames:0,TeamID:0};
const totals={parameters,resultSets:[{name:'LeagueDashPlayerStats',
  headers:'PLAYER_ID PLAYER_NAME TEAM_ABBREVIATION GP MIN PTS REB AST FG3M STL BLK'.split(' '),
  rowSet:Array.from({length:60},(_,i)=>[i+1,i===6?'Luka Doncic':'Fixture '+i,clubs[i%30],8,264,i===6?200:48,10,10,3,2,1])}]};
const games={parameters,resultSets:[{name:'PlayerGameLogs',
  headers:'SEASON_YEAR PLAYER_ID GAME_ID GAME_DATE WL MIN REB AST PTS'.split(' '),
  rowSet:Array.from({length:8},(_,i)=>[season,7,'league-'+i,'2026-12-1'+i,'W',33,4,4,25])}]};
const official=(at,data)=>createPlayerStatsService({
  clock:()=>at, fetchFn:async url=>Response.json(url.includes('playergamelogs')?data:totals)
})(null);
const fakeFeed=async url=>{
  const u=String(url);
  if (u.includes('/scoreboard')) return Response.json({events:[{id:'401888111',date:tip,status:{type:{state:'pre'}},
    competitions:[{competitors:[{homeAway:'away',team:{id:'13',abbreviation:'LAL'}},{homeAway:'home',team:{id:'6',abbreviation:'DAL'}}]}]}]});
  if (u.includes('/roster')) return Response.json({team:{abbreviation:u.includes('/teams/6/')?'DAL':'LAL'},
    athletes:u.includes('/teams/6/')?[{id:'3945274',fullName:'Luka Doncic',position:{abbreviation:'PG'},injuries:[]}]:[]});
  if (u.includes('/propBets')) return Response.json({items:[{athlete:{$ref:'http://sports.core.api.espn.com/v2/athletes/3945274'},
    type:{name:'Total Points'},current:{target:{value:28.5}},odds:{american:{value:'-110'},decimal:{value:1.91}}}]});
  if (u.includes('/v1/games')) return Response.json({data:[{id:777,datetime:tip,status_state:'scheduled',postponed:false,
    visitor_team:{id:14,abbreviation:'LAL'},home_team:{id:7,abbreviation:'DAL'}}]});
  if (u.includes('/v1/players/active')) return Response.json({data:[{id:132,first_name:'Luka',last_name:'Doncic',position:'G',team:{abbreviation:'DAL'}}]});
  if (u.includes('/v2/odds/player_props')) return Response.json({data:[
    {id:99,game_id:777,player_id:132,prop_type:'points',line_value:'20',vendor:'FanDuel',updated_at:'2026-12-23T17:45:00Z',market:{type:'milestone',odds:-1000}},
    {id:100,game_id:777,player_id:132,prop_type:'points',line_value:'21.5',vendor:'FanDuel',market:{type:'over_under',over_odds:-110,under_odds:-110}},
  ]});
  return Response.json({data:[],meta:{next_cursor:null}});
};

test('official observations join to the captured offer before tip and stay off the wire',async()=>{
  const old=process.env.CK_QUEEN_V2_ENABLED;
  try {
    process.env.CK_QUEEN_V2_ENABLED='1';
    const stats=await official(instant-5000,games);
    const service=createCourtKingsSlateService({getBdlKey:()=> 'fixture', fetchImpl:fakeFeed,now:()=>new Date(instant)});
    const slate=await service.buildSlate({kv:{get:async()=>null}});
    const rows=slate.props.filter(r=>r.side==='over');
    assert.equal(rows.length,1);
    assert.equal(observedGameOffers(rows[0]).length,1);
    const batch=matchObservedQuotes(rows,stats,instant);
    assert.equal(batch.rows.length,1);
    assert.equal(batch.rows[0].queenAltLine.quotedAt,new Date(instant).toISOString());
    assert.equal(batch.rows[0].queenAltLine.decimalOdds,1.10);
    assert.equal(batch.evidence.get('99').playerId,'3945274');
    const accepted = () => ({status:'qualifies',stamp:'Queen V2'});
    const display = queenV2ForMember(slate,stats,instant,accepted);
    assert.notStrictEqual(display,slate);
    assert.ok(!JSON.stringify(slate).includes('queenAltV2Outputs'));
    assert.doesNotMatch(JSON.stringify(display),/league-7|observedOffer|ppgRank|histories/);
    const serialized = JSON.parse(JSON.stringify(display));
    const ranked = rankCourtKingsBoard(serialized.props);
    const options = {nowMs:instant,postedRows:serialized.props,leaders:null};
    assert.equal(queenPicks(ranked,options).length,0);
    const collected = queenBoxPicks(ranked,options);
    assert.equal(collected.length,1,'a V2-only accepted quote can reach the member box');
    const [entry]=collected;
    assert.ok(queenBoxAlt(entry));
    assert.equal(entry.queenAltLine.quoteId,'99');
    assert.equal(entry.queenAltLine.line,batch.rows[0].queenAltLine.line);
    assert.equal(entry.queenAltLine.decimalOdds,batch.rows[0].queenAltLine.decimalOdds);
    assert.equal(queenSource(entry).id,rows[0].id);
    assert.match(queenResearchLabel(entry),/Queen V2: Over/);
    assert.doesNotMatch(queenResearchLabel(entry),/undefined|NaN|unavailable/);
    for (const reduced of [standardSlate(display),await standardSlateInParts(display)]) {
      assert.ok(!JSON.stringify(reduced).includes('queenAltV2Outputs'));
      assert.equal(queenBoxPicks(ranked,{...options,postedRows:reduced.props}).length,0);
    }
    for (const result of [null,{status:'unknown'},{status:'qualifies',stamp:'Queen'}, {status:'miss'}])
      assert.strictEqual(queenV2ForMember(slate,stats,instant,()=>result),slate);
    assert.strictEqual(queenV2ForMember(slate,stats,instant,()=>{throw Error('unavailable');}),slate);
    assert.strictEqual(queenV2ForMember(slate,structuredClone(stats),instant,accepted),slate);
    assert.strictEqual(queenV2ForMember(slate,stats,instant+30*60000,accepted),slate);
    const stale={...slate,stale:true};
    assert.strictEqual(queenV2ForMember(stale,stats,instant,accepted),stale);
    assert.equal(batch.evidence.get('99').logs[0].gameId,'league-7');
    assert.equal(batch.evidence.get('99').logs[0].completedAt,new Date(instant-5000).toISOString());
    assert.doesNotMatch(JSON.stringify({slate,stats}),/league-7|observedOffer|ppgRankAsOf|histories/);
    assert.equal(matchObservedQuotes(rows,stats,instant+31*60000).evidence,null);
    assert.equal(matchObservedQuotes(rows,structuredClone(stats),instant).evidence,null);
    assert.equal(matchObservedQuotes(rows,await official(instant+3000,games),instant+4000).evidence,null);
    const partial=structuredClone(games);
    partial.resultSets[0].rowSet[7][4]=null;
    assert.equal(matchObservedQuotes(rows,await official(instant-5000,partial),instant).evidence.size,0);
  } finally {
    if (old===undefined) delete process.env.CK_QUEEN_V2_ENABLED;
    else process.env.CK_QUEEN_V2_ENABLED=old;
  }
});
