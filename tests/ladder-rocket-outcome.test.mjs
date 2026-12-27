import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../site/assets/index-e710ec1d32.js',import.meta.url),'utf8');
const start=s.indexOf('function ckRocketOutcome('),end=s.indexOf('function blaRocketArt(',start);
assert.ok(start>=0&&end>start);
const {ckRocketOutcome,ckLadderTvActive,ckRocketCalendar,ckRocketPublishedPick}=vm.runInNewContext(s.slice(start,end)+'\n({ckRocketOutcome,ckLadderTvActive,ckRocketCalendar,ckRocketPublishedPick})');
test('only the published final result can change pending rocket colour',()=>{
 assert.equal(ckRocketOutcome('pending',false),'pending');
 assert.equal(ckRocketOutcome(undefined,false),'pending');
 assert.equal(ckRocketOutcome('won',false),'won');
 assert.equal(ckRocketOutcome('lost',false),'lost');
 assert.equal(ckRocketOutcome('pending',true),'lost');
 assert.match(s,/tier,tone:rocketTone/);
 assert.match(s,/"data-hit":rocketTone==="won"\?"1":"0"/);
 assert.doesNotMatch(s,/\brocketHit\b/, "no reference to the removed pre-verification value");
 assert.match(s,/t\.reset\?0:done\+1/);
});
test('already-published pending entries survive midnight without exposing the next unrevealed card',()=>{
 const d={date:'2026-12-11',result:'PENDING',slipLegs:[{}]};
 assert.equal(ckLadderTvActive(d,'2026-12-12',false),true);
 assert.equal(ckLadderTvActive(d,'2026-12-10',false),false);
 assert.equal(ckLadderTvActive(d,'2026-12-12',true),false);
 assert.equal(ckLadderTvActive({...d,result:'LOST'},'2026-12-12',false),false);
});

test('a published stats hit advances display to Day 4 without changing settlement or launch state',()=>{
 const cur={day:3,status:'pending',entry:{result:'PENDING',statResult:'HIT'}}, l={cur,stage:3,total:10,done:2,reset:false};
 const found=ckRocketCalendar(l);
 assert.equal(found.hit,true);assert.equal(found.level,4);assert.equal(found.done,3);
 assert.equal(l.stage,3);assert.equal(cur.entry.result,'PENDING');
 assert.equal(ckRocketCalendar({...l,reset:true}).hit,false);
 assert.equal(ckRocketCalendar({...l,cur:{...cur,entry:{result:'PENDING'}}}).level,3);
});
test('visual launch after a stats hit uses its own progress and does not treat a missing pick as published',()=>{assert.match(s,/blaRkSetSeen\(displayLaunch\?displayKey:L.key,launchLevel\)/);assert.match(s,/statHit&&rocketRow\?\.day===L\.cur\?\.day\?"won"/);assert.match(s,/No Day "\+launchLevel\+" pick published yet\./);});

test('next Ladder reveal needs exactly one explicitly published priced two-leg pick for that day',()=>{
 const row={day:4,status:'awaiting'}, legs=[{player:'Example Player',market:'Points',line:'20+'},{player:'Example Rival',market:'Assists',line:'4+'}];
 const pick={publishToMembers:true,ladderDay:4,combinedPrice:1.8,legs};
 assert.equal(ckRocketPublishedPick(row),null);
 assert.equal(ckRocketPublishedPick(row,[{...pick,publishToMembers:false}]),null);
 assert.equal(ckRocketPublishedPick(row,[{...pick,ladderDay:5}]),null);
 assert.equal(ckRocketPublishedPick(row,[{...pick,legs:legs.slice(0,1)}]),null);
 assert.equal(ckRocketPublishedPick(row,[pick,pick]),null);
 assert.equal(ckRocketPublishedPick(row,[pick]).odds,1.8);
 assert.equal(ckRocketPublishedPick(row,[pick]).legs.length,2);
 assert.equal(ckRocketPublishedPick({...row,entry:pick}).odds,1.8);
});

test('an explicitly published tracking-only two-leg card does not invent combined odds',()=>{const legs=[{player:'A Player',market:'Points',line:'20+'},{player:'A Rival',market:'Assists',line:'4+'}];const p=ckRocketPublishedPick({day:4,status:'pending',entry:{publishToMembers:true,trackingOnly:true,legs}});assert.equal(p.odds,null);assert.equal(p.legs.length,2);});

test('the tab receipt preserves an explicitly displayed slot without crossing member, season or level',()=>{
 const from=s.indexOf('const CK_ROCKET_VIEW_MARKER='),to=s.indexOf('function blaRkLadder(',from);
 assert.ok(from>=0&&to>from);
 const storage=new Map(), writes=[];
 const {ckRocketViewMarker:marker,ckRocketViewWasShown:shown,ckRocketRememberView:remember}=vm.runInNewContext(
  s.slice(from,to)+'\n({ckRocketViewMarker,ckRocketViewWasShown,ckRocketRememberView})',
  {sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{writes.push(k);storage.set(k,v)}}});
 const slot='example-season/10|verified-hit-3',same=marker('fixture-member-a',slot,4);
 assert.equal(shown(same),false);
 remember(marker(null,slot,4));remember(marker('guest',slot,4));
 assert.equal(writes.length,0,'missing or guest identity has no receipt');
 remember(same);
 assert.equal(shown(same),true);
 assert.equal(shown(marker('fixture-member-b',slot,4)),false);
 assert.equal(shown(marker('fixture-member-a','different-season/10|verified-hit-3',4)),false);
 assert.equal(shown(marker('fixture-member-a',slot,5)),false);
 assert.equal(shown(null),false,'an unpublished slot has no view marker');
 assert.deepEqual(writes,['ck.rocket.revealed-view.v1'],'restoring is read-only and never updates synced progress');
 assert.match(s,/published\?ckRocketViewMarker\(memberId,displayKey,calendar.level\):null/);
});
