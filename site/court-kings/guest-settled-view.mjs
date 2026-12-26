// Guest response projections only. Never pass through an arbitrary source object.
const grades = new Set(['hit','miss']);
const str = v => typeof v === 'string' ? v : '';
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const strings = v => Array.isArray(v) ? v.filter(x=>typeof x==='string') : [];
const rows = v => Array.isArray(v) ? v : [];
const espnId = v => /^\d{1,12}$/.test(String(v||'')) ? String(v) : '';
function publicContext(r) {
 const event=espnId(r.espnGameId), player=espnId(r.espnPlayerId), score=r.verifiedScore, q=r.quarterRecord;
 const result={espnGameId:event,espnPlayerId:player,gameKey:str(r.gameKey)};
 if(score?.source==='espn_scoreboard_and_boxscore' && event && score.eventId===event && score.gameKey===r.gameKey && Number.isSafeInteger(score.awayScore) && Number.isSafeInteger(score.homeScore) && score.finalMargin===Math.abs(score.homeScore-score.awayScore)) result.verifiedScore={finalMargin:score.finalMargin};
 if(q?.source==='balldontlie_box_quarter' && event && player && q.gameId===event && q.playerId===player && Number.isSafeInteger(q.q1ToQ3Seconds) && q.q1ToQ3Seconds>=0 && Number.isSafeInteger(q.q4Seconds) && q.q4Seconds>=0 && q.q4Seconds<=720) result.quarterRecord={gameId:event,playerId:player,q1ToQ3Seconds:q.q1ToQ3Seconds,q4Seconds:q.q4Seconds,source:q.source};
 return result;
}
// A grade is only shown when the official final stat itself agrees with it.
function realResult(r) {
  if (!grades.has(r?.grade) || num(r.line) === null || num(r.finalStat) === null || r.finalStat === r.line) return false;
  return (r.side === 'under' ? r.finalStat < r.line : r.finalStat > r.line) === (r.grade === 'hit');
}
function publicSettledRows(value) {
  return rows(value).filter(r => r?.publicSettledEligible === true && realResult(r)).map((r,i) => ({
    snapshotKey:`public-result-${i}`, ...publicContext(r),
    grade:r.grade, player:str(r.player), team:str(r.team), game:str(r.game),
    market:str(r.market), marketLabel:str(r.marketLabel), side:r.side==='under'?'under':'over',
    line:num(r.line), finalStat:num(r.finalStat), originalScore:num(r.originalScore),
    signals:strings(r.signals), passedChecks:strings(r.passedChecks)
  }));
}
function bucket(value) {
  const allResults = publicSettledRows(value?.allResults), hits = allResults.filter(r=>r.grade==='hit');
  const misses = allResults.length-hits.length;
  return {available:true,allResults,hits,summary:{total:allResults.length,hits:hits.length,misses,pushes:0,voids:0,pending:0,decided:allResults.length,hitRatePct:allResults.length?100*hits.length/allResults.length:null}};
}
export function guestSettledScorecard(doc) {
  const out = bucket(doc);
  const signalsBreakdown = {};
  for (const name of ['King','Queen','Rebound','Steal','Block']) {
    if (doc?.signalsBreakdown?.[name]?.available === true) signalsBreakdown[name] = bucket(doc.signalsBreakdown[name]);
  }
  return {ok:true,guest:true,slateDate:str(doc?.slateDate),availableDates:strings(doc?.availableDates),archivedDates:strings(doc?.archivedDates),...out,signalsBreakdown};
}

// Read/write only the server-generated public projection namespace, never member records.
const publicCacheKey=date=>`court-kings/public-settled-v1:${date}`;
export async function readPublishedGuestScorecard(kv,live) {
 const date=live?.slateDate;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return live;
 const record=await kv.get(publicCacheKey(date));
 if(record?.schema!==1||record?.projection?.slateDate!==date)return live;
 // A fully settled durable record survives a cold worker restart. Fresh complete public grading
 // supersedes it on the authenticated path; guest requests never write.
 return {...record.projection,availableDates:live.availableDates,archivedDates:live.archivedDates};
}
export async function publishGuestScorecard(kv,graded) {
 const eligible=rows(graded?.allResults).filter(r=>r?.publicSettledEligible===true);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(graded?.slateDate||'') || !eligible.length || eligible.some(r=>!['hit','miss','push','void'].includes(r.grade)))return;
 const projection=guestSettledScorecard(graded);
 const key=publicCacheKey(projection.slateDate),next={schema:1,projection};
 if(JSON.stringify(await kv.get(key))===JSON.stringify(next))return;
 await kv.set(key,next);
}
const done = r => {
 const values=[r?.outcome,r?.statResult,r?.result].map(v=>String(v||'').toUpperCase());
 if(r?.reference===true || r?.trackingOnly===true || r?.pendingSlot===true || r?.publishToMembers===false || values.includes('PENDING'))return null;
 return values.some(v=>['HIT','WON','WIN'].includes(v))?'HIT':values.some(v=>['MISS','LOST','LOSS'].includes(v))?'MISS':null;
};
export function guestSettledTiffany(view) {
 const days=rows(view?.days).filter(r=>done(r)&&Array.isArray(r.legs)&&r.legs.length).map(r=>({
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
