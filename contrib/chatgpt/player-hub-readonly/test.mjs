import {test} from "node:test";
import assert from "node:assert/strict";
import {spawn, spawnSync} from "node:child_process";
import {readFileSync, writeFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:net";
import {pbkdf2Sync,randomBytes} from "node:crypto";
import {gzipSync} from "node:zlib";
import {makePreview} from "./preview.mjs";

const first="whop:user_BLATESTER1",second="whop:user_BLAMEMBER2";
const pw="fixture-only",salt=randomBytes(16),hash="pbkdf2-sha256$100000$"+salt.toString("base64url")+"$"+pbkdf2Sync(pw,salt,100000,32,"sha256").toString("base64url");
const at="2026-12-08T19:30:00Z",day="2026-12-09";
const account={uid:first,balanceC:12345,frozen:false,createdAt:at,months:["2026-12"],promoC:0,adjustC:0};
const kv={
  ["members/"+first]:{id:first,email:"private-fixture-value@example.test",createdAt:at,settings:{startBankroll:100,startDate:"2026-12-01",unitPct:0.02,currency:"USD"},entries:[],prefs:{name:"private-display-value"}},
  ["profile/"+first]:{username:"PrivatePlayer",privateField:"do not expose"},["profile/"+second]:{username:"SeparatePlayer"},
  ["rocket/"+first]:{levels:[{level:1,at,slip:{trackId:"private-slip-record"}}]},
  "blt/config":{enabled:true,startBalanceC:12345},["blt/acct/"+first]:account,
  ["blt/tx/"+first+"/2026-12"]:[{id:"private-tx-record",uid:first,type:"start",amountC:12555,newC:12555,at},{id:"private-memo",type:"stake",amountC:-210,newC:12345,at,audit:{by:"private-actor"}}]
};
const port=()=>new Promise(r=>{const s=createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>r(p))});});
async function fixture(hidden=false) {
  const dir=makePreview(), jsFile=join(dir,"server.mjs");
  const hook='    roles: ["member"],\n    iat: nowSec,';
  const server=readFileSync(jsFile,"utf8");
  assert.equal(server.split(hook).length,2);
  writeFileSync(jsFile,server.replace(hook,'    roles: matched.user.startsWith("boss") ? ["admin","member"] : ["member"],\n    iat: nowSec,'));
  const check=dest=>assert.equal(spawnSync(process.execPath,["--check",dest],{encoding:"utf8"}).status,0);
  check(jsFile);
  const client=readFileSync(join(dir,"site/index.html"),"utf8").match(/src="\/(assets\/index-[\w-]+\.js)"/)[1];
  check(join(dir,"site",client));
  const p=await port(),origin="http://localhost:"+p,seed={career:{startDate:"2026-12-01",startBankroll:100,bets:[]},kv:{...kv,...hidden?{"admin/visibility":{slip:true,ladder:true}}:{}}};
  const child=spawn(process.execPath,["server.mjs"],{cwd:dir,env:{...process.env,PORT:String(p),SITE_ORIGIN:origin,DATA_SEED:gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),SESSION_SECRET:randomBytes(36).toString("base64url"),TEST_MEMBER_USER:"first@example.test",TEST_MEMBER_PASSWORD_HASH:hash,TEST_MEMBER_USER_2:"second@example.test",TEST_MEMBER_PASSWORD_HASH_2:hash,TEST_MEMBER_USER_3:"boss@example.test",TEST_MEMBER_PASSWORD_HASH_3:hash,TEST_COMMUNITY_USER:"free@example.test",TEST_COMMUNITY_PASSWORD_HASH:hash,BLA_BLT_NO_TIMER:"1"},stdio:["ignore","pipe","inherit"]});
  await new Promise((r,j)=>{const timeout=setTimeout(()=>j(Error("server startup timeout")),10000);child.stdout.on("data",d=>{if(String(d).includes("members server up")){clearTimeout(timeout);r()}});child.once("exit",c=>{clearTimeout(timeout);j(Error("server exit "+c))});});
  async function api(cookie,path,method="GET") {
    const res=await fetch(origin+"/api/"+path,{method,headers:{cookie,origin}});
    return {code:res.status,headers:res.headers,json:await res.json()};
  }
  return {
    api,
    async login(name) {
      const r=await fetch(origin+"/api/auth/test-login",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({username:name+"@example.test",password:pw})});
      assert.equal(r.status,200);
      return r.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
    },
    async finish(){await new Promise(r=>{child.once("exit",r);child.kill()});rmSync(dir,{recursive:true,force:true});}
  };
}
test("Player Hub integrates on the real dispatcher: private, projected, no profile or Coins mutations",async()=>{
  const f=await fixture();
  try{
    const [owner,other,free,boss]=await Promise.all(["first","second","free","boss"].map(r=>f.login(r)));
    const get=c=>f.api(c,"player-hub");
    assert.equal((await get("")).code,401);
    assert.equal((await get(free)).code,403);
    assert.equal((await get(boss)).code,200);
    const res=await get(owner);
    assert.equal(res.headers.get("cache-control"),"no-store");
    assert.deepEqual(res.json,{
      profile:{username:"PrivatePlayer",memberSince:day},
      wallet:{status:"open",balance:123.45,earned:125.55,spent:2.1,recent:[{type:"stake",amount:-2.1,balance:123.45,date:day},{type:"start",amount:125.55,balance:125.55,date:day}]},
      rocket:{completed:1,total:10,achievements:[{level:1,name:"Starter",achievedOn:day}]}
    });
    const otherView=await get(other);
    assert.deepEqual(otherView.json,{profile:{username:"SeparatePlayer",memberSince:null},wallet:{status:"unopened"},rocket:{completed:0,total:10,achievements:[]}});
    for(const verb of ["PUT","POST","DELETE"])assert.equal((await f.api(owner,"player-hub",verb)).code,405);
    for(const c of [other,boss])assert.equal((await f.api(c,"player-hub?id="+first)).code,400);
    assert.deepEqual((await get(owner)).json,res.json);
    // A missing profile/member date stays missing on rereads: a GET must not provision a member record.
    assert.deepEqual((await get(other)).json,otherView.json);
  }finally{await f.finish();}
});
test("Player Hub mirrors existing component visibility and never widens access",async()=>{
  const f=await fixture(true);
  try{
    const member=await f.login("first"), admin=await f.login("boss");
    const mine=(await f.api(member,"player-hub")).json;
    assert.deepEqual(mine.wallet,{status:"unavailable"});
    assert.equal(mine.rocket,null);
    assert.notEqual((await f.api(admin,"player-hub")).json.wallet.status,"unavailable");
  }finally{await f.finish();}
});
