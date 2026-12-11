import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probeBdl} from '../bdl-feed-probe.mjs';
const rows=[{player:{id:1},game:{id:2,season:2026,status:'Final'},fga:1,fgm:1}];
const shots=[{player_id:1,game_id:2,made:true,shot_value:2}];
const normal=async (u, opts)=>{
  assert.equal(u.origin,'https://api.balldontlie.io'); assert.equal(opts.redirect,'error');
  assert.ok(opts.headers.Authorization); assert.ok(!u.search.includes(opts.headers.Authorization));
  return {ok:true,json:async()=>({data:u.pathname==='/v1/stats'?rows:shots})};
};
test('validates stats and reconciled completed-game shot counts',async()=>assert.deepEqual(await probeBdl('fake',{request:normal,season:2026}),{stats:'verified',shots:'verified'}));
test('no key makes no request',async()=>assert.deepEqual(await probeBdl('',{request:()=>assert.fail()}),{stats:'key-missing',shots:'not-run'}));
test('unauthorised stops before charts',async()=>assert.deepEqual(await probeBdl('fake',{request:async()=>({ok:false,status:401})}),{stats:'http-401',shots:'not-run'}));
test('shot mismatch not passed',async()=>assert.deepEqual(await probeBdl('fake',{season:2026,request:async u=>({ok:true,json:async()=>({data:u.pathname==='/v1/stats'?rows:[]})})}),{stats:'verified',shots:'box-score-mismatch'}));
test('does not echo key or provider exception',async()=>assert.deepEqual(await probeBdl('secret',{request:async()=>{throw Error('secret')}}),{stats:'request-failed',shots:'not-run'}));
