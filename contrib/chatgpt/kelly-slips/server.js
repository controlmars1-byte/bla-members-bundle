// COURT KINGZ Kelly + Pending Slips plug-in. Paste into server.mjs; do not import.
var PSK = (u) => `ps/${u}`;
var PS_LOCK = "ps";
function psValidateMiddle(b, nowMs) {
  const sport = str(b.sport, 24) || "NBA", competition = str(b.competition, 48) || sport;
  const subject = clean(b.subject || b.matchup, 120), market = clean(b.market, 80);
  const readLeg = (x) => {
    if (!x || typeof x !== "object") return null;
    const line = num2(x.line), dec = num2(x.dec ?? x.odds);
    const book = clean(x.book || x.bookmaker, 48);
    if (line === null || line < 0 || !Number.isInteger(line * 2) || dec === null || dec <= 1 || dec > 50 || !book) return null;
    return { line, price: str(x.price, 16) || String(dec), dec, book };
  };
  const over = readLeg(b.over), under = readLeg(b.under);
  if (!subject || !over || !under) return { error: "Add a matchup, valid whole or half-point lines, decimal odds over 1.00, and both bookmakers." };
  if (under.line <= over.line) return { error: "The Under line must be higher than the Over line." };
  if (!Number.isInteger(over.line) && !Number.isInteger(under.line)) return { error: "At least one line must be a whole number for a valid middle." };
  let game = null;
  if (b.game && typeof b.game === "object") {
    const tipUTC = str(b.game.tipUTC, 40), label = clean(b.game.label, 100);
    const tip = Date.parse(tipUTC);
    if (!label || !Number.isFinite(tip)) return { error: "The linked game needs a valid label and tip-off time." };
    if (tip <= nowMs) return { error: "This game has already started." };
    game = { label, tipUTC: new Date(tip).toISOString() };
  }
  return { value: { sport, competition, subject, market, game, over, under } };
}
function psKellyPlan(slip, bankroll, outcomes, fraction) {
  const f = num2(fraction), br = num2(bankroll);
  if (br === null || br <= 0 || f === null || f <= 0 || f > 0.5) return { error: "Kelly is limited to 1/2, with 1/4 as the default." };
  if (!Array.isArray(outcomes) || outcomes.length !== 4) return { error: "Enter all four joint middle outcome probabilities to estimate Kelly." };
  const ps = outcomes.map(num2);
  if (ps.some((x) => x === null || x < 0 || x > 1) || Math.abs(ps.reduce((a,b)=>a+b,0)-1) > 0.001) return { error: "Joint outcome probabilities must be between 0 and 1 and add to 100%." };
  const o = slip.over.dec, u = slip.under.dec;
  // Outcome order: both win, Over only, Under only, neither. Stakes are equal on both legs.
  const netPerDollar = [o + u - 2, o - 2, u - 2, -2];
  let best = 0, bestGrowth = 0;
  for (let n=1;n<=1000;n++) {
    const exposure=n/1000, side=exposure/2;
    let growth=0, valid=true;
    for(let i=0;i<4;i++){ const wealth=1+side*netPerDollar[i]; if(wealth<=0){valid=false;break;} growth+=ps[i]*Math.log(wealth); }
    if(valid && growth>bestGrowth){bestGrowth=growth;best=exposure;}
  }
  if (best <= 0 || bestGrowth <= 1e-10) return { error: "The supplied joint probabilities show no positive Kelly edge. Use Standard Unit sizing." };
  const exposure=best*f, each=br*exposure/2;
  return { fullKellyExposure: best, selectedExposure: exposure, stakePerSide: Math.round(each*100)/100, totalStake: Math.round(each*200)/100, fraction:f, method:"joint-outcome fractional Kelly estimate" };
}
async function psRoute(req, route, m, user, admin, kv2, deps, now, url) {
  const uid=user.id, nowMs=now ? now.getTime() : Date.now(), nowIso=new Date(nowMs).toISOString();
  try {
    if (route === "ps/pending") {
      if(m!=="GET") return deny(405,"GET only");
      const list=await kv2.get(PSK(uid)) ?? [];
      return json2(200,{pending:list.filter(x=>x.status==="pending").reverse(),approved:list.filter(x=>x.status==="approved").reverse()});
    }
    if(m!=="POST") return deny(405,"POST only");
    const b=await body(req);
    if(route==="ps/add") {
      const v=psValidateMiddle(b,nowMs); if(v.error) return deny(400,v.error);
      if(!blaRateOk("psadd:"+uid,12,36e5,nowMs)) return deny(429,"Too many slips added. Try again later.");
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [];
        const dup=list.some(x=>x.status==="pending" && x.from==="Middle Calculator" && x.subject===v.value.subject && x.over.line===v.value.over.line && x.under.line===v.value.under.line && x.over.dec===v.value.over.dec && x.under.dec===v.value.under.dec);
        if(dup) return deny(409,"That middle is already in your Pending slips.");
        const slip={id:bltId("P",nowMs),postId:null,from:"Middle Calculator",createdAt:nowIso,status:"pending",...v.value,stakePerSide:null};
        list.push(slip); await kv2.set(PSK(uid),list.slice(-100));
        return json2(201,{ok:true,slip});
      });
    }
    if(route==="ps/edit" || route==="ps/revise") {
      const id=str(b.id,40), v=psValidateMiddle(b,nowMs);
      if(v.error) return deny(400,v.error);
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], original=list.find(x=>x.id===id);
        if(!original || !["pending","approved"].includes(original.status)) return deny(404,"That slip is no longer available.");
        if(original.game && Date.parse(original.game.tipUTC)<=nowMs) return deny(409,"This slip is locked because the game has started.");
        if(route==="ps/edit" && original.status!=="pending") return deny(409,"Approved slips cannot be edited; create a fresh revision.");
        if(route==="ps/revise" && original.status!=="approved") return deny(409,"Only an approved slip can be revised.");
        const snapshot={...original};
        const history=[...(original.history||[]),{at:nowIso,action:route==="ps/revise"?"revision-created":"pending-edited",snapshot}].slice(-50);
        if(route==="ps/edit") {
          Object.assign(original,v.value,{history,updatedAt:nowIso});
          await kv2.set(PSK(uid),list);
          return json2(200,{ok:true,slip:original});
        }
        const revised={...v.value,id:bltId("P",nowMs),postId:original.postId,from:original.from,createdAt:nowIso,status:"pending",stakePerSide:null,revisionOf:original.id,version:(original.version||1)+1,history};
        list.push(revised); await kv2.set(PSK(uid),list.slice(-100));
        await blaAudit(kv2,user,"Pending slip revision created",original.id+" -> "+revised.id);
        return json2(201,{ok:true,slip:revised});
      });
    }
    if(route==="ps/approve") {
      const id=str(b.id,40), sizing=str(b.sizing,12);
      if(!id || !["unit","kelly"].includes(sizing)) return deny(400,"Choose a pending slip and a valid sizing method.");
      if (sizing === "kelly") return deny(403, "Kelly is currently disabled: no verified, defensible probability source is configured. Use Standard Unit sizing.");
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], slip=list.find(x=>x.id===id);
        if(!slip || slip.status!=="pending") return deny(404,"That pending slip is no longer available.");
        if(slip.game && Date.parse(slip.game.tipUTC)<=nowMs) return deny(409,"This slip is locked because the game has started.");
        const member=await memberOf(kv2,user,now), view=sizingView(member);
        let stakes;
        if(sizing==="unit") {
          const units=num2(b.units ?? 1), unit=num2(view.unit);
          if(units===null || units<=0 || units>10 || unit===null || unit<=0) return deny(400,"Your saved Standard Unit or unit count is invalid.");
          const each=Math.round(unit*units*100)/100, total=Math.round(each*200)/100;
          if(total>view.available) return deny(400,"That Standard Unit stake exceeds your available bankroll.");
          stakes={over:each,under:each,total,method:"unit",units,unit,bankrollSnapshot:view.available};
        } else {
          const bankroll=num2(view.available), fraction=num2(b.fraction ?? 0.25);
          const plan=psKellyPlan(slip,bankroll,b.outcomes,fraction);
          if(plan.error) return deny(400,plan.error);
          if(plan.totalStake>view.available) return deny(400,"The Kelly estimate exceeds your available bankroll.");
          stakes={over:plan.stakePerSide,under:plan.stakePerSide,total:plan.totalStake,method:"kelly",...plan,bankrollSnapshot:bankroll,outcomes:b.outcomes};
        }
        slip.status="approved"; slip.approvedAt=nowIso; slip.approval={...stakes,by:uid};
        await kv2.set(PSK(uid),list);
        await blaAudit(kv2,user,"Pending middle approved",`${slip.subject}; ${sizing}; total ${stakes.total}`);
        return json2(200,{ok:true,slip});
      });
    }
    if(route==="ps/remove") {
      const id=str(b.id,40);
      return blaLocked("ps:"+uid,async()=>{
        const list=await kv2.get(PSK(uid)) ?? [], slip=list.find(x=>x.id===id && x.status==="pending");
        if(!slip) return deny(404,"That pending slip is no longer available.");
        slip.status="removed"; slip.removedAt=nowIso; await kv2.set(PSK(uid),list);
        return json2(200,{ok:true});
      });
    }
    return deny(404,"Unknown Pending Slips route.");
  } catch(e) {
    console.error("ps route:",e&&e.message);
    return deny(500,"Pending Slips could not be saved. No bet was placed.");
  }
}