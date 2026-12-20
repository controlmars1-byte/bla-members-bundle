function blaHubDate(value) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-AU", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})
    .format(new Date(value + "T12:00:00Z"));
}

function blaHubReadonlyPanel({onBack}) {
  const [data,setData] = S.useState(null), [failed,setFailed] = S.useState(false), [attempt,retry] = S.useState(0);
  const heading = S.useRef(null);
  S.useEffect(() => { heading.current?.focus({preventScroll:true}); }, []);
  S.useEffect(() => {
    let active = true;
    Te("player-hub","GET").then(value => {if (active) setData(value);})
      .catch(() => {if (active) setFailed(true);});
    return () => {active = false;};
  }, [attempt]);

  const card = (title, children) => a.jsxs("section",{className:"ckph-card",children:[a.jsx("h3",{children:title}),children]});
  const small = children => a.jsx("p",{className:"ckph-small",children});
  const wallet = data?.wallet;
  const rocket = data?.rocket;
  const profile = data?.profile;
  const initials = profile?.username ? profile.username.slice(0,2).toUpperCase() : "CK";
  const item = (title,value) => a.jsxs("div",{children:[a.jsx("dt",{children:title}),a.jsx("dd",{children:value})]},title);
  const amount = n => (n > 0 ? "+" : n < 0 ? "−" : "") + blaTkF(Math.abs(n));

  return a.jsxs("section",{className:"mb-box is-wide bla-set ckph","aria-labelledby":"ckph-title","data-testid":"player-hub",children:[
    a.jsx("button",{type:"button",className:"bla-set-back",onClick:onBack,children:"Back to Settings"}),
    a.jsx("h2",{id:"ckph-title",tabIndex:-1,ref:heading,children:"Player Hub"}),
    a.jsx("p",{className:"ckph-small",children:"Your private COURT KINGZ profile, virtual Coins and verified Rocket Ladder achievements."}),
    failed ? a.jsxs("div",{role:"alert",children:[a.jsx("p",{children:"Player Hub couldn’t load."}),
      a.jsx("button",{type:"button",className:"mb-btn is-ghost",onClick:()=>{setFailed(false);retry(n=>n+1);},children:"Try again"})]})
      : !data ? a.jsx("p",{role:"status",children:"Loading Player Hub…"})
      : a.jsxs("div",{className:"ckph-grid",children:[
        card("My Profile",a.jsxs("div",{className:"ckph-profile",children:[
          a.jsx("span",{className:"ckph-initials","aria-hidden":true,children:initials}),
          a.jsxs("div",{children:[a.jsx("p",{className:"ckph-name",children:profile.username?"@"+profile.username:"COURT KINGZ member"}),
            small(profile.memberSince?"Member since "+blaHubDate(profile.memberSince):"Membership date unavailable")]}),
        ]})),
        card("My Coins",wallet.status==="open"?a.jsxs(a.Fragment,{children:[
          a.jsxs("dl",{className:"ckph-wallet",children:[item("Available balance",blaTkF(wallet.balance)),item("Lifetime earned",blaTkF(wallet.earned)),item("Coins spent",blaTkF(wallet.spent))]}),
          small("Virtual Coins · No cash value."),
          a.jsxs("details",{children:[a.jsx("summary",{children:"Recent Coin activity"}),wallet.recent.length
            ? a.jsx("ul",{className:"ckph-history",children:wallet.recent.map((event,i)=>a.jsxs("li",{children:[
              a.jsx("span",{children:BLA_TX_NAMES[event.type]||"Coin activity"}),
              a.jsx("b",{children:amount(event.amount)}),
              small((event.date?blaHubDate(event.date)+" · ":"")+"Balance "+blaTkF(event.balance))
            ]},i))})
            : small("No recent Coin activity.")]})
        ]}):small(wallet.status==="unopened"?"Your Coins wallet has not been opened.":"Coins are not available in Player Hub.")),
        card("Trophy Room",rocket?a.jsxs(a.Fragment,{children:[
          a.jsxs("p",{className:"ckph-progress",children:[rocket.completed," of ",rocket.total," verified Rocket Ladder achievements"]}),
          rocket.achievements.length?a.jsx("ul",{className:"ckph-achievements",children:rocket.achievements.map(row=>a.jsxs("li",{children:[
            a.jsx("b",{children:row.name}),row.achievedOn?small(blaHubDate(row.achievedOn)):null
          ]},row.level))}):small("No verified Rocket Ladder achievements yet.")
        ]}):small("Rocket Ladder achievements are not available in Player Hub.")),
        card("My Locker Room",small("Saved outfits and collections are not connected in this read-only release."))
      ]})
  ]});
}
