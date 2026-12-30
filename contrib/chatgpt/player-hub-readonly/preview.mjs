// Applies the contribution only to an isolated preview directory, never to the source tree.
import {createHash} from "node:crypto";
import {cpSync, mkdtempSync, readFileSync, renameSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {pathToFileURL, fileURLToPath} from "node:url";

const pack = name => readFileSync(new URL(name,import.meta.url),"utf8");
function once(text,before,after) {
  if(text.split(before).length!==2) throw new Error("Player Hub integration anchor changed: "+before.slice(0,130));
  return text.replace(before,() => after);
}
export function makePreview(root=fileURLToPath(new URL("../../..",import.meta.url))) {
  const work=mkdtempSync(join(tmpdir(),"ckph-preview-"));
  cpSync(join(root,"site"),join(work,"site"),{recursive:true});
  const entry=join(work,"site/index.html");
  let html=readFileSync(entry,"utf8");
  const current=html.match(/\/assets\/(index-[\w-]+\.js)"/)?.[1];
  if(!current) throw new Error("Missing member client asset");
  const assets=join(work,"site/assets"), js=join(assets,current);
  let client=readFileSync(js,"utf8"), server=readFileSync(join(root,"server.mjs"),"utf8");
  const dispatch='  if (route === "mh" || route.startsWith("mh/")) return mhRoute(req, route, m, user, admin, kv2, deps, now, url);';
  server=once(server,"async function handle(req, deps) {",pack("server.js")+"\nasync function handle(req, deps) {");
  server=once(server,dispatch,'  if (route === "player-hub") return blaHubReadonly(m, user, admin, kv2, vis, url);\n'+dispatch);
  const component="function blaSettingsHub({ids:e})";
  client=once(client,component,pack("client.js")+"\n"+component);
  const marker='const list=e.filter(c=>blaInSet(c)&&c!=="tools");';
  client=once(client,marker,'if(sub==="player-hub"&&!blaComm.v)return a.jsx(blaHubReadonlyPanel,{onBack:()=>{setSub("");requestAnimationFrame(()=>document.querySelector(\'[data-set="player-hub"]\')?.focus({preventScroll:true}))}});'+marker);
  const navKey='},"notify"),...BLA_CALCS.map';
  client=once(client,navKey,'},"notify"),...!blaComm.v?[a.jsx("li",{children:a.jsxs("button",{type:"button",className:"bla-set-i","data-set":"player-hub",onClick:()=>{setSub("player-hub");window.scrollTo({top:0,behavior:"auto"})},children:[a.jsx(Lw.progress??Ur,{size:22,"aria-hidden":!0}),a.jsx("span",{children:"Player Hub"})]})},"player-hub")]:[],...BLA_CALCS.map');
  const hash=v=>createHash("sha256").update(v).digest("hex").slice(0,10);
  const newJS="index-"+hash(client)+".js";
  const css=pack("styles.css"), newCSS="ck-player-hub-"+hash(css)+".css";
  const reference='/assets/'+current+'"';
  html=once(html,reference,'/assets/'+newJS+'"');
  html=once(html,"  </head>",'    <link rel="stylesheet" href="/assets/'+newCSS+'" />\n  </head>');
  renameSync(js,join(assets,newJS));
  writeFileSync(join(assets,newJS),client);
  writeFileSync(join(assets,newCSS),css);
  writeFileSync(entry,html);
  writeFileSync(join(work,"server.mjs"),server);
  return work;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(makePreview(process.argv[2]));
