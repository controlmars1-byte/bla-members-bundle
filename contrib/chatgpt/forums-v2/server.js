// COURT KINGZ Forums V2 helpers. Existing forum storage, likes, reports and replies are preserved.
function f2Status(thread){
  return thread&&thread.moderationStatus?thread.moderationStatus:"approved";
}
function f2CanSee(thread,userId,admin){
  return !!thread&&(f2Status(thread)==="approved"||!!admin||thread.by===userId);
}
function f2CanInteract(thread){
  return f2Status(thread)==="approved";
}
function f2ThreadModerationOut(thread,me,admin){
  const status=f2Status(thread),out={moderationStatus:status};
  if((admin||thread.by===me)&&status==="rejected")out.rejectionReason=thread.rejectionReason||"No reason supplied.";
  return out;
}
function f2SortForumThreads(list,requestedSort,admin){
  const sort=requestedSort==="new"?"new":"top";
  const order=arr=>arr.slice().sort(sort==="top"
    ?(x,y)=>(y.likes||[]).length-(x.likes||[]).length||String(y.at).localeCompare(String(x.at))
    :(x,y)=>String(y.at).localeCompare(String(x.at)));
  const approved=list.filter(t=>f2Status(t)==="approved");
  const privateRows=list.filter(t=>f2Status(t)!=="approved");
  const recent=arr=>arr.slice().sort((x,y)=>String(y.at).localeCompare(String(x.at)));
  const threads=admin?[...recent(privateRows),...order(approved)]:[...order(approved),...recent(privateRows)];
  return {sort,threads:threads.slice(0,100)};
}
function f2LadderData(d){
  const player=blaLine(d&&d.player,60),market=blaLine(d&&d.market,60);
  const side=d&&d.side==="over"?"over":d&&d.side==="under"?"under":null;
  const line=num2(d&&d.line),odds=blaOdds(d&&d.odds),level=num2(d&&d.level),game=blaLine(d&&d.game,80);
  if(!player||!market||!side||line===null||!odds||!Number.isInteger(level)||level<1||level>10){
    return {error:"Ladder posts need a player, market, Over/Under, line, decimal/American odds and a level from 1 to 10."};
  }
  return {data:{player,market,side,line,price:blaLine(d.odds,12),dec:blaR(odds,4),level,game}};
}
function f2BotTokenFromEnv(){
  try{return String(typeof process!=="undefined"&&process.env&&process.env.FORUM_BOT_TOKEN||"").trim();}
  catch(e){return "";}
}
function f2BotTokenFromRequest(req){
  const h=req.headers.get("authorization")||"";
  const bearer=/^Bearer\s+/i.test(h)?h.replace(/^Bearer\s+/i,"").trim():"";
  return bearer||String(req.headers.get("x-forum-bot-token")||"").trim();
}
function f2BotTokenValid(req){
  const expected=f2BotTokenFromEnv(),supplied=f2BotTokenFromRequest(req);
  return expected.length>=24&&!!supplied&&safeEqStr(supplied,expected);
}
async function f2ModerateApply(b,kv2,now,actorId,actorUser){
  const id=blaLine(b&&b.id,30),action=b&&b.action;
  if(!/^t\d+$/.test(id))return deny(400,"A valid forum post ID is required.");
  if(action!=="approve"&&action!=="reject")return deny(400,"Action must be approve or reject.");
  const reason=action==="reject"?blaText(b.reason,160):"";
  if(action==="reject"&&reason.length<3)return deny(400,"Add a short rejection reason (3–160 characters).");
  return blaLocked("forum",async()=>{
    const doc=await kv2.get(K.forum)??{seq:0,threads:[]};
    const t=doc.threads.find(x=>x.id===id);
    if(!t)return deny(404,"Pending forum post not found.");
    if(f2Status(t)!=="pending")return deny(409,"Only pending forum posts can be approved or rejected.");
    if(action==="approve"){
      t.moderationStatus="approved";t.approvedAt=now.toISOString();t.approvedBy=actorId;
      t.rejectionReason=null;t.rejectedAt=null;t.rejectedBy=null;
    }else{
      t.moderationStatus="rejected";t.rejectedAt=now.toISOString();t.rejectedBy=actorId;t.rejectionReason=reason;
    }
    await kv2.set(K.forum,doc);
    const auditUser=actorUser||{id:"grok-bot",email:"grok-bot"};
    try{await blaAudit(kv2,auditUser,action==="approve"?"Forum approval":"Forum rejection",id+(reason?" · "+reason:""));}
    catch(e){console.error("forum moderation audit failed",e&&e.message);}
    return json2(200,{ok:true,id,status:t.moderationStatus,rejectionReason:t.rejectionReason||null});
  });
}
async function f2AdminModerate(req,kv2,now,user,action){
  if(req.method!=="POST")return deny(405,"POST only");
  const b=await body(req);
  return f2ModerateApply({...b,action},kv2,now,user.id,user);
}
async function f2BotModerate(req,kv2,now){
  if(req.method!=="POST")return deny(405,"POST only");
  const expected=f2BotTokenFromEnv();
  if(expected.length<24)return deny(503,"Bot moderation is not configured. Set FORUM_BOT_TOKEN in Render.");
  if(!f2BotTokenValid(req))return deny(401,"Invalid forum bot token.");
  const b=await body(req);
  return f2ModerateApply(b,kv2,now,"grok-bot",null);
}
