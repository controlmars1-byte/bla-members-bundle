// COURT KINGZ Member Ladder Challenges.
function blaLadderChallenges({admin=false}){
  const [dir,setDir]=S.useState(null),[mine,setMine]=S.useState([]),[official,setOfficial]=S.useState([]),[error,setError]=S.useState(""),[busy,setBusy]=S.useState("");
  const busyRef=S.useRef(false),requestIdsRef=S.useRef({});
  const [name,setName]=S.useState(""),[createLegs,setCreateLegs]=S.useState(["",""]);
  const [selecting,setSelecting]=S.useState(""),[selectLegs,setSelectLegs]=S.useState(["",""]);
  const [editing,setEditing]=S.useState(""),[editLegs,setEditLegs]=S.useState(["",""]);
  const [adminEntry,setAdminEntry]=S.useState("50");
  const load=async()=>{
    try{const [d,m]=await Promise.all([Te("ladders","GET"),Te("ladders/mine","GET")]);setDir(d);setMine(m.entries||[]);setOfficial(m.officialRecord||[]);setAdminEntry(String(d.entryCost||50));setError("");}
    catch(e){setError(e&&e.message||"Member Ladders could not load.");}
  };
  S.useEffect(()=>{load();},[]);
  const opts=dir?[...(dir.listedSelections||[]),...(dir.marketSelections||[])]:[];
  const optionKey=x=>x.selectionKey;
  const reqId=()=>typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():"req_"+Date.now()+"_"+Math.random().toString(36).slice(2,12);
  const sourceLabel=t=>t==="tiffany_ai"?"TIFFANY_AI":t==="top3"?"TOP THREE MEMBER":"MEMBER CREATED";
  const showTime=t=>{try{return new Date(t).toLocaleString("en-AU",{timeZone:"Australia/Melbourne",weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});}catch(e){return t||"";}};
  const request=async(path,payload)=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(path);setError("");
    try{await Te(path,"POST",payload);setSelecting("");setEditing("");await load();return true;}
    catch(e){setError(e&&e.message||"That action could not be completed.");return false;}
    finally{busyRef.current=false;setBusy("");}
  };
  const chooseOptions=(values,setter,index,value)=>setter(v=>{const n=v.slice();n[index]=value;return n;});
  const selectedObjects=values=>values.filter(Boolean).map(k=>opts.find(x=>optionKey(x)===k)).filter(Boolean);
  const create=async(type)=>{
    const legs=selectedObjects(createLegs);
    if(!legs.length||legs.length>2){setError("Choose one or two currently listed props.");return;}
    const fee=Number(dir&&dir.entryCost||50);
    if(typeof window!=="undefined"&&!window.confirm("Create this "+(type==="top3"?"Top 3":"member")+" ladder for "+fee+" virtual Coins? The entry fee is charged once."))return;
    const requestKey="create:"+type+":"+name+":"+createLegs.join("|");
    const requestId=requestIdsRef.current[requestKey]||(requestIdsRef.current[requestKey]=reqId());
    const ok=await request("ladders/create",{name,sourceType:type,legs,requestId});
    if(ok){delete requestIdsRef.current[requestKey];setName("");setCreateLegs(["",""]);}
  };
  const follow=async(templateId,label)=>{
    const fee=Number(dir&&dir.entryCost||50);
    if(typeof window!=="undefined"&&!window.confirm("Follow "+label+" for "+fee+" virtual Coins? This creates your own independent ladder."))return;
    const requestKey="follow:"+templateId;
    const requestId=requestIdsRef.current[requestKey]||(requestIdsRef.current[requestKey]=reqId());
    const ok=await request("ladders/follow",{templateId,requestId});
    if(ok)delete requestIdsRef.current[requestKey];
  };
  const saveSelect=async(entry)=>{
    const legs=selectedObjects(selectLegs);
    if(!legs.length||legs.length>2){setError("Choose one or two listed props for this level.");return;}
    await request("ladders/select",{entryId:entry.id,legs});
  };
  const openEdit=(entry,attempt)=>{
    setEditing(entry.id);
    const values=attempt.legs.map((leg,i)=>{
      if(Date.parse(leg.tipUTC)<=Date.now())return "locked:"+i;
      const found=opts.find(x=>x.player===leg.player&&x.market===leg.market&&x.side===leg.side&&Number(x.lineNum)===Number(leg.lineNum)&&x.game===leg.game);
      return found?optionKey(found):"";
    });
    setEditLegs(values);
  };
  const saveEdit=async(entry,attempt)=>{
    const legs=[];
    for(let i=0;i<attempt.legs.length;i++){
      const old=attempt.legs[i],value=editLegs[i];
      if(Date.parse(old.tipUTC)<=Date.now()){legs.push(old);continue;}
      const option=opts.find(x=>optionKey(x)===value);
      if(!option){setError("Choose an available replacement for every unlocked leg.");return;}
      legs.push(option);
    }
    await request("ladders/edit",{entryId:entry.id,legs});
  };
  const selector=(values,setter,count,locked=[])=>a.jsxs("div",{className:"lc-selectors",children:Array.from({length:count},(_,i)=>{
    const isLocked=locked[i]===true;
    return a.jsxs("label",{className:"lc-select-row",children:[
      a.jsx("span",{children:"LEG "+(i+1)+(isLocked?" · LOCKED":"")}),
      a.jsx("select",{value:values[i]||"",disabled:isLocked,onChange:e=>chooseOptions(values,setter,i,e.target.value),children:[
        isLocked?a.jsx("option",{value:"locked:"+i,children:"Locked at tip-off"}):a.jsx("option",{value:"",children:"Choose an available player prop"}),
        ...(isLocked?[]:opts.map(x=>a.jsx("option",{value:optionKey(x),children:x.player+" · "+(x.side==="under"?"Under":"Over")+" "+x.lineNum+" "+x.market+" @ "+Number(x.odds).toFixed(2)+" · "+x.game},optionKey(x))))
      ]})
    ]},"leg-"+i);
  })});
  const directoryCard=(item)=>a.jsxs("article",{className:"lc-directory-card",children:[
    a.jsxs("div",{className:"lc-card-head",children:[a.jsx("b",{children:item.creator}),a.jsx("span",{children:sourceLabel(item.sourceType)})]}),
    a.jsx("h4",{children:item.name||item.creator+"'s Ladder"}),
    a.jsxs("div",{className:"lc-card-meta",children:["Level ",item.progress||0," / 10 · ",item.followers||0," followers"]}),
    a.jsx("div",{className:"lc-leg-list",children:item.legs.map((l,i)=>a.jsxs("div",{children:[a.jsx("b",{children:l.player}),a.jsx("span",{children:(l.side==="under"?"Under ":"Over ")+l.lineNum+" "+l.market+" @ "+Number(l.odds).toFixed(2)}),a.jsx("small",{children:l.game+" · "+showTime(l.tipUTC)})]},i))}),
    a.jsx("button",{type:"button",disabled:busy!==""||!dir.coinsEnabled||!dir.scheduleAvailable,onClick:()=>follow(item.id,item.creator+"'s ladder"),children:"FOLLOW · "+Number(dir.entryCost).toLocaleString("en-AU")+" COINS"})
  ]});
  if(!dir)return a.jsx("section",{className:"lc-wrap",children:a.jsx("p",{role:error?"alert":"status",children:error||"Loading Member Ladder Challenges…" })});
  return a.jsxs("section",{className:"lc-wrap","data-testid":"member-ladder-challenges",children:[
    a.jsxs("header",{className:"lc-head",children:[a.jsxs("div",{children:[a.jsx("h2",{children:"MEMBER LADDER CHALLENGES"}),a.jsx("p",{children:"Build your own run. Follow a member or Tiffany_AI. Every result stays yours."})]}),a.jsxs("div",{className:"lc-price",children:[a.jsx("b",{children:Number(dir.entryCost).toLocaleString("en-AU")+" COINS"}),a.jsx("small",{children:"Virtual entry · no cash value"})]})]}),
    !dir.coinsEnabled&&a.jsx("p",{className:"lc-warning",children:"Coins are not open yet. You can browse ladders, but cannot create or follow one."}),
    !dir.scheduleAvailable&&a.jsx("p",{className:"lc-warning",children:"The NBA schedule feed is unavailable. Selections and tip-off checks are paused; no entries can be created or followed."}),
    a.jsxs("div",{className:"lc-rules",children:[
      a.jsx("span",{children:"MAX 2 LEGS"}),a.jsx("span",{children:"10 LEVELS / 12 DAYS"}),a.jsx("span",{children:"2 SKIP DAYS MAX"}),a.jsx("span",{children:"1 FREE EDIT / DAY"})
    ]}),
    a.jsxs("section",{className:"lc-create",children:[
      a.jsx("h3",{children:"CREATE MY LADDER"}),
      a.jsx("p",{children:"Your first level starts with one or two props from Today's Props, AI Watching or open Tiffany_AI markets. Your ladder becomes public after you pass Orbit at level 6."}),
      a.jsx("input",{value:name,onChange:e=>setName(e.target.value),maxLength:40,placeholder:"Give your ladder a name (optional)","aria-label":"Ladder name"}),
      selector(createLegs,setCreateLegs,2),
      a.jsxs("div",{className:"lc-create-actions",children:[
        a.jsx("button",{type:"button",disabled:busy!==""||!dir.coinsEnabled||!dir.scheduleAvailable||!opts.length,onClick:()=>create("member"),children:"CREATE · "+Number(dir.entryCost).toLocaleString("en-AU")+" COINS"}),
        dir.isTop3Publisher?a.jsx("button",{type:"button",className:"lc-top3-create",disabled:busy!==""||!dir.coinsEnabled||!dir.scheduleAvailable||!opts.length,onClick:()=>create("top3"),children:"PUBLISH AS TOP 3 · "+Number(dir.entryCost).toLocaleString("en-AU")+" COINS"}):null
      ]}),
      a.jsx("small",{children:"The price is shown before confirmation. The entry is charged once; daily edits are free."})
    ]}),
    a.jsxs("section",{className:"lc-directory",children:[
      a.jsx("h3",{children:"BROWSE MEMBER LADDERS"}),
      dir.memberLadders.length?a.jsx("div",{className:"lc-directory-grid",children:dir.memberLadders.map(directoryCard)}):a.jsx("p",{children:"No member-created ladders have passed Orbit and published yet."}),
      a.jsx("h3",{children:"TOP THREE MEMBER LADDERS"}),
      dir.top3Ladders.length?a.jsx("div",{className:"lc-directory-grid",children:dir.top3Ladders.map(directoryCard)}):a.jsx("p",{children:"No Top 3 member ladders are published yet."}),
      a.jsx("h3",{children:"TIFFANY_AI LADDERS"}),
      dir.aiLadders.length?a.jsx("div",{className:"lc-directory-grid",children:dir.aiLadders.map(directoryCard)}):a.jsx("p",{children:"No open Tiffany_AI ladders are currently available."})
    ]}),
    a.jsxs("section",{className:"lc-mine",children:[
      a.jsxs("h3",{children:["MY LADDERS · ",mine.length]}),
      mine.length?mine.map(entry=>{
        const attempt=[...(entry.attempts||[])].reverse().find(x=>x.level===entry.currentLevel&&x.status==="open");
        const label=entry.status==="completed"?"COMPLETED":entry.status==="lost"?"LOST":entry.status==="expired"?"EXPIRED":entry.status==="payout_review"?"PAYOUT REVIEW":"ACTIVE";
        return a.jsxs("article",{className:"lc-entry",children:[
          a.jsxs("header",{className:"lc-entry-head",children:[a.jsxs("div",{children:[a.jsx("b",{children:entry.name}),a.jsx("small",{children:(entry.isCreator?"CREATED BY YOU":"FOLLOWED")+" · "+sourceLabel(entry.sourceType)+" · "+(entry.sourceName||"You")})]}),a.jsx("span",{className:"lc-state lc-"+entry.status,children:label})]}),
          a.jsxs("div",{className:"lc-entry-stats",children:[
            a.jsxs("span",{children:["LEVEL ",Math.min(10,entry.currentLevel-1),"/10"]}),
            a.jsxs("span",{children:["ROLLOVER ",blaTkF(entry.rolloverCoins)]}),
            a.jsxs("span",{children:["SKIPS ",entry.skipDays,"/2"]}),
            a.jsxs("span",{children:["DAYS LEFT ",entry.daysLeft]})
          ]}),
          a.jsx("p",{className:"lc-deadline",children:"Started "+entry.startDate+" · deadline "+entry.deadlineDate+" (Melbourne time)"}),
          attempt?a.jsxs("div",{className:"lc-current-level",children:[
            a.jsxs("b",{children:["LEVEL ",attempt.level," · ",attempt.levelName||""]}),
            a.jsx("div",{className:"lc-leg-list",children:attempt.legs.map((l,i)=>a.jsxs("div",{children:[a.jsx("b",{children:l.player}),a.jsx("span",{children:(l.side==="under"?"Under ":"Over ")+l.lineNum+" "+l.market+" @ "+Number(l.odds).toFixed(2)+" · "+(l.result||"OPEN")}),a.jsx("small",{children:l.game+" · tips "+showTime(l.tipUTC)+(Date.parse(l.tipUTC)<=Date.now()?" · LOCKED":"")})]},i))}),
            a.jsx("p",{className:"lc-edit-state",children:entry.editUsedToday?"Daily free edit USED":"Daily free edit AVAILABLE"}),
            entry.canEdit&&editing!==entry.id?a.jsx("button",{type:"button",onClick:()=>openEdit(entry,attempt),children:"EDIT TODAY'S SELECTIONS — FREE"}):null,
            editing===entry.id?a.jsxs("div",{className:"lc-edit-panel",children:[
              a.jsx("p",{children:"One free edit window per Melbourne day. Any leg already at tip-off stays locked."}),
              selector(editLegs,setEditLegs,attempt.legs.length,attempt.legs.map(l=>Date.parse(l.tipUTC)<=Date.now())),
              a.jsxs("div",{className:"lc-create-actions",children:[
                a.jsx("button",{type:"button",disabled:busy!=="",onClick:()=>saveEdit(entry,attempt),children:"SAVE FREE EDIT"}),
                a.jsx("button",{type:"button",className:"lc-cancel",onClick:()=>setEditing(""),children:"CANCEL"})
              ]})
            ]}):null
          ]}):entry.canSelect?a.jsxs("div",{className:"lc-select-next",children:[
            a.jsx("b",{children:"LEVEL "+entry.currentLevel+" · "+(entry.levelName||"NEXT LEVEL")}),
            a.jsx("p",{children:"Choose one or two listed props for your next level. One level per Melbourne day."}),
            selector(selecting===entry.id?selectLegs:["",""],setSelectLegs,2),
            a.jsx("button",{type:"button",disabled:busy!==""||!dir.scheduleAvailable||!opts.length,onClick:()=>{if(selecting!==entry.id){setSelecting(entry.id);setSelectLegs(["",""]);return;}saveSelect(entry);},children:selecting===entry.id?"SAVE LEVEL SELECTIONS":"SELECT NEXT LEVEL"})
          ]}):null,
          entry.status==="completed"?a.jsx("p",{className:"lc-complete",children:"Victory! "+blaTkF(entry.payoutCoins)+" virtual Coins paid to your wallet."}):null,
          entry.status==="payout_review"?a.jsx("p",{className:"lc-ended",children:"Your ten-level run completed, but the virtual Coin payout needs admin review: "+(entry.reviewReason||"Please contact an admin.")}):null,
          entry.status==="lost"?a.jsx("p",{className:"lc-ended",children:"This ladder ended on a losing level. Re-enter for "+Number(dir.entryCost).toLocaleString("en-AU")+" Coins."}):null,
          entry.status==="expired"?a.jsx("p",{className:"lc-ended",children:"This ladder expired after the 12-day window or third missed day."}):null,
          a.jsx("details",{className:"lc-history",children:[
            a.jsx("summary",{children:"ORIGINAL PICKS & EDIT HISTORY"}),
            ...entry.attempts.map(a2=>a.jsxs("div",{children:[
              a.jsx("b",{children:"Level "+a2.level+" · Attempt "+a2.attemptNo+" · "+a2.status.toUpperCase()}),
              a.jsx("small",{children:"Original: "+a2.originalLegs.map(l=>l.player+" "+l.side+" "+l.lineNum+" "+l.market).join(" / ")}),
              a2.editHistory.map((h,i)=>a.jsx("small",{children:"Edit "+(i+1)+" "+showTime(h.at)+": "+h.newLegs.map(l=>l.player+" "+l.side+" "+l.lineNum+" "+l.market).join(" / ")},i))
            ]},a2.id))
          ]})
        ]},entry.id);
      }):a.jsx("p",{children:"You haven't created or followed a ladder yet."})
    ]}),
    a.jsxs("details",{className:"lc-official-record",children:[
      a.jsx("summary",{children:"OFFICIAL ROCKET LADDER RECORD"}),
      a.jsx("p",{children:"Your original official Rocket Ladder history is preserved separately from Member Ladder Challenges."}),
      official.length?a.jsx("ol",{children:official.map((x,i)=>a.jsxs("li",{children:[a.jsx("b",{children:"Level "+x.level}),a.jsx("span",{children:(x.label||"Verified win")+(x.odds?" · "+Number(x.odds).toFixed(2)+"x":"")+(x.date?" · "+x.date:"")})]},i))}):a.jsx("p",{children:"No official Rocket Ladder wins are recorded yet."})
    ]}),
    admin?a.jsxs("section",{className:"lc-admin",children:[
      a.jsx("h3",{children:"ADMIN · ENTRY PRICE"}),
      a.jsx("p",{children:"The entry can be raised, never lowered below 50 virtual Coins."}),
      a.jsx("input",{type:"number",min:"50",step:"1",value:adminEntry,onChange:e=>setAdminEntry(e.target.value)}),
      a.jsx("button",{type:"button",disabled:busy!=="",onClick:()=>request("ladders/admin/config",{entryCoins:Number(adminEntry)}),children:"SAVE ENTRY PRICE"})
    ]}):null,
    error&&a.jsx("p",{className:"lc-error",role:"alert",children:error}),
    a.jsx("p",{className:"lc-disclaimer",children:"COURT KINGZ Coins are virtual play currency with no cash value. No real-money bets, deposits, withdrawals or cash-out are involved."})
  ]});
}
