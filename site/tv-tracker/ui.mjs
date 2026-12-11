import {espnTrackerPlayers, normalizePersonalTvEntry, personalTvProgress, trackedGameStatus} from './stats.mjs';
export {espnTrackerPlayers};
export const trackerPage='/live?my-tracker=1#/live';
const markets=Object.freeze({PTS:'Points',REB:'Rebounds',AST:'Assists',BLK:'Blocks',STL:'Steals',FG3M:'Three-pointers made',FG2M:'Two-pointers made',FG2A:'Two-point attempts',DD:'Double-double',PR:'Points + rebounds',PA:'Points + assists',RA:'Rebounds + assists',PRA:'Points + rebounds + assists'});
const sides=Object.freeze({over:'Over',under:'Under','at-least':'At least'});
const messages={invalid:'Invalid entry','waiting-for-feed':'Waiting for verified stats','waiting-for-player':'Waiting for player stats','did-not-play':'Final: did not play',met:'Final: target reached','not-met':'Final: target not reached',equal:'Final: exactly on the line',tracking:'Live'};
const date = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value)) : '';
const title = game => game ? [game.away+' at '+game.home,date(game.start)].filter(Boolean).join(' · ') : '';
const caption=entry=>entry.market==='DD'?'Double-double':[`${sides[entry.side]??''} ${entry.line}`,markets[entry.market]].filter(Boolean).join(' ');
const formatActual=(entry,actual)=>entry.market==='DD'?`${actual} of 2 categories with 10+`:`${actual} so far`;

export function createPersonalTrackerUI({React:S,jsx:h,jsxs:j,api,useLive,tvUrl}) {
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
   return()=>{stopped=true;window.removeEventListener('focus',refresh)};
  },[]);
  return {entries,loaded,error,set};
 }
 function rows(entries,slate,list){
  return entries.map(entry=>{
   const game=slate.find(game=>String(game.id)===entry.gameId), player=game?.trackerPlayers?.find(p=>p.id===entry.playerId);
   const state=trackedGameStatus(game), progress=personalTvProgress(entry,{gameId:game&&String(game.id),players:game?.trackerPlayers,state});
   const status=state==='pregame'?'Not started':state==='unavailable'?'Waiting for game data':messages[progress.state];
   const boxScore=state==='live'||state==='final' ? (game.awayScore!=null&&game.homeScore!=null?`${game.away} ${game.awayScore} · ${game.home} ${game.homeScore}`:null):null;
   return j('li',{children:[
    h('strong',{children:player?.name||entry.playerLabel||entry.title||'Player '+entry.playerId}),
    h('span',{children:caption(entry)}),
    h('small',{children:boxScore||title(game)||entry.gameLabel||'Game '+entry.gameId}),
    h('small',{children:status||'Waiting for stats'}),
    progress.actual!=null&&state!=='unavailable'?h('b',{children:state!=='final'?formatActual(entry,progress.actual):entry.market==='DD'?formatActual(entry,progress.actual):`Final stat: ${progress.actual}`}):null,
    list?.(entry)]},entry.id);
  });
 }
 function Strip(){
  const {slate}=useLive(), {entries,loaded,error}=useEntries();
  return j('section',{className:'ck-my-tv-strip','aria-label':'My Tracker',children:[style(),j('details',{children:[
   h('summary',{children:loaded?`My Tracker (${entries.length})`:'My Tracker'}),
   j('div',{className:'ck-my-tv-panel',children:[
    h('p',{children:'Private tracking only. Separate from Tiffany AI and app entries.'}),
    h('a',{href:trackerPage,target:'_blank',rel:'noopener',children:'Add or manage entries'}),
    entries.length?h('ul',{children:rows(entries,slate)}):h('p',{children:error||(!loaded?'Loading saved entries…':'No personal entries yet.')})]})]})]});
 }
 function Page(){
  const {slate}=useLive(), {entries,loaded,error,set}=useEntries();
  const [g,G]=S.useState(''),[p,P]=S.useState(''),[m,M]=S.useState(''),[s,D]=S.useState(''),[l,L]=S.useState('');
  const [catalog,Catalog]=S.useState(null),[catalogError,CatalogError]=S.useState(''),[busy,Busy]=S.useState(false),[message,Message]=S.useState('');
  S.useEffect(()=>{
   let stopped=false;
   const refresh=()=>api('tv/tomorrows-props').then(result=>{if(!stopped){Catalog(result);CatalogError('')}})
    .catch(()=>{if(!stopped)CatalogError('Could not load Tomorrow’s Props.')});
   refresh();
   const timer=setInterval(()=>{if(!document.hidden)refresh()},5*60_000);
   window.addEventListener('focus',refresh);
   return()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',refresh)};
  },[]);
  const all=Array.isArray(catalog?.rows)?catalog.rows:[];
  const [query,Query]=S.useState(''),[limit,Limit]=S.useState(24);
  const filtered=all.filter(row=>[row.playerLabel,row.gameLabel,markets[row.market],caption(row)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  function choose(row){
   G(row.gameId);P(row.playerId);M(row.market);D(row.side);L(String(row.line));Message('');
  }
  const gameRows=all.filter(x=>x.gameId===g);
  const playerRows=gameRows.filter(x=>x.playerId===p);
  const marketRows=playerRows.filter(x=>x.market===m);
  const useSide=m==='DD'?'at-least':s, useLine=m==='DD'?2:l===''?NaN:Number(l);
  const lineRows=marketRows.filter(x=>x.side===useSide);
  const row=lineRows.find(x=>x.line===useLine);
  const valid=row&&normalizePersonalTvEntry({gameId:g,playerId:p,market:m,side:useSide,line:useLine});
  const options=(rows,field,label)=>
   [...new Map(rows.map(r=>[String(r[field]),label(r)])).entries()].map(([id,label])=>option(id,label));
  const clearFrom=part=>{if(part<=1)P('');if(part<=2)M('');if(part<=3)D('');L('')};
  async function submit(e){
   e.preventDefault();
   if(busy||!valid||!loaded)return;
   Busy(true);Message('');
   try{
    const {entry}=await call('POST',{...valid,catalogId:row.id});
    set(old=>[entry,...old.filter(x=>x.id!==entry.id)]);
    P('');M('');D('');L('');Message('Added to your private TV Mode tracker.');
   }catch(error){Message(error?.status===400?'That line is no longer on Tomorrow’s Props. Pick one of the currently listed lines.':safeError(error))}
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
   style(),j('nav',{children:[h('a',{href:'/#/',children:'Clubhouse'}),h('a',{href:tvUrl,children:'Open TV Mode'})]}),
   h('h1',{children:'My Tracker'}),
   h('p',{children:'Track bets you’ve already placed. This list is private and only appears in your TV Mode. It does not place bets or affect your Coins, balance, or Tiffany AI picks.'}),
   h('h2',{children:'Tomorrow’s Props'}),
   h('p',{children:catalogError||(!catalog?'Loading the next Melbourne slate…':!all.length?'No eligible bookmaker lines are available yet.':`Melbourne slate: ${catalog.date}. Choose an exact line, not a Tiffany_AI pick.`)}),
   all.length?j('details',{className:'ck-catalog-board',children:[
    h('summary',{children:`Browse ${all.length} available lines`}),
    j('label',{children:['Find a prop',h('input',{type:'search',value:query,onChange:e=>{Query(e.target.value);Limit(24)}})]}),
    h('ul',{children:filtered.slice(0,limit).map(row=>j('li',{children:[
     h('strong',{children:row.playerLabel}),h('span',{children:caption(row)}),h('small',{children:row.gameLabel}),
     h('small',{children:`${row.book==='pointsbet'?'PointsBet':'bet365'} · ${row.odds.toFixed(2)}`}),
     h('button',{type:'button',onClick:()=>choose(row),children:'Use this line'})]},row.id))}),
    filtered.length===0?h('p',{children:'No matching props.'}):null,
    limit<filtered.length?h('button',{type:'button',onClick:()=>Limit(old=>old+24),children:'Show more'}):null]}):null,
   h('form',{onSubmit:submit,children:j('fieldset',{disabled:busy||!loaded||!all.length,children:[
    h('legend',{children:'Add a listed prop · all fields required'}),
    required('Game',{value:g,onChange:e=>{G(e.target.value);clearFrom(1)}},[option('','Select a game'),...options(all,'gameId',r=>r.gameLabel+' · '+date(r.tip))]),
    required('Player',{value:p,disabled:!gameRows.length,onChange:e=>{P(e.target.value);clearFrom(2)}},[option('','Select a player'),...options(gameRows,'playerId',r=>r.playerLabel)]),
    required('Stat',{value:m,disabled:!playerRows.length,onChange:e=>{M(e.target.value);clearFrom(3)}},[option('','Select a stat'),...options(playerRows,'market',r=>markets[r.market])]),
    required('Target type',{value:useSide,onChange:e=>{D(e.target.value);L('')},disabled:m==='DD'||!marketRows.length},[option('','Select a target type'),...options(marketRows,'side',r=>sides[r.side])]),
    required('Stat line',{value:m==='DD'?'2':l,disabled:m==='DD'||!lineRows.length,onChange:e=>L(e.target.value)},[option('','Select a listed line'),...options(lineRows,'line',r=>String(r.line))]),
    row?h('small',{children:`Listed at ${row.odds.toFixed(2)} · ${row.book==='pointsbet'?'PointsBet':'bet365'}`}):null,
    h('button',{type:'submit',disabled:!valid||busy||!loaded,children:'Add to TV Mode'})]})}),
   h('p',{role:'status',children:message||error}),
   j('section',{'aria-label':'Saved entries',children:[
    h('h2',{children:'Saved entries'}),
    entries.length?h('ul',{children:rows(entries,slate,entry=>h('button',{type:'button',disabled:busy,onClick:()=>remove(entry),children:'Remove'}))}):h('p',{children:loaded?'No personal entries yet.':'Loading saved entries…'})]})]});
 }
 return {Page,Strip};
}
