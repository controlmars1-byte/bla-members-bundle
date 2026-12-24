import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { queenPicks, queenResearchLabel, findClosestQueenAltLine, QUEEN_CROWN } from '../site/court-kings/queen-signal.mjs';
import { evaluateTopGroupQualification } from '../site/court-kings/top-group.mjs';
const alt=(line=13.5,overrides={})=>({line,reductionPct:30.8,decimalOdds:1.25,americanOdds:'-400',bookmaker:'DraftKings',...overrides});
const row=(market='pts', overrides={})=>({id:market,line:19.5,market,side:'over',decimalOdds:1.84,
  tipISO:'2030-01-01T00:00:00Z',gameState:'pre',nbaStats:{nbaPlayerId:1,seasonMpg:30},queenAltLine:alt(),
  dvpRank:12,l5HitPct:80,rawScore:65,rankDelta:1,breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:0.06},...overrides});
const opts={nowMs:Date.UTC(2026,11,22)};
test('Queen = every Elite Over with a real alt quote, in any market, same row object and same quote',()=>{
  const rs=['pts','ast','reb','pa','pr','ra','pra','fg3m','stl','blk'].map(m=>row(m));
  const before=structuredClone(rs);
  const picks=queenPicks(rs,opts); assert.deepEqual(picks,rs); assert.deepEqual(rs,before);
  assert.strictEqual(picks[0],rs[0]); assert.strictEqual(picks[0].queenAltLine,rs[0].queenAltLine);
  assert.match(queenResearchLabel(rs[0]),/Queen Alt Line \(~30\.8% less\): Over 13\.5 · -400 \(1\.25\) · DraftKings/);
  assert.match(queenResearchLabel(rs[0],'Alt Line'),/>Alt Line \(~30\.8% less\): Over 13\.5/);
});
test('the four old Queen-only gates no longer matter: season rank, games, minutes, green pace',()=>{
  for(const change of [{nbaStats:null},{nbaStats:{nbaPlayerId:999,seasonMpg:12,gp:3}},
    {breakdown:{...row().breakdown,pacePts:-1}},{breakdown:{...row().breakdown,paceAvailable:false,pacePts:null}}])
    assert.equal(queenPicks([row('pts',change)],opts).length,1,JSON.stringify(change));
  assert.equal(queenPicks([row()],{...opts,includePace:false}).length,1,'a points Elite Over does not need pace');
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
  assert.doesNotMatch(s,/removeAltLines|Top 50 per game in exact stat|30\+ season MPG/);
});
