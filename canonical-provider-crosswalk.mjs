// Server-only crosswalk for the exact providerQuote emitted by the BDL
// provenance lane. This is read-only verification, never an authorization
// to place a real wager or change a member's virtual ledger.
// Captured direct BDL records and official NBA schedule/roster evidence are
// mandatory. A team-pair key, approximate date, initials or synthetic IDs
// cannot establish identity.
const digits=x=>/^\d+$/.test(String(x??''))&&Number(x)>0;
const officialGame=x=>/^\d{10}$/.test(String(x??''));
const iso=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(x)?Date.parse(x):NaN;
const fullName=x=>typeof x==='string'?x.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim():'';
const tri=x=>typeof x==='string'&&/^[A-Z]{3}$/.test(x)?x:'';
const fresh=(snapshot,now,max)=>snapshot&&Number.isFinite(snapshot.capturedAt)&&snapshot.capturedAt<=now&&now-snapshot.capturedAt<=max;
const one=(arr,pred)=>{const a=(Array.isArray(arr)?arr:[]).filter(pred);return a.length===1?a[0]:null};
export function canonicalizeProviderSelection({selection,providerGames,providerPlayers,officialSchedule,officialRoster,now}){
  const q=selection?.providerQuote;
  // Existing #502 providerQuote shape. Source quote ID must be genuine,
  // not a fallback built by prefixing event/player/line.
  if(!q||q.source!=='BALLDONTLIE'||!digits(q.quoteId)||!digits(q.providerEventId)||!digits(q.providerPlayerId)||
      typeof q.vendor!=='string'||!q.vendor.trim()||typeof selection.id!=='string'||!selection.id||
      !['regular','alt'].includes(selection.kind)||selection.line!==q.line||selection.decimalOdds!==q.decimalOdds||
      selection.side!==q.side||selection.market!==q.market||!Number.isFinite(q.decimalOdds)||q.decimalOdds<=1||
      !Number.isFinite(iso(q.quotedAt))||iso(q.quotedAt)>now||now-iso(q.quotedAt)>=1800000||
      !Number.isFinite(q.expiresAt)||q.expiresAt<=now||q.expiresAt>iso(q.quotedAt)+1800000)return null;
  // Source metadata must be direct API capture, not analytics-derived proxy.
  if(!fresh(providerGames,now,1800000)||providerGames.source!=='BALLDONTLIE:/v1/games'||
     !fresh(providerPlayers,now,21600000)||providerPlayers.source!=='BALLDONTLIE:/v1/players/active'||
     !fresh(officialSchedule,now,300000)||officialSchedule.source!=='NBA:official-scoreboard'||
     !fresh(officialRoster,now,21600000)||officialRoster.source!=='NBA:official-current-roster'||officialRoster.complete!==true)return null;
  const pg=one(providerGames.rows,g=>String(g?.id)===q.providerEventId);
  const pp=one(providerPlayers.rows,p=>String(p?.id)===q.providerPlayerId);
  if(!pg||!pp||pg.postponed===true||pg.status_state==='final')return null;
  const away=tri(pg.visitor_team?.abbreviation),home=tri(pg.home_team?.abbreviation),tip=iso(pg.datetime);
  const team=tri(pp.team?.abbreviation),name=fullName([pp.first_name,pp.last_name].filter(Boolean).join(' '));
  if(!away||!home||away===home||!Number.isFinite(tip)||tip<=now||![away,home].includes(team)||name.split(' ').length<2||
     fullName(selection.player)!==name||selection.team!==team)return null;
  const event=one(officialSchedule.rows,g=>officialGame(g?.gameId)&&g.away===away&&g.home===home&&
      iso(g.tipUTC)===tip&&Number(g.status)===1);
  if(!event)return null;
  // Reject duplicate full names even on different teams when same provider
  // identity cannot be uniquely reconciled. No inferred traded/TOT roster.
  const names=(Array.isArray(officialRoster.rows)?officialRoster.rows:[]).filter(p=>fullName(p?.name)===name);
  const player=names.length===1?names[0]:null;
  if(!player||!digits(player.id)||player.team!==team||player.traded!==false||player.active!==true)return null;
  return {
    quote:{...q,selectionId:selection.id,kind:selection.kind},
    mapping:{verified:true,providerEventId:q.providerEventId,providerPlayerId:q.providerPlayerId,
      officialGameId:String(event.gameId),officialPlayerId:String(player.id),tipAt:tip,status:'scheduled',
      evidence:'exact BDL game/player rows + official NBA ordered matchup/UTC tip + unique active roster name/team',
      capturedAt:Math.min(providerGames.capturedAt,providerPlayers.capturedAt,officialSchedule.capturedAt,officialRoster.capturedAt)}
  }
}
export function createCanonicalQuoteLoaders({readSnapshot,clock}){
  // Snapshot supplied by a trusted server collector. Consumer must retain
  // exact provenance and scoped official evidence, never use public UI data.
  const cache=new WeakMap();
  const get=async(uow)=>{
    if(!cache.has(uow))cache.set(uow,await readSnapshot({uow}));
    return cache.get(uow)
  };
  const resolved=async({uow,quoteId,selectionId})=>{
    const snap=await get(uow);if(!snap)return null;
    const selection=one(snap.selections,x=>x?.id===selectionId&&x.providerQuote?.quoteId===quoteId);
    return canonicalizeProviderSelection({selection,providerGames:snap.providerGames,providerPlayers:snap.providerPlayers,officialSchedule:snap.officialSchedule,officialRoster:snap.officialRoster,now:clock()})
  };
  return {
    loadQuote:async req=>(await resolved(req))?.quote||null,
    loadOfficialMapping:async({uow,providerEventId,providerPlayerId,quoteId,selectionId})=>{
      const r=await resolved({uow,quoteId,selectionId});
      return r?.mapping.providerEventId===providerEventId&&r.mapping.providerPlayerId===providerPlayerId?r.mapping:null
    }
  }
}
