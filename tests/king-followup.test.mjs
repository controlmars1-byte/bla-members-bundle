import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { skipFollowup, followupVersion, keepKingResult } from '../king-followup.mjs';
import { confirmedPicks, createKingFeed, recordFinal, restoreSeason } from '../king-prop-feed.mjs';
import { guestSignalRecords } from '../site/court-kings/guest-settled-view.mjs';
import { alignWeek } from '../weekly-access.mjs';
import { dayNumber } from '../king-prop-rule.mjs';
import { combineKingProps } from '../site/court-kings/king-props.mjs';
import { freezePregameQualifyingProps } from '../site/court-kings/top-group.mjs';

const now = Date.parse('2026-12-28T21:00:00Z');
const day = dayNumber('2026-12-27');
const row = {id:'a',espnGameId:'1',espnPlayerId:'2',gameKey:'DEN-BOS',market:'pts',side:'over',
  line:20,player:'Test Player',team:'DEN',gameState:'pre',tipISO:'2026-12-28T22:00:00Z'};
const games = [{date:'2026-12-28',datetime:row.tipISO,id:12,visitor_team:{id:17,abbreviation:'DEN'},
  home_team:{id:18,abbreviation:'BOS'}}];
const lineup = {team_id:17,game_id:12,status:'confirmed',updated_at:new Date(now-1).toISOString(),
  lineup:[1,2,3,4,5].map(id=>({player:{id,first_name:id===1?'Test':String(id),last_name:'Player'}}))};
const sample = {trigger:day,last:day,lastGamePoints:15,points:[25,25,22,21,21,20,20,13,20,15]};
const cfg = {days:[1,2],steps:[0,1,2,['>',4,3]],a:0,b:1,sample:2,decision:3,n:4,avg:20};
const encode = x => gzipSync(JSON.stringify(x)).toString('base64');

test('the follow-up rule requires both conditions, uses the posted line, and counts strict overs', () => {
  assert.equal(skipFollowup(sample,row),true);
  assert.equal(skipFollowup(sample,{...row,line:19.5}),false);
  assert.equal(skipFollowup({...sample,lastGamePoints:16,points:[...sample.points.slice(0,-1),16]},row),false);
  assert.equal(skipFollowup({...sample,points:[25,25,22,21,21,21,20,13,20,15]},row),false);
  assert.equal(skipFollowup({...sample,points:[...Array(10).fill(50),...sample.points]},
    {...row,line:20.5,hits:10,misses:0}),true);
  assert.equal(skipFollowup({...sample,lastGamePoints:0},row),true);
});

test('unknown or partial evidence never removes a pick', () => {
  for (const points of [undefined, sample.points.slice(1), [...sample.points.slice(1),null],
      Array(10), [NaN,...sample.points.slice(1)], [-1,...sample.points.slice(1)]])
    assert.equal(skipFollowup({...sample,points},row),false);
  for (const line of [null,undefined,0,'20',Infinity]) assert.equal(skipFollowup(sample,{line}),false);
  assert.equal(skipFollowup(null,row),false);
  assert.equal(skipFollowup(sample,null),false);
});

test('pre-upgrade saved states use the matching appearance date, never a stale game or a cached hit count', () => {
  const {lastGamePoints, ...saved} = sample;
  for (const date of ['12/27','2026-12-27']) {
    const logs = [{date:'12/26',pts:26},{date,pts:lastGamePoints}];
    assert.equal(skipFollowup(saved,{...row,logs}),true);
    assert.equal(skipFollowup(saved,{...row,logs:[{date,pts:18}]}),false);
  }
  assert.equal(skipFollowup(saved,{...row,logs:[{date:'12/25',pts:1}]}),false);
  assert.equal(skipFollowup(saved,row),false);
});

test('a played injury exit supplies the previous score separately, and a DNP leaves it alone', () => {
  const season = restoreSeason(2026,cfg,encode({'2':[[1,30,25,0,1,0,1,null],[4,3,2,0,1,0,0,null]]}));
  assert.equal(season.players['2'].lastGamePoints,2);
  assert.deepEqual(season.players['2'].points,[25]);
  const team = (abbr,start) => ({team:{abbreviation:abbr},statistics:[{keys:['minutes','points'],
    athletes:[0,1,2,3,4].map(i=>({athlete:{id:String(start+i)},starter:true,stats:['30','20']}))}]});
  const summary = {header:{competitions:[{id:9,status:{period:4,type:{completed:true}}}]},
    boxscore:{players:[team('DEN',1),team('BOS',6)]}};
  const players = summary.boxscore.players[0].statistics[0].athletes;
  players[0].stats=['4','1']; players[0].injuryExit=true;
  players[1].didNotPlay=true; players[1].starter=false;
  players.push({athlete:{id:'11'},starter:true,stats:['30','10']});
  recordFinal(season,'2026-12-27',summary,9,{id:9,date:'2026-12-27'},[],[],cfg);
  assert.deepEqual(season.players['1'].points,[]);
  assert.equal(season.players['1'].lastGamePoints,1);
  assert.equal(season.players['2'].lastGamePoints,2);
  assert.deepEqual(season.players['2'].points,[25]);
  assert.equal(season.players['3'].lastGamePoints,20);
  assert.deepEqual(season.players['3'].points,[20]);
});

test('the guard acts only on confirmed additions and cannot cancel another source or rewrite a frozen card', () => {
  const props=[row,{...row,id:'b',line:19.5}];
  const inputs=[{props},games,[lineup],{'2':sample},cfg,now];
  const copy=structuredClone(inputs);
  const before=confirmedPicks(...inputs,'v1');
  const after=confirmedPicks(...inputs,'v2');
  assert.deepEqual(before,props);
  assert.deepEqual(after,[props[1]]);
  assert.deepEqual(combineKingProps([row],after),props);
  assert.deepEqual(confirmedPicks(...inputs,'v1'),before);
  assert.deepEqual(inputs,copy);
  const slate = {props:[row],kingProps:{ids:['a'],until:now+60000}};
  const frozen = freezePregameQualifyingProps({slate,nowMs:now});
  assert.equal(frozen.kingEntries.length,1);
  const next = freezePregameQualifyingProps({slate:{...slate,kingProps:{ids:[],until:now+60000}},
    nowMs:now+3700000,existingStore:frozen});
  assert.deepEqual(next.kingEntries,frozen.kingEntries);
});

test('the complete member feed can switch back to the original on the very same saved data', async () => {
  assert.equal(followupVersion({}),'v2');
  assert.equal(followupVersion({CK_KP_FOLLOWUP_VERSION:'unknown'}),'v1');
  const saved={gz:encode({through:day,players:{'2':sample}})};
  const kv={get: async key => {assert.equal(key,'court-kings/king-state/v1/2026'); return saved;}};
  const env={NODE_ENV:'test',CK_KP_SCHEMA_V1:JSON.stringify(cfg),BALLDONTLIE_API_KEY:'fixture'};
  const urls=[];
  const feed=createKingFeed({env,fetchImpl:async url=>{
    urls.push(new URL(url).pathname);
    return Response.json({data:url.includes('projected_lineups') ? [lineup] : games});
  }});
  const slate={props:[row]};
  for (const [version,expected] of [[undefined,[]],['v1',['a']],['v2',[]],['v1',['a']]]) {
    env.CK_KP_FOLLOWUP_VERSION=version;
    const result=await feed(kv,slate,null,now,true);
    assert.deepEqual(result.kingProps.ids,expected);
    assert.equal(result.kingProps.until,now+16*60000);
  }
  assert.deepEqual(urls,['/v1/games','/nba/v1/projected_lineups']);
  assert.deepEqual(slate,{props:[row]});
});


test('filtered public and member totals use identical settled rows and keep member pending private', async () => {
  const date = '2026-12-29';
  const saved = [
    { espnGameId:'401910218', espnPlayerId:'3059318', player:'Embiid', line:21.5, finalStat:18, grade:'miss' },
    { espnGameId:'401910218', espnPlayerId:'3059318', player:'Embiid', line:23.5, finalStat:18, grade:'miss' },
    { espnGameId:'401910219', espnPlayerId:'4684740', player:'Thompson', line:16.5, finalStat:15, grade:'miss' },
    { espnGameId:'401910220', espnPlayerId:'1', player:'Fixture Hit', line:12.5, finalStat:15, grade:'hit' },
    { espnGameId:'401910221', espnPlayerId:'3059318', player:'Embiid', line:21.5, finalStat:19, grade:'miss' },
  ].map(row => ({...row, market:'pts', side:'over', publicSettledEligible:true, signals:['King']}));
  const kv = {get: async () => null};
  const read = async () => ({slateDate:date, allResults:saved, signalsBreakdown:{King:{allResults:saved}}});
  const records = version => guestSignalRecords(kv, [date], read, () => [], row => keepKingResult(row, version));
  const filtered = await records('v2');
  assert.equal(filtered.king.hitRatePct, 50);
  assert.equal(filtered.king.decided, 2);
  assert.equal((await records('v1')).king.decided, 5);
  const pending = {...saved[3], date, espnGameId:'401910222', grade:'pending', kingRule:'original'};
  const member = alignWeek({kingHistory:[pending],queenHistory:[]}, filtered.settledHistory, Date.parse(date));
  assert.deepEqual(member.signals.King,filtered.king);
  assert.deepEqual(member.kingHistory.filter(row => row.grade !== 'pending'),filtered.settledHistory.kingHistory);
  assert.equal(member.kingHistory.find(row => row.grade === 'pending').kingRule,'original');
  assert.equal(saved.length,5);
});
