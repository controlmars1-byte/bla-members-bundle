import {mountTvPairing} from '../tv-pairing/client.mjs';
import {liveTrackerTargetReached,parseTrackerQuickEntry,resolveTrackerQuickPlayer} from './quick.mjs';
import {espnTrackerPlayers, normalizePersonalTvEntry, personalTvProgress, trackedGameStatus} from './stats.mjs';
const tvMarketCodes=Object.freeze({
 PTS:'PTS',REB:'REB',AST:'AST',STL:'STL',BLK:'BLK',FG3M:'FG3M',FG2M:'FG2M',FG2A:'FG2A',DD:'DD',PR:'PR',PA:'PA',RA:'RA',PRA:'PRA',
 '2PM':'FG2M','2PA':'FG2A','3PM':'FG3M',POINTS:'PTS',REBOUNDS:'REB',ASSISTS:'AST',
});
export function parseTvPick(pick){
 if(!pick||typeof pick.player!=='string')return null;
 const playerName=pick.player.trim();
 const marketRaw=String(pick.market||'').trim();
 const code=tvMarketCodes[marketRaw.toUpperCase()]||null;
 const lineNum=Number(pick.lineNum??String(pick.line||'').replace(/[^0-9.]/g,''));
 const side=pick.side==='under'?'under':pick.side==='at-least'||/\+$/.test(String(pick.line||'').trim())?'at-least':'over';
 if(code&&Number.isFinite(lineNum)){
  const entry=normalizePersonalTvEntry({gameId:'900000001',playerId:'1',market:code,side:code==='DD'?'at-least':side,line:code==='DD'?2:lineNum});
  if(entry)return {playerName,market:entry.market,side:entry.side,line:entry.line};
 }
 const prop=/^(?:double[ -]double|dd)$/i.test(marketRaw)?'double-double':String(pick.line||'').trim()+' '+marketRaw;
 return parseTrackerQuickEntry(playerName+' · '+prop);
}
export function tvPickGame(pick, live){
 const tipMs=Date.parse(pick?.tip);
 if(Number.isFinite(tipMs)){
  const timed=live.filter(g=>Math.abs(Date.parse(g.start)-tipMs)<=120000);
  if(timed.length===1)return timed[0];
 }
 const hint=String(pick?.game||'').toUpperCase();
 if(!hint)return null;
 const named=live.filter(g=>hint.includes(String(g.away||'').toUpperCase())&&hint.includes(String(g.home||'').toUpperCase()));
 return named.length===1?named[0]:null;
}
export {espnTrackerPlayers};
export const trackerPage='/live?my-tracker=1#/live';
const markets=Object.freeze({PTS:'Points',REB:'Rebounds',AST:'Assists',BLK:'Blocks',STL:'Steals',FG3M:'Three-pointers made',FG2M:'Two-pointers made',FG2A:'Two-point attempts',DD:'Double-double',PR:'Points + rebounds',PA:'Points + assists',RA:'Rebounds + assists',PRA:'Points + rebounds + assists'});
const sides=Object.freeze({over:'Over',under:'Under','at-least':'At least'});
const messages={invalid:'Invalid entry','waiting-for-feed':'Waiting for verified stats','waiting-for-player':'Waiting for player stats','did-not-play':'Final: did not play',met:'Final: target reached','not-met':'Final: target not reached',equal:'Final: exactly on the line',tracking:'Live'};
const date = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value)) : '';
const title = game => game ? [game.away+' at '+game.home,date(game.start)].filter(Boolean).join(' · ') : '';
const caption=entry=>entry.market==='DD'?'Double-double':[`${sides[entry.side]??''} ${entry.line}`,markets[entry.market]].filter(Boolean).join(' ');
const formatActual=(entry,actual)=>entry.market==='DD'?`${actual} categories with 10+`:`${actual} so far`;

export function trackerCircle(entry,row,now=Date.now()){
 const actual=Number.isInteger(row?.actual)&&row.actual>=0?row.actual:null;
 const phase=row?.phase;
 const source=['balldontlie','espn'].includes(row?.source);
 const fresh=phase==='final'||(Number.isFinite(Date.parse(row?.observedAt))&&now-Date.parse(row.observedAt)<=30000&&now-Date.parse(row.observedAt)>=-5000);
 if(!source||actual===null||!fresh||!Number.isFinite(entry?.line))return {count:null,tone:'pending',label:'Waiting for verified stats'};
 if(phase==='final'){
  if(row?.state==='met')return {count:actual,tone:'hit',label:'Final: target reached'};
  if(row?.state==='not-met')return {count:actual,tone:'miss',label:'Final: target not reached'};
  return {count:actual,tone:'pending',label:row?.state==='equal'?'Final: exactly on the line':'Final: unverified'};
 }
 const hit=phase==='live'&&(entry.side==='at-least'&&actual>=entry.line||entry.side==='over'&&actual>entry.line);
 return {count:actual,tone:hit?'hit':'pending',label:hit?'Live: target reached':'Live: tracking'};
}
export function liveTrackerProjection(entries,provider,slate,observedAt,now=Date.now()){
 const result=new Map();
 for(const entry of entries){
  const upstream=provider?.get(entry.id);
  if(upstream?.source==='balldontlie'&&upstream.actual!=null){result.set(entry.id,upstream);continue;}
  const g=slate.find(value=>String(value.id)===entry.gameId),phase=trackedGameStatus(g);
  const validTime=Number.isFinite(observedAt)&&now-observedAt<=30000&&now-observedAt>=-5000;
  if(g&&(phase==='final'||phase==='live'&&validTime)&&Array.isArray(g.trackerPlayers)){
   const progress=personalTvProgress(entry,{gameId:String(g.id),state:phase,players:g.trackerPlayers});
   if(progress.actual!==null||progress.state==='did-not-play'){
    result.set(entry.id,{...progress,id:entry.id,phase,source:progress.actual===null?null:'espn',
     observedAt:Number.isFinite(observedAt)?new Date(observedAt).toISOString():null});
    continue;
   }
  }
  if(upstream)result.set(entry.id,upstream);
 }
 return result;
}
export function selectedTvPicks(rows){
 if(!Array.isArray(rows))return [];
 return rows.flatMap(p=>{
  if(!p||!['watch','pick'].includes(p.src)||p.ticked===false||
     typeof p.key!=='string'||typeof p.player!=='string'||!p.player.trim()||
     typeof p.line!=='string'||!p.line.trim()||typeof p.market!=='string'||!p.market.trim())return [];
  return [{id:p.key,player:p.player.trim(),line:p.line.trim(),market:p.market.trim(),source:p.src==='watch'?'AI Watching':'Today’s Picks'}];
 });
}
const tvGroups=[['tracker','My Tracker'],['mine','My Bets'],['tiffany','Tiffany’s Bets']];
export function createPersonalTrackerUI({React:S,jsx:h,jsxs:j,api,useLive,getLineup,tvUrl}) {
 const TvTrackerContext=S.createContext(null);
 const style=()=>h('link',{rel:'stylesheet',href:'/tv-tracker/ui.css'});
 const option=(value,label)=>h('option',{value,children:label},value);
 const call=(method,body)=>api('tv/personal-tracker',method,body);
 const safeError=error=>error?.status===403?'My Tracker is available to COURT KINGZ members.':
  error?.status===409?'Tracker is full or storage is not ready. Try again shortly.':'Could not update My Tracker. Please try again.';
 function useEntries(){
  const [entries,set]=S.useState([]),[loaded,ready]=S.useState(false),[error,setError]=S.useState('');
  S.useEffect(()=>{
   let stopped=false;
   function refresh(){
    call('GET').then(result=>{if(!stopped){set(result.entries);ready(true);setError('')}})
      .catch(error=>{if(!stopped)setError(safeError(error))});
   }
   refresh();
   window.addEventListener('focus',refresh);
   window.addEventListener('ck:tracker-refresh',refresh);
   return()=>{stopped=true;window.removeEventListener('focus',refresh);window.removeEventListener('ck:tracker-refresh',refresh)};
  },[]);
  return {entries,loaded,error,set};
 }
 // No catalog gate: saved personal targets and their verified progress are separate.
 function useProgress(entries,enabled){
  const key=entries.map(e=>e.id).join(','), [value,put]=S.useState(null);
  S.useEffect(()=>{
   if(!enabled||!key)return;
   let stopped=false,running=false,timer=null;
   const later=()=>{if(!stopped&&!document.hidden)timer=window.setTimeout(refresh,12000)};
   async function refresh(){
    window.clearTimeout(timer);
    if(stopped||running||document.hidden)return;
    running=true;
    try{
     const data=await api('tv/personal-tracker/progress','GET');
     if(!stopped)put({key,at:Date.now(),rows:new Map((Array.isArray(data?.rows)?data.rows:[]).map(row=>[row.id,row]))});
    }catch{if(!stopped)put({key,rows:new Map()})}
    finally{running=false;later();}
   }
   refresh();
   document.addEventListener('visibilitychange',refresh);
   return()=>{stopped=true;window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh)};
  },[key,enabled]);
  return enabled&&value?.key===key&&Date.now()-value.at<=30000?value.rows:null;
 }
 function rows(entries,slate,provider,list){
  return entries.map(entry=>{
   const game=slate.find(game=>String(game.id)===entry.gameId), player=game?.trackerPlayers?.find(p=>p.id===entry.playerId);
   const progress=provider?.get(entry.id)??{actual:null,state:'waiting-for-feed'};
   const state=progress.phase??trackedGameStatus(game);
   const reached=liveTrackerTargetReached(entry,progress);
   const status=reached?'Live: target reached · not final':state==='pregame'?'Not started':state==='unavailable'?'Waiting for verified game data':messages[progress.state];
   const boxScore=state==='live'||state==='final' ? (game?.awayScore!=null&&game?.homeScore!=null?`${game.away} ${game.awayScore} · ${game.home} ${game.homeScore}`:null):null;
   return j('li',{'data-tracker-tone':reached?'reached-live':undefined,children:[
    h('strong',{children:player?.name||entry.playerLabel||entry.title||'Player '+entry.playerId}),
    h('span',{children:caption(entry)}),
    h('small',{children:boxScore||title(game)||entry.gameLabel||'Game '+entry.gameId}),
    h('small',{className:reached?'ck-my-tv-reached':undefined,children:status||'Waiting for stats'}),
    progress.actual!=null&&state!=='unavailable'?h('b',{title:progress.source==='balldontlie'?'BALLDONTLIE box score':undefined,children:state!=='final'?formatActual(entry,progress.actual):entry.market==='DD'?formatActual(entry,progress.actual):`Final stat: ${progress.actual}`}):null,
    list?.(entry)]},entry.id);
  });
 }
 function SharedTv({children,picks}){
  const {slate,lastUpdated}=useLive(),state=useEntries(),remote=useProgress(state.entries,true),[group,setGroup]=S.useState('tracker');
  const provider=liveTrackerProjection(state.entries,remote,slate,lastUpdated);
  return h(TvTrackerContext.Provider,{value:{...state,provider,group,setGroup,picks,slate,lastUpdated},children});
 }
 function PhonePicks(){
  const ref=S.useRef(null);
  S.useEffect(()=>mountTvPairing(ref.current),[]);
  return j(S.Fragment,{children:[h('link',{rel:'stylesheet',href:'/tv-pairing/pair.css'}),h('section',{ref,hidden:true,'aria-label':'Phone picks'})]});
 }
 function Groups({picks,tiffany}){
  const state=S.useContext(TvTrackerContext),id=S.useId();
  if(!state)return null;
  const {group,setGroup}=state,selected=selectedTvPicks(picks);
  const label=tvGroups.find(x=>x[0]===group)?.[1]||'My Tracker';
  function key(e,index){
   let next=e.key==='ArrowRight'?(index+1)%tvGroups.length:e.key==='ArrowLeft'?(index+tvGroups.length-1)%tvGroups.length:e.key==='Home'?0:e.key==='End'?tvGroups.length-1:null;
   if(next===null)return;
   e.preventDefault();setGroup(tvGroups[next][0]);
   e.currentTarget.parentElement?.querySelectorAll('[role=tab]')[next]?.focus();
  }
  return j('section',{className:'ck-tv-groups','aria-label':'TV Mode prop lists',children:[
   h('div',{className:'ck-tv-tablist',role:'tablist','aria-label':'Prop list',children:tvGroups.map(([k,name],index)=>h('button',{
    type:'button',role:'tab',id:id+'-'+k,tabIndex:group===k?0:-1,'aria-selected':group===k,'aria-controls':id+'-panel',
    onClick:()=>setGroup(k),onKeyDown:e=>key(e,index),children:name},k))}),
   h(PhonePicks,{}),
   h('div',{id:id+'-panel',role:'tabpanel','aria-labelledby':id+'-'+group,'aria-label':label,children:
    group==='tracker'?h(Ticker,{}):group==='tiffany'?tiffany:
     selected.length?h('ul',{className:'ck-tv-saved-picks','aria-label':'Picks you selected',children:selected.map(p=>j('li',{children:[
      h('strong',{children:p.player}),h('span',{children:p.line+' '+p.market}),h('small',{children:p.source})]},p.id))}):
      h('p',{className:'ck-tv-group-empty',children:'Nothing selected from AI Watching or Today’s Picks on this device yet.'})})]});
 }
 function Ticker(){
  const state=S.useContext(TvTrackerContext);
  if(!state?.entries.length)return null;
  return j('section',{className:'ck-tv-private-ticker','aria-label':'Private My Tracker props','data-testid':'ck-tv-private-ticker',children:[
   h('strong',{children:'My Tracker · Private'}),
   h('ul',{children:state.entries.map(entry=>{
    const mark=trackerCircle(entry,state.provider?.get(entry.id));
    return j('li',{'data-tone':mark.tone,children:[
     h('span',{children:(entry.playerLabel||'Player '+entry.playerId)+' · '+caption(entry)}),
     h('span',{className:'ck-tv-count-circle','aria-label':mark.label+(mark.count===null?'':` · ${mark.count}`),children:mark.count===null?'–':mark.count})
    ]},entry.id);
   })})]});
 }
 function Arena(){
  const state=S.useContext(TvTrackerContext);
  if(!state?.entries.length||state.group!=='tracker')return null;
  const {entries,provider}=state, cards=entries.map(entry=>({entry,mark:trackerCircle(entry,provider?.get(entry.id))}));
  const hits=cards.filter(x=>x.mark.tone==='hit').length;
  return j('section',{className:'ck-tv-private-arena','aria-label':'My Tracker court-side','data-testid':'ck-tv-private-arena',children:[
   j('header',{children:[h('strong',{children:'My Tracker'}),h('small',{role:'status',children:`${hits}/${entries.length} targets reached`})]}),
   h('ul',{children:cards.map(({entry,mark})=>j('li',{'data-tone':mark.tone,children:[
    h('span',{className:'ck-tv-count-circle','aria-label':mark.label+(mark.count===null?'':` · ${mark.count}`),children:mark.count===null?'–':mark.count}),
    j('div',{children:[h('strong',{children:entry.playerLabel||'Player '+entry.playerId}),h('small',{children:caption(entry)})]})
   ]},entry.id))})]});
 }
 function PropRings({onSelect,activeId,liveLegs=[]}){
  const state=S.useContext(TvTrackerContext);
  if(!state)return null;
  const {group,slate,provider,entries,lastUpdated,picks}=state;
  const observed=Number.isFinite(lastUpdated)&&Date.now()-lastUpdated<=30000&&lastUpdated<=Date.now()+5000;
  const live=slate.filter(game=>trackedGameStatus(game)==='live');
  let cards=[];
  if(group==='tracker')cards=entries.filter(e=>live.some(g=>String(g.id)===e.gameId)).map(e=>({
   id:e.id,gameId:e.gameId,name:e.playerLabel||'Player '+e.playerId,prop:caption(e),...trackerCircle(e,provider?.get(e.id))}));
  if(group==='mine'&&observed){
   const canon=x=>String(x||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
   for(const p of (Array.isArray(picks)?picks:[])){
    if(!p||!['watch','pick'].includes(p.src)||p.ticked===false)continue;
    const parsed=parseTvPick(p);
    const game=parsed?tvPickGame(p,live):null;
    if(!parsed||!game||!Array.isArray(game.trackerPlayers))continue;
    const hits=game.trackerPlayers.filter(x=>canon(x.name)===canon(parsed.playerName)&&[game.home,game.away].includes(x.team));
    if(hits.length!==1)continue;
    const player=hits[0], entry={...parsed,gameId:String(game.id),playerId:player.id};
    const progress=personalTvProgress(entry,{gameId:entry.gameId,state:'live',players:game.trackerPlayers});
    cards.push({id:p.key,gameId:entry.gameId,name:parsed.playerName,prop:caption(entry),...trackerCircle(entry,{...progress,phase:'live',source:'espn',observedAt:new Date(lastUpdated).toISOString()})});
   }
  }
  if(group==='tiffany')cards=liveLegs.filter(x=>x.slips?.some(q=>q.slip?.kind==='PICK'&&!String(q.slip.id).startsWith('Ai · Ladder day '))).map(x=>{
   const count=observed&&Number.isFinite(x.r.value)?x.r.value:null;
   const hit=count!==null&&Number.isFinite(x.leg.target)&&count>=x.leg.target;
   return {id:x.key,gameId:x.game.id,name:x.r.player||x.leg.name,prop:x.leg.label,count,tone:hit?'hit':'pending',label:hit?'Live: target reached':count===null?'Waiting for verified stats':'Live: tracking'};
  });
  const label=tvGroups.find(x=>x[0]===group)?.[1]||'My Tracker';
  return j('section',{className:'ck-tv-neon-props','aria-label':label+' live prop circles','data-testid':'ck-tv-neon-props',children:[
   h('strong',{children:'Live player props'}),
   cards.length?h('ul',{children:cards.map(c=>h('li',{children:j('button',{type:'button','data-tv-nav':'1','data-tone':c.tone,'aria-pressed':String(c.gameId)===String(activeId),'aria-label':c.name+' · '+c.prop+' · '+c.label+(c.count===null?'':' · '+c.count),onClick:()=>onSelect?.(c.gameId),children:[
    h('span',{className:'ck-tv-neon-ring',children:c.count===null?'–':c.count}),h('b',{children:c.name}),h('small',{children:c.prop})
   ]})},c.id))}):h('p',{children:'No live props to show in '+label+'.'})
  ]});
 }
 function Strip(){
  const {slate}=useLive(), state=S.useContext(TvTrackerContext), [open,setOpen]=S.useState(false), panelId=S.useId();
  if(!state)return null;
  const {entries,loaded,error,provider}=state;
  return j('section',{className:'ck-my-tv-strip','aria-label':'My Tracker',children:[style(),
   h('button',{type:'button',className:'ck-my-tv-toggle','aria-expanded':open,'aria-controls':panelId,
     onClick:()=>setOpen(value=>!value),children:loaded?`My Tracker (${entries.length})`:'My Tracker'}),
   open?j('div',{id:panelId,className:'ck-my-tv-panel',children:[
    h('p',{children:'Private tracking only. Separate from Tiffany AI and app entries.'}),
    h('a',{href:trackerPage,target:'_blank',rel:'noopener',children:'Add or manage entries'}),
    entries.length?h('ul',{children:rows(entries,slate,provider)}):h('p',{children:error||(!loaded?'Loading saved entries…':'No personal entries yet.')})]}):null]});
 }
 function Page(){
  const {slate,loading,lastUpdated}=useLive(), {entries,loaded,error,set}=useEntries();
  const remote=useProgress(entries,true),provider=liveTrackerProjection(entries,remote,slate,lastUpdated);
  const [g,G]=S.useState(''),[p,P]=S.useState(''),[m,M]=S.useState(''),[s,D]=S.useState(''),[l,L]=S.useState('');
  const [roster,Players]=S.useState(null),[lookup,Lookup]=S.useState(''),[busy,Busy]=S.useState(false),[message,Message]=S.useState('');
  const [quick,Quick]=S.useState(''),[quickMessage,QuickMessage]=S.useState(''),[finding,Finding]=S.useState(false);
  const revision=S.useRef(0), latestSlate=S.useRef(slate);
  latestSlate.current=slate;
  const game=slate.find(x=>String(x.id)===g);
  const livePlayers=Array.isArray(game?.trackerPlayers)?game.trackerPlayers:[];
  const currentRoster=roster?.gameId===g?roster.players:null;
  const players=[...new Map([...(currentRoster??[]),...livePlayers].map(x=>[x.id,x])).values()].sort((a,b)=>a.name.localeCompare(b.name));
  const player=players.find(x=>x.id===p);
  S.useEffect(()=>{
   let cancelled=false;
   if(game?.id&&!livePlayers.length&&!currentRoster){
    getLineup(game).then(v=>{if(!cancelled){Players({gameId:g,players:v});Lookup(v.length?'':'No players listed for this game yet.')}})
     .catch(()=>{if(!cancelled)Lookup('Could not load players. Select the game again to retry.')});
   }
   return()=>{cancelled=true};
  },[g,game?.id,livePlayers.length>0,currentRoster!==null]);
  S.useEffect(()=>()=>{revision.current++},[]);
  function stopFind(){revision.current++;Finding(false);QuickMessage('');}
  async function fillQuick(){
   if(finding||busy||!loaded)return;
   const parsed=parseTrackerQuickEntry(quick);
   if(!parsed){QuickMessage('Enter a full player name and an exact supported prop, or use the fields below.');return;}
   const request=++revision.current;
   Finding(true);QuickMessage('Finding an exact roster match…');
   const pick=await resolveTrackerQuickPlayer(parsed.playerName,slate,getLineup,{stopped:()=>request!==revision.current})
    .catch(()=>({reason:'use-selectors'}));
   if(request!==revision.current)return;
   Finding(false); M(parsed.market);D(parsed.side);L(String(parsed.line));
   const chosen=latestSlate.current.find(x=>String(x.id)===pick.gameId);
   if(pick.reason==='exact'&&['pregame','live'].includes(trackedGameStatus(chosen))){
    G(pick.gameId);P(pick.playerId);Players({gameId:pick.gameId,players:pick.players});Lookup('');
    QuickMessage('Review the matched player, game and line before adding.');
   }else{
    G('');P('');Players(null);Lookup('');
    QuickMessage('The game and player could not be matched uniquely. Select them below.');
   }
  }
  const useSide=m==='DD'?'at-least':s, useLine=m==='DD'?2:l===''?NaN:Number(l);
  const valid=game&&player&&normalizePersonalTvEntry({gameId:g,playerId:p,market:m,side:useSide,line:useLine});
  async function submit(e){
   e.preventDefault();
   if(busy||finding||!valid||!loaded)return;
   Busy(true);Message('');
   try{
    const {entry}=await call('POST',{...valid,playerLabel:player.name,gameLabel:title(game)});
    set(old=>[entry,...old.filter(x=>x.id!==entry.id)]);
    P('');M('');D('');L('');Quick('');QuickMessage('');Message('Added to your private TV Mode tracker.');
   }catch(error){Message(safeError(error))}
   finally{Busy(false)}
  }
  async function remove(entry){
   if(busy)return;
   Busy(true);Message('');
   try{const {entries}=await call('DELETE',{id:entry.id});set(entries);Message('Removed from My Tracker.')}
   catch(error){Message(safeError(error))}
   finally{Busy(false)}
  }
  const required=(label,props,options)=>j('label',{children:[label,h('select',{...props,'aria-label':label,required:true,children:options})]});
  return j('main',{className:'ck-my-tracker','data-testid':'my-tv-tracker',children:[
   style(),j('nav',{children:[h('a',{href:'/dashboard#/',children:'Clubhouse'}),h('a',{href:'/dashboard#/?member=court-kings',children:'Court Kings'}),h('a',{href:tvUrl,children:'Open TV Mode'})]}),
   h('h1',{children:'My Tracker'}),
   h('p',{children:'Track bets you’ve already placed. This list is private and only appears in your TV Mode. It does not place bets or affect your Coins, balance, or Tiffany AI picks.'}),
   j('div',{className:'ck-tracker-quick',children:[
    j('label',{children:['Quick entry',h('input',{value:quick,placeholder:'Example Player · 2+ threes',maxLength:170,
      disabled:busy||!loaded,'aria-describedby':'ck-tracker-quick-hint',
      onChange:e=>{stopFind();Quick(e.target.value);},
      onKeyDown:e=>{if(e.key==='Enter'){e.preventDefault();void fillQuick()}}})]}),
    h('button',{type:'button',onClick:fillQuick,disabled:finding||busy||!loaded||!quick.trim(),children:'Find player and fill'}),
    h('small',{id:'ck-tracker-quick-hint','aria-live':'polite',children:quickMessage||'Full player name · exact prop. You still review before adding.'})]}),
   h('form',{onSubmit:submit,children:j('fieldset',{disabled:busy||!loaded,children:[
    h('legend',{children:'Add an entry · all fields required'}),
    required('Game',{value:g,onChange:e=>{stopFind();G(e.target.value);P('');Players(null);Lookup('')}},[option('',loading?'Loading games…':'Select a game'),...slate.filter(x=>x.id).map(x=>option(String(x.id),title(x)))]),
    required('Player',{value:p,disabled:!game||!players.length,onChange:e=>{stopFind();P(e.target.value)}},[option('',!g?'Choose a game first':players.length?'Select a player':'Loading players…'),...players.map(x=>option(x.id,x.name+(x.team?' · '+x.team:'')))]),
    lookup&&!players.length?h('small',{children:lookup}):null,
    required('Stat',{value:m,onChange:e=>{stopFind();M(e.target.value);D('');L('')}},[option('','Select a stat'),...Object.entries(markets).map(([k,v])=>option(k,v))]),
    required('Target type',{value:useSide,onChange:e=>{stopFind();D(e.target.value)},disabled:m==='DD'},[option('','Select a target type'),...Object.entries(sides).map(([k,v])=>option(k,v))]),
    j('label',{children:[m==='DD'?'Categories with 10+':'Stat line',h('input',{required:true,type:'number',inputMode:'decimal',min:0,max:300,step:s==='at-least'?1:0.5,value:m==='DD'?2:l,readOnly:m==='DD',onChange:e=>{stopFind();L(e.target.value)}})]}),
    h('button',{type:'submit',disabled:!valid||busy||finding||!loaded,children:'Add to TV Mode'})]})}),
   h('p',{role:'status',children:message||error}),
   h('h2',{children:'Saved entries'}),
   entries.length?h('ul',{children:rows(entries,slate,provider,entry=>h('button',{type:'button',disabled:busy,onClick:()=>remove(entry),children:'Remove'}))}):h('p',{children:loaded?'No personal entries yet.':'Loading saved entries…'})]});
 }
 return {Page,Strip,SharedTv,Arena,Ticker,Groups,PropRings};
}
