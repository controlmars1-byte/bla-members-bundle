// COURT KINGZ Forums V2 client helpers.
function blaForumSortToggle({sort,setSort}){
  return a.jsx("div",{className:"bt-seg fm-sort",role:"group","aria-label":"Sort forum posts",children:[["top","Top"],["new","New"]].map(([v,label])=>a.jsx("button",{type:"button",className:"bt-segb"+(sort===v?" is-on":""),"aria-pressed":sort===v,onClick:()=>setSort(v),children:label},v))});
}
function blaForumLadderData({data}){
  const d=data||{};
  return a.jsxs("dl",{className:"fm-ladder-data",children:[
    a.jsxs("div",{children:[a.jsx("dt",{children:"Ladder level"}),a.jsx("dd",{children:d.level+"/10"})]}),
    a.jsxs("div",{children:[a.jsx("dt",{children:"Player"}),a.jsx("dd",{children:d.player})]}),
    a.jsxs("div",{children:[a.jsx("dt",{children:"Market"}),a.jsx("dd",{children:d.market})]}),
    a.jsxs("div",{children:[a.jsx("dt",{children:"Selection"}),a.jsx("dd",{children:(d.side==="under"?"Under ":"Over ")+d.line})]}),
    a.jsxs("div",{children:[a.jsx("dt",{children:"Odds"}),a.jsx("dd",{children:d.price+" · "+Number(d.dec).toFixed(2)+" decimal"})]}),
    d.game?a.jsxs("div",{children:[a.jsx("dt",{children:"Game"}),a.jsx("dd",{children:d.game})]}):null
  ]});
}
function blaForumLadderFields({st,set}){
  const field=(label,key,placeholder,opts={})=>a.jsxs("label",{className:"fm-f",children:[
    a.jsx("span",{children:label}),
    a.jsx("input",{className:"bt-in",type:opts.type||"text",value:st[key],maxLength:opts.max||80,min:opts.min,max:opts.maxNum,step:opts.step,inputMode:opts.mode||void 0,placeholder,onChange:e=>set(key,e.target.value),"data-field":key})
  ]});
  return a.jsxs("div",{className:"fm-grid fm-ladder-form",children:[
    field("Player","ladderPlayer","e.g. Jokić",{max:60}),
    field("Market","ladderMarket","e.g. points, rebounds, 3PM",{max:60}),
    a.jsxs("label",{className:"fm-f",children:[a.jsx("span",{children:"Side"}),a.jsxs("select",{className:"bt-in",value:st.ladderSide,onChange:e=>set("ladderSide",e.target.value),"data-field":"ladderSide",children:[a.jsx("option",{value:"over",children:"Over"}),a.jsx("option",{value:"under",children:"Under"})]})]}),
    field("Line","ladderLine","e.g. 25.5",{max:12,mode:"decimal"}),
    field("Odds (decimal or American)","ladderOdds","e.g. 1.91 or -110",{max:12}),
    field("Ladder level (1–10)","ladderLevel","1–10",{type:"number",min:1,maxNum:10,step:1}),
    field("Game (optional)","ladderGame","e.g. DEN @ LAL",{max:80})
  ]});
}
function blaForumModeration({t,admin=false,onChanged}){
  const [busy,setBusy]=S.useState(false),[error,setError]=S.useState("");
  const status=t&&t.moderationStatus||"approved";
  if(status==="approved")return null;
  const run=async action=>{
    if(busy)return;
    let reason="";
    if(action==="reject"){
      reason=typeof window!=="undefined"&&window.prompt?String(window.prompt("Short rejection reason (3–160 characters):")||"").trim():"";
      if(reason.length<3){setError("A short rejection reason is required.");return;}
      if(reason.length>160)reason=reason.slice(0,160);
    }
    setBusy(true);setError("");
    try{await Te(action==="approve"?"forum/approve":"forum/reject","POST",{id:t.id,...action==="reject"?{reason}:{}});onChanged&&onChanged();}
    catch(e){setError(e&&e.message||"Moderation could not be saved.");}
    finally{setBusy(false);}
  };
  return a.jsxs("section",{className:"fm-moderation "+(status==="rejected"?"is-rejected":"is-pending"),"data-testid":"forum-moderation-status",children:[
    a.jsx("b",{children:status==="pending"?"PENDING APPROVAL":"REJECTED"}),
    status==="pending"?a.jsx("p",{children:admin?"This post is visible to admins and its author only until approved.":"Only you and admins can see this post while it awaits approval."}):a.jsx("p",{children:"Reason: "+(t.rejectionReason||"No reason supplied.")}),
    admin&&status==="pending"?a.jsxs("div",{className:"fm-moderation-actions",children:[
      a.jsx("button",{type:"button",className:"bt-btn",disabled:busy,onClick:()=>run("approve"),children:busy?"Saving…":"Approve"}),
      a.jsx("button",{type:"button",className:"bt-btn is-ghost",disabled:busy,onClick:()=>run("reject"),children:"Reject"})
    ]}):null,
    error?a.jsx("p",{className:"bt-warn",role:"alert",children:error}):null
  ]});
}
