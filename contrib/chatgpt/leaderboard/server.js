// COURT KINGZ Boost Points leaderboard and Top-3 prop room.
var LB_FEATURED_KEY = "lb/featured";
var LB_RANK_TYPES = new Set(["rocket","weekly","challenge","achievement","competition","participation"]);
var LB_TOP3 = ["KING OF THE COURT","ELITE CHALLENGER","COURT CONTENDER"];
function lbMelDate(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(d.getTime())) return null;
  const p = new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
  const get = k => p.find(x=>x.type===k)?.value;
  return get("year")+"-"+get("month")+"-"+get("day");
}
function lbAddDays(day,n) {
  const d = new Date(day+"T00:00:00.000Z");
  d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
function lbWeekStart(day) {
  const d = new Date(day+"T00:00:00.000Z");
  const mondayOffset = (d.getUTCDay()+6)%7;
  return lbAddDays(day,-mondayOffset);
}
function lbCurrentKey(period,today) {
  const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));
  if(period==="day")return today;
  if(period==="week")return lbWeekStart(today);
  if(period==="month")return today.slice(0,7);
  return String(m>=10?y:y-1);
}
function lbPeriodInfo(period,nowMs,requestedKey) {
  if(!["day","week","month","season"].includes(period))period="season";
  const today=lbMelDate(nowMs);
  let key=requestedKey||lbCurrentKey(period,today);
  if(key==="previous"){
    const cur=lbCurrentKey(period,today);
    if(period==="day")key=lbAddDays(cur,-1);
    else if(period==="week")key=lbAddDays(cur,-7);
    else if(period==="month"){
      const d=new Date(cur+"-01T00:00:00.000Z");d.setUTCDate(0);key=d.toISOString().slice(0,7);
    }else key=String(Number(cur)-1);
  }
  let startDate,endDate,label;
  if(period==="day"&&/^\d{4}-\d{2}-\d{2}$/.test(key)&&lbAddDays(key,0)===key){startDate=key;endDate=lbAddDays(key,1);label=key;}
  else if(period==="week"&&/^\d{4}-\d{2}-\d{2}$/.test(key)&&lbWeekStart(key)===key){startDate=key;endDate=lbAddDays(key,7);label="Week of "+key;}
  else if(period==="month"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(key)){startDate=key+"-01";const d=new Date(startDate+"T00:00:00.000Z");d.setUTCMonth(d.getUTCMonth()+1);endDate=d.toISOString().slice(0,10);label=key;}
  else if(period==="season"&&/^\d{4}$/.test(key)){startDate=key+"-10-01";endDate=String(Number(key)+1)+"-10-01";label=key+"/"+String(Number(key)+1).slice(-2)+" NBA season";}
  else return null;
  return {period,key,startDate,endDate,label,closed:endDate<=today};
}
function lbInPeriod(at,info) {
  const day=lbMelDate(at);
  return !!day&&day>=info.startDate&&day<info.endDate;
}
function lbSelectionKey(x) {
  return JSON.stringify([x.key,x.market,x.side,x.lineNum,x.game||""]);
}
function lbProposalStoreKey(info,game) {
  return "lb/proposals/"+info.period+"/"+info.key+"/"+encodeURIComponent(game);
}
function lbGameOptions(listed,markets) {
  const set=new Set();
  for(const x of listed||[])if(x.game)set.add(String(x.game));
  for(const x of markets||[])if(x.game)set.add(String(x.game));
  return [...set].sort((a,b)=>a.localeCompare(b));
}
async function lbBuild(kv2,info) {
  const uids=await kv2.get(BPK.members)||[], rows=[];
  for(const uid of uids){
    const acct=await kv2.get(BPK.acct(uid));
    if(!acct)continue;
    let earned=0,lifetime=0;
    for(const mo of acct.months||[]){
      const txs=await kv2.get(BPK.tx(uid,mo))||[];
      for(const tx of txs){
        if(!(tx.amount>0)||!LB_RANK_TYPES.has(tx.type))continue;
        lifetime+=tx.amount;
        if(lbInPeriod(tx.at,info))earned+=tx.amount;
      }
    }
    if(earned<=0)continue;
    const profile=await kv2.get(K.profile(uid))||{};
    const username=profile.username||"Member";
    const initials=String(username).replace(/^@/,"").slice(0,2).toUpperCase()||"CK";
    const slips=await kv2.get(BK.slips(uid))||[];
    const settled=slips.filter(x=>(x.status==="won"||x.status==="lost")&&x.settledAt).sort((a,b)=>Date.parse(b.settledAt)-Date.parse(a.settledAt));
    const wins=settled.filter(x=>x.status==="won").length, losses=settled.filter(x=>x.status==="lost").length;
    let streak="";
    if(settled.length){const state=settled[0].status;let n=0;for(const x of settled){if(x.status!==state)break;n++;}streak=(state==="won"?"W":"L")+n;}
    rows.push({uid,username,initials,points:earned,lifetimePoints:lifetime,winPct:wins+losses?Math.round(wins/(wins+losses)*1000)/10:null,streak,settledBets:wins+losses});
  }
  rows.sort((a,b)=>b.points-a.points||b.lifetimePoints-a.lifetimePoints||a.username.localeCompare(b.username)||a.uid.localeCompare(b.uid));
  return rows.map((r,i)=>({...r,rank:i+1,award:i<3?LB_TOP3[i]:null}));
}
async function lbRoute(req,route,m,user,admin,kv2,deps,now,url) {
  const nowMs=now?now.getTime():Date.now();
  if(route==="lb"){
    if(m!=="GET")return deny(405,"GET only");
    const period=url.searchParams.get("period")||"season", requestedKey=url.searchParams.get("key")||undefined;
    const info=lbPeriodInfo(period,nowMs,requestedKey);
    if(!info)return deny(400,"Invalid leaderboard period or period key.");
    const rows=await lbBuild(kv2,info), top3=rows.slice(0,3);
    const publicRows=rows.map(({uid,...row})=>row);
    const featured=await kv2.get(LB_FEATURED_KEY)||null;
    const listed=bltListed(await kv2.get(K.research)||[]);
    const markets=await kv2.get(BK.markets)||[];
    const availableGames=lbGameOptions(listed,markets);
    const selections=featured?listed.filter(x=>x.game===featured.game).map(x=>({...x,selectionKey:lbSelectionKey(x)})):[];
    const tiffanyMarkets=featured?markets.filter(x=>x.status==="open"&&x.game===featured.game).map(x=>({id:x.id,player:x.player,market:x.market,side:x.side,lineNum:x.lineNum,odds:x.odds,source:x.source,tipUTC:x.tipUTC,game:x.game})).slice(0,100):[];
    const stored=featured?await kv2.get(lbProposalStoreKey(info,featured.game))||[]:[];
    const names=await blaNames(kv2,stored.map(x=>x.uid));
    const proposals=stored.map(x=>({id:x.id,member:names(x.uid),selection:x.selection,createdAt:x.createdAt}));
    const canPropose=info.closed&&!!featured&&top3.some(x=>x.uid===user.id);
    return json2(200,{period:info.period,periodKey:info.key,periodLabel:info.label,periodStart:info.startDate,periodEnd:info.endDate,closed:info.closed,rows:publicRows,top3:publicRows.slice(0,3),featuredGame:featured,availableGames,availableSelections:selections,tiffanyMarkets,proposals,canPropose,admin:!!admin,rankingBasis:"positive Boost Points earned in the selected period; Coins are never used"});
  }
  if(m!=="POST")return deny(405,"POST only");
  if(route==="lb/featured"){
    if(!admin)return deny(403,"Admins only");
    const b=await body(req),listed=bltListed(await kv2.get(K.research)||[]),markets=await kv2.get(BK.markets)||[];
    if(b.clear===true){await kv2.set(LB_FEATURED_KEY,null);await blaAudit(kv2,user,"Leaderboard featured game cleared","");return json2(200,{ok:true,featuredGame:null});}
    const game=typeof b.game==="string"?b.game.trim():"";
    if(!game||!lbGameOptions(listed,markets).includes(game))return deny(400,"Choose a game that has currently listed selections or open Tiffany_AI markets.");
    const featured={game,updatedAt:now.toISOString(),by:user.email||user.id};
    await kv2.set(LB_FEATURED_KEY,featured);
    await blaAudit(kv2,user,"Leaderboard featured game set",game);
    return json2(200,{ok:true,featuredGame:featured});
  }
  if(route==="lb/propose"){
    const b=await body(req),period=String(b.period||"season"),info=lbPeriodInfo(period,nowMs,b.key||undefined);
    if(!info)return deny(400,"Invalid leaderboard period or period key.");
    if(!info.closed)return deny(409,"Top-three prop privileges unlock after the selected ranking period closes in Melbourne time.");
    const rows=await lbBuild(kv2,info),top3=rows.slice(0,3);
    if(!top3.some(x=>x.uid===user.id))return deny(403,"Only the selected period's top three can submit a featured-game prop.");
    const featured=await kv2.get(LB_FEATURED_KEY);
    if(!featured||!featured.game)return deny(409,"No featured game has been selected by an admin yet.");
    const listed=bltListed(await kv2.get(K.research)||[]);
    const selectionKey=typeof b.selectionKey==="string"?b.selectionKey:"";
    const selection=listed.find(x=>x.game===featured.game&&lbSelectionKey(x)===selectionKey);
    if(!selection)return deny(400,"Choose a prop that is currently listed in Today's Props or AI Watching for the featured game.");
    const key=lbProposalStoreKey(info,featured.game);
    return blaLocked(key,async()=>{
      const proposals=await kv2.get(key)||[];
      if(proposals.some(x=>x.uid===user.id))return deny(409,"You have already submitted a prop for this period and featured game.");
      const proposal={id:bltId("LP",nowMs),uid:user.id,period:info.period,periodKey:info.key,game:featured.game,selection:{player:selection.key,market:selection.market,side:selection.side,lineNum:selection.lineNum,odds:selection.odds,game:selection.game},createdAt:now.toISOString()};
      proposals.push(proposal);
      await kv2.set(key,proposals);
      await blaAudit(kv2,user,"Top-three featured prop submitted",info.period+" "+info.key+": "+selection.key+" "+selection.side+" "+selection.lineNum+" "+selection.market+" ("+featured.game+")");
      return json2(200,{ok:true,proposal:{id:proposal.id,selection:proposal.selection,createdAt:proposal.createdAt}});
    });
  }
  return deny(404,"Unknown leaderboard route.");
}
