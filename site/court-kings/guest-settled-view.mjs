// Guest response projections only. Never pass through an arbitrary source object.
const grades = new Set(['hit','miss']);
const str = v => typeof v === 'string' ? v : '';
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const strings = v => Array.isArray(v) ? v.filter(x=>typeof x==='string') : [];
const rows = v => Array.isArray(v) ? v : [];
function publicSettledRows(value) {
  return rows(value).filter(r => grades.has(r?.grade)).map(r => ({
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
