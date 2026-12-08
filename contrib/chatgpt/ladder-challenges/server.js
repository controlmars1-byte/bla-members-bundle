// COURT KINGZ Member Ladder Challenges. All entries are independent and use the existing virtual Coins ledger.
var LC_CONFIG_KEY="lc/config", LC_TEMPLATES_KEY="lc/templates", LC_ENTRIES_KEY="lc/entries", LC_LOCK="lc";
var LC_MIN_ENTRY_C=5000, LC_MAX_ENTRY_C=BLT_MAX_START_C, LC_LEVEL_COUNT=10, LC_ORBIT_LEVEL=6, LC_MAX_LEGS=2, LC_MAX_DAYS=12, LC_MAX_SKIPS=2;
var LC_LEVEL_NAMES=["Starter","Ignition","Blue Flame","Reinforced Hull","Twin Engines","Orbit","Advanced Flight","Hyperdrive","Elite","Victory"];
var lcSettleRunning=null, lcSettleAt=0;
var lcEntryKey=(uid,id)=>"lc/entry/"+uid+"/"+id;
var lcRequestsKey=(uid)=>"lc/requests/"+uid;
function lcStableId(prefix,uid,requestId){
  const input=String(uid)+"|"+String(requestId);let a=2166136261,b=2246822519;
  for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,3266489917);}
  return prefix+(a>>>0).toString(36).toUpperCase()+(b>>>0).toString(36).toUpperCase();
}
async function lcFindTxRef(uow,uid,ref,fromMonth,nowIso){
  const acct=await uow.get(BK.acct(uid)),months=new Set(acct&&Array.isArray(acct.months)?acct.months:[]);
  const start=fromMonth||nowIso.slice(0,7),end=nowIso.slice(0,7);
  if(/^\d{4}-\d{2}$/.test(start)){
    const d=new Date(start+"-01T00:00:00.000Z"),last=new Date(end+"-01T00:00:00.000Z");
    while(d<=last){months.add(d.toISOString().slice(0,7));d.setUTCMonth(d.getUTCMonth()+1);}
  }
  months.add(end);
  for(const mo of [...months].sort()){
    const txs=await uow.get(BK.tx(uid,mo),()=>[]);
    const found=txs.find(t=>t.ref===ref);
    if(found)return found;
  }
  return null;
}
function lcMelDate(value){
  const d=value instanceof Date?value:new Date(value);
  if(!Number.isFinite(d.getTime()))return null;
  const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
  const get=k=>p.find(x=>x.type===k)?.value;
  return get("year")+"-"+get("month")+"-"+get("day");
}
function lcAddDays(day,n){const d=new Date(day+"T00:00:00.000Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function lcDayDiff(from,to){return Math.round((Date.parse(to+"T00:00:00.000Z")-Date.parse(from+"T00:00:00.000Z"))/86400000);}
function lcCurrentAttempt(entry){return [...(entry.attempts||[])].reverse().find(x=>x.level===entry.currentLevel&&x.status==="open")||null;}
function lcLegIdentity(x){return [bltName(x.player),x.market,x.side,Number(x.lineNum),x.gameId].join("|");}
function lcSafeLeg(x){return {player:x.player,market:x.market,side:x.side,lineNum:x.lineNum,odds:x.odds,game:x.game,gameId:x.gameId,tipUTC:x.tipUTC,...x.marketId?{marketId:x.marketId}:{},result:x.result||null,stat:x.stat===undefined?null:x.stat,why:x.why||null};}
function lcMakeAttempt(level,legs,nowIso,today){
  const attemptNo=1;
  return {id:bltId("LCA",Date.parse(nowIso)),level,attemptNo,day:today,createdAt:nowIso,status:"open",originalLegs:legs.map(l=>({...l})),legs:legs.map(l=>({...l})),editHistory:[],settledAt:null};
}
async function lcConfig(kv2){
  const c=await kv2.get(LC_CONFIG_KEY)||{};
  const v=Number(c.entryC);
  return {entryC:Number.isSafeInteger(v)&&v>=LC_MIN_ENTRY_C&&v<=LC_MAX_ENTRY_C?v:LC_MIN_ENTRY_C,updatedAt:c.updatedAt||null,updatedBy:c.updatedBy||null};
}
async function lcIsTop3(kv2,uid,nowMs){
  if(typeof lbBuild!=="function"||typeof lbPeriodInfo!=="function")return false;
  const info=lbPeriodInfo("week",nowMs,"previous");
  if(!info)return false;
  const rows=await lbBuild(kv2,info);
  return rows.slice(0,3).some(x=>x.uid===uid);
}
async function lcResolveLegs(raw,kv2,deps,nowMs){
  if(!Array.isArray(raw)||raw.length<1||raw.length>LC_MAX_LEGS)return {error:"Choose one or two listed player props."};
  const fetchJson=deps.fetchJson||bltFetch;
  let games;
  try{games=await bltGames(fetchJson,nowMs);}catch(e){return {error:"The NBA schedule is unavailable. Tip-off cannot be checked, so no selections were saved."};}
  const listed=bltListed(await kv2.get(K.research)||{});
  const markets=await kv2.get(BK.markets)||[];
  const normalized=[];
  for(const item of raw){
    if(!item||typeof item!=="object")return {error:"Each selection must come from the available props list."};
    if(item.marketId){
      const market=markets.find(x=>x.id===String(item.marketId)&&x.status==="open");
      if(!market)return {error:"That Tiffany_AI market is no longer open."};
      normalized.push({marketId:market.id,player:market.player,market:market.market,side:market.side,lineNum:market.lineNum,odds:market.odds,game:market.game});
    }else{
      const player=String(item.player||item.key||"");
      const market=bltMarket(item.market);
      const match=listed.find(x=>x.key===bltName(player)&&x.market===market&&x.side===item.side&&Math.abs(x.lineNum-Number(item.lineNum))<1e-6&&x.game===item.game);
      if(!match)return {error:"Only selections currently shown in Today's Props or AI Watching can be used."};
      normalized.push({player:match.key,market:match.market,side:match.side,lineNum:match.lineNum,odds:match.odds,game:match.game});
    }
  }
  const v=bltLegs(normalized,games,nowMs);
  if(v.error)return {error:v.error};
  if(v.legs.length>LC_MAX_LEGS)return {error:"A ladder can have no more than two legs."};
  return {legs:v.legs};
}
function lcLegsOdds(legs){return legs.reduce((p,l)=>p*Number(l.odds),1);}
function lcCanRoll(entry,legs){
  const next=Math.round(entry.rolloverC*lcLegsOdds(legs));
  return Number.isSafeInteger(next)&&next>0?{ok:true,next}:{ok:false,error:"Those odds would exceed the safe virtual Coins ledger limit. Choose lower available odds."};
}
function lcTemplateSync(uow,entry,nowIso,latestLegs){
  if(!entry.isCreator||!entry.templateId||String(entry.templateId).startsWith("ai:"))return Promise.resolve();
  return (async()=>{
    const templates=await uow.get(LC_TEMPLATES_KEY,()=>[]);
    const t=templates.find(x=>x.id===entry.templateId);
    if(!t)return;
    t.currentLevel=entry.currentLevel;
    t.latestLegs=(latestLegs||[]).map(l=>({...l}));
    t.status=entry.status;
    if(t.sourceType==="member"&&entry.currentLevel>LC_ORBIT_LEVEL&&!t.public){t.public=true;t.publicSince=nowIso;}
    if(entry.status!=="active")t.public=false;
    t.updatedAt=nowIso;
    uow.put(LC_TEMPLATES_KEY,templates);
  })();
}
function lcSyncMissed(entry,today,nowIso){
  if(entry.status!=="active")return false;
  if(lcCurrentAttempt(entry))return false;
  if(today>=entry.deadlineDate){entry.status="expired";entry.expiredAt=nowIso;entry.endReason="12-day window expired";return true;}
  const through=entry.skipThroughDate||entry.lastActivityDate||entry.startDate;
  const first=lcAddDays(through,1),missed=lcDayDiff(first,today);
  if(missed<=0)return false;
  entry.skipDays=(entry.skipDays||0)+missed;
  entry.skipThroughDate=lcAddDays(today,-1);
  if(entry.skipDays>LC_MAX_SKIPS){entry.status="expired";entry.expiredAt=nowIso;entry.endReason="Third missed day"; }
  return true;
}
function lcLatestTipDay(legs,fallback){
  const days=(legs||[]).map(x=>lcMelDate(x.tipUTC)).filter(Boolean).sort();
  return days.length?days[days.length-1]:fallback;
}
async function lcSettleAll(kv2,deps,nowMs){
  const fetchJson=deps.fetchJson||bltFetch,nowIso=new Date(nowMs).toISOString(),today=lcMelDate(nowMs);
  const refs=await kv2.get(LC_ENTRIES_KEY)||[],gameIds=new Set();
  for(const ref of refs){
    const entry=await kv2.get(lcEntryKey(ref.uid,ref.id));
    if(!entry||entry.status!=="active")continue;
    const attempt=lcCurrentAttempt(entry);
    if(attempt)for(const l of attempt.legs||[])if(l.gameId)gameIds.add(l.gameId);
  }
  const boxes={};
  for(const id of gameIds){try{boxes[id]=await bltBox(fetchJson,id,nowMs);}catch(e){boxes[id]=null;}}
  return blaLocked(LC_LOCK,async()=>blaLocked(BLT_LOCK,async()=>{
    const uow=bltUow(kv2),allRefs=await uow.get(LC_ENTRIES_KEY,()=>[]);
    let settled=0,changed=0;
    for(const ref of allRefs){
      const key=lcEntryKey(ref.uid,ref.id),entry=await uow.get(key);
      if(!entry)continue;
      let dirty=false;
      if(entry.status==="active"){
        const attempt=lcCurrentAttempt(entry);
        if(attempt){
          const results=attempt.legs.map(l=>bltLegResult(l,boxes[l.gameId]));
          const outcome=bltDecide(results);
          if(outcome){
            attempt.legs=attempt.legs.map((l,i)=>({...l,result:results[i]?results[i].result:null,stat:results[i]&&results[i].stat!==undefined?results[i].stat:null,why:results[i]&&results[i].why||null}));
            attempt.status=outcome.toLowerCase();attempt.settledAt=nowIso;attempt.outcome=outcome;
            const settleDay=lcLatestTipDay(attempt.legs,today);
            if(outcome==="WON"){
              const odds=results.reduce((p,r,i)=>r&&r.result==="WON"?p*attempt.legs[i].odds:p,1);
              const next=Math.round(entry.rolloverC*odds);
              if(!Number.isSafeInteger(next)||next<=0){entry.status="payout_review";entry.reviewReason="Rollover exceeded the safe integer range.";entry.payoutC=next;}
              else{
                entry.rolloverC=next;entry.currentLevel+=1;entry.lastActivityDate=settleDay;entry.skipThroughDate=settleDay;
                if(entry.currentLevel>LC_LEVEL_COUNT){
                  const payoutRef="member-ladder:payout:"+entry.id;
                  const priorPayout=await lcFindTxRef(uow,entry.uid,payoutRef,String(entry.createdAt||nowIso).slice(0,7),nowIso);
                  if(priorPayout&&priorPayout.amountC===next){entry.status="completed";entry.payoutC=next;entry.paidAt=priorPayout.at;entry.completedAt=priorPayout.at;}
                  else if(priorPayout){entry.status="payout_review";entry.reviewReason="Existing payout reference has a different ledger amount.";entry.payoutC=next;}
                  else{
                    const acct=await uow.get(BK.acct(entry.uid));
                    if(!acct||!Number.isSafeInteger(acct.balanceC+next)){entry.status="payout_review";entry.reviewReason="Final payout exceeds the safe account-balance range.";entry.payoutC=next;}
                    else{
                      try{await bltPost(uow,entry.uid,"win",next,nowIso,{ref:payoutRef,slipId:entry.id,audit:{by:"system",source:"Member Ladder Challenge",reason:"Completed all ten levels; virtual Coins payout"}});entry.status="completed";entry.payoutC=next;entry.paidAt=nowIso;entry.completedAt=nowIso;}
                      catch(e){entry.status="payout_review";entry.reviewReason="Coins ledger payout could not be posted: "+(e&&e.message||"unknown error");entry.payoutC=next;}
                    }
                  }
                }
              }
            }else if(outcome==="LOST"){
              entry.status="lost";entry.rolloverC=0;entry.lastActivityDate=settleDay;entry.skipThroughDate=settleDay;entry.endReason="A ladder level lost.";
            }else{
              entry.skipDays=(entry.skipDays||0)+1;entry.lastActivityDate=settleDay;entry.skipThroughDate=settleDay;
              if(entry.skipDays>LC_MAX_SKIPS){entry.status="expired";entry.endReason="Third void/missed day";}
            }
            await lcTemplateSync(uow,entry,nowIso,[]);
            dirty=true;settled++;
          }
        }
        if(entry.status==="active"&&lcSyncMissed(entry,today,nowIso)){
          await lcTemplateSync(uow,entry,nowIso,[]);
          dirty=true;
        }
      }
      if(dirty){uow.put(key,entry);changed++;}
    }
    if(changed)await uow.commit();
    return {settled,changed};
  }));
}
async function lcSettleSoon(kv2,deps,nowMs){
  if(lcSettleRunning)return lcSettleRunning;
  if(nowMs-lcSettleAt<30000)return Promise.resolve(null);
  lcSettleAt=nowMs;
  lcSettleRunning=lcSettleAll(kv2,deps,nowMs).catch(e=>{console.error("member ladder settlement:",e&&e.message);return null;}).finally(()=>{lcSettleRunning=null;});
  return lcSettleRunning;
}
function lcEntryOut(entry,nowMs){
  const today=lcMelDate(nowMs),attempt=lcCurrentAttempt(entry),editUsed=(entry.editDates||[]).includes(today);
  const legsFuture=attempt&&(attempt.legs||[]).some(l=>Date.parse(l.tipUTC)>nowMs);
  const daysLeft=Math.max(0,lcDayDiff(today,entry.deadlineDate));
  return {
    id:entry.id,templateId:entry.templateId,sourceType:entry.sourceType,sourceName:entry.sourceName||null,name:entry.name||"Member Ladder",createdAt:entry.createdAt,isCreator:!!entry.isCreator,
    entryCoins:bltTok(entry.entryC),rolloverCoins:bltTok(entry.rolloverC),payoutCoins:entry.payoutC===undefined?null:bltTok(entry.payoutC),
    currentLevel:entry.currentLevel,levelName:LC_LEVEL_NAMES[Math.min(LC_LEVEL_COUNT-1,Math.max(0,entry.currentLevel-1))],
    skipDays:entry.skipDays,daysLeft,startDate:entry.startDate,deadlineDate:entry.deadlineDate,lastActivityDate:entry.lastActivityDate,
    status:entry.status,endReason:entry.endReason||null,reviewReason:entry.reviewReason||null,paidAt:entry.paidAt||null,
    canSelect:entry.status==="active"&&!attempt&&entry.currentLevel<=LC_LEVEL_COUNT&&today>entry.lastActivityDate&&today<entry.deadlineDate,
    canEdit:entry.status==="active"&&!!attempt&&!editUsed&&!!legsFuture,editUsedToday:editUsed,
    attempts:(entry.attempts||[]).map(a=>({id:a.id,level:a.level,levelName:LC_LEVEL_NAMES[a.level-1],attemptNo:a.attemptNo,day:a.day,status:a.status,createdAt:a.createdAt,settledAt:a.settledAt||null,originalLegs:(a.originalLegs||[]).map(lcSafeLeg),legs:(a.legs||[]).map(lcSafeLeg),editHistory:(a.editHistory||[]).map(h=>({at:h.at,previousLegs:(h.previousLegs||[]).map(lcSafeLeg),newLegs:(h.newLegs||[]).map(lcSafeLeg)}))}))
  };
}
async function lcDirectory(kv2,deps,nowMs){
  const templates=await kv2.get(LC_TEMPLATES_KEY)||[],memberLadders=[],top3Ladders=[];
  for(const t of templates){
    if(!t.public||t.status!=="active"||!Array.isArray(t.latestLegs)||!t.latestLegs.length||t.latestLegs.some(l=>Date.parse(l.tipUTC)<=nowMs))continue;
    const item={id:t.id,name:t.name||"Member Ladder",sourceType:t.sourceType,creator:await bltNameOf(kv2,t.creatorUid),currentLevel:t.currentLevel,progress:Math.max(0,t.currentLevel-1),followers:t.followers||0,legs:t.latestLegs.map(lcSafeLeg),createdAt:t.createdAt};
    if(t.sourceType==="top3")top3Ladders.push(item);else memberLadders.push(item);
  }
  const aiSlips=await kv2.get(BK.slips(BLT_AI_UID))||[],aiLadders=[];
  for(const slip of aiSlips){
    if(slip.status!=="open"||!Array.isArray(slip.legs)||slip.legs.length<1||slip.legs.length>LC_MAX_LEGS||slip.legs.some(l=>Date.parse(l.tipUTC)<=nowMs))continue;
    aiLadders.push({id:"ai:"+slip.id,sourceType:"tiffany_ai",creator:BLT_AI_NAME,currentLevel:1,progress:0,followers:0,legs:slip.legs.map(lcSafeLeg),createdAt:slip.createdAt});
  }
  let games=[],listedSelections=[],marketSelections=[];
  try{
    games=await bltGames(deps.fetchJson||bltFetch,nowMs);
    const listed=bltListed(await kv2.get(K.research)||{});
    listedSelections=listed.map(x=>{
      const g=bltGameFor(x.game,games);
      if(!g||g.status!==1||Date.parse(g.tipUTC)<=nowMs)return null;
      return {...x,player:x.key,selectionKey:"listed:"+JSON.stringify([x.key,x.market,x.side,x.lineNum,x.game]),gameId:g.gameId,tipUTC:g.tipUTC};
    }).filter(Boolean).slice(0,200);
    marketSelections=(await kv2.get(BK.markets)||[]).filter(x=>x.status==="open"&&Date.parse(x.tipUTC)>nowMs).map(x=>({...bltMarketOut(x),selectionKey:"market:"+x.id,marketId:x.id})).slice(0,200);
  }catch(e){games=null;}
  return {memberLadders,top3Ladders,aiLadders,listedSelections,marketSelections,scheduleAvailable:Array.isArray(games)};
}
async function lcRequestId(b){const v=typeof b.requestId==="string"?b.requestId.trim():"";return /^[A-Za-z0-9_-]{8,80}$/.test(v)?v:null;}
async function lcCreate(req,user,kv2,deps,now){
  const b=await body(req),requestId=await lcRequestId(b),sourceType=b.sourceType==="top3"?"top3":"member";
  if(!requestId)return deny(400,"A unique request ID is required to prevent duplicate entry charges.");
  const resolved=await lcResolveLegs(b.legs,kv2,deps,now.getTime());
  if(resolved.error)return deny(400,resolved.error);
  const cfg=await lcConfig(kv2),entryC=cfg.entryC,nowMs=now.getTime(),nowIso=now.toISOString(),today=lcMelDate(now);
  const isTop3=sourceType==="top3";
  if(isTop3&&!await lcIsTop3(kv2,user.id,nowMs))return deny(403,"Only a member in the previous completed week's Top 3 can publish a Top 3 ladder.");
  const name=clean(b.name,40)||((await bltNameOf(kv2,user.id))+"'s Ladder");
  const templateId=lcStableId("LCT",user.id,requestId),entryId=lcStableId("LCE",user.id,requestId);
  const attempt=lcMakeAttempt(1,resolved.legs,nowIso,today);
  const entry={id:entryId,uid:user.id,templateId,sourceType:isTop3?"top3":"member",sourceUid:user.id,sourceName:await bltNameOf(kv2,user.id),isCreator:true,name,createdAt:nowIso,startDate:today,deadlineDate:lcAddDays(today,LC_MAX_DAYS),lastActivityDate:today,skipThroughDate:today,skipDays:0,currentLevel:1,entryC,rolloverC:entryC,status:"active",attempts:[attempt],editDates:[],requestId};
  const template={id:templateId,sourceType:entry.sourceType,creatorUid:user.id,name,createdAt:nowIso,updatedAt:nowIso,public:isTop3,publicSince:isTop3?nowIso:null,status:"active",currentLevel:1,latestLegs:resolved.legs.map(l=>({...l})),followers:0,creatorEntryId:entryId};
  return blaLocked(LC_LOCK,async()=>blaLocked(BLT_LOCK,async()=>{
    const uow=bltUow(kv2),requests=await uow.get(lcRequestsKey(user.id),()=>({}));
    if(requests[requestId]){
      const old=await uow.get(lcEntryKey(user.id,requests[requestId]));
      return old?json2(200,{ok:true,duplicate:true,entry:lcEntryOut(old,nowMs)}):deny(409,"That request was already processed.");
    }
    const existingEntry=await uow.get(lcEntryKey(user.id,entryId));
    if(existingEntry){requests[requestId]=entryId;uow.put(lcRequestsKey(user.id),requests);await uow.commit();return json2(200,{ok:true,duplicate:true,entry:lcEntryOut(existingEntry,nowMs)});}
    const coinsCfg=await bltCfg(kv2);if(!coinsCfg.enabled)return deny(409,"Coins are not open yet.");
    const liveCfg=await lcConfig(kv2);entry.entryC=liveCfg.entryC;entry.rolloverC=liveCfg.entryC;template.latestLegs=resolved.legs.map(l=>({...l}));
    const acct=await uow.get(BK.acct(user.id));
    if(!acct)return deny(409,"Open your Coins account before creating a ladder.");
    if(acct.frozen)return deny(403,"Your Coins account is frozen.");
    const entryRef="member-ladder:entry:"+user.id+":"+requestId;
    const priorTx=await lcFindTxRef(uow,user.id,entryRef,nowIso.slice(0,7),nowIso);
    if(priorTx){if(priorTx.amountC>=0)return deny(409,"That request has an incompatible ledger reference.");entry.entryC=Math.abs(priorTx.amountC);entry.rolloverC=entry.entryC;}
    else{
      if(acct.balanceC<entry.entryC)return deny(409,"Not enough Coins. This entry costs "+bltTok(entry.entryC).toFixed(2)+" Coins.");
      await bltPost(uow,user.id,"stake",-entry.entryC,nowIso,{ref:entryRef,slipId:entryId,audit:{by:bltWho(user),source:"Member Ladder Challenge",reason:"50+ virtual Coin entry"}});
    }
    const refs=await uow.get(LC_ENTRIES_KEY,()=>[]);if(!refs.some(r=>r.uid===user.id&&r.id===entryId))refs.push({uid:user.id,id:entryId});
    const templates=await uow.get(LC_TEMPLATES_KEY,()=>[]);if(!templates.some(x=>x.id===templateId))templates.push(template);
    requests[requestId]=entryId;
    uow.put(lcRequestsKey(user.id),requests);uow.put(LC_ENTRIES_KEY,refs);uow.put(LC_TEMPLATES_KEY,templates);uow.put(lcEntryKey(user.id,entryId),entry);
    await uow.commit();
    await blaAudit(kv2,user,"Member Ladder created",name+" · "+bltTok(entry.entryC)+" virtual Coins");
    return json2(201,{ok:true,entry:lcEntryOut(entry,nowMs),entryCost:bltTok(entry.entryC)});
  }));
}
async function lcFollow(req,user,kv2,deps,now){
  const b=await body(req),requestId=await lcRequestId(b);
  if(!requestId)return deny(400,"A unique request ID is required to prevent duplicate entry charges.");
  const templateId=String(b.templateId||"");
  let sourceType,sourceUid,sourceName,template,rawLegs;
  if(templateId.startsWith("ai:")){
    const slipId=templateId.slice(3),aiSlips=await kv2.get(BK.slips(BLT_AI_UID))||[];
    const slip=aiSlips.find(x=>x.id===slipId&&x.status==="open");
    if(!slip)return deny(404,"That Tiffany_AI ladder is no longer open.");
    sourceType="tiffany_ai";sourceUid=BLT_AI_UID;sourceName=BLT_AI_NAME;rawLegs=slip.legs;
  }else{
    const templates=await kv2.get(LC_TEMPLATES_KEY)||[];
    template=templates.find(x=>x.id===templateId&&x.public&&x.status==="active");
    if(!template)return deny(404,"That member ladder is not public or is no longer active.");
    sourceType=template.sourceType;sourceUid=template.creatorUid;sourceName=await bltNameOf(kv2,sourceUid);rawLegs=template.latestLegs;
  }
  const resolved=await lcResolveLegs(rawLegs,kv2,deps,now.getTime());
  if(resolved.error)return deny(409,"The source ladder's current selections are no longer available. "+resolved.error);
  const cfg=await lcConfig(kv2),entryC=cfg.entryC,nowMs=now.getTime(),nowIso=now.toISOString(),today=lcMelDate(now);
  const entryId=lcStableId("LCE",user.id,requestId),attempt=lcMakeAttempt(1,resolved.legs,nowIso,today);
  const entry={id:entryId,uid:user.id,templateId,sourceType,sourceUid,sourceName,isCreator:false,name:sourceType==="tiffany_ai"?"Tiffany_AI Ladder":(template&&template.name)||"Member Ladder",createdAt:nowIso,startDate:today,deadlineDate:lcAddDays(today,LC_MAX_DAYS),lastActivityDate:today,skipThroughDate:today,skipDays:0,currentLevel:1,entryC,rolloverC:entryC,status:"active",attempts:[attempt],editDates:[],requestId};
  return blaLocked(LC_LOCK,async()=>blaLocked(BLT_LOCK,async()=>{
    const uow=bltUow(kv2),requests=await uow.get(lcRequestsKey(user.id),()=>({}));
    if(requests[requestId]){
      const old=await uow.get(lcEntryKey(user.id,requests[requestId]));
      return old?json2(200,{ok:true,duplicate:true,entry:lcEntryOut(old,nowMs)}):deny(409,"That request was already processed.");
    }
    const existingEntry=await uow.get(lcEntryKey(user.id,entryId));
    if(existingEntry){requests[requestId]=entryId;uow.put(lcRequestsKey(user.id),requests);await uow.commit();return json2(200,{ok:true,duplicate:true,entry:lcEntryOut(existingEntry,nowMs)});}
    const refs=await uow.get(LC_ENTRIES_KEY,()=>[]);
    const coinsCfg=await bltCfg(kv2);if(!coinsCfg.enabled)return deny(409,"Coins are not open yet.");
    const liveCfg=await lcConfig(kv2);entry.entryC=liveCfg.entryC;entry.rolloverC=liveCfg.entryC;
    let currentTemplate=null,templatesCache=null;
    if(template){
      templatesCache=await uow.get(LC_TEMPLATES_KEY,()=>[]);currentTemplate=templatesCache.find(x=>x.id===templateId);
      if(!currentTemplate||!currentTemplate.public||currentTemplate.status!=="active"||JSON.stringify(currentTemplate.latestLegs)!==JSON.stringify(rawLegs))return deny(409,"The source ladder changed. Refresh the directory and try again.");
    }else{
      const aiSlips=await uow.get(BK.slips(BLT_AI_UID),()=>[]),current=aiSlips.find(x=>x.id===templateId.slice(3)&&x.status==="open");
      if(!current||JSON.stringify(current.legs)!==JSON.stringify(rawLegs))return deny(409,"That Tiffany_AI ladder changed or closed. Refresh the directory.");
    }
    const acct=await uow.get(BK.acct(user.id));
    if(!acct)return deny(409,"Open your Coins account before following a ladder.");
    if(acct.frozen)return deny(403,"Your Coins account is frozen.");
    const entryRef="member-ladder:entry:"+user.id+":"+requestId;
    const priorTx=await lcFindTxRef(uow,user.id,entryRef,nowIso.slice(0,7),nowIso);
    if(priorTx){if(priorTx.amountC>=0)return deny(409,"That request has an incompatible ledger reference.");entry.entryC=Math.abs(priorTx.amountC);entry.rolloverC=entry.entryC;}
    else{
      for(const ref of refs){if(ref.uid!==user.id)continue;const old=await uow.get(lcEntryKey(user.id,ref.id));if(old&&old.templateId===templateId&&old.status==="active")return deny(409,"You already have an active entry for this ladder.");}
      if(acct.balanceC<entry.entryC)return deny(409,"Not enough Coins. Following costs "+bltTok(entry.entryC).toFixed(2)+" Coins.");
      await bltPost(uow,user.id,"stake",-entry.entryC,nowIso,{ref:entryRef,slipId:entryId,audit:{by:bltWho(user),source:"Member Ladder Challenge",reason:"Followed "+sourceType+" ladder"}});
    }
    if(!refs.some(r=>r.uid===user.id&&r.id===entryId))refs.push({uid:user.id,id:entryId});requests[requestId]=entryId;
    if(currentTemplate){
      let followerCount=0;
      for(const ref of refs){
        if(ref.uid===user.id&&ref.id===entryId){followerCount++;continue;}
        const old=await uow.get(lcEntryKey(ref.uid,ref.id));
        if(old&&old.templateId===templateId&&!old.isCreator&&old.status!=="lost"&&old.status!=="expired"&&old.status!=="completed"&&old.status!=="payout_review")followerCount++;
      }
      currentTemplate.followers=followerCount;currentTemplate.updatedAt=nowIso;uow.put(LC_TEMPLATES_KEY,templatesCache);
    }
    uow.put(LC_ENTRIES_KEY,refs);uow.put(lcRequestsKey(user.id),requests);uow.put(lcEntryKey(user.id,entryId),entry);
    await uow.commit();
    await blaAudit(kv2,user,"Member Ladder followed",sourceName+" · "+bltTok(entry.entryC)+" virtual Coins");
    return json2(201,{ok:true,entry:lcEntryOut(entry,nowMs),entryCost:bltTok(entryC)});
  }));
}
async function lcSelect(req,user,kv2,deps,now){
  const b=await body(req),uid=user.id,id=String(b.entryId||""),nowMs=now.getTime(),nowIso=now.toISOString(),today=lcMelDate(now);
  const resolved=await lcResolveLegs(b.legs,kv2,deps,nowMs);
  if(resolved.error)return deny(400,resolved.error);
  return blaLocked(LC_LOCK,async()=>{
    const uow=bltUow(kv2),entry=await uow.get(lcEntryKey(uid,id));
    if(!entry)return deny(404,"Ladder entry not found.");
    if(entry.status!=="active")return deny(409,"This ladder is no longer active.");
    if(lcCurrentAttempt(entry))return deny(409,"The current level already has selections. Use the daily free edit window.");
    if(entry.currentLevel>LC_LEVEL_COUNT)return deny(409,"All ten levels are complete.");
    if(today<=entry.lastActivityDate)return deny(409,"You can start the next level on the next Melbourne day.");
    if(today>=entry.deadlineDate)return deny(409,"The 12-day ladder window has expired.");
    const safe=lcCanRoll(entry,resolved.legs);if(!safe.ok)return deny(400,safe.error);
    const attempt=lcMakeAttempt(entry.currentLevel,resolved.legs,nowIso,today);
    const n=(entry.attempts||[]).filter(x=>x.level===entry.currentLevel).length+1;attempt.attemptNo=n;
    entry.attempts.push(attempt);entry.lastActivityDate=today;entry.skipThroughDate=today;
    await lcTemplateSync(uow,entry,nowIso,resolved.legs);
    uow.put(lcEntryKey(uid,id),entry);await uow.commit();
    await blaAudit(kv2,user,"Member Ladder level selections saved",id+" · level "+entry.currentLevel);
    return json2(200,{ok:true,entry:lcEntryOut(entry,nowMs)});
  });
}
async function lcEdit(req,user,kv2,deps,now){
  const b=await body(req),uid=user.id,id=String(b.entryId||""),nowMs=now.getTime(),nowIso=now.toISOString(),today=lcMelDate(now);
  return blaLocked(LC_LOCK,async()=>{
    const uow=bltUow(kv2),entry=await uow.get(lcEntryKey(uid,id));
    if(!entry)return deny(404,"Ladder entry not found.");
    if(entry.status!=="active")return deny(409,"This ladder is no longer active.");
    const attempt=lcCurrentAttempt(entry);
    if(!attempt)return deny(409,"There are no open selections to edit.");
    if((entry.editDates||[]).includes(today))return deny(409,"Your one free edit window for this ladder has already been used today.");
    const raw=Array.isArray(b.legs)?b.legs:[];
    if(raw.length<1||raw.length>LC_MAX_LEGS)return deny(400,"Choose one or two legs.");
    const locked=attempt.legs.filter(l=>Date.parse(l.tipUTC)<=nowMs);
    if(!attempt.legs.some(l=>Date.parse(l.tipUTC)>nowMs))return deny(409,"All selections have locked at tip-off. No further edits are allowed.");
    const next=[];
    for(const item of raw){
      const same=locked.find(l=>lcLegIdentity(l)===lcLegIdentity({...item,player:item.player||item.key,gameId:item.gameId||item.gameId}));
      if(same){next.push({...same});continue;}
      const one=await lcResolveLegs([item],kv2,deps,nowMs);
      if(one.error)return deny(400,one.error);
      next.push(one.legs[0]);
    }
    for(const old of locked)if(!next.some(l=>lcLegIdentity(l)===lcLegIdentity(old)))return deny(409,"A selection is locked at its game's tip-off and cannot be replaced.");
    if(next.length>LC_MAX_LEGS)return deny(400,"A ladder can have no more than two legs.");
    const safe=lcCanRoll(entry,next);if(!safe.ok)return deny(400,safe.error);
    const previous=attempt.legs.map(l=>({...l}));
    attempt.editHistory.push({at:nowIso,previousLegs:previous,newLegs:next.map(l=>({...l}))});
    attempt.legs=next;entry.editDates=(entry.editDates||[]).concat(today);entry.lastActivityDate=today;
    await lcTemplateSync(uow,entry,nowIso,next);
    uow.put(lcEntryKey(uid,id),entry);await uow.commit();
    await blaAudit(kv2,user,"Member Ladder daily free edit",id+" · level "+entry.currentLevel);
    return json2(200,{ok:true,entry:lcEntryOut(entry,nowMs)});
  });
}
async function lcRoute(req,route,m,user,admin,kv2,deps,now,url){
  const nowMs=now.getTime(),fetchDeps=deps||{};
  try{
    if(route==="ladders"||route==="ladders/mine"){
      if(m!=="GET")return deny(405,"GET only");
      await lcSettleSoon(kv2,fetchDeps,nowMs);
      const cfg=await lcConfig(kv2);
      if(route==="ladders/mine"){
        const refs=await kv2.get(LC_ENTRIES_KEY)||[],mine=[];
        for(const ref of refs)if(ref.uid===user.id){const entry=await kv2.get(lcEntryKey(user.id,ref.id));if(entry)mine.push(lcEntryOut(entry,nowMs));}
        mine.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
        const officialLevels=blaRocketLevelsOf(await kv2.get(K.rocket(user.id)));
        const officialRecord=officialLevels.map((x,i)=>({level:i+1,date:x.date||x.slip&&x.slip.date||null,label:x.label||x.slip&&x.slip.label||null,odds:x.odds||x.slip&&x.slip.odds||null,stake:x.stake||x.slip&&x.slip.stake||null,settledAt:x.settledAt||x.slip&&x.slip.settledAt||null,verifiedAt:x.verifiedAt||x.slip&&x.slip.verifiedAt||null,legs:(x.legs||x.slip&&x.slip.legs||[]).map(l=>({player:l.player,market:l.market,side:l.side,lineNum:l.lineNum,odds:l.odds,game:l.game}))}));
        return json2(200,{entries:mine,officialRecord,entryCost:bltTok(cfg.entryC),minEntry:50,coinsEnabled:(await bltCfg(kv2)).enabled});
      }
      const directory=await lcDirectory(kv2,fetchDeps,nowMs);
      return json2(200,{...directory,entryCost:bltTok(cfg.entryC),minEntry:50,coinsEnabled:(await bltCfg(kv2)).enabled,isTop3Publisher:await lcIsTop3(kv2,user.id,nowMs)});
    }
    if(route==="ladders/admin/config"){
      if(!admin)return deny(403,"Admins only");
      if(m==="GET")return json2(200,{config:await lcConfig(kv2),minEntry:50});
      if(m!=="POST")return deny(405,"GET or POST");
      const b=await body(req),v=num(b.entryCoins),entryC=v===null?NaN:Math.round(v*100);
      if(!Number.isSafeInteger(entryC)||entryC<LC_MIN_ENTRY_C||entryC>LC_MAX_ENTRY_C)return deny(400,"Entry must be at least 50 Coins and no more than 1,000,000 Coins.");
      return blaLocked(LC_LOCK,async()=>{const next={entryC,updatedAt:now.toISOString(),updatedBy:user.email||user.id};await kv2.set(LC_CONFIG_KEY,next);await blaAudit(kv2,user,"Member Ladder entry price changed",bltTok(entryC)+" Coins");return json2(200,{ok:true,config:await lcConfig(kv2)});});
    }
    if(route==="ladders/create"){
      if(m!=="POST")return deny(405,"POST only");
      return lcCreate(req,user,kv2,fetchDeps,now);
    }
    if(route==="ladders/follow"){
      if(m!=="POST")return deny(405,"POST only");
      return lcFollow(req,user,kv2,fetchDeps,now);
    }
    if(route==="ladders/select"){
      if(m!=="POST")return deny(405,"POST only");
      return lcSelect(req,user,kv2,fetchDeps,now);
    }
    if(route==="ladders/edit"){
      if(m!=="POST")return deny(405,"POST only");
      return lcEdit(req,user,kv2,fetchDeps,now);
    }
    return deny(404,"Unknown Member Ladder route.");
  }catch(e){
    console.error("member ladder:",e&&e.message);
    return deny(e instanceof BltErr?e.status:500,e instanceof BltErr?e.message:"Member Ladder could not complete that request. No real-money action was taken.");
  }
}
