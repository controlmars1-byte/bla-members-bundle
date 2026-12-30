// COURT KINGZ One Admin — read-only overview shell.
// Existing admin routes remain authoritative; this component does not create new business logic.
function blaOneAdmin() {
  const [data, setData] = S.useState({});
  const [errors, setErrors] = S.useState([]);
  const [busy, setBusy] = S.useState(true);
  const [section, setSection] = S.useState("overview");
  const [refresh, setRefresh] = S.useState(0);
  S.useEffect(() => {
    let live = true;
    setBusy(true);
    const jobs = [
      ["members", "admin/members"],
      ["alerts", "admin/bot-inbox"],
      ["rocket", "admin/rocket"],
      ["audit", "admin/edits"],
      ["coins", "blt/admin"],
      ["markets", "blt/admin/book"],
      ["middling", "mh/admin/stats"],
      ["middlingConfig", "mh/admin/config"]
    ];
    Promise.all(jobs.map(async ([key, route]) => {
      try { return [key, await Te(route)]; }
      catch (e) { return [key, { __error: e && e.message || "Unavailable" }]; }
    })).then(rows => {
      if (!live) return;
      const next = Object.fromEntries(rows);
      setData(next);
      setErrors(rows.filter(([,v]) => v && v.__error).map(([k,v]) => k + ": " + v.__error));
      setBusy(false);
    });
    return () => { live = false; };
  }, [refresh]);
  const nav = [
    ["overview","Overview"],["publishing","Publishing"],["members","Members"],
    ["middling","Middling Hub"],["rocket","Rocket Ladder"],["coins","Coins & Tiffany_AI"],
    ["bot","Bot & Research"],["risk","Bankroll & Risk"],["site","Site & Display"],["audit","Activity & Audit"]
  ];
  const card = (label, value, note) => a.jsxs("div", {className:"oa-card",children:[
    a.jsx("div",{className:"oa-label",children:label}),
    a.jsx("div",{className:"oa-value",children:value}),
    note ? a.jsx("div",{className:"oa-note",children:note}) : null
  ]});
  const count = (x) => Array.isArray(x) ? x.length : 0;
  const memberRows = data.members && data.members.members || [];
  const coinRows = data.coins && data.coins.accounts || [];
  const rocketRows = data.rocket && data.rocket.members || [];
  const alerts = data.alerts && data.alerts.alerts || [];
  const openSlips = data.coins && Number(data.coins.openSlips || 0);
  const markets = data.markets && data.markets.markets || [];
  const pendingRocket = rocketRows.reduce((n,r) => n + (r.wins || []).filter(w => !w.verified).length, 0);
  const overview = a.jsxs("div",{className:"oa-grid",children:[
    card("Members",busy ? "…" : count(memberRows),"Existing admin/members data"),
    card("Coins accounts",busy ? "…" : count(coinRows),"Existing BLT ledger accounts"),
    card("Open slips",busy ? "…" : openSlips,"Existing settlement service"),
    card("Rocket wins awaiting verification",busy ? "…" : pendingRocket,"Permanent-storage gate remains authoritative"),
    card("Open Tiffany_AI markets",busy ? "…" : markets.filter(x=>x.status==="open").length,"Listed markets only"),
    card("Recent bot alerts",busy ? "…" : count(alerts),data.alerts && data.alerts.feedOn ? "Feed token configured" : "Feed unavailable / not configured")
  ]});
  const body = section === "overview" ? overview :
    section === "members" ? a.jsx("p",{children:"Use the existing Members admin screen and its server-authorised admin/members route. This shell does not duplicate member-edit controls."}) :
    section === "middling" ? a.jsx("p",{children:"Use the existing Middling Hub admin tools. Settlement, moderation and Boost Point actions remain in their existing screens and routes."}) :
    section === "rocket" ? a.jsx("p",{children:"Use the existing Rocket Ladder verification screen. Verification still requires permanent storage and a settled win."}) :
    section === "coins" ? a.jsx("p",{children:"Use the existing Coins & Tiffany_AI administration screens. This overview is read-only; all ledger actions remain in the existing audited routes."}) :
    section === "bot" ? a.jsx("p",{children:"Research Terminal, Approved Picks, Bet Tracker and Performance remain read-only and linked to the separate bot dashboard. No localStorage what-if values are imported as live rules."}) :
    section === "risk" ? a.jsx("p",{children:"Bankroll, units, exposure and risk summaries are read-only. No staking, bankroll or risk settings are changed here."}) :
    section === "site" ? a.jsx("p",{children:"Use the existing Site Text and Box Visibility controls. This shell does not alter content or visibility."}) :
    section === "audit" ? a.jsx("p",{children:"Existing admin/edits returns recent audit activity. Preserve its source records and existing edit/restore actions."}) :
    a.jsx("p",{children:"Publishing remains in the existing approved publishing workflow."});
  return a.jsxs("section",{className:"oa-wrap",children:[
    a.jsxs("header",{className:"oa-head",children:[
      a.jsxs("div",{children:[a.jsx("div",{className:"oa-kicker",children:"COURT KINGZ · ADMIN ONLY"}),a.jsx("h2",{children:"Admin Overview"}),a.jsx("p",{children:"One control room. Existing routes and permissions stay in charge."})]}),
      a.jsx("button",{className:"oa-refresh",onClick:()=>setRefresh(x=>x+1),disabled:busy,children:busy?"Refreshing…":"Refresh"})
    ]}),
    a.jsx("nav",{className:"oa-nav",children:nav.map(([id,label])=>a.jsx("button",{className:section===id?"active":"",onClick:()=>setSection(id),children:label},id))}),
    errors.length ? a.jsx("div",{className:"oa-warning",children:"NEEDS REVIEW · " + errors.join(" · ")}) : null,
    body,
    a.jsx("p",{className:"oa-foot",children:"Read-only consolidation shell. All mutations remain in existing admin routes with their current server-side authorization and audit controls."})
  ]});
}
