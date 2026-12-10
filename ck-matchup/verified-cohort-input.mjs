// Read-only adapter for a single candidate review. No production or network wiring.
const slots = ['PG','SG','SF','PF','C'];
const validId = x => Number.isSafeInteger(x) && x > 0;
const time = x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) ? Date.parse(x) : NaN;
const lineNumber = x => typeof x === 'string' && /^\d+(?:\.\d+)?$/.test(x) ? Number(x) : NaN;

export function verifyStartingSlot({gameId,teamId,position,tipAt}, projections, starters){
  if(!validId(gameId)||!validId(teamId)||!slots.includes(position)||!Number.isFinite(tipAt)||
      !Array.isArray(projections)||!Array.isArray(starters)) return null;
  const matches=projections.filter(x=>x?.game_id===gameId&&x.team_id===teamId);
  if(matches.length!==1) return null;
  const p=matches[0], started=time(p.updated_at);
  if(p.status!=='confirmed'||!Number.isFinite(started)||started>tipAt||!Array.isArray(p.lineup)||p.lineup.length!==5) return null;
  if(!slots.every(k=>p.lineup.filter(x=>x?.position===k&&validId(x.player?.id)).length===1)||
      new Set(p.lineup.map(x=>x.player.id)).size!==5) return null;
  const actual=starters.filter(x=>x?.game_id===gameId&&x.team?.id===teamId&&x.starter===true);
  if(actual.length!==5||new Set(actual.map(x=>x.player?.id)).size!==5||
      p.lineup.some(x=>!actual.some(y=>y.player?.id===x.player.id))) return null;
  const playerId=p.lineup.find(x=>x.position===position).player.id;
  const match=actual.find(x=>x.player.id===playerId);
  const family={PG:'G',SG:'G',SF:'F',PF:'F',C:'C'}[position];
  if(match.position!==position&&match.position!==family) return null;
  return {gameId,teamId,position,playerId};
}

export function verifyOwnOpeningLine({gameId,playerId,propType,vendor,tipAt}, openings){
  if(!validId(gameId)||!validId(playerId)||!propType||!vendor||!Number.isFinite(tipAt)||!Array.isArray(openings)) return null;
  const matching=openings.filter(x=>x?.game_id===gameId&&x.player_id===playerId&&x.vendor===vendor&&
    x.prop_type===propType&&x.market?.type==='over_under');
  if(!matching.length) return null;
  const rows=matching.map(x=>({ownOpeningLine:lineNumber(x.line_value), openedAt:time(x.opened_at)}));
  if(rows.some(x=>!Number.isFinite(x.ownOpeningLine)||!Number.isFinite(x.openedAt))) return null;
  const pre=rows.filter(x=>x.openedAt<tipAt).sort((a,b)=>a.openedAt-b.openedAt);
  if(!pre.length) return null;
  // Use distinct pre-tip lines from the exact market, player, game and vendor.
  // The median of the supplied lines is a benchmark, not a real offered line.
  const lines=[...new Set(pre.map(x=>x.ownOpeningLine))].sort((a,b)=>a-b);
  const i=Math.floor(lines.length/2);
  if(lines.length===1)return {...pre[0],lineVerified:true,benchmarkKind:'single-verified-line'};
  const ownOpeningLine=lines.length%2?lines[i]:(lines[i-1]+lines[i])/2;
  return {ownOpeningLine,openedAt:pre.at(-1).openedAt,lineVerified:true,benchmarkKind:'estimated-median'};
}
