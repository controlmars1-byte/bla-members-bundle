// COURT KINGZ Boost Points leaderboard and Top-3 featured prop room.
function blaLeaderboard({admin=false}) {
  const [period,setPeriod]=S.useState("season"),[which,setWhich]=S.useState("current");
  const [data,setData]=S.useState(null),[error,setError]=S.useState(""),[busy,setBusy]=S.useState(false);
  const [featured,setFeatured]=S.useState(""),[selection,setSelection]=S.useState("");
  const load=()=>Te("lb?period="+encodeURIComponent(period)+"&key="+encodeURIComponent(which==="previous"?"previous":"")).then(d=>{setData(d);setError("");setFeatured(d.featuredGame&&d.featuredGame.game||"");setSelection(d.availableSelections&&d.availableSelections[0]&&d.availableSelections[0].selectionKey||"");}).catch(e=>setError(e&&e.message||"Leaderboard could not load."));
  S.useEffect(()=>{load();},[period,which]);
  const act=async(path,payload,ok)=>{
    setBusy(true);setError("");
    try{await Te(path,"POST",payload);await load();if(ok){}}
    catch(e){setError(e&&e.message||"The action could not be completed.");}
    finally{setBusy(false);}
  };
  const points=n=>Number(n||0).toLocaleString("en-AU",{maximumFractionDigits:0});
  const date=t=>{try{return new Date(t).toLocaleDateString("en-AU",{timeZone:"Australia/Melbourne",day:"numeric",month:"short"});}catch(e){return"";}};
  if(!data)return a.jsx("section",{className:"lb-wrap","data-testid":"boost-leaderboard",children:a.jsx("p",{role:error?"alert":"status",children:error||"Loading Boost Points leaderboard…"})});
  const ranks=data.rows||[],proposals=data.proposals||[],markets=data.tiffanyMarkets||[];
  return a.jsxs("section",{className:"lb-wrap","data-testid":"boost-leaderboard",children:[
    a.jsxs("header",{className:"lb-head",children:[
      a.jsxs("div",{children:[a.jsx("h2",{children:"COURT KINGZ LEADERBOARD"}),a.jsx("p",{children:"Ranked by Boost Points earned — never by Coins."})]}),
      a.jsxs("div",{className:"lb-controls",children:[
        a.jsx("select",{value:period,onChange:e=>setPeriod(e.target.value),"aria-label":"Leaderboard period",children:[["day","Daily"],["week","Weekly"],["month","Monthly"],["season","Season"]].map(([v,l])=>a.jsx("option",{value:v,children:l},v))}),
        a.jsx("select",{value:which,onChange:e=>setWhich(e.target.value),"aria-label":"Leaderboard time window",children:[a.jsx("option",{value:"current",children:"Current period"}),a.jsx("option",{value:"previous",children:"Previous completed period"})]})
      ]})
    ]}),
    a.jsxs("div",{className:"lb-period",children:[data.periodLabel," · ",data.periodStart," to ",data.periodEnd," (Melbourne time)",data.closed?" · FINAL":" · LIVE"]}),
    ranks.length?a.jsx("div",{className:"lb-rankings",children:ranks.map(row=>a.jsxs("article",{className:"lb-row"+(row.rank<=3?" is-top":""),"data-rank":row.rank,children:[
      a.jsx("span",{className:"lb-rank-num",children:"#"+row.rank}),
      a.jsx("span",{className:"lb-avatar",children:row.initials}),
      a.jsxs("div",{className:"lb-member",children:[a.jsx("b",{children:row.username}),row.award?a.jsx("small",{children:row.award}):null]}),
      a.jsxs("div",{className:"lb-points",children:[a.jsx("b",{children:points(row.points)}),a.jsx("small",{children:"BP earned"})]}),
      a.jsxs("div",{className:"lb-meta",children:[a.jsx("span",{children:"Lifetime "+points(row.lifetimePoints)+" BP"}),a.jsx("span",{children:row.winPct===null?"Virtual win rate —":"Virtual win rate "+row.winPct+"%"}),a.jsx("span",{children:row.streak?"Streak "+row.streak:"No settled virtual streak"})]})
    ]},row.rank))}):a.jsx("p",{className:"lb-empty",children:"No eligible Boost Points have been earned in this period yet."}),
    a.jsxs("div",{className:"lb-room",children:[
      a.jsxs("div",{className:"lb-room-head",children:[a.jsx("h3",{children:"TOP 3 PROP ROOM"}),a.jsx("p",{children:"The completed period's top three may each submit one prop for the featured game. Selections must already be listed."})]}),
      data.admin?a.jsxs("div",{className:"lb-feature-admin",children:[
        a.jsx("label",{children:"Featured game"}),
        a.jsx("select",{value:featured,onChange:e=>setFeatured(e.target.value),children:[a.jsx("option",{value:"",children:"Choose a currently listed game"}),...(data.availableGames||[]).map(g=>a.jsx("option",{value:g,children:g},g))]}),
        a.jsx("button",{type:"button",disabled:busy||!featured,onClick:()=>act("lb/featured",{game:featured}),children:"Set featured game"}),
        data.featuredGame?a.jsx("button",{type:"button",className:"lb-clear",disabled:busy,onClick:()=>act("lb/featured",{clear:true}),children:"Clear"}):null
      ]}):null,
      data.featuredGame
        ? a.jsxs("div",{className:"lb-featured",children:[
            a.jsx("b",{children:"FEATURED GAME: "+data.featuredGame.game}),
            a.jsxs("div",{className:"lb-prop-columns",children:[
              a.jsxs("div",{className:"lb-prop-col",children:[
                a.jsx("h4",{children:"TOP 3 MEMBER PROPS"}),
                proposals.length?a.jsx("ul",{children:proposals.map(p=>a.jsxs("li",{children:[a.jsx("b",{children:p.member}),a.jsx("span",{children:p.selection.player+" · "+p.selection.side+" "+p.selection.lineNum+" "+p.selection.market}),a.jsx("small",{children:date(p.createdAt)})]},p.id))}):a.jsx("p",{children:"No member props submitted for this completed period."}),
                data.canPropose?a.jsxs("div",{className:"lb-submit",children:[
                  a.jsx("label",{children:"Choose a listed prop"}),
                  a.jsx("select",{value:selection,onChange:e=>setSelection(e.target.value),children:(data.availableSelections||[]).map(x=>a.jsx("option",{value:x.selectionKey,children:x.key+" · "+x.side+" "+x.lineNum+" "+x.market+" @ "+Number(x.odds).toFixed(2)},x.selectionKey))}),
                  a.jsx("button",{type:"button",disabled:busy||!selection,onClick:()=>act("lb/propose",{period:data.period,key:data.periodKey,selectionKey:selection}),children:busy?"Submitting…":"SUBMIT MY PROP"})
                ]}):a.jsx("p",{className:"lb-note",children:data.closed?"Only the selected period's top three can submit one prop each.":"The Top 3 prop room opens after this ranking period closes."})
              ]}),
              a.jsxs("div",{className:"lb-prop-col",children:[
                a.jsx("h4",{children:"TIFFANY_AI PICKS"}),
                markets.length?a.jsx("ul",{children:markets.map(x=>a.jsxs("li",{children:[a.jsx("b",{children:x.player}),a.jsx("span",{children:[x.side==="under"?"Under":"Over",x.lineNum,x.market].filter(v=>v!==undefined&&v!==null).join(" ")}),a.jsx("small",{children:Number(x.odds).toFixed(2)+" · "+(x.source||"Tiffany_AI")})]},x.id))}):a.jsx("p",{children:"No open Tiffany_AI markets for this featured game."})
              ]})
            ]})
          ]})
        :a.jsx("p",{className:"lb-empty",children:"An admin must select a featured game from currently listed props or open Tiffany_AI markets."})
    ]}),
    a.jsx("p",{className:"lb-footnote",children:"Top-three titles are privileges, not extra Boost Point awards. Real-money records and Coins balances are never used for ranking."}),
    error&&a.jsx("p",{className:"lb-error",role:"alert",children:error})
  ]});
}
