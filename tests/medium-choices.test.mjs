import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseMedium } from '../site/court-kings/medium-offer.mjs';
import { mediumId, pairIssue, asAltSelection } from '../site/court-kings/prop-choices.mjs';
import { registerSlatePropsPayload } from '../site/court-kings/fable-alt-ui.mjs';
import { normalizeSlipItem, applySlipSelectionRule, slipShape, slipMissing, getCourtKingsSlipController } from '../site/court-kings/slip-drawer.js';
import { slateLeg, lockPick } from '../member-ladder-game.mjs';
import { standardSlate, standardSlateInParts } from '../weekly-access.mjs';

const now = new Date('2026-12-30T20:00:00Z');
const tipISO='2026-12-31T02:00:00Z';
const games=[{gameId:'0022601234',status:1,tipUTC:tipISO,away:'DEN',home:'LAL'}];
const row={id:'regular',gameKey:'DEN-LAL',away:'DEN',home:'LAL',tipISO,player:'Test Player',playerKey:'testplayer',
  espnGameId:'123',espnPlayerId:'888',market:'pts',side:'over',line:25.5,decimalOdds:1.91,bookmaker:'Main',
  queenAltLine:{side:'over',line:17.5,decimalOdds:1.24,bookmaker:'Low book'},logs:[{stat:23},{stat:21},{stat:22}]};
const offer={gameKey:row.gameKey,playerKey:row.playerKey,market:'points',side:'over',line:21.5,decimalOdds:1.43,
  bookmaker:'Second book',observedAt:now.toISOString(),source:'Fixture',quoteId:'m123'};
const pick=(quotes,r=row)=>chooseMedium(r,quotes,{nowMs:+now});
const original={...row,queenAltMedium:pick([offer])};
const marketOf=m=>m.toUpperCase();

test('Medium uses a real, strictly interior offer across books and recomputes the exact line',()=>{
  const q=pick([{...offer,line:21,decimalOdds:2},offer]);
  assert.deepEqual([q.line,q.bookmaker,q.decimalOdds,q.quoteId,q.lowLine,q.regularLine,q.l10.hits],
    [21.5,'Second book',1.43,'m123',17.5,25.5,2]);
  const pair=[{...offer,line:22.5},{...offer,line:20.5}];
  assert.equal(pick(pair).line,20.5);
  assert.deepEqual(pick(pair.reverse()),pick([...pair].reverse()));
  assert.equal(pick([offer,{...offer,bookmaker:'Best book',decimalOdds:1.5}]).bookmaker,'Best book');
  assert.equal(pick([]),null);
  assert.equal(pick([offer],{...row,queenAltLine:null}),null);
  assert.equal(pick([offer],{...row,tipISO:now.toISOString()}),null);
  assert.equal(pick([offer],{...row,side:'under'}),null);
});

test('wrong, stale, unavailable or unpriced inventory cannot produce an option',()=>{
  for (const bad of [{line:17.5},{line:25.5},{line:16},{line:26},{side:'under'},{playerKey:'wrong'},
    {gameKey:'ATL-PHI'},{market:'reb'},{espnGameId:'987'},{espnPlayerId:'999'},{tipISO:'2026-12-30T00:00Z'},
    {suspended:true},{status:'closed'},{active:false},{unauthorized:true},{oddsStale:true},{withdrawn:true},
    {bookmaker:''},{decimalOdds:1.10},{decimalOdds:null},{quoteId:null},{source:''},{observedAt:null},
    {observedAt:new Date(+now-1800001).toISOString()},{observedAt:new Date(+now+1).toISOString()}]) {
    assert.equal(pick([{...offer,...bad}]),null,JSON.stringify(bad));
  }
});

test('saved Medium binds actual line, book, price and quote. Re-check pricing on the server',()=>{
  registerSlatePropsPayload({props:[original]});
  const selected=asAltSelection(original,'medium');
  const leg=p=>slateLeg(selected.id,[p],games,now,marketOf);
  assert.equal(selected.id,mediumId(row.id,offer));
  assert.deepEqual([leg(original).odds,leg(original).bookmaker,leg(original).lineNum],[1.43,'Second book',21.5]);
  const item=normalizeSlipItem(selected);
  assert.equal(item.oddsStatus,'verified');
  assert.equal(item.altTier,'medium');
  assert.equal(item.vendor,'Second book');
  for (const edit of [{decimalOdds:1.56},{line:20.5},{bookmaker:'Different book'},{quoteId:'m432'},{suspended:true},null]){
    const changed={...original,queenAltMedium:edit&&{...original.queenAltMedium,...edit}};
    registerSlatePropsPayload({props:[changed]});
    assert.throws(()=>leg(changed),/Medium/);
    assert.equal(normalizeSlipItem(item).oddsStatus,'stale');
  }
  registerSlatePropsPayload({props:[]});
  assert.throws(()=>slateLeg(row.id+'::alt-21.5',[original],games,now,marketOf),/no longer listed/);
});

test('open and saved slips mark withdrawn and repriced offers without ever adding them twice',()=>{
  const ctrl=getCourtKingsSlipController();
  const selected=asAltSelection(original,'medium');
  ctrl.reconcileSlate({props:[original]});
  assert.equal(ctrl.add(selected),true);
  assert.equal(ctrl.getState().items[0].oddsStatus,'verified');
  const next={...original,queenAltMedium:{...original.queenAltMedium,decimalOdds:1.52}};
  ctrl.reconcileSlate({props:[next]});
  const stale=ctrl.getState().items[0];
  assert.equal(stale.oddsStatus,'stale');
  assert.match(slipMissing({items:[stale,normalizeSlipItem(asAltSelection({...row,id:'second',market:'reb'},'alt'))],destination:'ladder',startCoins:50}),/Medium changed/);
  assert.equal(ctrl.add(selected),false);
  const repriced=asAltSelection(next,'medium');
  assert.equal(ctrl.has(repriced),false);
  assert.equal(ctrl.toggle(repriced),true);
  assert.equal(ctrl.getState().items.length,1);
  assert.equal(ctrl.getState().items[0].decimalOdds,1.52);
  ctrl.reconcileSlate({props:[]});
  assert.equal(ctrl.getState().items[0].oddsStatus,'stale');
  ctrl.clear();
});

test('all approved same-player pairs are symmetric and disallow repeated stats at any threshold',()=>{
  const allowed=['pts reb','pts ast','pts ra','reb ast','reb pa','ast pr','pts fg3m','reb fg3m','ast fg3m','pr fg3m','pa fg3m','ra fg3m','pra fg3m'];
  const markets=['pts','ast','reb','pr','pa','ra','pra','fg3m'];
  for (const a of markets) for (const b of markets){
    const left={...row,market:a}, right={...row,id:'second',market:b,line:45.5};
    const accept=allowed.includes(a+' '+b)||allowed.includes(b+' '+a);
    assert.equal(!pairIssue(left,right),accept,a+' '+b);
    assert.equal(pairIssue(left,{...right,espnPlayerId:'556'}),'');
    assert.equal(pairIssue(left,{...right,espnGameId:'789'}),'');
    const save=()=>lockPick({level:1,stake:100},[left.id,right.id],[left,right],games,now,marketOf);
    if (accept) assert.equal(save().pick.legs.length,2);
    else assert.throws(save,/repeat|different player/);
  }
  assert.match(pairIssue({player:'Joé',market:'points + assists'}, {player:'Joe',market:'assists'}),/repeat/);
  assert.equal(pairIssue({...row,market:'3PM'},row),'');
});

test('invalid slip pairs retain the original pick and a third leg cannot enter',()=>{
  const alt=m=>normalizeSlipItem(asAltSelection({...original,id:m,market:m},'alt'));
  const pr=alt('pr'),ast=alt('ast'),reb=alt('reb'),pa=alt('pa');
  assert.equal(slipShape([pr,ast]).kind,'pair');
  for (const conflict of [reb,pa]){
    assert.deepEqual(applySlipSelectionRule([pr],conflict).items,[pr]);
    assert.equal(slipShape([pr,conflict]).kind,'invalid');
  }
  assert.equal(applySlipSelectionRule([pr,ast],alt('fg3m')).added,false);
});

test('guest and free redaction remove the entire alternate quote across sync and async paths',async()=>{
  const example={props:[original,asAltSelection(original,'medium')]};
  for (const redacted of [standardSlate(example),await standardSlateInParts(example)]){
    assert.equal(redacted.props.length,1);
    assert.equal(redacted.props[0].line,25.5);
    assert.doesNotMatch(JSON.stringify(redacted),/queenAlt|m123|Second book/);
  }
  assert.equal(original.queenAltMedium.quoteId,'m123');
});
