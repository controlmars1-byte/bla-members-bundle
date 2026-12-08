// COURT KINGZ Ladder tab Coins chip.
// Reads the existing Coins account and uses the existing account-opening route.
// No new balance, wallet, ledger, or payment logic is introduced.
function blaLadderCoinsChip() {
  const [data,setData]=S.useState(null), [busy,setBusy]=S.useState(false), [error,setError]=S.useState("");
  const load=()=>Te("blt").then(v=>{setData(v);setError("");}).catch(e=>setError(e&&e.message||"Coins balance unavailable."));
  S.useEffect(()=>{load();},[]);
  const claim=async()=>{
    if(busy || !data || !data.enabled || data.account) return;
    setBusy(true);setError("");
    try { const v=await Te("blt/open","POST",{});setData(v); }
    catch(e) { setError(e&&e.message||"Could not open Coins account."); }
    finally { setBusy(false); }
  };
  if(!data) return a.jsx("span",{className:"lad-coins-chip is-loading",children:error||"Coins…"});
  if(!data.enabled) return a.jsx("span",{className:"lad-coins-chip is-closed",children:"Coins not open yet"});
  if(data.account) return a.jsxs("span",{className:"lad-coins-chip",children:[a.jsx("span",{className:"lad-coins-label",children:"COINS"}),a.jsx("strong",{children:blaTkF(data.account.balance)})]});
  const grant=Number(data.startBalance)||0;
  const label=grant>0?"Claim "+blaTkF(grant)+" Coins":"Open Coins account";
  return a.jsxs("span",{className:"lad-coins-action-wrap",children:[
    a.jsx("button",{type:"button",className:"lad-coins-chip lad-coins-claim",disabled:busy,onClick:claim,children:busy?"Opening…":label}),
    error&&a.jsx("small",{className:"lad-coins-error",role:"status",children:error})
  ]});
}
