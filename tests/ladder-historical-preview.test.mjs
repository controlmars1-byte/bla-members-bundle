import { unsettledLadderView } from './helpers/unsettled-day6.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ckOfficialLadderView } from '../site/ladder-official.mjs';
const win={};
new Function('window',readFileSync(new URL('../site/gemini/ladder-hud.js',import.meta.url),'utf8'))(win);
const {adminHistoryPreview,hudModel}=win.CKLadderHud;
test('Admin supplied historical arithmetic is a separate non-settled example',()=>{
 const official=unsettledLadderView();
 const before=JSON.stringify(official);
 const p=adminHistoryPreview(official);
 assert.equal(p.multiplier,'21.06×');
 assert.equal(p.value,'1,053.17 coins');
 assert.equal(p.gain,'+1,003.17 coins');
 assert.equal(p.daySixSettled,false);
 assert.deepEqual(p.today,{multiplier:'30.04×',value:'1,501.82 coins',gain:'+1,451.82 coins'});
 assert.equal(JSON.stringify(official),before);
 assert.equal(hudModel({official}).multiplier,'Unavailable');
 assert.equal(hudModel({official,follow:{startCoins:50,coins:50,wins:0,currentLevel:7}}).profit,'+0.00 coins');
});
test('locked, changed, missing, losing or conflicting histories do not show the example',()=>{
 const source=unsettledLadderView();
 assert.equal(adminHistoryPreview({...source,locked:true}),null);
 assert.equal(adminHistoryPreview({...source,days:source.days.slice(0,5)}),null);
 for(const changes of [{odds:1.55},{game:'other'},{outcome:'LOST',result:'LOST',statResult:null}]){
  const copy=structuredClone(source);Object.assign(copy.days[2],changes);assert.equal(adminHistoryPreview(copy),null);
 }
});

test('Court 6 remains green while next-up Court 7 is pending; move only on confirmed result',()=>{
 const source=unsettledLadderView();
 const {lastVerifiedCourt}=win.CKLadderHud;
 assert.equal(lastVerifiedCourt(source),6);
 assert.equal(lastVerifiedCourt({...source,locked:true}),5);
 assert.equal(lastVerifiedCourt({...source,level:7,done:6}),6);
 assert.equal(lastVerifiedCourt({...source,level:8,done:7}),7);
 assert.equal(lastVerifiedCourt({}),0);
 const html=readFileSync(new URL('../site/challenge-center.html',import.meta.url),'utf8');
 assert.match(html,/const pending = !active && p.level === hudOfficialLevel/);
 assert.match(html,/currentLevelCards = hudOfficialLevel \|\| currentLevel/);
 assert.match(html,/status === 'MISS' \? 0xef4444 : 0xf59e0b/);
 const {courtResultStatus}=win.CKLadderHud;
 for(const [value, expected] of [['MISS','MISS'],['LOST','MISS'],['VOID','REPLAY'],['PUSH','REPLAY'],['PENDING','PENDING']]){
  const payload=structuredClone(source);payload.days.push({day:7,date:'2026-12-24',result:value});
  assert.equal(courtResultStatus(payload,7),expected);
  assert.equal(adminHistoryPreview(payload)?.today,null);
 }
 const replacement=structuredClone(source);replacement.days.push({day:7,date:'2026-12-25',result:'PENDING'});
 assert.equal(adminHistoryPreview(replacement)?.today,null);
});
