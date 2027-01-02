import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { choosePinnedModuleBytes } from '../king-v3-bridge.mjs';
import { createKingFeed } from '../king-prop-feed.mjs';
import { dayNumber } from '../king-prop-rule.mjs';
import { freezePregameQualifyingProps, gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { standardSlate, freeResults } from '../weekly-access.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';

const now=Date.parse('2027-01-02T20:00:00Z'), today='2027-01-02', tipISO='2027-01-03T00:30:00Z';
const row={id:'regular',player:'Synthetic Example',espnPlayerId:'10',espnGameId:'20',market:'pts',line:18.5,side:'over',
  game:'BOS-NYK',gameKey:'BOS-NYK',team:'BOS',opp:'NYK',tipISO};
const game={id:1,date:today,datetime:tipISO,visitor_team:{id:2,abbreviation:'BOS'},home_team:{id:3,abbreviation:'NYK'},status_state:'scheduled'};
const lineup={team_id:2,game_id:1,status:'confirmed',updated_at:'2027-01-02T19:55:00Z',lineup:Array.from({length:5},(_,i)=>({player:{id:i+11,first_name:i?'Other':'Synthetic',last_name:i?String(i):'Example'}}))};
const saved={through:dayNumber(today)-1,players:{'10':{trigger:dayNumber(today)-1,last:dayNumber(today)-1,minutes:[30,30,30,30,30],points:Array(20).fill(25),lastGamePoints:25}}};
const env={CK_KP_SCHEMA_V1:JSON.stringify({days:[1,2]}),BALLDONTLIE_API_KEY:'fixture',CK_KP_FOLLOWUP_VERSION:'v2',CK_KING_V3_ENABLED:'1',NODE_ENV:'test'};
const fixture=()=>({get:async()=>({gz:gzipSync(JSON.stringify(saved)).toString('base64')}),set:async()=>{}});
const fetchImpl=async url=>({ok:true,json:async()=>({data:url.includes('projected_lineups')?[lineup]:[game]})});
const evaluator=e=> {
  assert.equal(e.verifiedV2,true);
  assert.equal(e.confirmedStarter,true);
  assert.equal(e.historyThrough,dayNumber(today)-1);
  assert.deepEqual(e.completedMinutes,saved.players['10'].minutes);
  return {status:'qualifies',stamp:'King V3'};
};
test('real member King feed keeps V2 and independently stamps verified V3 candidates',async()=>{
  const make=createKingFeed({env,fetchImpl,kingV3Evaluator:evaluator});
  const slate=await make(fixture(),{props:[row]},null,now,true);
  assert.deepEqual(slate.kingProps.ids,['regular']);
  assert.equal(slate.kingProps.rules.regular,'court-v2');
  assert.deepEqual(slate.kingProps.v3.ids,['regular']);
  assert.equal(standardSlate(slate).kingProps,undefined);
  const baseline=await createKingFeed({env:{...env,CK_KING_V3_ENABLED:'0'},fetchImpl})(fixture(),{props:[row]},null,now,true);
  assert.deepEqual(baseline.kingProps.ids,slate.kingProps.ids);
  assert.deepEqual(baseline.kingProps.rules,slate.kingProps.rules);
  assert.equal(baseline.kingProps.v3,undefined);
  const noV2=await createKingFeed({env:{...env,CK_KP_FOLLOWUP_VERSION:'v1'},fetchImpl,kingV3Evaluator:evaluator})(fixture(),{props:[row]},null,now,true);
  assert.deepEqual(noV2.kingProps.v3.ids,[]);
  const unconfirmed=await createKingFeed({env,fetchImpl:async url=>({ok:true,json:async()=>({data:url.includes('projected_lineups')?[{...lineup,status:'expected'}]:[game]})}),kingV3Evaluator:()=>{throw Error('No unconfirmed lineup should reach V3')}})(fixture(),{props:[row]},null,now,true);
  assert.deepEqual(unconfirmed.kingProps.v3.ids,[]);
  const bench=await createKingFeed({env,fetchImpl:async url=>({ok:true,json:async()=>({data:url.includes('projected_lineups')?[{...lineup,lineup:lineup.lineup.map((r,i)=>i===0?{player:{id:999,first_name:'Bench',last_name:'Other'}}:r)}]:[game]})}),kingV3Evaluator:()=>{throw Error('No bench player should reach V3')}})(fixture(),{props:[row]},null,now,true);
  assert.deepEqual(bench.kingProps.v3.ids,[]);
  const uncertain=await createKingFeed({env,fetchImpl,kingV3Evaluator:()=>({status:'unknown'})})(fixture(),{props:[row]},null,now,true);
  assert.equal(uncertain.kingProps.v3.status,'unknown');
  assert.deepEqual(uncertain.kingProps.v3.ids,[]);
  const doc=freezePregameQualifyingProps({slate,nowMs:now});
  assert.equal(doc.kingEntries[0].kingRule,'court-v2');
  assert.equal(doc.kingEntries[0].kingV3Stamp,'King V3');
  const grade=gradeScorecardSnapshot(doc,new Map([['20',{officialFinal:true,playersById:new Map([['10',{pts:20,played:true}]])}]]));
  assert.equal(grade.kingV3.summary.hits,1);
  assert.equal(grade.signalsBreakdown.King.summary.hits,1);
  assert.equal(grade.summary.hits,0);
  assert.equal(guestSettledScorecard(grade).kingV3,undefined);
  assert.equal((await freeResults(grade,now)).kingV3,undefined);
});

test('fixed digest enforces secret source integrity and source consistency',()=>{
  const bytes=Buffer.from('synthetic module bytes'), digest=createHash('sha256').update(bytes).digest('hex'), encoded=bytes.toString('base64');
  assert.deepEqual(choosePinnedModuleBytes(bytes,undefined,digest),bytes);
  assert.deepEqual(choosePinnedModuleBytes(null,encoded,digest),bytes);
  assert.deepEqual(choosePinnedModuleBytes(bytes,encoded,digest),bytes);
  assert.equal(choosePinnedModuleBytes(bytes,Buffer.from('different').toString('base64'),digest),null);
  assert.equal(choosePinnedModuleBytes(null,encoded+'!',digest),null);
  assert.equal(choosePinnedModuleBytes(null,encoded,'0'.repeat(64)),null);
  assert.equal(choosePinnedModuleBytes(null,undefined,digest),null);
});
