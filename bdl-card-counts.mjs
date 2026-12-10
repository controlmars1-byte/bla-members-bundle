/** Local proof: decorate one existing, explicitly pinned, half-point scoring card. */
const id = n => Number.isSafeInteger(n) && n > 0;
const clean = s => typeof s === 'string' ? s.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase() : '';
const points = s => /^(?:alt(?:ernate)?\s+)?(?:points|pts)$/.test(clean(s));
const matchup = s => typeof s === 'string' && s.trim().toUpperCase().match(/^([A-Z]{2,3})\s*@\s*([A-Z]{2,3})$/)?.slice(1).join('@');
const validDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const exactLine = s => {
  const m = clean(s).match(/^(over|under|o|u)\s*(\d{1,3}\.5)(?:\s+(?:points|pts))?$/);
  return m ? ((m[1] === 'over' || m[1] === 'o') ? 'over' : 'under') + ' ' + m[2] : null;
};
const timestamp = s => typeof s === 'string' && /(?:Z|[+-]\d\d:\d\d)$/i.test(s) ? Date.parse(s) : NaN;
const goodSplit = (v,n) => Number.isInteger(v?.hit) && v.of===n && v.hit>=0 && v.hit<=n;
const nameOf = p => clean([p?.first_name,p?.last_name].join(' '));

export function eligibleExistingCard(card,target,now){
  if(!card||!target||typeof card.id!=='string'||!card.id.trim()||
    (target.cardId!=null&&card.id!==target.cardId)||!Number.isSafeInteger(target.season)||
    !validDay(target.providerDate)||!clean(target.player)||!points(card.market)||
    (goodSplit(card.exactSplits?.l5,5)&&goodSplit(card.exactSplits?.l10,10))) return false;
  const g=matchup(target.game), l=exactLine(target.line), t=timestamp(target.tipUTC), c=timestamp(card.tipAEDT);
  const n=now instanceof Date ? now.getTime() : now;
  return Boolean(g&&l&&t===c&&Number.isFinite(n)&&n<t&&matchup(card.game)===g&&
    exactLine(card.line)===l&&clean(card.player)===clean(target.player)&&
    g.split('@')[0]!==g.split('@')[1]);
}

export function resolveBdlCard(card,target,{games,players}={},now){
  if(!eligibleExistingCard(card,target,now)||!Array.isArray(games)||!Array.isArray(players))return null;
  const [away,home]=matchup(card.game).split('@');
  const dates=new Set([target.providerDate,new Date(timestamp(target.tipUTC)).toISOString().slice(0,10)]);
  const exactGames=games.filter(g=>dates.has(g?.date)&&
    g.visitor_team?.abbreviation===away&&g.home_team?.abbreviation===home&&
    timestamp(g.datetime)===timestamp(target.tipUTC));
  if(exactGames.length!==1)return null;
  const g=exactGames[0], h=g.home_team.id, a=g.visitor_team.id;
  if(![g.id,h,a].every(id)||h===a||g.season!==target.season||g.status_state!=='scheduled'||g.postponed!==false||
    (target.providerGameId!=null&&g.id!==target.providerGameId))return null;
  const exactPlayers=players.filter(p=>nameOf(p)===clean(card.player));
  if(exactPlayers.length!==1)return null;
  const p=exactPlayers[0], pTeam=p.team?.id;
  if(!id(p.id)||![h,a].includes(pTeam)||(target.providerPlayerId!=null&&p.id!==target.providerPlayerId)||
    p.team?.abbreviation!==(pTeam===h?home:away))return null;
  const [side,line]=exactLine(card.line).split(' ');
  return {playerId:p.id,gameId:g.id,teamId:pTeam,opponentId:pTeam===h?a:h,
    date:g.date,tip:timestamp(g.datetime),season:g.season,side,threshold:Number(line)};
}

function minuteStatus(x){
  if(typeof x!=='string'&&typeof x!=='number')return 'unknown';
  const v=String(x);
  if(!/^\d{1,3}(?::[0-5]\d)?$/.test(v))return 'unknown';
  if(v.split(':').some(x=>Number(x)>0))return 'played';
  // Whole-minute 0 is not an asserted DNP: provider precision is inconsistent.
  return v==='0:00'?'zero':'unknown';
}

/** Stats rows must be complete/paginated and provider-matched by the caller. */
export function pointsSplitsFromBdl(binding,rows){
  if(!binding||!Array.isArray(rows))return null;
  const byGame=new Map();
  for(const r of rows){
    if(r?.player?.id!==binding.playerId)continue;
    const g=r.game;
    // Wrong season/opponents aren't implicitly trusted; historical team trades are supported.
    if(!g||g.season!==binding.season||g.id===binding.gameId)continue;
    if(!validDay(g.date)||!id(g.id))return null;
    if(g.date>=binding.date||g.postseason===true||g.postponed===true)continue;
    // The documented embedded stats game may omit datetime. Prior provider dates
    // are already strictly before the verified fixture date; ambiguous ties fail closed.
    const t=Date.parse(g.date);
    if(!Number.isFinite(t)||t>=binding.tip||!(g.status_state==='final'||g.status==='Final')||g.postseason!==false||
      g.postponed!==false||!id(r.team?.id)||![g.home_team_id,g.visitor_team_id].includes(r.team.id))return null;
    if(byGame.has(g.id))return null;
    const played=minuteStatus(r.min);
    const score=Number.isSafeInteger(r.pts)&&r.pts>=0?r.pts:null;
    byGame.set(g.id,{id:g.id,t,played,score});
  }
  // Never read further back merely to replace an unknown game or unknown points.
  const appearances=[...byGame.values()].filter(r=>r.played!=='zero'||r.score!==0).sort((a,b)=>b.t-a.t);
  const split=n=>{
    const xs=appearances.slice(0,n);
    if(xs.length!==n||xs.some((r,i)=>r.played!=='played'||r.score===null||(i>0&&r.t===xs[i-1].t)))return null;
    return {hit:xs.filter(r=>binding.side==='over'?r.score>binding.threshold:r.score<binding.threshold).length,of:n};
  };
  const l5=split(5),l10=split(10);
  return (l5||l10)?{...(l5?{l5}:{}),...(l10?{l10}:{})}:null;
}

export function overlayBdlCardCounts(card,splits){
  if(!points(card?.market)||!splits)return card;
  const existing=card.exactSplits||{}, additions={};
  for(const [key,n] of [['l5',5],['l10',10]]){
    if(!goodSplit(existing[key],n)&&goodSplit(splits[key],n))additions[key]=splits[key];
  }
  return Object.keys(additions).length?{...card,exactSplits:{...existing,...additions}}:card;
}

/** query(path, params) -> paginated data[]; use the server's private provider client and cache. */
export async function enrichSingleBdlPointsCard(cards,target,query,now,report=(code)=>console.log('BALLDONTLIE AI Watching lookup: '+code)){
  if(!Array.isArray(cards)||typeof query!=='function')return cards;
  const matches=cards.map((c,i)=>eligibleExistingCard(c,target,now)?i:-1).filter(i=>i!==-1);
  if(matches.length!==1){report(matches.length?'ambiguous-card':'no-eligible-card');return cards;}
  const i=matches[0], card=cards[i];
  try{
    const [first_name,...tail]=target.player.trim().split(/\s+/),last_name=tail.join(' ');
    if(!last_name){report('unrecognised-name');return cards;}
    const dates=[...new Set([target.providerDate,new Date(timestamp(target.tipUTC)).toISOString().slice(0,10)])];
    const [games,players]=await Promise.all([
      query('/v1/games',{dates}),
      query('/v1/players',{first_name,last_name}),
    ]);
    if(!games?.length){report('fixture-day-empty');return cards;}
    if(!players?.length){report('player-search-empty');return cards;}
    const binding=resolveBdlCard(card,target,{games,players},now);
    if(!binding){report('fixture-or-roster-mismatch');return cards;}
    const logs=await query('/v1/stats',{player_ids:[binding.playerId],seasons:[binding.season],
      end_date:binding.date});
    const enriched=overlayBdlCardCounts(card,pointsSplitsFromBdl(binding,logs));
    if(enriched===card){report('no-complete-game-windows');return cards;}
    const out=cards.slice();out[i]=enriched;return out;
  }catch{report('provider-read-failed');return cards;}
}

export function createBdlCountsQuery(key, request = fetch) {
  const allowed = new Set(['/v1/games','/v1/players','/v1/stats']);
  return async (path, params) => {
    if (!allowed.has(path) || typeof key !== 'string' || !key.trim()) throw Error('feed query unavailable');
    const rows = [], seen = new Set();
    let cursor;
    for (let i=0; i<8; i++) {
      const u = new URL(path, 'https://api.balldontlie.io');
      for (const [name,v] of Object.entries(params)) {
        if (Array.isArray(v)) for (const q of v) u.searchParams.append(name+'[]', String(q));
        else u.searchParams.set(name, String(v));
      }
      u.searchParams.set('per_page','100');
      if (cursor != null) u.searchParams.set('cursor', String(cursor));
      const r = await request(u,{headers:{Authorization:key.trim()},redirect:'error',signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw Error('feed query unavailable');
      const j=await r.json();
      if(!Array.isArray(j?.data))throw Error('unrecognised feed payload');
      rows.push(...j.data); cursor=j.meta?.next_cursor;
      if(cursor==null)return rows;
      if(!id(cursor)||seen.has(cursor))throw Error('unrecognised feed cursor');
      seen.add(cursor);
    }
    throw Error('incomplete feed result');
  };
}
