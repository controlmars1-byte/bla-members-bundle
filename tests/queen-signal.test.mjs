import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { queenPicks, queenLeaders, queenResearchLabel, findClosestQueenAltLine, QUEEN_CROWN } from '../site/court-kings/queen-signal.mjs';
import { selectStatLeaderSignal } from '../site/court-kings/scorecard-signals.mjs';
import { evaluateTopGroupQualification } from '../site/court-kings/top-group.mjs';
const alt=(line=13.5,overrides={})=>({line,reductionPct:30.8,decimalOdds:1.25,americanOdds:'-400',bookmaker:'DraftKings',...overrides});
const row=(market='pts', overrides={})=>({id:market,line:19.5,market,side:'over',decimalOdds:1.84,
  tipISO:'2030-01-01T00:00:00Z',gameState:'pre',nbaStats:{nbaPlayerId:1,seasonMpg:30},queenAltLine:alt(),
  dvpRank:12,l5HitPct:80,rawScore:65,rankDelta:1,breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:0.06},...overrides});
const stat=(id,p={})=>({id,GP:3,PTS:60,REB:30,AST:24,FG3M:9,STL:6,BLK:6,...p});
const stats={status:'fresh',players:[stat(1)]};
const opts={stats,nowMs:Date.UTC(2026,11,22)};
test('Queen = every Elite Over with a real alt quote, in any market, same row object and same quote',()=>{
  const rs=['pts','ast','reb','pa','pr','ra','pra','fg3m','stl','blk'].map(m=>row(m));
  const before=structuredClone(rs);
  const picks=queenPicks(rs,opts); assert.deepEqual(picks,rs); assert.deepEqual(rs,before);
  assert.strictEqual(picks[0],rs[0]); assert.strictEqual(picks[0].queenAltLine,rs[0].queenAltLine);
  assert.match(queenResearchLabel(rs[0]),/Queen Alt Line \(~30\.8% less\): Over 13\.5 · -400 \(1\.25\) · DraftKings/);
  assert.match(queenResearchLabel(rs[0],'Alt Line'),/>Alt Line \(~30\.8% less\): Over 13\.5/);
});
test('the old Queen-only games, minutes and green pace gates no longer matter',()=>{
  for(const change of [{nbaStats:{nbaPlayerId:1,seasonMpg:12,gp:3}},
    {breakdown:{...row().breakdown,pacePts:-1}},{breakdown:{...row().breakdown,paceAvailable:false,pacePts:null}}])
    assert.equal(queenPicks([row('pts',change)],opts).length,1,JSON.stringify(change));
  assert.equal(queenPicks([row()],{...opts,includePace:false}).length,1,'a points Elite Over does not need pace');
});
for(const [market,top,fields] of [['pts',50,['PTS']],['ast',20,['AST']],['fg3m',20,['FG3M']],['reb',30,['REB']],['pra',50,['PTS','REB','AST']],
  ['pa',50,['PTS','AST']],['pr',50,['PTS','REB']],['ra',30,['REB','AST']],['stl',10,['STL']],['blk',15,['BLK']]]){
  test(`cutoff ${market}: rank ${top} is in, rank ${top+1} is out, on the exact ${fields.join('+')} per game`,()=>{
    // Player n ranks nth in this stat only. Every other stat is reversed, so using the wrong stat would fail.
    const all=['PTS','REB','AST','FG3M','STL','BLK'];
    const players=Array.from({length:60},(_,i)=>stat(i+1,Object.fromEntries(all.map(f=>[f,fields.includes(f)||(market==='blk'&&f==='REB')?600-i*6:i*6]))));
    const at=n=>queenPicks([row(market,{nbaStats:{nbaPlayerId:n}})],{...opts,stats:{status:'fresh',players}}).length;
    assert.deepEqual([at(1),at(top),at(top+1)],[1,1,0]);
  });
}
test('Rebound top 30, Steal top 10, Block top 15 inside the rebound top 30, all per game; still Elite, 28+ minutes and best line per player per day',()=>{
  // Season totals run the other way (more games for lower ranks), so ranking totals would fail.
  const players=Array.from({length:60},(_,i)=>stat(i+1,{GP:10+i,REB:(12-i*.1)*(10+i),STL:(3-i*.02)*(10+i),BLK:(3-i*.02)*(10+i)}));
  const pick=(market,n,change={})=>selectStatLeaderSignal([row(market,{nbaStats:{nbaPlayerId:n,seasonMpg:28},...change})],players,{},{reb:'REB',stl:'STL',blk:'BLK'}[market]).length;
  assert.deepEqual([pick('reb',1),pick('reb',30),pick('reb',31)],[1,1,0]);
  assert.equal(pick('reb',1,{nbaStats:{nbaPlayerId:1,seasonMpg:27.9}}),0);assert.equal(pick('reb',1,{l5HitPct:60}),0);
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
test('no definitive rank means unavailable: stale, missing or unmatched stats, or a market without a rule',()=>{
  for(const s of [null,undefined,{...stats,status:'stale'},{status:'fresh'},{status:'fresh',players:[stat(1,{PTS:null})]},{status:'fresh',players:[stat(1,{GP:0})]}])
    assert.deepEqual(queenPicks([row()],{...opts,stats:s}),[]);
  assert.deepEqual(queenPicks([row('pts',{nbaStats:null})],opts),[]);
  assert.deepEqual(queenPicks([row('pts',{nbaStats:{nbaPlayerId:999}})],opts),[]);
  assert.deepEqual(queenPicks([row('fgm')],opts),[]);
});
test('the shared Elite test still decides',()=>{
  for(const change of [{l5HitPct:65},{rawScore:59},{breakdown:{...row().breakdown,defensePts:-1}},{breakdown:{...row().breakdown,zonePts:0}},{}]){
    const r=row('pts',change);
    assert.equal(queenPicks([r],opts).length===1,evaluateTopGroupQualification(r).qualifies,JSON.stringify(change));
  }
  assert.equal(queenPicks([row('reb',{rankDelta:0})],opts).length,0,'rebounds need green rank, as Elite does');
});
test('no real priced alt quote means not in Queen and no label: never an estimate',()=>{
  for(const queenAltLine of [null,undefined,alt(null),alt(19.5),alt(25.5),alt(13.5,{decimalOdds:null}),alt(13.5,{decimalOdds:1}),alt(13.5,{stale:true})]){
    const r=row('pts',{queenAltLine});
    assert.deepEqual(queenPicks([r],opts),[]);assert.equal(queenResearchLabel(r),'');
  }
});
test('two regular lines leading to one alternate offer give one Queen pick, in any order',()=>{
  const a=row('pts',{id:'a',player:'P',gameKey:'G'}),b=row('pts',{id:'b',player:'P',gameKey:'G',line:20.5,rawScore:70});
  assert.deepEqual(queenPicks([a,b],opts).map(r=>r.id),['b']);assert.deepEqual(queenPicks([b,a],opts).map(r=>r.id),['b']);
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
  for(const n of ['Rebound','Block','Steal','King'])assert.match(s,new RegExp(n.toLowerCase()+'Signal\\}" title="'+n+' Signal"'));
  assert.doesNotMatch(s,/removeAltLines|Top 50 per game in exact stat|30\+ season MPG/);
});
