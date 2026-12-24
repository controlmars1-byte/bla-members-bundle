import {canonicalizeProviderSelection} from './canonical-provider-crosswalk.mjs';
// Server-only read-only capture adapter for the existing COURT KINGZ
// pipeline and its BDL provenance fields. No credentials, environment
// secrets, member IDs, writes or production activation belong here.
const MARKETS={points:'PTS',rebounds:'REB',assists:'AST',threes:'3PM',three_pointers_made:'3PM',points_rebounds_assists:'PRA',points_rebounds:'PR',points_assists:'PA',rebounds_assists:'RA',steals:'STL',blocks:'BLK'};
const canon={pts:'PTS',reb:'REB',ast:'AST',fg3m:'3PM',pra:'PRA',pr:'PR',pa:'PA',ra:'RA',stl:'STL',blk:'BLK','3pm':'3PM'};
export const canonicalMarket=s=>canon[String(s||'').toLowerCase()]||null;
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s));
const digits=x=>Number.isSafeInteger(x)&&x>0;
const one=(a,p)=>{const arr=(Array.isArray(a)?a:[]).filter(p);return arr.length===1?arr[0]:null};
export function confirmRawBdlSelection(selection,items,now,parseOddsPair,{requireRawFields=false}={}){
  const q=selection?.providerQuote;
  if(!q||q.source!=='BALLDONTLIE'||!/^\d+$/.test(q.quoteId)||!/^\d+$/.test(q.providerEventId)||!/^\d+$/.test(q.providerPlayerId)||
      !iso(q.quotedAt)||Date.parse(q.quotedAt)>now||now-Date.parse(q.quotedAt)>=1800000||!Number.isFinite(q.expiresAt)||q.expiresAt<=now||
      q.expiresAt>Date.parse(q.quotedAt)+1800000||typeof parseOddsPair!=='function')return null;
  const item=one(items,r=>digits(r?.id)&&String(r.id)===q.quoteId&&String(r.game_id)===q.providerEventId&&String(r.player_id)===q.providerPlayerId&&r.vendor===q.vendor&&r.updated_at===q.quotedAt);
  if(!item||!digits(item.game_id)||!digits(item.player_id)||!MARKETS[item.prop_type]||MARKETS[item.prop_type]!==canonicalMarket(q.market))return null;
  const line=Number(item.line_value),market=item.market;
  if(!Number.isFinite(line)||line<=0||!['over','under'].includes(q.side)||selection.side!==q.side||selection.market!==q.market||selection.line!==q.line||selection.decimalOdds!==q.decimalOdds)return null;
  let actualLine,rawPrice;
  if(market?.type==='over_under'){
    actualLine=line;
    rawPrice=q.side==='over'?market.over_odds:market.under_odds;
  }else if(market?.type==='milestone'&&q.side==='over'&&selection.kind==='alt'){
    actualLine=Number.isInteger(line)?line-.5:line;
    rawPrice=market.odds??market.over_odds;
  }else return null;
  if(requireRawFields&&(q.rawLineValue!==item.line_value||q.rawAmericanOdds!==rawPrice||q.providerPropType!==item.prop_type||q.providerMarketType!==market.type||q.expiresAt!==Date.parse(q.quotedAt)+1800000))return null;
  const realOdds=parseOddsPair(rawPrice)?.decimalOdds;
  if(actualLine!==q.line||!Number.isFinite(realOdds)||realOdds<=1||realOdds!==q.decimalOdds)return null;
  return {...selection,market:canonicalMarket(q.market),providerQuote:{...q,market:canonicalMarket(q.market)}};
}
function extractSelections(slate){
  const rows=[];
  for(const r of (Array.isArray(slate?.props)?slate.props:[])){
    if(!r||typeof r.id!=='string'||!r.player||!r.team)continue;
    if(r.providerQuote)rows.push({id:r.id,kind:'regular',player:r.player,team:r.team,market:r.market,side:r.side,line:r.line,decimalOdds:r.decimalOdds,providerQuote:r.providerQuote});
    const a=r.queenAltLine;
    if(a?.providerQuote)rows.push({id:r.id,kind:'alt',player:r.player,team:r.team,market:a.market??r.market,side:a.side,line:a.line,decimalOdds:a.decimalOdds,providerQuote:a.providerQuote});
  }
  return rows;
}
function fail(source,status){
  // Diagnostics contain only source label/status; never URLs, raw body,
  // credentials, or captured private member records.
  return {ok:false,source,status,snapshot:null};
}
async function allPages(readBdlPage,path,params,maxPages){
  const rows=[],seen=new Set();let cursor=null;
  for(let i=0;i<maxPages;i++){
    let response;
    try{response=await readBdlPage(path,[...params,...(cursor===null?[]:[['cursor',String(cursor)]])])}catch{return fail(path,'request-failed')}
    const status=Number(response?.status);
    if(response?.ok!==true||status!==200)return fail(path,Number.isInteger(status)?'http-'+status:'request-failed');
    const j=response.json;
    if(!Array.isArray(j?.data)||!j.meta||typeof j.meta!=='object'||!Object.prototype.hasOwnProperty.call(j.meta,'next_cursor'))return fail(path,'incomplete-pagination');
    rows.push(...j.data);
    const next=j.meta.next_cursor;
    if(next===null)return {ok:true,rows};
    if((typeof next!=='string'&&typeof next!=='number')||!String(next)||seen.has(String(next)))return fail(path,'invalid-pagination');
    seen.add(String(next));cursor=next;
  }
  return fail(path,'page-limit');
}
async function oneOddsResponse(readBdlPage,gameId){
  // Official BALLDONTLIE player-props endpoint returns all props; it is
  // not cursor-paginated. Never require fabricated next_cursor metadata.
  let r;try{r=await readBdlPage('/v2/odds/player_props',[['game_id',gameId]])}catch{return fail('/v2/odds/player_props','request-failed')}
  const status=Number(r?.status);
  if(r?.ok!==true||status!==200)return fail('/v2/odds/player_props',Number.isInteger(status)?'http-'+status:'request-failed');
  if(!Array.isArray(r.json?.data)||r.json?.meta?.next_cursor!=null)return fail('/v2/odds/player_props','incomplete-odds-response');
  return {ok:true,rows:r.json.data};
}
function officialRows(raw){
  const games=raw?.scoreboard?.games;
  if(!Array.isArray(games)||!games.length)return null;
  const out=[];
  for(const g of games){
    if(!/^\d{10}$/.test(String(g.gameId||''))||!iso(g.gameTimeUTC)||!Number.isInteger(g.gameStatus)||
       !/^[A-Z]{3}$/.test(g.awayTeam?.teamTricode||'')||!/^[A-Z]{3}$/.test(g.homeTeam?.teamTricode||''))return null;
    out.push({gameId:String(g.gameId),away:g.awayTeam.teamTricode,home:g.homeTeam.teamTricode,tipUTC:g.gameTimeUTC,status:g.gameStatus});
  }
  if(new Set(out.map(g=>g.gameId)).size!==out.length)return null;
  return out;
}
export async function collectExistingProviderSnapshot({readBdlPage,readOfficialScoreboard,readOfficialRosterSnapshot,readServerSlate,parseOddsPair,clock,candidateDates}){
  if(![readBdlPage,readOfficialScoreboard,readOfficialRosterSnapshot,readServerSlate,parseOddsPair,clock].every(x=>typeof x==='function')||
    !Array.isArray(candidateDates)||candidateDates.length<1||candidateDates.length>2||candidateDates.some(x=>typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)))return fail('collector','invalid-context');
  // Just like the existing pipeline: date is used only to retrieve candidate
  // provider events, NEVER as the entitlement/tip or settlement identity.
  const gamesAt=clock();
  const games=await allPages(readBdlPage,'/v1/games',[...candidateDates.map(x=>['dates[]',x]),['per_page','50']],4);
  if(!games.ok)return games;
  const playersAt=clock();
  const players=await allPages(readBdlPage,'/v1/players/active',[['per_page','100']],8);
  if(!players.ok)return players;
  let slate;try{slate=await readServerSlate()}catch{return fail('server-slate','unavailable')}
  const selected=extractSelections(slate);
  if(!selected.length)return fail('server-slate','no-provider-selections');
  const gameIds=[...new Set(selected.map(s=>s.providerQuote.providerEventId))];
  if(gameIds.length>16||gameIds.some(x=>!/^\d+$/.test(x)||!one(games.rows,g=>String(g?.id)===x)))return fail('provider-games','identity-unavailable');
  const props=[];
  for(const gameId of gameIds){
    const odds=await oneOddsResponse(readBdlPage,gameId);
    if(!odds.ok)return odds;
    if(odds.rows.some(r=>String(r?.game_id)!==gameId))return fail('provider-odds','game-mismatch');
    props.push(...odds.rows);
  }
  const verified=selected.map(s=>confirmRawBdlSelection(s,props,clock(),parseOddsPair)).filter(Boolean);
  if(!verified.length)return fail('provider-odds','no-current-exact-quotes');
  let scoreboard,roster;const scheduleAt=clock();
  try{scoreboard=await readOfficialScoreboard();roster=await readOfficialRosterSnapshot()}catch{return fail('official-nba','unavailable')}
  const schedule=officialRows(scoreboard);
  // Current active roster must be provided by a source collector; NBA season
  // totals and old box scores alone do not qualify. Fail closed until actual
  // official roster source is available.
  if(!schedule||!roster||roster.source!=='NBA:official-current-roster'||roster.complete!==true||
    !Array.isArray(roster.rows)||!Number.isFinite(roster.capturedAt)||roster.capturedAt>clock())return fail('official-nba','current-roster-or-schedule-unavailable');
  return {ok:true,source:'captured-read-only',snapshot:{selections:verified,
    providerGames:{source:'BALLDONTLIE:/v1/games',capturedAt:gamesAt,rows:games.rows},
    providerPlayers:{source:'BALLDONTLIE:/v1/players/active',capturedAt:playersAt,rows:players.rows},
    officialSchedule:{source:'NBA:official-scoreboard',capturedAt:scheduleAt,rows:schedule},
    officialRoster:roster}};
}


// No-network alternative: internal server hydration evidence and existing
// authorized official snapshots only. Never calls a provider fetch adapter.
export async function collectHydratedProviderSnapshot({readExistingRawBdlEvidence,readExistingServerSlate,readExistingOfficialSchedule,readExistingOfficialRoster,parseOddsPair,clock}){
  if(![readExistingRawBdlEvidence,readExistingServerSlate,readExistingOfficialSchedule,readExistingOfficialRoster,parseOddsPair,clock].every(x=>typeof x==='function'))return fail('existing-hydration','invalid-context');
  let cache,slate;try{cache=await readExistingRawBdlEvidence();slate=await readExistingServerSlate()}catch{return fail('existing-hydration','unavailable')}
  const now=clock(),fresh=(x,ms)=>x&&Number.isFinite(now)&&Number.isFinite(x.capturedAt)&&x.capturedAt<=now&&now-x.capturedAt<ms;
  const games=cache?.providerGames,players=cache?.providerPlayers,offers=cache?.providerOdds;
  if(!fresh(games,1800000)||games.source!=='BALLDONTLIE:/v1/games'||!Array.isArray(games.rows)||
     !fresh(players,21600000)||players.source!=='BALLDONTLIE:/v1/players/active'||players.complete!==true||!Array.isArray(players.rows)||
     !Array.isArray(offers)||!offers.length||offers.length>16)return fail('existing-hydration','no-complete-fresh-raw-cache');
  const raw=[],seenGames=new Set(),seenQuotes=new Set();
  for(const c of offers){
    const gameId=String(c?.gameId);
    if(!fresh(c,1800000)||c.source!=='BALLDONTLIE:/v2/odds/player_props'||!/^\d+$/.test(gameId)||seenGames.has(gameId)||!one(games.rows,g=>String(g?.id)===gameId)||!Array.isArray(c.rows))return fail('existing-hydration','raw-game-evidence-mismatch');
    seenGames.add(gameId);
    for(const r of c.rows){if(String(r?.game_id)!==gameId||!digits(r?.id)||seenQuotes.has(r.id))return fail('existing-hydration','raw-offer-identity-mismatch');seenQuotes.add(r.id);raw.push(r)}
  }
  const selections=extractSelections(slate).map(s=>confirmRawBdlSelection(s,raw,now,parseOddsPair,{requireRawFields:true})).filter(Boolean);
  if(!selections.length)return fail('existing-hydration','no-exact-current-raw-selections');
  let officialSchedule,officialRoster;try{officialSchedule=await readExistingOfficialSchedule();officialRoster=await readExistingOfficialRoster()}catch{return fail('official-nba','unavailable')}
  if(!officialSchedule||!officialRoster)return fail('official-nba','current-roster-or-schedule-unavailable');
  const accepted=selections.filter(selection=>canonicalizeProviderSelection({selection,providerGames:games,providerPlayers:players,officialSchedule,officialRoster,now:clock()}));
  if(!accepted.length)return fail('official-nba','no-verified-canonical-selection');
  return {ok:true,source:'existing-hydration-read-only',snapshot:{selections:accepted,providerGames:games,providerPlayers:players,officialSchedule,officialRoster}};
}
