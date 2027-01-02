import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asAltSelection } from '../site/court-kings/prop-choices.mjs';
import { queenPicks, queenBoxPicks, queenSource, genuineQueenAlt, queenBoxAlt, queenLeaders, queenResearchLabel, exactLineHitRate, proAltRowHtml, findClosestQueenAltLine, QUEEN_CROWN } from '../site/court-kings/queen-signal.mjs';
import { selectStatLeaderSignal } from '../site/court-kings/scorecard-signals.mjs';
import { evaluateTopGroupQualification } from '../site/court-kings/top-group.mjs';
const alt=(line=13.5,overrides={})=>({line,reductionPct:30.8,decimalOdds:1.25,americanOdds:'-400',bookmaker:'DraftKings',...overrides});
const row=(market='pts', overrides={})=>({id:market,line:19.5,market,side:'over',decimalOdds:1.84,
  tipISO:'2030-01-01T00:00:00Z',gameState:'pre',nbaStats:{nbaPlayerId:1,seasonMpg:30},queenAltLine:alt(),score:65,logs:[24,21,22,23,14].map((stat,i)=>({stat,outcome:i<Math.round((overrides.l5HitPct??80)/20)?"hit":"miss"})),
  dvpRank:12,l5HitPct:80,rawScore:65,rankDelta:1,breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:0.06},...overrides});
const stat=(id,p={})=>({id,GP:3,PTS:60,REB:30,AST:24,FG3M:9,STL:6,BLK:6,...p});
const stats={status:'fresh',players:[stat(1)]};
const opts={nowMs:Date.UTC(2026,11,22),leaders:queenLeaders(stats)};
test('Queen = every Elite Over with a real alt quote, in any market, same row object and same quote',()=>{
  const rs=['pts','ast','reb','pa','pr','ra','pra','fg3m','stl','blk'].map(m=>row(m));
  const before=structuredClone(rs);
  const picks=queenPicks(rs,opts); assert.deepEqual(picks,rs); assert.deepEqual(rs,before);
  assert.strictEqual(picks[0],rs[0]); assert.strictEqual(picks[0].queenAltLine,rs[0].queenAltLine);
  assert.match(queenResearchLabel(rs[0]),/Queen Alt Line: Over 13\.5 · -400 \(1\.25\) · DraftKings/);
  assert.match(queenResearchLabel(rs[0],'Alt Line'),/>Alt Line: Over 13\.5/);
});
test('Queen needs 28+ minutes and a last 5 at 70%+, and has no games-played or pace-only gate',()=>{
  assert.equal(queenPicks([row('pts',{nbaStats:{nbaPlayerId:1,seasonMpg:27.9}})],opts).length,0,'under 28 minutes');
  assert.equal(queenPicks([row('pts',{nbaStats:{nbaPlayerId:1,seasonMpg:28,gp:3}})],opts).length,1,'28 minutes, any games played');
  assert.equal(queenPicks([row('pts',{l5Hits:3,l5Misses:2,l5HitPct:60})],opts).length,0,'two misses in the last 5');
  assert.equal(queenPicks([row('pts',{l5Hits:4,l5Misses:1,l5HitPct:80})],opts).length,1,'one regular miss is allowed when the alternate hits five times');
  assert.equal(queenPicks([row('pts',{breakdown:{...row().breakdown,pacePts:-1}})],opts).length,1,'matchup and shot zones are two greens');
  assert.equal(queenPicks([row()],{...opts,includePace:false}).length,1,'a points Elite Over does not need pace');
});
test('Rebound top 30, Steal top 10, Block top 15 inside the rebound top 30, all per game; still Elite, 28+ minutes and best line per player per day',()=>{
  // Season totals run the other way (more games for lower ranks), so ranking totals would fail.
  const players=Array.from({length:60},(_,i)=>stat(i+1,{GP:10+i,REB:(12-i*.1)*(10+i),STL:(3-i*.02)*(10+i),BLK:(3-i*.02)*(10+i)}));
  const pick=(market,n,change={})=>selectStatLeaderSignal([row(market,{nbaStats:{nbaPlayerId:n,seasonMpg:28},...change})],players,{},{reb:'REB',stl:'STL',blk:'BLK'}[market]).length;
  assert.deepEqual([pick('reb',1),pick('reb',30),pick('reb',31)],[1,1,0]);
  assert.equal(pick('reb',1,{nbaStats:{nbaPlayerId:1,seasonMpg:27.9}}),0);assert.equal(pick('reb',1,{rawScore:60}),0);assert.equal(pick('reb',1,{l5HitPct:20}),0,'last 5 under 70%');assert.equal(pick('reb',1,{breakdown:{...row().breakdown,pacePts:-1}}),0,'rebounds need green pace');assert.equal(pick('stl',1,{l5HitPct:20}),0);
  assert.deepEqual([pick('stl',1),pick('stl',10),pick('stl',11)],[1,1,0]);
  assert.deepEqual([pick('blk',1),pick('blk',15),pick('blk',16)],[1,1,0]);
  const weak=players.map(p=>p.id===3?{...p,REB:0}:p);
  assert.equal(selectStatLeaderSignal([row('blk',{nbaStats:{nbaPlayerId:3,seasonMpg:30}})],weak,{},'BLK').length,0,'a top blocker who is not a top 30 rebounder is out');
  assert.equal(selectStatLeaderSignal([row('blk',{nbaStats:{nbaPlayerId:16,seasonMpg:30}})],weak,{},'BLK').length,0,'and rank 16 does not move up');
  const two=[row('reb',{id:'a',nbaStats:{nbaPlayerId:1,seasonMpg:30}}),row('reb',{id:'b',rawScore:70,nbaStats:{nbaPlayerId:1,seasonMpg:30}})];
  assert.deepEqual(selectStatLeaderSignal(two,players,{},'REB').map(r=>r.id),['b']);
  assert.deepEqual(selectStatLeaderSignal(two,[],{},'REB'),[]);
});
test('ranking is per game and uses the combined number, not combined ranks or season totals',()=>{
  const players=Array.from({length:50},(_,i)=>stat(i+2,{GP:40,PTS:i<25?680:80,REB:i<25?20:280}));
  players.push(stat(1,{GP:20,PTS:160,REB:100}),stat(100,{PTS:null}));
  const ranks=queenLeaders({status:'fresh',players});
  assert.ok(ranks.get('pr').has(1));assert.ok(!ranks.get('pr').has(100));assert.ok(!ranks.get('pts').has(100));
});
test('Queen needs the player in the locked season rank for the prop\'s own stat; missing season stats fail closed',()=>{
  for(const l of [null,undefined,new Map()])assert.equal(queenPicks([row()],{nowMs:opts.nowMs,leaders:l}).length,0);
  assert.equal(queenPicks([row('pts',{nbaStats:null})],opts).length,0);
  assert.equal(queenPicks([row('reb',{nbaStats:{nbaPlayerId:999,seasonMpg:30}})],opts).length,0,'not a top rebounder');
  assert.equal(queenPicks([row('pts')],opts).length,1);
});
test('the shared Elite test still decides',()=>{
  for(const change of [{rawScore:59},{breakdown:{...row().breakdown,defensePts:-1}},{breakdown:{...row().breakdown,zonePts:0}},{}]){
    const r=row('pts',change);
    assert.equal(queenPicks([r],opts).length===1,evaluateTopGroupQualification(r).qualifies,JSON.stringify(change));
  }
  const red={...row().breakdown,pacePts:-1};
  assert.equal(queenPicks([row('reb',{breakdown:red})],opts).length,0,'rebounds have no shot zones, so they need green matchup and green pace');
  assert.equal(queenPicks([row('pts',{breakdown:red})],opts).length,1,'points can use matchup and shot zones');
});
test('no real priced alt quote means not in Queen; Over rows show unavailable label',()=>{
  for(const queenAltLine of [null,undefined,alt(null),alt(19.5),alt(25.5),alt(13.5,{decimalOdds:null}),alt(13.5,{decimalOdds:1}),alt(13.5,{stale:true})]){
    const r=row('pts',{queenAltLine});
    assert.deepEqual(queenPicks([r],opts),[]);
    assert.match(queenResearchLabel(r),/unavailable/,'Over row without genuine alt shows unavailable');
  }
  // Under rows still return empty
  const underRow=row('pts',{side:'under',queenAltLine:null});
  assert.equal(queenResearchLabel(underRow),'');
});
test('Pro alt row: L5 and L10 at the exact alternate line; pushes, voids and missing games never count',()=>{
  const g=(...s)=>s.map(x=>x==='void'?{stat:30,void:true}:{stat:x});
  const logs=g(20,14,13.5,12,'void',15,16,null,10,18);
  assert.deepEqual(exactLineHitRate(logs,13.5,'over',5),{pct:67,hits:2,decided:3});
  assert.deepEqual(exactLineHitRate(logs,13.5,'over',10),{pct:71,hits:5,decided:7});
  assert.deepEqual(exactLineHitRate(logs,13.5,'under',10),{pct:29,hits:2,decided:7});
  assert.equal(exactLineHitRate(logs,19.5,'over',10).hits,1,'the regular line gives a different answer, so it is never reused');
  for(const few of [[],null,g(20,21),g('void','void','void',20,20)])assert.equal(exactLineHitRate(few,13.5,'over',5).pct,null);
  const html=proAltRowHtml(row(),logs);
  assert.match(html,/Alt Line: Over 13\.5 · /);assert.match(html,/>L5 – 67%</);assert.match(html,/>L10 – 71%</);
  assert.doesNotMatch(html,/DraftKings|1\.25|-400|\$/,'the book is in the breakdown and the price is beside the regular one');
  assert.match(proAltRowHtml(row(),g(20,21)),/>L5 – —<.*not enough decided games/);
  assert.match(proAltRowHtml(row('pts',{queenAltLine:null}),logs),/unavailable/,'Over row without genuine alt shows unavailable');
  assert.equal(proAltRowHtml(row('pts',{side:'under',queenAltLine:null}),logs),'','Under row returns empty');
});
test('two regular lines leading to one alternate offer give one Queen pick, in any order',()=>{
  const a=row('pts',{id:'a',player:'P',gameKey:'G'}),b=row('pts',{id:'b',player:'P',gameKey:'G',line:20.5,rawScore:70});
  assert.deepEqual(queenPicks([a,b],opts).map(r=>r.id),['a']);assert.deepEqual(queenPicks([b,a],opts).map(r=>r.id),['a']);
});
test('regular 30.5 aims at 21.35 and takes the closest line really offered',()=>{
  const q=(...lines)=>findClosestQueenAltLine(30.5,lines.map(line=>({line,side:'over',decimalOdds:1.2})));
  assert.equal(q(19.5,21.5,24.5).line,21.5);assert.equal(q(21.5).targetLine,21.35);
  assert.equal(q(19.5,24.5).line,19.5);assert.equal(q(),null);
  assert.equal(findClosestQueenAltLine(30.5,[{line:21.5,side:'over'}]),null,'unpriced is unavailable');
});
test('exclude missing/stale/non-pregame/under rows and rows that were not posted',()=>{
  for(const change of [{line:null},{side:'under'},{oddsStale:true},{gameState:'in'},{tipISO:'invalid'},{tipISO:'2000-01-01'}])
    assert.deepEqual(queenPicks([row('pts',change)],opts),[],JSON.stringify(change));
  assert.deepEqual(queenPicks([row()],{...opts,slateStale:true}),[]);
  for (const raw of [row('madeup',{id:'pts'}),row('pts',{side:null}),row('pts',{line:27})])
    assert.deepEqual(queenPicks([row()],{...opts,postedRows:[raw]}),[]);
  assert.equal(queenResearchLabel(row('pts',{side:'under'})),'');
});
test('separate accessible Queen control, resets and plain research text in all three board renderers',()=>{
  const s=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
  assert.match(s,/data-filter="queenSignal"\s+aria-pressed="\$\{state.queenSignal\}"/);
  assert.match(QUEEN_CROWN,/aria-hidden="true"/); assert.match(QUEEN_CROWN,/#7c3aed/);
  for(const fn of ['renderBeginnerCard','renderProTableRow','renderProMobileCard']){
    assert.match(s.split('function '+fn+'(')[1].split('\n  function ')[0],/\$\{rowAltLine\(r\)\}/);
  }
  assert.equal([...s.matchAll(/queenSignal: false/g)].length,3);
  assert.doesNotMatch(s,/state\.queenSignal \? '<span class="cks-sub">/);
  assert.doesNotMatch(s,/(rebound|block|steal|king)Signal \? '<span class="cks-sub">/);
  for(const n of ['rebound','block','steal','threePm','ar'])assert.doesNotMatch(s,new RegExp('data-filter="'+n+'Signal"')); // taken off by the owner, 28 Dec 2026
  assert.match(s,/kingSignal\}" title="King Props"/);
  assert.doesNotMatch(s,/removeAltLines|Top 50 per game in exact stat|30\+ season MPG/);
});

test('the Alt price lights up: L5 5/5, scorecard >60, any 2 of DvP/Zones/Pace green, no minutes filter', async () => {
  const { altAllGreen, exactLineHitRate } = await import('../site/court-kings/queen-signal.mjs');
  const src = readFileSync(new URL('../site/court-kings/queen-signal.mjs', import.meta.url), 'utf8');
  assert.match(src, /l5\.pct !== 100/);
  assert.match(src, /l5\.decided !== 5/);
  assert.match(src, /greenCount >= 2/);
  assert.match(src, /scorecard > 60/);
  const logs = Array.from({ length: 5 }, (_, i) => ({ date: `2026-12-${20 - i}`, gameId: String(i), stat: 9 }));
  assert.equal(altAllGreen(null, []), false); assert.equal(altAllGreen({ breakdown: {} }, logs), false);
  const mkRow = (more = {}) => ({ side: 'over', line: 8.5, score: 65, queenAltLine: { line: 4.5, decimalOdds: 1.13 }, breakdown: { defenseAvailable: true, defensePts: 9, zonesAvailable: true, zonePts: 0.8, paceAvailable: true, pacePts: 6, ...more } });
  assert.deepEqual(exactLineHitRate(logs, 4.5, 'over', 5), { pct: 100, hits: 5, decided: 5 });
  // All three green + scorecard >60 → true
  assert.equal(altAllGreen(mkRow(), logs), true);
  // Any two of three green → still true (only one missing)
  assert.equal(altAllGreen(mkRow({ defensePts: -1 }), logs), true, 'DvP bad but Zones+Pace green → still 2');
  assert.equal(altAllGreen(mkRow({ zonePts: 0 }), logs), true, 'Zones bad but DvP+Pace green → still 2');
  assert.equal(altAllGreen(mkRow({ pacePts: -2 }), logs), true, 'Pace bad but DvP+Zones green → still 2');
  // Two of three bad → false (only 1 green)
  assert.equal(altAllGreen(mkRow({ defensePts: -1, zonePts: 0 }), logs), false, 'only Pace green → 1 of 3');
  assert.equal(altAllGreen(mkRow({ defensePts: -1, pacePts: -2 }), logs), false, 'only Zones green → 1 of 3');
  assert.equal(altAllGreen(mkRow({ zonePts: 0, pacePts: -2 }), logs), false, 'only DvP green → 1 of 3');
  // Scorecard must be >60
  assert.equal(altAllGreen({ ...mkRow(), score: 60 }, logs), false, 'scorecard exactly 60 → false');
  assert.equal(altAllGreen({ ...mkRow(), score: 59 }, logs), false, 'scorecard 59 → false');
  assert.equal(altAllGreen({ ...mkRow(), score: 61 }, logs), true, 'scorecard 61 → true');
  // L5 must be perfect
  assert.equal(altAllGreen(mkRow(), [{ ...logs[0], stat: 2 }, ...logs.slice(1)]), false, 'one miss in five');
  assert.equal(altAllGreen(mkRow(), logs.slice(1)), false, 'only four games');
  // Pace excluded → need DvP + Zones (2 of 2 available)
  assert.equal(altAllGreen(mkRow(), logs, false), true, 'pace off but DvP+Zones green → 2 of 2');
  assert.equal(altAllGreen(mkRow({ defensePts: -1 }), logs, false), false, 'pace off + DvP bad → only 1');
});

test('Queen requires five actual hits on the exact alternate in the original five games',()=>{
  const pick=row('fg3m',{line:3.5,queenAltLine:alt(2.5),logs:[4,5,4,6,3].map(stat=>({stat}))});
  const count=logs=>queenPicks([pick],{...opts,postedRows:[{...pick,logs}]}).length;
  assert.equal(count(pick.logs),1);
  for(const queenAltLine of [null,alt(1.5),alt(2.5,{stale:true}),alt(2.5,{side:'under'})]){
    assert.equal(queenPicks([pick],{...opts,postedRows:[{...pick,queenAltLine}]}).length,0);
  }
  const four=pick.logs.slice(0,4);
  assert.equal(count(four),0);
  for(const bad of [{stat:2},{stat:4,void:true},{stat:4,didNotPlay:true},{stat:null},{}]){
    assert.equal(count([...four,bad,{stat:6}]),0);
  }
  assert.equal(queenPicks([{...pick,logs:[]}],opts).length,0);
  assert.equal(queenPicks([{...pick,queenAltLine:alt(3)}],opts).length,0,'push');
  assert.equal(queenPicks([{...pick,score:60}],opts).length,0,'non-glowing score');
});

test('feed retains one priced alternate per stat and keeps regular rows intact', async () => {
  const {retainQueenOffers} = await import('../site/court-kings/pipeline.mjs');
  const rows = [26.5,28.5,27.5,25,10].map((line,i) => ({
    playerKey:'tatum',gameKey:'CLE-BOS',market:i===4?'reb':'pts', side:'over',line,oddsStale:i===3,
    queenAltLine:findClosestQueenAltLine(line,[7,17.5,18.5,19.5].map(line=>({line,decimalOdds:1.4})))
  }));
  retainQueenOffers(rows);
  assert.deepEqual(rows.map(r=>r.line),[26.5,28.5,27.5,25,10]);
  assert.deepEqual(rows.map(r=>r.queenAltLine?.line),[18.5,undefined,undefined,undefined,7]);
});

test('Queen floor is strictly above 1.10 at displayed precision before ranking and on cached cards', async()=>{
 const {retainQueenOffers}=await import('../site/court-kings/pipeline.mjs');
 const {genuineQueenAlt}=await import('../site/court-kings/queen-signal.mjs');
 for(const price of [1.09,1.1,1.104,NaN,null,Infinity]){
   const bad={line:14,decimalOdds:price};
   assert.equal(findClosestQueenAltLine(20,[bad]),null);
   assert.equal(findClosestQueenAltLine(20,[bad,{line:13.5,decimalOdds:1.11}]).line,13.5);
   const r=row('pts',{line:20,decimalOdds:1.08,queenAltLine:bad,altLines:[bad]});
   assert.equal(genuineQueenAlt(r),false);
   retainQueenOffers([r]);
   assert.equal(r.queenAltLine,null);
   assert.deepEqual(r.altLines,[]);
   assert.equal(r.decimalOdds,1.08);
 }
 assert.ok(genuineQueenAlt(row('pts',{queenAltLine:alt(14,{decimalOdds:1.11})})));
});

// The collector consumes outputs only. None of these fixtures encodes the
// rule for qualifying for the private lane.
const memberRow=(extra={})=>row('pts',{espnGameId:'g',espnPlayerId:'1',team:'DAL',...extra});
const offer=(extra={})=>({stamp:'Queen V2',side:'over',market:'pts',line:10.5,decimalOdds:1.10,
  regularLine:19.5,tipISO:row().tipISO,game:'g',player:'1',quoteId:'member-1',
  quotedAt:new Date(opts.nowMs-2000).toISOString(),validUntil:opts.nowMs+20000,...extra});
test('Queen member box leaves legacy selections intact and resolves each alternate to its originating prop',()=>{
  const r=memberRow({queenAltV2Outputs:[offer(),offer(),offer({line:11.5,decimalOdds:1.16,quoteId:'member-2'})]});
  const snapshot=structuredClone(r);
  const combined=queenBoxPicks([r],opts);
  assert.equal(combined.length,3);
  assert.strictEqual(combined[0],r);
  assert.deepEqual(queenPicks([r],opts),[r]);
  assert.equal(new Set(combined.map(x=>x.id)).size,3);
  assert.deepEqual(combined.map(x=>x.queenAltLine.line),[13.5,10.5,11.5]);
  for (const [i,v] of combined.slice(1).entries()) {
    assert.equal(queenSource({...v}),r);
    const alt=asAltSelection(queenSource({...v},true),'alt');
    assert.equal(alt.id,r.id+'::alt-'+v.queenAltLine.line);
    assert.equal(alt.quoteId,'member-'+(i+1));
    assert.equal(alt.line,v.queenAltLine.line);
    assert.equal(alt.decimalOdds,v.queenAltLine.decimalOdds);
    assert.equal(alt.bookmaker,null);
    assert.match(queenResearchLabel(v),/Queen V2: Over/);
    assert.match(proAltRowHtml(v,r.logs),/Queen V2: Over/);
  }
  assert.equal(genuineQueenAlt(combined[1]),false);
  assert.equal(queenBoxAlt(combined[1]),true);
  assert.equal(queenBoxAlt(JSON.parse(JSON.stringify(combined[1]))),false);
  assert.deepEqual(r,snapshot);
});
test('a shared quote displays both stamps once and leaves the original quote and object alone',()=>{
  const r=memberRow({queenAltV2Outputs:[offer({line:13.5,decimalOdds:1.25})]});
  const [also,...rest]=queenBoxPicks([r],opts);
  assert.equal(rest.length,0);
  assert.equal(also.id,r.id);
  assert.strictEqual(also.queenAltLine,r.queenAltLine);
  assert.match(queenResearchLabel(also),/Queen Alt Line · Queen V2: Over/);
  assert.match(proAltRowHtml(also,r.logs,'Low'),/Low · Queen V2: Over/);
  assert.doesNotMatch(queenResearchLabel(r),/V2/);
  assert.strictEqual(queenPicks([r],opts)[0],r);
});
test('a V2-only row needs its own matching posted output and never falls back to stale or mismatched data',()=>{
  const r=memberRow({queenAltLine:null,nbaStats:null,queenAltV2Outputs:[offer()]});
  assert.equal(queenPicks([r],opts).length,0);
  assert.equal(queenBoxPicks([r],opts).length,1);
  const pick=(posted,settings)=>queenBoxPicks([r],{...opts,postedRows:[posted],...settings});
  for (const bad of [
      {quoteId:''},{tipISO:''},{regularLine:17.5},{player:'2'},{game:'other'},{side:'under'},
      {market:'fg3m'},{stamp:'Queen'},{line:0},{line:19.5},{decimalOdds:1},{decimalOdds:Infinity},
      {quotedAt:new Date(opts.nowMs+500).toISOString()},{validUntil:opts.nowMs},{validUntil:Date.parse(r.tipISO)+1}
    ]) assert.deepEqual(pick({...r,queenAltV2Outputs:[offer(bad)]}),[],JSON.stringify(bad));
  for (const change of [
      {id:'other'},{espnPlayerId:2},{espnGameId:333},{tipISO:'changed'},{team:'other'},
      {line:18.5},{market:'fg3m'},{side:'under'},{oddsStale:true},{stale:true},{gameState:'post'},
      {isQueenAltLine:true},{selectionKind:'alt'},{queenAltV2Outputs:null}
    ]) assert.deepEqual(pick({...r,...change}),[],JSON.stringify(change));
  assert.deepEqual(pick(r,{slateStale:true}),[]);
  assert.deepEqual(pick(r,{postedRows:[]}),[]);
  assert.deepEqual(pick(r,{nowMs:opts.nowMs+20000}),[]);
});
