// Review prototype. No runtime wiring, network I/O, odds/selection, or publishing.
const validId=n=>Number.isSafeInteger(n)&&n>0;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const positions=new Set(['PG','SG','SF','PF','C']);
export function gradeComparedMatchup(context,rows){
  const {games,opponentId,market,side,position,preGameLineSource}=context??{};
  if(!validId(opponentId)||!positions.has(position)||!['over','under'].includes(side)||
    typeof market!=='string'||!market||preGameLineSource!=='verified-opening-lines'||
    !Array.isArray(games)||games.length!==10||new Set(games).size!==10||
    !games.every(validId)||!Array.isArray(rows))return null;
  const valid=new Map();
  for(const r of rows){
    if(!r?.eligibleComparable||r.opponentId!==opponentId||r.position!==position||
       r.market!==market||r.side!==side||!games.includes(r.gameId))continue;
    // Selected comparable missing any evidence makes maximum coverage unknown.
    if(!finite(r.minutes)||r.minutes<28||!finite(r.actual)||r.actual<0||
       !finite(r.ownOpeningLine)||r.ownOpeningLine<0||!finite(r.openedAt)||
       !finite(r.tipAt)||r.openedAt>=r.tipAt||!validId(r.playerId)||r.lineVerified!==true)return null;
    const key=r.gameId+':'+r.playerId;
    if(valid.has(key))return null;
    const margin=(r.actual-r.ownOpeningLine)*(side==='over'?1:-1);
    const outcome=margin>0?'hit':margin===0?'push':margin>=-1.5?'close':'miss';
    valid.set(key,{gameId:r.gameId,playerId:r.playerId,outcome});
  }
  const all=[...valid.values()];
  const split=ids=>{
    const matched=all.filter(r=>ids.includes(r.gameId));
    const summary={hit:0,close:0,miss:0,push:0};
    for(const r of matched)summary[r.outcome]++;
    return {...summary,decisions:matched.length-summary.push,
      games:new Set(matched.filter(r=>r.outcome!=='push').map(x=>x.gameId)).size};
  };
  const l5=split(games.slice(0,5)),l10=split(games);
  if(l5.decisions<3||l10.decisions<5||l5.games<3||l10.games<5)return null;
  const hit=s=>s.hit/s.decisions, near=s=>(s.hit+s.close)/s.decisions;
  // Proposed CK bracket, calibrated to the signed-off examples in review.
  // No use of the candidate's line or candidate's own hit rate in this scale.
  const grade=[l5,l10].every(s=>hit(s)>=.70&&near(s)>=.85)?'A':
    [l5,l10].every(s=>near(s)>=.60)?'B':'C';
  return {grade,method:'ck-opponent-own-opening-lines-draft-v1',l5,l10};
}
