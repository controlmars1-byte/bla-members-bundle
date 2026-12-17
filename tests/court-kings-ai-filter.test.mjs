import test from 'node:test';
import assert from 'node:assert/strict';
import { aiFilterReason, LEADERBOARD_MARKETS } from '../site/court-kings/player-stats.mjs';

const now = new Date('2026-12-17T00:00Z');
const stats = { status:'fresh', season:'2026-27', updated:+now };
const game = { state:'pre', tipISO:'2026-12-17T01:00Z' };
function check(side, { market='pts', player={}, defense={}, prop={}, schedule={}, data={} }={}) {
  const over = side === 'over';
  const row = {
    market, side, opp:'BOS', verifiedPosition:'PG', line:5,
    logs:Array.from({length:10}, (_,i)=>({date:String(i+1), minutes:20, stat:i<6?(over?6:4):5})),
    nbaStats:{gp:10,isFullLast5:true,seasonMpg:27,recentMpg:27,deltaMpg:0,fg3aPerGame:over?6:3,...player},
    dvpVerified:{opp:'BOS', position:'PG', market,season:stats.season,oppGames:10,
      teamsRanked:30,unscaledRank:over?23:8,scaled:false,...defense},...prop
  };
  return aiFilterReason(row,{...game,...schedule},{...stats,...data},now);
}
test('all ten markets support both sides and pushes do not count as hits',()=>{
  for(const {ckMarket:market} of LEADERBOARD_MARKETS) for(const side of ['over','under']){
    assert.equal(check(side,{market}),null);
    assert.ok(check(side,{market,prop:{line:side==='over'?6:4}}));
  }
});
test('skip started, live, tomorrow, stale, unknown, incomplete and flagged records',()=>{
  for(const args of [{schedule:{state:'in'}},{schedule:{tipISO:now.toISOString()}},
    {schedule:{tipISO:'2026-12-17T13:00Z'}},{data:{status:'stale'}},{data:{updated:+now-21600000}},
    {data:{season:'2025-26'}},{prop:{logs:[]}},{prop:{questionable:true}},{prop:{availability:'D'}},
    {player:{gp:9}},{player:{isFullLast5:false}},{defense:{market:'reb'}},{defense:{position:'PF'}},
    {defense:{teamsRanked:29}},{defense:{scaled:true}},{defense:{oppGames:9}},{defense:{unscaledRank:15}}]){
    for(const side of ['over','under']) assert.ok(check(side,args), JSON.stringify(args));
  }
});
test('minutes, role change and attempt boundaries use raw numbers',()=>{
  for (const player of [{seasonMpg:26.99},{deltaMpg:-3}]) assert.ok(check('over',{player}));
  for (const player of [{seasonMpg:28},{deltaMpg:3},{recentMpg:28}]) assert.ok(check('under',{player}));
  assert.ok(check('over',{market:'fg3m',player:{fg3aPerGame:5.99}}));
  assert.ok(check('under',{market:'fg3m',player:{fg3aPerGame:3.5}}));
});
