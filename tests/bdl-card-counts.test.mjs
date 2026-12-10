import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleExistingCard, resolveBdlCard,pointsSplitsFromBdl,overlayBdlCardCounts,enrichSingleBdlPointsCard} from '../bdl-card-counts.mjs';
const now=Date.parse('2026-12-10T21:00:00Z');
const target={player:'Anthony Davis',game:'IND @ WAS',line:'Over 19.5',tipUTC:'2026-12-11T00:00:00Z',providerDate:'2026-12-10',season:2026};
const card={id:'test-card-reference',player:'Anthony Davis',game:'IND @ WAS',market:'Alt Points',line:'O19.5 points',tipAEDT:'2026-12-11T11:00:00+11:00',odds:1.27,l5:80,l10:80,matchupGrade:'B+',seasonPct:75,h2h:80,shotChart:{test:true}};
const g={id:111,date:target.providerDate,datetime:target.tipUTC,season:2026,status_state:'scheduled',postponed:false,visitor_team:{id:9,abbreviation:'IND'},home_team:{id:30,abbreviation:'WAS'}};
const player={first_name:'Anthony',last_name:'Davis',id:10,team:g.home_team};
const rows=[37,19,20,33,22,36,25,23,14,30].map((pts,i)=>{
 const day='2026-11-'+String(27-i);
 return {player:{id:10},team:{id:30},min:'31:01',pts,game:{id:i+1,date:day,datetime:day+'T23:00:00Z',season:2026,status_state:'final',postseason:false,postponed:false,home_team_id:30,visitor_team_id:99}};
});
const bind=()=>resolveBdlCard(card,target,{games:[g],players:[player]},now);
const changed=(idx,fn)=>rows.map((r,i)=>idx===i?fn(r):r);
test('maps exact fixture plus exact roster identity, independently derives 4/5 and 8/10',()=>{
 const b=bind();assert.deepEqual([b.playerId,b.gameId,b.teamId,b.opponentId],[10,111,30,9]);
 assert.deepEqual(pointsSplitsFromBdl(b,rows.toReversed()),{l5:{hit:4,of:5},l10:{hit:8,of:10}});
});
test('wrong line, fixture orientation, date, expired and non-points never qualify',()=>{
 for(const edit of [{line:'Over 20.5'},{line:'20+'},{game:'WAS @ IND'},{tipAEDT:'2026-12-12T11:00:00+11:00'},{market:'Rebounds'},{market:'PRA'}]) assert.equal(eligibleExistingCard({...card,...edit},target,now),false);
 assert.equal(eligibleExistingCard(card,target,Date.parse(target.tipUTC)),false);
});
test('unknown, mismatched or ambiguous fixture and team fail closed',()=>{
 for(const p of [{...player,team:{id:7,abbreviation:'OTHER'}},{...player,last_name:'Different'}])assert.equal(resolveBdlCard(card,target,{games:[g],players:[p]},now),null);
 for(const edit of [{date:'2026-12-12'},{status_state:'final'},{postponed:true},{datetime:'2026-12-11T23:00:00Z'},{visitor_team:{...g.visitor_team,abbreviation:'NYK'}}])assert.equal(resolveBdlCard(card,target,{games:[{...g,...edit}],players:[player]},now),null);
 assert.equal(resolveBdlCard(card,target,{games:[g,g],players:[player]},now),null);
 assert.equal(resolveBdlCard(card,target,{games:[g],players:[player,{...player,id:11}]},now),null);
});
test('nonfinal, same-day and unknown history never get miscounted',()=>{
 assert.equal(pointsSplitsFromBdl(bind(),changed(2,r=>({...r,game:{...r.game,status_state:'in_progress'}}))),null);
 assert.deepEqual(pointsSplitsFromBdl(bind(),[...rows,{...rows[0],game:{...rows[0].game,id:111,date:target.providerDate}}]),{l5:{hit:4,of:5},l10:{hit:8,of:10}});
 assert.equal(pointsSplitsFromBdl(bind(),[...rows,rows[2]]),null);
 assert.equal(pointsSplitsFromBdl(bind(),changed(0,r=>({...r,min:'0'}))),null);
 assert.equal(pointsSplitsFromBdl(bind(),changed(0,r=>({...r,min:null}))),null);
});
test('never shrinks a window or treats missing as zero; recorded 0 points remains a miss',()=>{
 assert.deepEqual(pointsSplitsFromBdl(bind(),rows.slice(0,9)),{l5:{hit:4,of:5}});
 assert.deepEqual(pointsSplitsFromBdl(bind(),changed(7,r=>({...r,pts:null}))),{l5:{hit:4,of:5}});
 assert.deepEqual(pointsSplitsFromBdl(bind(),changed(0,r=>({...r,pts:0}))),{l5:{hit:3,of:5},l10:{hit:7,of:10}});
 assert.deepEqual(pointsSplitsFromBdl(bind(),changed(1,r=>({...r,min:'0:00',pts:0}))),{l5:{hit:5,of:5}});
});
test('overlay preserves all unrelated fields and leaves nonpoints/existing exact splits alone',()=>{
 const prior={...card,exactSplits:{l5:{hit:5,of:5},h2h:{hit:2,of:3}}};
 assert.deepEqual(overlayBdlCardCounts(prior,{l5:{hit:4,of:5},l10:{hit:8,of:10}}),{...prior,exactSplits:{...prior.exactSplits,l10:{hit:8,of:10}}});
 const non={...card,market:'Assists'};assert.equal(overlayBdlCardCounts(non,{l5:{hit:4,of:5}}),non);
});
test('only unique eligible card triggers read-only provider queries; degraded reads keep baseline',async()=>{
 const other={...card,id:'other',market:'Rebounds'}, cards=[other,card];
 const calls=[];
 const result=await enrichSingleBdlPointsCard(cards,target,async(path,params)=>{
   calls.push(path);
   if(path==='/v1/games'){assert.deepEqual(params.dates,['2026-12-10','2026-12-11']);return [g];}
   if(path==='/v1/players'){assert.deepEqual(params,{first_name:'Anthony',last_name:'Davis'});return [player];}
   assert.deepEqual(params.player_ids,[10]);return rows;
 },now);
 assert.equal(result[0],other);assert.deepEqual(result[1],{...card,exactSplits:{l5:{hit:4,of:5},l10:{hit:8,of:10}}});
 assert.equal(calls.length,3);
 const dup=[card,{...card,id:'duplicate'}];
 assert.equal(await enrichSingleBdlPointsCard(dup,target,async()=>assert.fail('must not query'),now),dup);
 assert.equal(await enrichSingleBdlPointsCard(cards,target,async()=>{throw Error('fixture outage')},now),cards);
});

test('adjacent provider date requires the very same exact scheduled fixture and tip',()=>{
 assert.ok(resolveBdlCard(card,target,{games:[{...g,date:'2026-12-11'}],players:[player]},now));
 assert.equal(resolveBdlCard(card,target,{games:[{...g,date:'2026-12-11',datetime:'2026-12-11T01:00:00Z'}],players:[player]},now),null);
});
test('diagnostic stages contain no private provider payload',async()=>{
 const why=[];const cards=[card];
 assert.equal(await enrichSingleBdlPointsCard(cards,target,async path=>path==='/v1/games'?[g]:[],now,x=>why.push(x)),cards);
 assert.deepEqual(why,['player-search-empty']);
});

test('completed historical rows need not repeat the optional postponed flag',()=>{
 const rs=rows.map(r=>{const {postponed,...game}=r.game;return {...r,game};});
 assert.deepEqual(pointsSplitsFromBdl(bind(),rs),{l5:{hit:4,of:5},l10:{hit:8,of:10}});
});
test('unknown older row cannot erase an independently verified recent window',()=>{
 const log={...rows[0],game:{...rows[0].game,id:91,date:'2026-11-02',status_state:'unknown'}};
 assert.deepEqual(pointsSplitsFromBdl(bind(),[...rows,log]),{l5:{hit:4,of:5},l10:{hit:8,of:10}});
});
test('diagnoses unknown minutes without counting skipped games as misses',()=>{
 const codes=[];
 assert.equal(pointsSplitsFromBdl(bind(),changed(0,r=>({...r,min:null})),code=>codes.push(code)),null);
 assert.deepEqual([...new Set(codes)],['history-minutes-unverified']);
});

test('exclude only the confirmed inactive exact game, not arbitrary zero-minute rows',async()=>{
 const missed={...rows[0],min:'0',pts:0,game:{...rows[0].game,id:333,date:'2026-11-28',visitor_team_id:22}};
 const missedFixture={id:333,date:'2026-11-28',season:2026,status:'Final',home_team:{id:30,abbreviation:'WAS'},visitor_team:{id:22,abbreviation:'ORL'}};
 const input=[card];
 const pull=async(path,params)=>{
   if(path==='/v1/players')return [player];
   if(path==='/v1/games')return params.dates.includes('2026-11-28')?[missedFixture]:[g];
   return [...rows,missed];
 };
 const out=await enrichSingleBdlPointsCard(input,target,pull,now,()=>{});
 assert.deepEqual(out[0].exactSplits,{l5:{hit:4,of:5},l10:{hit:8,of:10}});
 assert.equal(pointsSplitsFromBdl(bind(),[...rows,missed]),null);
 assert.equal(pointsSplitsFromBdl({...bind(),verifiedInactiveGameIds:[333]},[...rows,{...missed,pts:1}]),null);
});
