import assert from "node:assert/strict";
import test from "node:test";
import { advancementRewards } from "../tournament/advancement-rewards.mjs";
const result={round:1,advancers:["one","one","bot","dnf","not-finished","guest"],placements:["one","bot","two","dnf","guest"].map(id=>({id})),dnf:["dnf"]};
const memberForSeat=id=>id==="guest"?null:{walletId:"member:"+id,bot:id==="bot"};
const plan=(extra={})=>advancementRewards({tournamentId:"tournament-a",result,memberForSeat,coinsPerAdvance:3,...extra});
test("only verified human advancers earn rewards; guests, bots and DNFs get none",()=>{
 assert.deepEqual(plan().map(x=>[x.walletId,x.amount,x.source]),[["member:one",3,"race-advancement"]]);
});
test("replays use one stable claim ID; new rounds and tournaments use different IDs",()=>{
 const id=plan()[0].id;assert.equal(plan()[0].id,id);
 assert.notEqual(plan({result:{...result,round:2}})[0].id,id);
 assert.notEqual(plan({tournamentId:"tournament-b"})[0].id,id);
});
test("no credits when off or for a final result without advancers",()=>{
 assert.deepEqual(plan({coinsPerAdvance:0}),[]);
 assert.deepEqual(plan({result:{...result,advancers:[]}}),[]);
 assert.throws(()=>plan({coinsPerAdvance:-1}),TypeError);
});
