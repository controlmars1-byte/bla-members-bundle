import {easternDay, observeEasternMidnight} from './slate.mjs';
const timeText = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const dateText = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',weekday:'short'});
const marketText = {PTS:'Points',REB:'Rebounds',AST:'Assists','3PM':'Made threes',PRA:'Points + rebounds + assists',
 PA:'Points + assists',PR:'Points + rebounds',RA:'Rebounds + assists',FGM:'Field goals made','2PM':'Made two-pointers',DD:'Double-double'};
const target=r=>r.side==='yes'?'Yes':r.side==='at-least'?r.line+'+':(r.side==='over'?'Over ':'Under ')+r.line;

function followingDay(key){
 return new Date(Date.parse(key+'T00:00:00Z')+86400000).toISOString().slice(0,10);
}
function viewFor(slate,date){
 return [slate?.today,slate?.tomorrow].find(x=>x?.date===date);
}
/** No actions or catalog requirements: display verified market notes only. */
export function createDatedPropsUI({React:S,jsx:h,jsxs:j,api}){
 return function DatedProps({renderLegacy}){
  const [dayChoice,choose]=S.useState('today');
  const [now,setNow]=S.useState(Date.now);
  const [result,setResult]=S.useState(null);
  const [failed,setFailed]=S.useState(false);
  const today=easternDay(now), tomorrow=followingDay(today), current=dayChoice==='today'?today:tomorrow;
  S.useEffect(()=>{
   let disposed=false,inFlight=false,queued=false;
   const refresh=async(recheckAtBoundary=false)=>{
    setNow(Date.now());
    if(disposed||document.hidden)return;
    if(inFlight){queued||=recheckAtBoundary;return;}
    inFlight=true;
    try{
     const value=await api('props/dated-slate','GET');
     if(!disposed){setResult(value);setFailed(false);}
    }catch{if(!disposed){setResult(null);setFailed(true);}}
    finally{inFlight=false;if(queued){queued=false;void refresh();}}
   };
   const boundary=observeEasternMidnight(()=>refresh(true));
   const wake=()=>{boundary.recheck();refresh();};
   document.addEventListener('visibilitychange',wake);
   const network=window.setInterval(refresh,60000);
   refresh();
   return()=>{disposed=true;boundary.stop();window.clearInterval(network);document.removeEventListener('visibilitychange',wake);};
  },[]);
  // The already loaded Tomorrow rows become Today immediately, without waiting for fetch.
  const shown=viewFor(result,current), rows=(shown?.rows??[]).filter(r=>Date.parse(r.tipUTC)>now);
  S.useEffect(()=>{
   const deadlines=rows.flatMap(r=>[Date.parse(r.tipUTC),r.odds==null?NaN:r.quoteExpiresAt]).filter(x=>Number.isFinite(x)&&x>now);
   if(!deadlines.length)return;
   const timer=window.setTimeout(()=>setNow(Date.now()),Math.max(1,Math.min(...deadlines)-Date.now()));
   return()=>window.clearTimeout(timer);
  },[now,result,current]);
  const label=dayChoice==='today'?'Today’s Props':'Tomorrow’s Props';
  const date=dateText.format(new Date(current+'T12:00:00Z'));
  return j('section',{className:'mbk mbk-daily','aria-label':'Dated props','data-testid':'dated-props',children:[
   j('div',{className:'bla-ps',role:'group','aria-label':'US Eastern props dates',children:[
    h('button',{type:'button','aria-pressed':dayChoice==='today',className:'bla-ps-b'+(dayChoice==='today'?' is-on':''),onClick:()=>choose('today'),children:'Today’s Props'}),
    h('button',{type:'button','aria-pressed':dayChoice==='tomorrow',className:'bla-ps-b'+(dayChoice==='tomorrow'?' is-on':''),onClick:()=>choose('tomorrow'),children:'Tomorrow’s Props'})
   ]}),
   h('h4',{className:'mb-subhead','data-testid':'dated-props-label',children:label+' · '+date+' · US Eastern'}),
   rows.length?h('ul',{className:'mbk-games','data-testid':'dated-props-main',children:rows.map(r=>{
    const odds=typeof r.odds==='number'&&r.quoteExpiresAt>now?r.odds:null;
    return j('li',{className:'mbk-game','data-testid':'dated-props-line',children:[
     h('b',{children:r.player+' · '+(marketText[r.market]??r.market)+' · '+target(r)}),
     h('p',{className:'mbk-small',children:r.game+' · '+timeText.format(new Date(r.tipUTC))}),
     h('p',{className:'mbk-small',children:odds===null?r.book+' · Odds unavailable':r.book+' · '+odds.toFixed(2)+' decimal · Checked '+timeText.format(new Date(r.verifiedAt))})
    ]},[r.gameId,r.playerId,r.market,r.side,r.line,r.book].join('|'));
   })}):h('p',{className:'mb-small','data-testid':'dated-props-empty',role:'status',
     children:failed?'Verified main lines are temporarily unavailable.':!result?'Checking verified main lines…':result.sourceConfigured===false?'No approved main-market data source is connected.':'No verified main lines or prices are available for this date.'}),
   dayChoice==='today'&&typeof renderLegacy==='function'?renderLegacy(today,now):null
  ]});
 };
}
