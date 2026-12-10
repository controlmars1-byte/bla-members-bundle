import {buildBdlMemberShotChart} from "./bdl-member-shot-chart.mjs";

// Same-market boundary as the existing member builder. Non-scoring cards
// stop before any callback can run.
const MARKET=/^(alt)?(points|pra|pa|pr|ptsrebast|ptsast|ptsreb|pointsreboundsassists|pointsassists|pointsrebounds)$/;
const id=x=>Number.isSafeInteger(x)&&x>0;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const record=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const played=x=>typeof x==="string"&&/^\d{1,3}(?::[0-5]\d)?$/.test(x)&&x.split(":").some(n=>Number(n)>0);
const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const instant=x=>typeof x==="string"&&day(x.slice(0,10))&&
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(x)
  ?Date.parse(x):NaN;
const fail=(reason,requests=0,window=null)=>({
  eligible:false,reason,shotChartInputs:null,view:null,requests,window
});

/**
 * No HTTP runtime here. query(path, URLSearchParams) returns parsed JSON on a
 * successful response or throws on timeout/non-2xx. Caller owns allowlist,
 * secrets, timeouts, rate budget, and durable caches. Callback sees no data
 * except an allowlisted provider path and its parameters.
 *
 * target is the independently verified card binding, including exact
 * cardId/player/game/tipAt, providerDate, season, gameId and NBA provider IDs.
 * coverage explicitly declares a completed enumeration of all appearances
 * from the project's verified same-season start through providerDate using
 * /v1/stats period=0. Select from actual appearances, never standings.
 * rows are distinct full-game player stats rows using provider field names.
 */
export async function collectBdlMemberShotChart({card,target,sourceId,approvedSourceId,coverage,rows,query}={}){
  const market=typeof card?.market==="string"?card.market.toLowerCase().replace(/[^a-z]/g,""):"";
  if(!MARKET.test(market))return fail("market-ineligible");
  if(sourceId!=="balldontlie"||sourceId!==approvedSourceId)return fail("source-not-approved");
  const tip=instant(target?.tipAt);
  const sides=[target?.homeTeamId,target?.awayTeamId];
  if(typeof query!=="function"||target?.verified!==true||typeof card?.id!=="string"||
    card.id!==target.cardId||typeof card.player!=="string"||card.player!==target.player||
    typeof card.game!=="string"||card.game!==target.game||!Number.isFinite(tip)||instant(card.tipAEDT)!==tip||
    !day(target.providerDate)||![target.playerId,target.gameId,target.season,
      target.teamId,target.opponentId,...sides].every(id)||
    sides[0]===sides[1]||target.teamId===target.opponentId||
    !sides.includes(target.teamId)||!sides.includes(target.opponentId))
    return fail("identity-unverified");
  if(coverage?.complete!==true||coverage.scope!=="same-season"||coverage.endpoint!=="/v1/stats"||
    coverage.period!==0||coverage.playerId!==target.playerId||coverage.season!==target.season||
    !day(coverage.fromDate)||coverage.fromDate.slice(0,4)!==String(target.season)||
    coverage.throughDate!==target.providerDate||coverage.fromDate>=target.providerDate||
    !Array.isArray(rows)||rows.length>160)
    return fail("stats-coverage-incomplete");
  const window={scope:"same-season",season:target.season,fromDate:coverage.fromDate,
    throughProviderDate:target.providerDate,beforeTip:new Date(tip).toISOString()};
  const candidates=[];
  const seenGames=new Set(), seenDays=new Set();
  for(const row of rows){
    const game=row?.game;
    if(!game||row.player?.id!==target.playerId||game.season!==target.season||
      !id(game.id)||!day(game.date)||game.date<coverage.fromDate||game.date>coverage.throughDate||
      (row.period!=null&&row.period!==0))
      return fail("stats-row-mismatch",0,window);
    if(game.id===target.gameId){
      if(game.date!==target.providerDate||game.home_team_id!==sides[0]||game.visitor_team_id!==sides[1])
        return fail("stats-row-mismatch",0,window);
      continue;
    }
    if(game.season_type==="preseason")continue;
    if(seenGames.has(game.id)||seenDays.has(game.date)||game.date>=target.providerDate||
      game.status_state!=="final"||game.postponed===true||
      ![row.team?.id,game.home_team_id,game.visitor_team_id].every(id)||
      game.home_team_id===game.visitor_team_id||
      ![game.home_team_id,game.visitor_team_id].includes(row.team.id))
      return fail("stats-row-mismatch",0,window);
    // Do not infer DNP from null/zero minutes, and do not skip the row to
    // backfill a convenient result. Only independently verified participation
    // records may prefilter explicit DNP upstream.
    if(!played(row.min)||!count(row.fga)||!count(row.fgm)||row.fgm>row.fga||row.fga>100)
      return fail("stats-participation-or-attempts-unverified",0,window);
    seenGames.add(game.id);seenDays.add(game.date);
    const opponent=game.home_team_id===row.team.id?game.visitor_team_id:game.home_team_id;
    candidates.push({row,opponent});
  }
  candidates.sort((a,b)=>b.row.game.date.localeCompare(a.row.game.date));
  const recent=candidates.slice(0,5);
  const h2h=candidates.filter(g=>g.opponent===target.opponentId);
  if(recent.length!==5)return fail("last-five-not-confirmed",0,window);
  if(h2h.length===0)return fail("no-head-to-head-in-window",0,window);

  // Bounded and serialized: at most 16 unique games, 8 game IDs/request,
  // 8 pages per shot batch, and 28 requests across every provider endpoint.
  const selected=new Map([...recent,...h2h].map(c=>[c.row.game.id,c.row]));
  if(selected.size>16)return fail("request-budget",0,window);
  let requests=0;
  const call=async(path,params)=>{
    if(requests>=28)throw new Error("budget");
    requests++;
    try{return await query(path,params);}
    catch{throw new Error("provider");} // Do not expose URLs, body or credentials.
  };
  try {
    const joined=new Map();
    for(const [gid,row] of selected){
      const response=await call("/v1/games/"+gid,new URLSearchParams());
      const game=response?.data;
      const scheduled=instant(game?.datetime);
      if(!record(game)||game.id!==gid||game.date!==row.game.date||
        game.season!==target.season||game.status_state!=="final"||game.postponed===true||
        game.season_type==="preseason"||!(scheduled<tip)||
        game.home_team?.id!==row.game.home_team_id||game.visitor_team?.id!==row.game.visitor_team_id)
        return fail("fixture-join-mismatch",requests,window);
      joined.set(gid,{game,box:row,boxPeriod:0,shots:[],exhausted:false});
    }
    const ids=[...selected.keys()], globalShotIds=new Set();
    for(let start=0;start<ids.length;start+=8){
      const batch=ids.slice(start,start+8);
      const batchIds=new Set(batch), cursors=new Set();
      let cursor=null;
      for(let page=0;;page++){
        if(page>=8)return fail("shot-pagination-budget",requests,window);
        const params=new URLSearchParams({per_page:"100"});
        for(const gid of batch)params.append("game_ids[]",String(gid));
        params.set("player_ids[]",String(target.playerId));
        if(cursor!==null)params.set("cursor",String(cursor));
        const response=await call("/nba/v1/shot_charts",params);
        if(!Array.isArray(response?.data)||!record(response.meta)||response.data.length>100)
          return fail("shot-page-invalid",requests,window);
        for(const shot of response.data){
          if(!id(shot?.id)||globalShotIds.has(shot.id)||!batchIds.has(shot.game_id)
            ||shot.player_id!==target.playerId)return fail("shot-row-mismatch",requests,window);
          globalShotIds.add(shot.id);
          const g=joined.get(shot.game_id);
          g.shots.push(shot);
          if(g.shots.length>g.box.fga)return fail("shot-box-total-mismatch",requests,window);
        }
        const next=response.meta.next_cursor;
        if(next==null)break;
        if(!id(next)||cursors.has(next)||response.data.length===0)
          return fail("shot-page-invalid",requests,window);
        cursors.add(next);
        cursor=next;
      }
      for(const gid of batch){
        const g=joined.get(gid);
        if(g.shots.length!==g.box.fga||g.shots.filter(shot=>shot.made===true).length!==g.box.fgm)
          return fail("shot-box-total-mismatch",requests,window);
        g.exhausted=true;
      }
    }
    const entries=group=>group.map(c=>joined.get(c.row.game.id));
    const result=buildBdlMemberShotChart({card,target,sourceId,
      lastFive:{complete:true,games:entries(recent)},headToHead:{complete:true,games:entries(h2h)}});
    return {...result,requests,window:{...window,lastFiveGames:recent.length,headToHeadGames:h2h.length}};
  } catch(e){
    return fail(e?.message==="budget"?"request-budget":"provider-unavailable",requests,window);
  }
}
