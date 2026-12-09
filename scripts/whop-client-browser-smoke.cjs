
const fs=require("node:fs");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {createServer}=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
// Optional backup-client smoke. Uses dummy callbacks and a loopback server only.
// Install Playwright locally; set CHROMIUM_PATH only for a nonstandard executable.
const site=path.resolve(__dirname,"../site");
const input="index-fc2e6e90b7.js";
const original=fs.readFileSync(path.join(site,"assets",input),"utf8");
const outputIndex=fs.readFileSync(path.join(site,"index.html"),"utf8");
const candidate=outputIndex.match(/src="\/assets\/(index-[a-f0-9]{10}\.js)"/)?.[1];
assert.ok(candidate&&candidate!==input,"Expected a regenerated client asset in site/index.html");
const patched=fs.readFileSync(path.join(site,"assets",candidate),"utf8");
const digest=createHash("sha256").update(patched).digest("hex");
assert.equal(candidate,"index-"+digest.slice(0,10)+".js");
const index=outputIndex.replace(candidate,input);
let situation, authPosts;
const json=(res,status,out)=>res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"}).end(JSON.stringify(out));
(async()=>{
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(u.pathname==="/api/auth/whop"){
    authPosts++;
    if(req.method!=="POST"){json(res,405,{});return;}
    if(situation==="bridge")return json(res,502,{error:"membership_check_failed",detail:"DO_NOT_RENDER"});
    if(situation==="unknown")return json(res,502,{error:"FOREIGN_PROVIDER_DETAIL"});
    if(situation==="membership")return json(res,403,{error:"no_membership"});
    return json(res,200,{ok:true,roles:["member"]});
  }
  if(u.pathname==="/api/session"){
    if(situation==="signedin"&&authPosts===1)return json(res,200,{id:"qa-synthetic",name:"QA synthetic",roles:["member"]});
    return json(res,401,{error:"signed out"});
  }
  if(u.pathname.startsWith("/api/"))return json(res,404,{});
  if(u.pathname==="/"||u.pathname==="/auth/callback"){
    return res.writeHead(200,{"Content-Type":"text/html"}).end(u.searchParams.has("baseline")?index:outputIndex);
  }
  if(u.pathname==="/assets/"+candidate)return res.writeHead(200,{"Content-Type":"text/javascript"}).end(patched);
  if(u.pathname==="/assets/"+input)return res.writeHead(200,{"Content-Type":"text/javascript"}).end(original);
  const f=path.resolve(site,"."+u.pathname);
  if(!f.startsWith(site+path.sep)||!/\.(?:js|css|png|webp|jpg|avif|svg|ico|woff2|json|webmanifest)$/.test(f))return res.writeHead(404).end();
  if(!fs.existsSync(f)||!fs.statSync(f).isFile())return res.writeHead(404).end();
  const mime=f.endsWith(".js")?"text/javascript":f.endsWith(".css")?"text/css":f.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
  return res.writeHead(200,{"Content-Type":mime}).end(fs.readFileSync(f));
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:["--disable-dev-shm-usage"]});
  const scenarios=[
    {id:"baseline",mode:"baseline",url:"/auth/callback?baseline=1&code=synthetic&state=ok",pkce:true,noAlert:true,post:1},
    {id:"missing-session",mode:"missing",url:"/auth/callback?code=synthetic&state=ok",pkce:true,alert:/couldn’t confirm your session/,post:1},
    {id:"bridge-unavailable",mode:"bridge",url:"/auth/callback?code=synthetic&state=ok",pkce:true,alert:/couldn’t check your COURT KINGZ membership/,post:1},
    {id:"unexpected-exchange-error",mode:"unknown",url:"/auth/callback?code=synthetic&state=ok",pkce:true,alert:/Whop sign-in failed/,post:1},
    {id:"no-eligible-membership",mode:"membership",url:"/auth/callback?code=synthetic&state=ok",pkce:true,join:true,post:1},
    {id:"wrong-state",mode:"mismatch",url:"/auth/callback?code=synthetic&state=wrong",pkce:true,alert:/Sign-in expired/,post:0},
    {id:"cancelled",mode:"cancel",url:"/auth/callback?error=access_denied",pkce:true,alert:/cancelled/,post:0},
    {id:"launch-storage-failure",mode:"button",url:"/",block:true,click:true,alert:/Couldn’t open Whop sign-in/,post:0},
    {id:"deep-link-storage-failure",mode:"deep",url:"/?login=whop",block:true,alert:/Couldn’t open Whop sign-in/,post:0},
    {id:"confirmed-session",mode:"signedin",url:"/auth/callback?code=synthetic&state=ok",pkce:true,signedIn:true,post:1},
  ];
  for(const s of scenarios){
    situation=s.mode;authPosts=0;
    const cx=await browser.newContext({viewport:{width:1024,height:768},serviceWorkers:"block"});
    await cx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const pg=await cx.newPage(), errors=[];
    pg.on("pageerror",e=>errors.push(e.message));
    if(s.pkce)await pg.addInitScript(()=>sessionStorage.setItem("bl.whop.pkce",JSON.stringify({state:"ok",verifier:"synthetic-verifier"})));
    if(s.block)await pg.addInitScript(()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==="bl.whop.pkce")throw new DOMException("Unavailable storage","SecurityError");return old.call(this,k,v);};});
    await pg.goto(origin+s.url);
    if(s.click)await pg.getByTestId("whop-login").click({timeout:5000});
    if(s.join)await pg.getByTestId("join-page").waitFor({timeout:6000});
    else if(s.signedIn){
      await pg.waitForFunction(()=>!document.querySelector('[data-testid="login-page"]')&&!document.body.textContent.trim().startsWith("Loading…")&&document.body.textContent.trim().length>60,{},{timeout:6000});
      assert.equal(await pg.getByTestId("login-page").count(),0);
    }else await pg.getByTestId("login-page").waitFor({timeout:6000});
    if(s.alert){
      const a=pg.getByRole("alert");
      await a.waitFor({timeout:5000});
      const message=await a.textContent();
      assert.match(message,s.alert);
      assert.doesNotMatch(message,/FOREIGN_PROVIDER_DETAIL|DO_NOT_RENDER/);
    }
    if(s.noAlert||s.join)assert.equal(await pg.getByRole("alert").count(),0);
    if(s.click||s.mode==="deep")assert.equal(await pg.getByTestId("whop-login").isEnabled(),true);
    assert.equal(authPosts,s.post);
    if(s.url.startsWith("/auth/callback")){
      assert.equal(new URL(pg.url()).search,"");
      assert.equal(new URL(pg.url()).pathname,"/");
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({id:s.id,result:"passed",scriptErrors:errors.length}));
    await cx.close();
  }
  console.log(JSON.stringify({candidate,digest,passed:scenarios.length,browser:browser.version()}));
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
