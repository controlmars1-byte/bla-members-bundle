import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const server = read('server.mjs');
const start = server.indexOf('function ckSharedMemberProfile(');
const end = server.indexOf('async function ckPublicFollowCard(',start);
const project = vm.runInNewContext(server.slice(start,end)+';ckSharedMemberProfile');
const clean = o => JSON.parse(JSON.stringify(o));
const member = {id:'public-row',displayName:'Court Fan',hits:3,record:'3-2',strike:60,staff:false,bankroll:900,pnl:-20,email:'private@example.test',picks:['secret'],avatar:'private',username:'account-id'};
test('only publishes existing member leaderboard aggregates, never private metrics',()=>{
  const result = clean(project({progress:[member]},member.id));
  assert.deepEqual(result,{displayName:'Court Fan',hitRate:{percent:60,hits:3,decided:5,timeframe:'All settled results in the published Pro Bettor record'},details:'locked'});
  assert.equal(project({progress:[{...member,staff:true}]},member.id),null);
  assert.equal(project({progress:[{...member,hits:0}]},member.id),null);
  assert.equal(project({progress:[{...member,id:'tiffany_ai'}]},'tiffany_ai'),null);
  assert.equal(project({progress:[]},member.id),null);
});
test('suppresses mismatched, incomplete, or fallback records and sanitizes email names',()=>{
  for(const record of [{record:'0-0',strike:60},{record:'3-1'},{strike:null},{hits:7},{record:'three-two'}]){
    assert.equal(project({progress:[{...member,...record}]},member.id).hitRate,null);
  }
  const ladder = clean(project({ladderLeaders:[{...member,displayName:'private@example.test'}]},member.id));
  assert.deepEqual(ladder,{displayName:'Member',hitRate:null,details:'locked'});
});
test('signed-in read-only route denies self and explicit target checks; guests have no route',()=>{
  const route = server.slice(server.indexOf('if (route === "member-profile")'),server.indexOf('if (m === "GET" && (route === "public/leaderboards"',server.indexOf('if (route === "member-profile")')));
  assert.match(route,/m !== "GET"/);
  assert.match(route,/role === "member" \|\| role === "admin" \|\| role === "stats"/);
  assert.match(route,/target === user.id/);
  assert.match(route,/ckSharedMemberProfile/);
  const publicRoute=server.slice(server.indexOf('function ckPublicApiRoute('),server.indexOf('function ckPublicSlate('));
  assert.doesNotMatch(publicRoute,/member-profile/);
});
test('full leaderboard uses real eligible rows, accessible dialog, safe text and responsive scoped styling',()=>{
  const preview=read('site/gemini/ck-leaderboard-preview.js');
  const script=read('site/gemini/member-profile.js');
  const css=read('site/gemini/member-profile.css');
  assert.match(preview,/row.profileEligible && !row.demo/);
  assert.match(preview,/data-member-profile="\$\{safeText\(row.id\)\}" hidden/);
  assert.match(script,/data\?\.available === true/);
  assert.match(script,/button.dataset.memberProfile === viewer/);
  assert.match(script,/dialog.showModal\(\)/);
  assert.match(script,/button.focus\(\)/);
  assert.match(script,/node.textContent = text/);
  assert.doesNotMatch(script,/innerHTML/);
  assert.match(css,/@media\(max-width:480px\)/);
  assert.match(css,/:focus-visible/);
  assert.match(read('site/leaderboard.html'),/member-profile\.js/);
});
