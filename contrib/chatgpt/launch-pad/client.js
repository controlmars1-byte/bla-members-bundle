// COURT KINGZ Launch Pad achievement panel. Mount after the existing blaRocket() component.
function blaLaunchPad() {
  const [data,setData]=S.useState(null), [busy,setBusy]=S.useState(""), [error,setError]=S.useState(""), [message,setMessage]=S.useState("");
  const load=()=>Te("lp","GET").then(setData).catch(e=>setError(e&&e.message||"Launch Pad could not load."));
  S.useEffect(()=>{load();},[]);
  const optIn=async()=>{
    setBusy("optin");setError("");setMessage("");
    try { await Te("lp/opt-in","POST",{confirm:true}); await load(); setMessage("Virtual $50 classification saved. No payment or Coins were taken."); }
    catch(e){setError(e&&e.message||"Opt-in could not be saved.");}
    finally{setBusy("");}
  };
  const claim=async()=>{
    setBusy("claim");setError("");setMessage("");
    try { const r=await Te("lp/claim-victory","POST",{}); await load(); setMessage("Victory unlocked — "+blaTkF(r.coins)+" Coins added to your virtual wallet."); }
    catch(e){setError(e&&e.message||"Victory bonus could not be claimed.");}
    finally{setBusy("");}
  };
  const date=t=>{if(!t)return"";try{return new Date(t).toLocaleDateString("en-AU",{timeZone:"Australia/Melbourne",day:"numeric",month:"short",year:"numeric"});}catch(e){return String(t);}};
  if(!data)return a.jsx("section",{className:"lp-wrap","data-testid":"launch-pad",children:a.jsx("p",{className:"lp-note",role:error?"alert":"status",children:error||"Loading Launch Pad achievements…" })});
  return a.jsxs("section",{className:"lp-wrap","data-testid":"launch-pad",children:[
    a.jsxs("header",{className:"lp-head",children:[
      a.jsxs("div",{children:[a.jsx("h3",{children:"LAUNCH PAD ACHIEVEMENTS"}),a.jsx("p",{children:"Every verified Rocket Ladder level becomes a permanent achievement."})]}),
      a.jsxs("strong",{className:"lp-progress-count",children:[data.done," / ",data.total]})
    ]}),
    a.jsxs("div",{className:"lp-progress",role:"progressbar","aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":data.progressPct,"aria-label":"Launch Pad achievement progress",children:[
      a.jsx("i",{style:{width:data.progressPct+"%"}}),a.jsx("span",{children:data.progressPct+"%"})
    ]}),
    data.orbitUnlocked
      ? a.jsxs("div",{className:"lp-orbit is-unlocked","data-testid":"lp-orbit",children:[
          a.jsx("b",{children:"🪐 ORBIT UNLOCKED · 5X BOOST"}),
          a.jsx("p",{children:"Eligible server-calculated challenge and achievement rewards receive a 5X multiplier. Stakes, bet payouts, Coin settlements and the existing Rocket Ladder Boost Point award are never multiplied."}),
          a.jsx("small",{children:"Example: a 10 BP eligible challenge reward becomes 50 BP."})
        ]})
      : a.jsxs("div",{className:"lp-orbit","data-testid":"lp-orbit",children:[
          a.jsx("b",{children:"🪐 ORBIT · 5X BOOST LOCKED"}),
          a.jsx("p",{children:"Complete level 6 to unlock 5X on eligible challenge and achievement rewards."})
        ]}),
    a.jsx("div",{className:"lp-grid",children:data.achievements.map(item=>a.jsxs("article",{className:"lp-card is-"+item.status,"data-level":item.level,children:[
      a.jsxs("div",{className:"lp-card-top",children:[
        a.jsx("span",{className:"lp-badge",children:item.badge}),
        a.jsxs("span",{className:"lp-level",children:["LEVEL ",item.level]}),
        a.jsx("span",{className:"lp-status",children:item.status==="completed"?"COMPLETED":item.status==="next"?"NEXT UP":"LOCKED"})
      ]}),
      a.jsx("h4",{children:item.name}),
      a.jsx("p",{children:item.description}),
      a.jsxs("div",{className:"lp-card-foot",children:[
        a.jsx("span",{children:"🏆 "+item.boostPoints+" Boost Points"}),
        item.achievedAt?a.jsx("time",{dateTime:item.achievedAt,children:"Achieved "+date(item.achievedAt)}):a.jsx("span",{children:"Not yet achieved"})
      ]})
    ]},item.level))}),
    a.jsxs("div",{className:"lp-victory","data-testid":"lp-victory",children:[
      a.jsx("h4",{children:"🏆 VICTORY BONUS"}),
      a.jsx("p",{children:"Completing all 10 levels always earns the Victory achievement. Members who opt into the optional $50 virtual entry classification can also claim 10,000 Coins. This is a game classification only — no payment, deposit, stake or Coin deduction."}),
      data.victoryClass50OptIn
        ? a.jsx("p",{className:"lp-opted",children:"✓ Virtual $50 classification opted in"+(data.victoryClass50OptInAt?" · "+date(data.victoryClass50OptInAt):"")})
        : a.jsx("button",{type:"button",className:"lp-action",disabled:busy!=="",onClick:optIn,children:busy==="optin"?"Saving…":"OPT IN — $50 VIRTUAL CLASSIFICATION"}),
      data.victoryClaimedAt
        ? a.jsx("p",{className:"lp-opted",children:"✓ 10,000 virtual Coins claimed · "+date(data.victoryClaimedAt)})
        : data.bonusEligible
          ? a.jsx("button",{type:"button",className:"lp-action lp-claim",disabled:busy!=="",onClick:claim,children:busy==="claim"?"Claiming…":"CLAIM 10,000 COINS"})
          : data.victoryComplete
            ? a.jsx("p",{className:"lp-note",children:data.victoryClass50OptIn?"Open your Coins account to claim the bonus.":"Opt in to the virtual classification to qualify for the bonus."})
            : a.jsx("p",{className:"lp-note",children:"Finish the ten existing Rocket Ladder levels to qualify."})
    ]}),
    error&&a.jsx("p",{className:"lp-error",role:"alert",children:error}),
    message&&a.jsx("p",{className:"lp-message",role:"status",children:message})
  ]});
}
