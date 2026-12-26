// Guest response projections only. Never pass through an arbitrary source object.
const grades = new Set(['hit','miss']);
const terminal = new Set(['HIT','WON','WIN','MISS','LOST','LOSS','VOID','PUSH','SETTLED','FINAL','COMPLETED','POST']);
const hasUnsettled = r => !r || r.pending===true || r.pendingSlot===true || r.frozenPretip===true || r.reference===true || r.trackingOnly===true || r.publishToMembers===false || ['status','state','outcome','statResult','result'].some(k=>r[k]!=null&&String(r[k]).trim()&&!terminal.has(String(r[k]).trim().toUpperCase()));
const str = v => typeof v === 'string' ? v : '';
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const strings = v => Array.isArray(v) ? v.filter(x=>typeof x==='string') : [];
const rows = v => Array.isArray(v) ? v : [];
const espnId = v => /^\d{1,12}$/.test(String(v||'')) ? String(v) : '';
function publicContext(r,cached=false) {
 const event=espnId(r.espnGameId), player=espnId(r.espnPlayerId), score=r.verifiedScore, q=r.quarterRecord;
 const result={espnGameId:event,espnPlayerId:player,gameKey:str(r.gameKey)};
 if(score?.source==='espn_scoreboard_and_boxscore' && event && score.eventId===event && score.gameKey===r.gameKey && Number.isSafeInteger(score.awayScore) && Number.isSafeInteger(score.homeScore) && score.finalMargin===Math.abs(score.homeScore-score.awayScore)) result.verifiedScore={finalMargin:score.finalMargin};
 if(q?.source==='balldontlie_box_quarter' && event && player && q.gameId===event && q.playerId===player && Number.isSafeInteger(q.q1ToQ3Seconds) && q.q1ToQ3Seconds>=0 && Number.isSafeInteger(q.q4Seconds) && q.q4Seconds>=0 && q.q4Seconds<=720) result.quarterRecord={gameId:event,playerId:player,q1ToQ3Seconds:q.q1ToQ3Seconds,q4Seconds:q.q4Seconds,source:q.source};
 if(cached && !result.verifiedScore && Number.isSafeInteger(score?.finalMargin)&&score.finalMargin>=0) result.verifiedScore={finalMargin:score.finalMargin};
 return result;
}
// A grade is only shown when the official final stat itself agrees with it.
function realResult(r) {
  if (hasUnsettled(r) || !grades.has(r?.grade) || num(r.line) === null || num(r.finalStat) === null || r.finalStat === r.line) return false;
  return (r.side === 'under' ? r.finalStat < r.line : r.finalStat > r.line) === (r.grade === 'hit');
}
function publicSettledRows(value,cached=false) {
  return rows(value).filter(r => (cached ? /^public-result-\d+$/.test(r?.snapshotKey||'') : r?.publicSettledEligible === true) && realResult(r)).map((r,i) => ({
    snapshotKey:`public-result-${i}`, ...publicContext(r,cached),
    grade:r.grade, player:str(r.player), team:str(r.team), game:str(r.game),
    market:str(r.market), marketLabel:str(r.marketLabel), side:r.side==='under'?'under':'over',
    line:num(r.line), finalStat:num(r.finalStat),
    // No member filter labels, private checks or source notes on the guest projection.
  }));
}
function bucket(value,cached=false) {
  const allResults = publicSettledRows(value?.allResults,cached), hits = allResults.filter(r=>r.grade==='hit');
  const misses = allResults.length-hits.length;
  return {available:true,allResults,hits,summary:{total:allResults.length,hits:hits.length,misses,pushes:0,voids:0,pending:0,decided:allResults.length,hitRatePct:allResults.length?100*hits.length/allResults.length:null}};
}
export function guestSettledScorecard(doc) {
  const out = bucket(doc);
  return {ok:true,guest:true,slateDate:str(doc?.slateDate),availableDates:strings(doc?.availableDates),archivedDates:strings(doc?.archivedDates),...out,signalsBreakdown:{} };
}

// Read/write only the server-generated public projection namespace, never member records.
const publicCacheKey=date=>`court-kings/public-settled-v1:${date}`;
function completeProof(p,date){
 return p?.complete===true&&p.slateDate===date&&p.source==="espn_scoreboard_and_boxscore"&&Number.isInteger(p.scheduledGames)&&p.scheduledGames>0&&p.terminalGames===p.scheduledGames&&typeof p.checkedAt==="string"&&Number.isFinite(Date.parse(p.checkedAt));
}
function isSettledSlate(graded){
 const date=graded?.slateDate,eligible=rows(graded?.allResults).filter(r=>r?.publicSettledEligible===true);
 return completeProof(graded?.slateCompletion,date)&&eligible.every(r=>['hit','miss','push','void'].includes(r.grade)&&!hasUnsettled(r));
}
export async function readPublishedGuestScorecard(kv,live) {
 const date=live?.slateDate;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return null;
 const record=await kv.get(publicCacheKey(date));
 // A prior public projection alone never proves the entire scheduled slate ended.
 if(record?.schema===2&&record?.projection?.slateDate===date&&completeProof(record.completion,date))
   return {ok:true,guest:true,slateDate:date,availableDates:[date],archivedDates:[],...bucket(record.projection,true),signalsBreakdown:{}};
 return null;
}
export async function publishGuestScorecard(kv,graded) {
 if(!isSettledSlate(graded))return;
 const projection=guestSettledScorecard(graded);
 const key=publicCacheKey(projection.slateDate),next={schema:2,completion:graded.slateCompletion,projection};
 projection.availableDates=[projection.slateDate];projection.archivedDates=[];
 if(JSON.stringify(await kv.get(key))===JSON.stringify(next))return;
 await kv.set(key,next);
}
// Never read arbitrary requested current rows; choose newest independently verified
// complete slate (even honest empty), with no guest provider calls or writes.
export async function newestCompletedGuestScorecard(kv,dates,readGraded){
 for(const date of dates){
  const durable=await readPublishedGuestScorecard(kv,{slateDate:date});
  if(durable)return durable;
  const graded=await readGraded(date);
  if(isSettledSlate(graded))return {...guestSettledScorecard(graded),availableDates:[date],archivedDates:[]};
 }
 return {...guestSettledScorecard({slateDate:null,allResults:[]}),slateDate:null,unavailable:true,availableDates:[],archivedDates:[]};
}
const done = r => {
 const values=[r?.outcome,r?.statResult,r?.result].map(v=>String(v||'').toUpperCase());
 if(hasUnsettled(r))return null;
 const hit=values.some(v=>['HIT','WON','WIN'].includes(v)),miss=values.some(v=>['MISS','LOST','LOSS'].includes(v));return hit&&!miss?'HIT':miss&&!hit?'MISS':null;
};
export function guestSettledTiffany(view) {
 const days=rows(view?.days).filter(r=>done(r)&&Array.isArray(r.legs)&&r.legs.length&&r.legs.every(l=>!hasUnsettled(l))).map(r=>({
  day:num(r.day),date:str(r.date),game:str(r.game),result:done(r),outcome:done(r),
  legs:r.legs.map(l=>({player:str(l.player),market:str(l.market),line:typeof l.line==='number'?l.line:str(l.line),game:str(l.game)}))
 }));
 return {guest:true,locked:true,source:'Ai_Tiffany',name:'Ladder Challenge',total:10,totalDays:10,days,resultedBets:days,betHistory:days,pendingPicks:[],pendingSlot:null,pendingBet:null,twoLegParlay:null,lastThreeProps:[],tiffanyAiPicks:[]};
}
const publicName = r => /@/.test(String(r?.displayName||''))?'Member':str(r?.displayName)||'Member';
export function guestAggregateLeaderboards(board) {
 const progress=rows(board?.progress).filter(r=>!r.staff && (r.id==='tiffany_ai'||num(r.hits)>0)).map(r=>({guest:true,displayName:publicName(r),rank:num(r.rank),hits:num(r.hits),record:/^\d+-\d+$/.test(r.record||'')?r.record:'',strike:num(r.strike),weekStreak:num(r.weekStreak),units:num(r.units)}));
 const ladder=rows(board?.ladderLeaders).filter(r=>!r.staff && num(r.ladderRuns)>0).map(r=>({guest:true,displayName:publicName(r),rank:num(r.rank),ladderRuns:num(r.ladderRuns),ladderWins:num(r.ladderWins),ladderStrike:num(r.ladderStrike)}));
 return {guest:true,progress,ladderLeaders:ladder,ladder,tiffany:null,activeClimbers:[],allTimeFinishers:[]};
}


export function guestEmptySlate() {
 return {guest:true,public:true,generatedAt:null,fetchedAt:null,liveSource:'guest-stats-only',games:[],props:[],counts:{totalProps:0,coinEligibleProps:0},rosterPositions:{},espnPlayerIds:{}};
}
export function guestTopScorers(doc) {
 const good=['fresh','stale'].includes(doc?.status), seen=new Set();
 const players=good?rows(doc.players).filter(p=>Number.isSafeInteger(p?.id)&&p.id>0&&typeof p.name==='string'&&p.name.trim()&&/^[A-Z]{3}$/.test(p.team||'')&&Number.isInteger(p.GP)&&p.GP>0&&Number.isInteger(p.PTS)&&p.PTS>=0).map(p=>({id:p.id,name:p.name,team:p.team,GP:p.GP,PTS:p.PTS})): [];
 players.sort((a,b)=>b.PTS*a.GP-a.PTS*b.GP||a.id-b.id);
 const top=players.filter(p=>{if(seen.has(p.id))return false;seen.add(p.id);return true}).slice(0,50);
 return {guest:true,season:str(doc?.season),seasonType:'Regular Season',source:'NBA.com Traditional',status:top.length?doc.status:'unavailable',updated:num(doc?.updated),players:top};
}
