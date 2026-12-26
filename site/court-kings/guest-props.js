import { analyzeStamps, renderHitStamp, renderStampArt, renderStampNotes } from './scorecard-stamps.mjs?v=3';

// Guest entry: only official season PPG and verified completed results. No member board,
// scoring/filter engine, live prop feed, storage, wallet, slips or member-only API calls.
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeId = v => /^\d{1,12}$/.test(String(v ?? '')) ? String(v) : '';
const text = v => typeof v === 'string' ? v : '';
const date = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : '';
const number = v => typeof v === 'number' && Number.isFinite(v);

export function guestScorers(data) {
  if (data?.guest !== true || !Array.isArray(data.players)) return [];
  const seen = new Set();
  const players = [];
  for (const p of data.players) {
    if (!Number.isSafeInteger(p?.id) || p.id <= 0 || seen.has(p.id) || !text(p.name) || !Number.isSafeInteger(p.GP) || p.GP <= 0 || !number(p.PTS) || p.PTS < 0) continue;
    seen.add(p.id);
    players.push({ id:p.id,name:p.name,team:text(p.team),GP:p.GP,PTS:p.PTS });
  }
  players.sort((a,b)=> b.PTS*a.GP-a.PTS*b.GP || a.id-b.id);
  const top = players.slice(0,50);
  let rank=0;
  return top.map((p,i)=>{
    if(!i || p.PTS*top[i-1].GP!==top[i-1].PTS*p.GP)rank=i+1;
    return {...p,ppg:p.PTS/p.GP,rank};
  });
}

export function guestResultRows(data) {
  if(data?.guest!==true || !Array.isArray(data.allResults))return [];
  return data.allResults.filter(r => ['hit','miss'].includes(r?.grade) && text(r.player) && number(r.line) && number(r.finalStat) && r.line!==r.finalStat &&
    (r.side==='under' ? r.finalStat<r.line : r.finalStat>r.line)===(r.grade==='hit'))
    .map((r,i)=>({
      snapshotKey:'guest-final-'+i, grade:r.grade, player:r.player, team:text(r.team), game:text(r.game),
      marketLabel:text(r.marketLabel)||text(r.market)||'Other', side:r.side==='under'?'under':'over',
      line:r.line,finalStat:r.finalStat, gameKey:text(r.gameKey),
      espnGameId:safeId(r.espnGameId),espnPlayerId:safeId(r.espnPlayerId),
      ...(Number.isSafeInteger(r?.verifiedScore?.finalMargin)&&r.verifiedScore.finalMargin>=0?{verifiedScore:{finalMargin:r.verifiedScore.finalMargin}}:{}),
      ...(r.quarterRecord?.source==='balldontlie_box_quarter'&&safeId(r.quarterRecord.gameId)===safeId(r.espnGameId)&&safeId(r.quarterRecord.playerId)===safeId(r.espnPlayerId)&&
          Number.isSafeInteger(r.quarterRecord.q1ToQ3Seconds)&&r.quarterRecord.q1ToQ3Seconds>=0&&Number.isSafeInteger(r.quarterRecord.q4Seconds)&&r.quarterRecord.q4Seconds>=0&&r.quarterRecord.q4Seconds<=720?
        {quarterRecord:{gameId:safeId(r.quarterRecord.gameId),playerId:safeId(r.quarterRecord.playerId),q1ToQ3Seconds:r.quarterRecord.q1ToQ3Seconds,q4Seconds:r.quarterRecord.q4Seconds,source:'balldontlie_box_quarter'}}:{})
    }));
}

function scorerHtml(data,loading,error) {
 const rows=guestScorers(data);
 return '<section class="cks-card-box cks-guest-scorers" data-testid="ck-guest-top50" aria-labelledby="ck-guest-scorers-heading">'+
 '<h2 id="ck-guest-scorers-heading">Top 50 Scorers</h2><p class="cks-sub">Official season points per game'+(text(data?.season)?' · '+esc(data.season):'')+'</p>'+
 (loading?'<p role="status">Loading season statistics…</p>':error?'<p role="alert">Season statistics are unavailable. Please try again later.</p>':!rows.length?'<p role="status">No verified season statistics available.</p>':
 '<table class="cks-guest-table" aria-label="Top 50 NBA scorers by points per game"><thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Team</th><th scope="col"><abbr title="Points per game">PPG</abbr></th><th scope="col"><abbr title="Games played">GP</abbr></th></tr></thead><tbody>'+
 rows.map(p=>'<tr data-testid="ck-guest-scorer-row"><td>'+p.rank+'</td><th scope="row">'+esc(p.name)+'</th><td>'+esc(p.team)+'</td><td>'+p.ppg.toFixed(1)+'</td><td>'+p.GP+'</td></tr>').join('')+'</tbody></table>')+'</section>';
}

function resultHtml(data,loading,error,chosenDate,openMarkets) {
 const rows=guestResultRows(data),hits=rows.filter(r=>r.grade==='hit').length,misses=rows.length-hits,stamps=analyzeStamps(rows);
 const groups=new Map();
 for(const r of rows){if(!groups.has(r.marketLabel))groups.set(r.marketLabel,[]);groups.get(r.marketLabel).push(r);}
 const dates=[...new Set((Array.isArray(data?.availableDates)?data.availableDates:[]).map(date).filter(Boolean).concat(date(data?.slateDate)||[]))].sort();
 const selected=date(data?.slateDate)||dates.at(-1)||'';
 const stat=(label,value,id,tone='')=>'<div class="cks-sc-kpi '+tone+'"><small>'+label+'</small><strong data-testid="'+id+'">'+value+'</strong></div>';
 const card=(r,i)=>{
   const flags=stamps.flags(r), hit=r.grade==='hit';
   return '<article class="cks-sc-card is-grade-'+r.grade+'" data-testid="ck-scorecard-row" data-grade="'+r.grade+'" data-snapshot-key="'+r.snapshotKey+'">'+renderHitStamp(r)+renderStampArt(flags)+
    '<div class="cks-sc-card-main"><div class="cks-sc-rank">#'+(i+1)+'</div><div class="cks-sc-info"><div class="cks-sc-player"><strong>'+esc(r.player)+'</strong> <small class="cks-neu">'+esc(r.team)+'</small><span class="cks-neu"> · '+esc(r.game)+'</span></div>'+
    '<div class="cks-sc-line-compare"><span class="cks-sc-saved-line">Saved line: <b>'+ (r.side==='under'?'Under':'Over')+' '+r.line+'</b> '+esc(r.marketLabel)+'</span><span class="cks-sc-final-stat '+(hit?'cks-pos':'cks-neg')+'"><b>Final: '+r.finalStat+'</b></span><span class="cks-sc-grade '+(hit?'is-hit':'is-miss')+'" data-testid="ck-scorecard-grade"><span>'+r.grade.toUpperCase()+'</span></span></div>'+renderStampNotes(flags)+'</div></div></article>';
 };
 return '<section class="cks-scorecard cks-neon-scorecard" data-testid="prop-scorecard-page" aria-labelledby="ck-guest-results-heading">'+
 '<header class="cks-sc-top"><div class="cks-top-prop-results-heading cks-neon-mast"><h2 id="ck-guest-results-heading" class="cks-neon-sr">Top Prop Results</h2><img src="/court-kings/scorecard-art/Top-Prop-Results-Masthead.webp?v=signal-results-2" alt="" width="1344" height="756"></div>'+
 '<div class="cks-sc-top-right">'+(dates.length?'<label class="cks-sc-date-label"><span>Slate date</span><select class="cks-select" data-act="scorecard-date" data-testid="ck-scorecard-date" aria-label="Top Prop Results slate date">'+dates.map(d=>'<option value="'+d+'"'+(d===selected?' selected':'')+'>'+d+'</option>').join('')+'</select></label>':'')+
 '<button type="button" class="cks-btn cks-btn-sm" data-guest-act="refresh" data-testid="ck-refresh-scorecard">Refresh Finals</button></div></header>'+
 '<section class="cks-neon-summary" aria-label="Settled results summary"><h3 class="cks-results-ink">RESULTS</h3><p class="cks-neon-summary-sub">Official settled results only</p><div class="cks-sc-kpis" data-testid="ck-scorecard-summary">'+
 stat('Total Props',rows.length,'ck-sc-count-total')+stat('Wins',hits,'ck-sc-count-hits','is-green')+stat('Losses',misses,'ck-sc-count-misses','is-red')+
 stat('Hit Rate',rows.length?(100*hits/rows.length).toFixed(1)+'%':'—','ck-scorecard-hitrate','is-gold')+'</div></section>'+
 (loading?'<p role="status">Loading verified final results…</p>':error?'<p role="alert">Results are unavailable. Please try again later.</p>':!rows.length?'<p data-testid="ck-scorecard-empty" role="status">'+(data?.unavailable?'No fully completed slate has been verified yet.':'No verified settled results for this completed slate.')+'</p>':
 '<section class="cks-card-box cks-sc-markets" data-testid="ck-scorecard-rows"><p>Tap a market to see its settled results.</p><div class="cks-sc-market-list">'+[...groups].map(([market,list])=>'<details class="cks-sc-market" data-market="'+esc(market)+'" data-testid="ck-scorecard-market"'+(openMarkets.has(market)?' open':'')+'><summary><span><small>'+esc(market)+'</small><strong>'+list.filter(r=>r.grade==='hit').length+' / '+list.length+' hit</strong></span><b class="cks-sc-market-more" aria-hidden="true">'+list.length+' ▾</b></summary><div class="cks-sc-list">'+list.map((r,i)=>card(r,i)).join('')+'</div></details>').join('')+'</div></section>')+'</section>';
}

export function mountGuestCourtKings(container) {
 const root=document.createElement('div');root.className='cks-root cks-guest-board';root.dataset.testid='court-kings-page';
 root.innerHTML='<header class="cks-guest-toolbar" aria-label="Public Props views"><h1 class="cks-sr-only">Court Kings</h1>'+
 '<button type="button" class="cks-btn cks-btn-sm" data-guest-act="scorers" data-testid="ck-top-leaders-btn" aria-pressed="true">Top 50 Scorers</button>'+
 '<button type="button" class="cks-btn cks-btn-sm" data-guest-act="results" data-testid="ck-open-scorecard-btn" aria-pressed="false">Top Prop Results</button>'+
 '<button type="button" class="cks-btn cks-btn-sm cks-guest-locked" data-guest-act="filters" data-testid="ck-top-filters-btn" aria-label="Filters, Members only" aria-haspopup="dialog" aria-controls="ck-guest-filter-lock"><span aria-hidden="true">🔒</span> Filters</button></header>'+
 '<div data-guest-body></div><dialog id="ck-guest-filter-lock" class="cks-guest-filter-lock" data-testid="ck-guest-filter-lock" aria-labelledby="ck-guest-filter-heading"><h2 id="ck-guest-filter-heading">Members only</h2><p>Sign in to use the research filters.</p><div class="cks-guest-lock-actions"><a class="cks-btn" href="/sign-in">Sign in</a><button type="button" class="cks-btn" data-guest-act="close-lock" autofocus>Close</button></div></dialog>';
 container.replaceChildren(root);
 const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/court-kings/guest-props.css?v=1';document.head.append(sheet);
 const body=root.querySelector('[data-guest-body]'),lock=root.querySelector('dialog'),filter=root.querySelector('[data-guest-act="filters"]');
 const states={scorers:{data:null,loading:false,error:false},results:{data:null,loading:false,error:false}};
 let disposed=false,view='scorers',chosenDate='',request=0,previousHtml='';
 const openMarkets=new Set();
 const readView=()=>new URLSearchParams(location.hash.split('?')[1]||'').get('view')==='scorecard'?'results':'scorers';
 function render(){
  if(disposed)return;
  for(const b of root.querySelectorAll('[aria-pressed][data-guest-act]')){const on=b.dataset.guestAct===view;b.setAttribute('aria-pressed',String(on));b.classList.toggle('is-active',on);}
  const s=states[view],html=view==='results'?resultHtml(s.data,s.loading,s.error,chosenDate,openMarkets):scorerHtml(s.data,s.loading,s.error);
  if(html!==previousHtml){previousHtml=html;body.innerHTML=html;}
 }
 async function load(kind,slateDate=''){
  const id=kind==='results'?++request:0,s=states[kind];
  s.loading=!s.data;s.error=false;render();
  const url=kind==='scorers'?'/api/court-kings/player-stats':'/api/court-kings/scorecard'+(date(slateDate)?'?date='+date(slateDate):'');
  try{
   const response=await fetch(url,{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'});
   const data=await response.json();
   if(disposed||(kind==='results'&&id!==request))return;
   if(!response.ok||data?.guest!==true)throw Error('Unavailable public projection');
   s.data=data;if(kind==='results')chosenDate=date(data.slateDate);
  }catch{
   if(disposed||(kind==='results'&&id!==request))return;
   s.data=null;s.error=true;
  }
  s.loading=false;render();
 }
 function select(next,updateHash){
   view=next;
   if(updateHash){
    const h=next==='results'?'#/?member=court-kings&view=scorecard':'#/?member=court-kings';
    if(location.hash!==h)history.replaceState(null,'',h);
   }
   render();
   if(!states[next].data&&!states[next].loading)void load(next,next==='results'?chosenDate:'');
 }
 const onHash=()=>select(readView(),false);
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-guest-act]');if(!b)return;
  const act=b.dataset.guestAct;
  if(act==='scorers'||act==='results')select(act,true);
  else if(act==='filters'){if(!lock.open)lock.showModal();}
  else if(act==='close-lock')lock.close();
  else if(act==='refresh')void load('results',chosenDate);
 });
 lock.addEventListener('close',()=>filter.focus({preventScroll:true}));
 root.addEventListener('change',e=>{if(e.target.matches('[data-act="scorecard-date"]')){chosenDate=date(e.target.value);states.results.data=null;void load('results',chosenDate);}});
 root.addEventListener('toggle',e=>{const d=e.target;if(d.matches?.('.cks-sc-market')&&root.contains(d))d.open?openMarkets.add(d.dataset.market):openMarkets.delete(d.dataset.market);},true);
 window.addEventListener('hashchange',onHash);
 onHash();
 return ()=>{disposed=true;request++;window.removeEventListener('hashchange',onHash);if(lock.open)lock.close();sheet.remove();root.remove();};
}
