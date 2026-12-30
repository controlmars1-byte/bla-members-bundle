import test from 'node:test';import assert from 'node:assert/strict';
import {verifiedSlateCompletion,listGuestScorecardDates} from '../site/court-kings/scorecard-server.mjs';
const date='2026-12-25',at='2026-12-25T20:00:00Z',events=[{id:'101',date:at,competitions:[{}]},{id:'102',date:at,competitions:[{}]}];
const final=id=>({state:'post',officialFinal:true,verifiedScore:{eventId:id}});
test('guest publication requires every scheduled game verified terminal, not just qualifying bets',()=>{
 const one=new Map([['101',final('101')],['102',{state:'in',officialFinal:false}]]);
 assert.equal(verifiedSlateCompletion(date,events,one,Date.parse(at)),null);
 const both=new Map([['101',final('101')],['102',final('102')]]);assert.equal(verifiedSlateCompletion(date,events,both,Date.parse(at)).scheduledGames,2);
 assert.equal(verifiedSlateCompletion(date,events,new Map([['101',final('101')]]),Date.parse(at)),null);
 assert.equal(verifiedSlateCompletion(date,[events[0],{...events[1],date:'2026-12-26T20:00:00Z'}],both,Date.parse(at)),null);
 assert.equal(verifiedSlateCompletion(date,events,new Map([['101',final('101')],['102',{...final('102'),verifiedScore:null}]]),Date.parse(at)),null);
 assert.equal(verifiedSlateCompletion(date,events,new Map([['101',final('101')],['102',{state:'post',voidedGame:true}]]),Date.parse(at)).terminalGames,2);
});
test('canonical East Coast NBA slate date survives UTC midnight and excludes future dates',async()=>{
 const kv={get:async()=>({dates:['2026-12-25','2026-12-26','2026-12-27']})};
 assert.deepEqual(await listGuestScorecardDates(kv,Date.parse('2026-12-26T03:00:00Z')),['2026-12-25']);
 assert.deepEqual(await listGuestScorecardDates(kv,Date.parse('2026-12-26T06:00:00Z')),['2026-12-26','2026-12-25']);
});