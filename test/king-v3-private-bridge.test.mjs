import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { choosePinnedModuleBytes } from '../king-v3-bridge.mjs';
import { createKingFeed } from '../king-prop-feed.mjs';
import { dayNumber } from '../king-prop-rule.mjs';
import { freezePregameQualifyingProps, gradeScorecardSnapshot } from '../site/court-kings/top-group.mjs';
import { standardSlate, freeResults, freeWeek } from '../weekly-access.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';

import { finalLineups, retainHistory, retainPairs, retainRegularInputs, observedRegular } from '../regular-observations.mjs';
import { currentStarter } from '../king-prop-feed.mjs';
import { kingBoxRows, kingBoxLabel, kingPropRows } from '../site/court-kings/king-props.mjs';
import { renderPropScorecardHtml, kingDisplayRows } from '../site/court-kings/scorecard.js';
import { syncPregameScorecardToKv, getWeekResults } from '../site/court-kings/scorecard-server.mjs';
import { latestResults } from '../site/court-kings/all-dates.mjs';
const now=Date.parse('2027-01-02T20:00:00Z'), today='2027-01-02', tipISO='2027-01-03T00:30:00Z';
const row={id:'regular',playerKey:'syntheticexample',bookmaker:'demo',decimalOdds:1.91,score:81,player:'Synthetic Example',espnPlayerId:'10',espnGameId:'20',market:'pts',line:18.5,side:'over',dvpRank:30,logs:[22,23,24,25,26].map((stat,i)=>({stat,minutes:30,date:'12/'+(30-i)})),
  game:'BOS-NYK',gameKey:'BOS-NYK',team:'BOS',opp:'NYK',tipISO};
const game={id:1,date:today,datetime:tipISO,visitor_team:{id:2,abbreviation:'BOS'},home_team:{id:3,abbreviation:'NYK'},status_state:'scheduled'};
const lineup={team_id:2,game_id:1,status:'confirmed',updated_at:'2027-01-02T19:55:00Z',lineup:Array.from({length:5},(_,i)=>({player:{id:i+11,first_name:i?'Other':'Synthetic',last_name:i?String(i):'Example'}}))};
const saved={through:dayNumber(today)-1,players:{'10':{trigger:dayNumber(today)-1,last:dayNumber(today)-1,minutes:[30,30,30,30,30],points:Array(20).fill(25),lastGamePoints:25}}};
const env={CK_KP_SCHEMA_V1:JSON.stringify({days:[1,2]}),BALLDONTLIE_API_KEY:'fixture',CK_KP_FOLLOWUP_VERSION:'v2',CK_KING_V3_ENABLED:'1',NODE_ENV:'test'};
const fixture=(state=saved)=>({get:async()=>({gz:gzipSync(JSON.stringify(state)).toString('base64')}),set:async()=>{}});
const fetchImpl=async url=>({ok:true,json:async()=>({data:url.includes('projected_lineups')?[lineup]:[game]})});

const triple={...row,id:'three',market:'fg3m',line:2.5,score:72};
const ready={...env,CK_KING_3PM_ENABLED:'1'};
export function sample(change=()=>{}) {
  const days=[],games=[],boards=[];
  const b=['10','11','12','13','14'], n=['60','61','62','63','64'];
  for(let i=0;i<6;i++) {
    const date=new Date((dayNumber(today)-1-i)*86400000).toISOString().slice(0,10);
    const id=String(70-i);
    days.push(date); boards.push({date,events:[{id,status:{type:{completed:true,state:'post'}}}]});
    const groups=[['BOS',b],['NYK',n]];
    const officialFive=finalLineups({header:{competitions:[{id,status:{type:{completed:true}}}]},
      boxscore:{players:groups.map(([team,ids])=>({team:{abbreviation:team},statistics:[{athletes:
        ids.map(id=>({athlete:{id},starter:true}))}]}))}},id,x=>x);
    games.push({date,id,officialFive,teams:new Map(groups.map(([tri])=>[tri,{tri}])),
      playerAppearances:groups.flatMap(([team,players])=>players.map(espnPlayerId=>({espnPlayerId,team,gameId:id,minutes:30})))});
  }
  const props=structuredClone([row,triple]);
  const externalProps=props.flatMap(r=>[{...r},{...r,side:'under',id:'u-'+r.id}]);
  const ext={externalProps,analytics:{},games:[{state:'pre',gameKey:row.gameKey,espnGameId:'20',away:'BOS',home:'NYK',tipISO}]};
  const sample={props,externalProps,days,games,boards,ext,captured:now-1000};
  change(sample);
  retainHistory(ext.analytics,days,boards,games,now-5000);
  retainPairs(externalProps,sample.captured,'primary');
  retainRegularInputs(props,ext,now,120000);
  return {props};
}
const pass=(stamp,lane)=>({status:'qualifies',stamp,lane,destination:'king-props'});
const points=e=>{
  assert.ok(e.verifiedRegularPointsOver && Number.isFinite(e.approvedSiteScore));
  assert.equal(e.confirmedStarter,undefined);
  assert.equal(e.projection.gameId,'70');
  assert.equal(e.historyThrough,dayNumber(today)-1);
  assert.deepEqual(e.appearances.map(g=>g.minutes),saved.players['10'].minutes);
  return e.projection.starters.includes(e.playerId) ? pass('King V3','king-v3') : {status:'reject'};
};
const three=e=>{
  assert.equal(e.approvedScore.market,'fg3m');
  assert.equal(e.approvedScore.score,72);
  assert.equal(e.quote.market,'fg3m');
  assert.equal(e.quote.line,2.5);
  assert.equal(e.quote.offerId,'three');
  assert.equal(e.starter.status,'confirmed');
  assert.equal(e.history.appearances.length,5);
  return e.starter.isStarter ? pass('King 3PM','king-3pm') : {status:'reject'};
};
const get=async (opts={},input=sample(),state=saved)=>createKingFeed({
  env:ready,fetchImpl,kingV3Evaluator:points,king3PMEvaluator:three,...opts
})(fixture(state),input,null,now,true);

test('existing sets, rates and public output remain separate',async()=>{
  const slate=await get(), k=slate.kingProps;
  assert.deepEqual(k.ids,['regular']);
  assert.equal(k.rules.regular,'court-v2');
  assert.deepEqual(k.v3.ids,['regular']);
  assert.deepEqual(k.threePm.ids,['three']);
  assert.equal(standardSlate(slate).kingProps,undefined);
  assert.doesNotMatch(JSON.stringify(slate),/historyThrough|officialFive|completedMs|projection|observedRegular|capturedMs/);
  const baseline=(await get({env:{...env,CK_KING_V3_ENABLED:'0'}})).kingProps;
  const {v3,threePm,...other}=k;
  assert.deepEqual(other,baseline);
  const v1=await get({env:{...ready,CK_KP_FOLLOWUP_VERSION:'v1'}});
  assert.deepEqual(v1.kingProps.v3.ids,['regular']);
  const doc=freezePregameQualifyingProps({slate,nowMs:now});
  assert.equal(doc.kingEntries[0].kingRule,'court-v2');
  assert.equal(doc.kingEntries[0].kingV3Stamp,undefined);
  assert.equal(doc.kingV3Entries[0].kingV3Stamp,'King V3');
  assert.equal(doc.king3PMEntries[0].king3PMStamp,'King 3PM');
  assert.equal(new Set([doc.kingEntries[0],doc.kingV3Entries[0],doc.king3PMEntries[0]].map(r=>r.snapshotKey)).size,3);
  const updated=freezePregameQualifyingProps({slate,nowMs:now+3000,existingStore:doc});
  for(const field of ['kingEntries','kingV3Entries','king3PMEntries'])assert.deepEqual(updated[field],doc[field]);
  const grade=gradeScorecardSnapshot(doc,new Map([['20',{officialFinal:true,playersById:new Map([['10',{pts:20,fg3m:2,played:true}]])}]]));
  assert.equal(grade.kingV3.summary.hits,1);
  assert.equal(grade.king3PM.summary.misses,1);
  assert.equal(grade.signalsBreakdown.King.summary.hits,1);
  assert.equal(grade.summary.hits,0);
  const original=structuredClone(grade);
  const html=renderPropScorecardHtml({scorecardData:grade,selectedSignal:'King'});
  for (const label of ['King V3','King 3PM'])assert.ok(html.includes(label));
  assert.deepEqual(grade,original);
  const latest=latestResults([{...grade,slateDate:today}],[today]);
  assert.equal(latest.king3PM.allResults.length,1);
  assert.equal(latest.kingV3.allResults.length,1);
  assert.equal(latest.signalsBreakdown.King.allResults.length,1);
  for(const safe of [guestSettledScorecard(grade),await freeResults(grade,now)]) {
    assert.equal(safe.kingV3,undefined);assert.equal(safe.king3PM,undefined);
    assert.doesNotMatch(JSON.stringify(safe),/King 3PM|King V3|king-v3|king-3pm/);
  }
  assert.doesNotMatch(renderPropScorecardHtml({scorecardData:{...grade,guest:true},selectedSignal:'King'}),/King 3PM|King V3/);
});

test('no previous-rule configuration, history window or legacy picks required',async()=>{
  const noV2=structuredClone(saved);noV2.players['10'].trigger=dayNumber(today)-99;
  for(const config of [ready,{...ready,CK_KP_SCHEMA_V1:undefined}]) {
    const result=await get({env:config},sample(),noV2);
    assert.deepEqual(result.kingProps.ids,[]);
    assert.deepEqual(result.kingProps.v3.ids,['regular']);
    assert.deepEqual(result.kingProps.threePm.ids,['three']);
    const doc=freezePregameQualifyingProps({slate:result,nowMs:now});
    assert.equal(doc.kingEntries,undefined);
    assert.equal(doc.kingV3Entries.length,1);
    assert.equal(doc.king3PMEntries.length,1);
    const memory = new Map();
    const kv={get:async key=>memory.get(key),set:async(k,v)=>memory.set(k,v)};
    await syncPregameScorecardToKv({kv,slate:result,nowMs:now,kingOnly:true});
    const savedDoc=[...memory.values()].find(d=>d.kingV3Entries);
    assert.equal(savedDoc.king3PMEntries.length,1);
    assert.equal(savedDoc.kingEntries,undefined);
    assert.deepEqual(savedDoc.entries,[]);
  }
});
test('today’s expected or bench lineup has no veto over the separate projection', async()=>{
  for (const l of [{...lineup,status:'expected'}, {...lineup,lineup:lineup.lineup.map((r,i)=>i?r:{player:{id:400,first_name:'Bench',last_name:'Test'}})}]) {
    const result=await get({fetchImpl:async url=>({ok:true,json:async()=>({data:url.includes('projected_lineups')?[l]:[game]})})});
    assert.deepEqual(result.kingProps.v3.ids,['regular']);assert.deepEqual(result.kingProps.threePm.ids,[]);
    assert.deepEqual(result.kingProps.ids,[]);
  }
  const missing=await get({fetchImpl:async()=>{throw Error('unavailable')}});
  assert.deepEqual(missing.kingProps.v3.ids,['regular']);
  assert.deepEqual(missing.kingProps.threePm.ids,[]);
  const previous=await get({},sample(({games})=>{games[0].officialFive=null}));
  assert.deepEqual(previous.kingProps.v3.ids,[]);
  assert.deepEqual(previous.kingProps.threePm.ids,['three']);
});
test('latest team game is authoritative even if the player started an earlier game',async()=>{
  const slate=sample(({games})=>{
    games[0].officialFive.BOS[0]='101';
    games[0].playerAppearances.find(a=>a.espnPlayerId==='10').espnPlayerId='101';
  });
  const e=observedRegular(slate.props[0],now);
  assert.equal(e.projection.gameId,'70');
  assert.equal(e.appearances[0].gameId,'69');
  assert.equal(e.projection.starters.includes('10'),false);
  assert.deepEqual((await get({},slate)).kingProps.v3.ids,[]);
});
test('only the collector unites IDs, with independent expiry and immutable labels', async()=>{
  const slate=await get(), frozen=structuredClone(slate);
  const legacy=new Set(kingPropRows(slate,now).map(r=>r.id));
  const result=kingBoxRows(slate.props,legacy,slate,now);
  assert.deepEqual(result.map(r=>r.id),['regular','three']);
  assert.deepEqual(result.map(r=>kingBoxLabel(r,'Line')),['Line · King V3','Line · King 3PM']);
  assert.deepEqual(slate,frozen);
  assert.deepEqual(kingBoxRows(slate.props,new Set(),slate,now+120000),[]);
  const expired=freezePregameQualifyingProps({slate,nowMs:Date.parse(tipISO)});
  assert.equal(expired.kingV3Entries,undefined);
  assert.equal(expired.king3PMEntries,undefined);
});
test('absent, crossed or failing private decisions cannot leak into other sets',async()=>{
  for(const x of [null,()=>({status:'unknown'}),()=>pass('King 3PM','king-3pm'),()=>{throw Error('unavailable')}]) {
    const k=(await get({kingV3Evaluator:x})).kingProps;
    assert.equal(k.v3.status,'unknown');assert.deepEqual(k.v3.ids,[]);
    assert.deepEqual(k.threePm.ids,['three']);
  }
  assert.deepEqual((await get({king3PMEvaluator:points})).kingProps.threePm.ids,[]);
  const cloned=await get({},structuredClone(sample()));
  assert.deepEqual(cloned.kingProps.v3.ids,[]);
  assert.deepEqual(cloned.kingProps.threePm.ids,[]);
});
for (const [name,change] of [
  ['missing day',s=>s.boards[2].failed=true],['not final',s=>s.boards[2].events[0].status.type.completed=false],
  ['incomplete history',s=>s.games.pop()&&s.games.pop()],['unrelated player',s=>s.externalProps[0].espnPlayerId='301'],
  ['stale quote',s=>s.captured=now-180000],['future offer',s=>s.captured=now+1],
  ['wrong book',s=>s.externalProps[1].bookmaker='other'],['different line',s=>s.externalProps[1].line=16],
  ['missing opposite side',s=>s.externalProps.splice(1,1)],['alternate',s=>s.props[0].isAltLine=true],
  ['ambiguous ID',s=>s.props.push({...s.props[0]})],['other game',s=>s.props[0].espnGameId='1000'],
  ['stale score',s=>s.props[0].score=NaN],['replaced price',s=>s.props[0].decimalOdds=1.83],
  ['unknown game state',s=>s.ext.games[0].state='live']
])test('incomplete regular evidence fails closed: '+name,async()=>assert.deepEqual((await get({},sample(change))).kingProps.v3.ids,[]));
test('lineup must be confirmed for the exact fixture and player, before lock',()=>{
  const feed={games:[game],lineups:[lineup],until:now+120000};
  assert.ok(currentStarter(feed,triple,now).isStarter);
  for (const edit of [x=>x.lineups[0].game_id=90,x=>x.lineups[0].team_id=1,x=>x.lineups.push(lineup),
    x=>x.games[0].postponed=true,x=>x.lineups[0].updated_at=tipISO,x=>x.lineups[0].lineup.pop(),
    x=>x.lineups[0].lineup[0].player.id=x.lineups[0].lineup[1].player.id]) {
    const x=structuredClone(feed);edit(x);assert.equal(currentStarter(x,triple,now),null);
  }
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

test('display deduplicates only identical offers, retaining all stamps and source records',()=>{
  const orig={...row,signals:['King'],grade:'hit',kingRule:'court-v2'};
  const lanes=[{...orig,kingV3Stamp:'King V3'},{...triple,king3PMStamp:'King 3PM',grade:'miss'}];
  const baseline=structuredClone([orig,...lanes]);
  const rows=kingDisplayRows([orig],[...lanes,...lanes]);
  assert.equal(rows.length,2);
  assert.equal(rows[0].kingRule,'court-v2');
  assert.equal(rows[0].kingSecondary,'king-v3');
  assert.equal(rows[1].kingRule,'king-3pm');
  assert.deepEqual([orig,...lanes],baseline);
  assert.equal(kingDisplayRows([orig],[{...lanes[0],line:17.5}]).length,2);
  assert.equal(kingDisplayRows([orig],[{...lanes[0],side:'under'}]).length,1);
  assert.equal(kingDisplayRows([orig],[{...lanes[0],espnGameId:88}]).length,2);
});
test('member week and dated views share stamps without duplicating a line, public week stays intact',async()=>{
  const slate=await get();
  const doc=freezePregameQualifyingProps({slate,nowMs:now});
  const kv={get:async k=>k.endsWith('/index')?{dates:[today]}:doc};
  const opt={kv,replayAdditions:()=>[],nowMs:now,fetchImpl:async()=>Response.json({events:[]})};
  const ordinary=await getWeekResults(opt),member=await getWeekResults({...opt,includeIndependentKings:true});
  assert.equal(ordinary.kingV3History,undefined);
  assert.equal(ordinary.king3PMHistory,undefined);
  assert.equal(member.kingV3History.length,1);
  assert.equal(member.king3PMHistory.length,1);
  assert.deepEqual(member.kingHistory,ordinary.kingHistory);
  assert.deepEqual(member.signals,ordinary.signals);
  const initial=structuredClone(member),grade=gradeScorecardSnapshot(doc,new Map());
  const html=renderPropScorecardHtml({scorecardData:grade,week:member,selectedSignal:'King'});
  assert.equal(html.match(/data-king-result/g)?.length,2);
  assert.match(html,/King V3/);assert.match(html,/King 3PM/);
  assert.match(html,/Court v2/);
  assert.deepEqual(member,initial);
  const free=await freeWeek(member,now,async()=>null);
  assert.equal(free.kingV3History,undefined);assert.equal(free.king3PMHistory,undefined);
  assert.doesNotMatch(JSON.stringify(free),/kingV3Stamp|king3PMStamp/);
  assert.deepEqual(await getWeekResults(opt),ordinary);
});
