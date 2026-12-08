// COURT KINGZ Pending Slips UI plug-in. Insert the component in the existing Slip tab.
function blaPsAddMiddle(middle) { return Te("ps/add","POST",middle); }
function blaPendingSlips() {
  const [data,setData]=S.useState({pending:[],approved:[]}), [busy,setBusy]=S.useState(""), [err,setErr]=S.useState("");
  const [units,setUnits]=S.useState({});
  const load=()=>Te("ps/pending","GET").then(x=>setData({pending:x.pending||[],approved:x.approved||[]})).catch(e=>setErr(e.message||"Could not load slips."));
  S.useEffect(()=>{load();},[]);
  const approve=async(s)=>{
    setBusy(s.id);setErr("");
    const payload={id:s.id,sizing:"unit",units:Number(units[s.id]||1)};
    try {await Te("ps/approve","POST",payload);await load();}
    catch(e){setErr(e.message||"Approval failed.");}
    finally{setBusy("");}
  };
  const remove=async(s)=>{setBusy(s.id);setErr("");try{await Te("ps/remove","POST",{id:s.id});await load();}catch(e){setErr(e.message||"Remove failed.");}finally{setBusy("");}};
  const h=a.jsx, hs=a.jsxs;
  const card=(s,approved)=>hs("section",{className:"ps-card",children:[
    hs("div",{className:"ps-head",children:[h("strong",{children:s.subject}),h("span",{className:"ps-status",children:approved?"APPROVED":"PENDING"})]}),
    h("div",{className:"ps-meta",children:[s.sport,s.competition,s.game&&s.game.label].filter(Boolean).join(" · ")}),
    hs("div",{className:"ps-legs",children:[
      h("div",{children:["OVER ",s.over.line," · ",blaOd(s.over.dec)," · ",s.over.book]}),
      h("div",{children:["UNDER ",s.under.line," · ",blaOd(s.under.dec)," · ",s.under.book]})
    ]}),
    approved?h("p",{children:["Approved stake: ",blaMoney(s.approval.total)," total (",s.approval.method,")"]}):
    hs("div",{className:"ps-review",children:[
      h("p",{className:"ps-unit-only",children:"Stake sizing: Standard Unit. Kelly is disabled until a verified, defensible probability source is configured."}),
      h("label",{children:["Units ",h("input",{type:"number",min:"0.1",max:"10",step:"0.1",value:units[s.id]||"1",onChange:e=>setUnits(v=>({...v,[s.id]:e.target.value}))})]}),
      hs("div",{className:"ps-actions",children:[
        h("button",{disabled:busy===s.id,onClick:()=>approve(s),children:busy===s.id?"Saving…":"APPROVE SLIP"}),
        h("button",{className:"ps-secondary",disabled:busy===s.id,onClick:()=>remove(s),children:"Remove"})
      ]})
    ]})
  ]});
  return hs("div",{className:"ps-wrap",children:[
    err&&h("p",{className:"ps-error",children:err}),
    h("h3",{children:"PENDING SLIPS"}),
    data.pending.length?data.pending.map(s=>card(s,false)):h("p",{className:"ps-empty",children:"No pending middles. Add one from the Middling Hub or Middle Calculator."}),
    h("h3",{children:"APPROVED SLIPS"}),
    data.approved.length?data.approved.map(s=>card(s,true)):h("p",{className:"ps-empty",children:"No approved slips yet."})
  ]});
}