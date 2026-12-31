// Guest response projections only. Never pass through an arbitrary source object.
const grades = new Set(['hit','miss']);
const terminal = new Set(['HIT','WON','WIN','MISS','LOST','LOSS','VOID','PUSH','SETTLED','FINAL','COMPLETED','POST']);
const hasUnsettled = r => !r || r.pending===true || r.pendingSlot===true || r.frozenPretip===true || r.reference===true || r.trackingOnly===true || r.publishToMembers===false || ['status','state','outcome','statResult','result'].some(k=>r[k]!=null&&String(r[k]).trim()&&!terminal.has(String(r[k]).trim().toUpperCase()));
const str = v => typeof v === 'string' ? v : '';
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const strings = v => Array.isArray(v) ? v.filter(x=>typeof x==='string') : [];
const rows = v => Array.isArray(v) ? v : [];
const espnId = v => /^\d{1,12}$/.test(String(v||'')) ? String(v) : '';
const GUEST_SIGNALS = ['King', 'Queen'];

function publicContext(r,cached=false) {
 const event=espnId(r.espnGameId), player=espnId(r.espnPlayerId), score=r.verifiedScore, q=r.quarterRecord;
 const result={espnGameId:event,espnPlayerId:player,gameKey:str(r.gameKey)};
 if(score?.source==='espn_scoreboard_and_boxscore' && event && score.eventId===event && score.gameKey===r.gameKey && Number.isSafeInteger(score.awayScore) && Number.isSafeInteger(score.homeScore) && score.finalMargin===Math.abs(score.homeScore-score.awayScore)) {
   result.verifiedScore={finalMargin:score.finalMargin};
   // Rebuild from verified numbers only. Never copy provider or member free text.
   if (/^[A-Z]{2,3}-[A-Z]{2,3}$/.test(r.gameKey) &&
       [score.awayScore,score.homeScore].every(n=>n>=0 && n<1000)) {
     const [away,home]=r.gameKey.split('-');
     result.finalScoreLabel=away+' '+score.awayScore+' · '+home+' '+score.homeScore+' (Final)';
   }
 }
 if(q?.source==='balldontlie_box_quarter' && event && player && q.gameId===event && q.playerId===player && Number.isSafeInteger(q.q1ToQ3Seconds) && q.q1ToQ3Seconds>=0 && Number.isSafeInteger(q.q4Seconds) && q.q4Seconds>=0 && q.q4Seconds<=720) result.quarterRecord={gameId:event,playerId:player,q1ToQ3Seconds:q.q1ToQ3Seconds,q4Seconds:q.q4Seconds,source:q.source};
 if(cached && !result.verifiedScore && Number.isSafeInteger(score?.finalMargin)&&score.finalMargin>=0) result.verifiedScore={finalMargin:score.finalMargin};
 if(cached && !result.finalScoreLabel && event && result.verifiedScore) {
   const parts=/^([A-Z]{2,3}) (\d{1,3}) · ([A-Z]{2,3}) (\d{1,3}) \(Final\)$/.exec(str(r.finalScoreLabel));
   if(parts && parts[1]+'-'+parts[3]===r.gameKey && Math.abs(parts[2]-parts[4])===result.verifiedScore.finalMargin)
     result.finalScoreLabel=parts[0];
 }
 return result;
}
// A grade is only shown when the official final stat itself agrees with it.
function realResult(r) {
  if (hasUnsettled(r) || !grades.has(r?.grade) || num(r.line) === null || num(r.finalStat) === null || r.finalStat === r.line) return false;
  return (r.side === 'under' ? r.finalStat < r.line : r.finalStat > r.line) === (r.grade === 'hit');
}
function publicSettledRows(value, cached=false, signalName='') {
  return rows(value)
    .filter(r => r?.side === 'over' || (signalName !== 'King' && (signalName || !strings(r?.signals).includes('King'))))
    .filter(r => (cached ? /^public-result-(?:(?:king|queen)-)?\d+$/.test(r?.snapshotKey||'') : r?.publicSettledEligible === true) && realResult(r))
    .map((r, i) => {
      const prefix = signalName ? `public-result-${signalName.toLowerCase()}-` : 'public-result-';
      const sigs = signalName
        ? [signalName]
        : strings(r.signals).filter(s => GUEST_SIGNALS.includes(s));
      const base = {
        snapshotKey: `${prefix}${i}`,
        ...publicContext(r, cached),
        grade: r.grade,
        player: str(r.player),
        team: str(r.team),
        game: str(r.game),
        market: str(r.market),
        marketLabel: str(r.marketLabel),
        side: r.side === 'under' ? 'under' : 'over',
        line: num(r.line),
        finalStat: num(r.finalStat),
        ...(sigs.length ? { signals: sigs } : {}),
      };
      if (signalName === 'King' && ['original', 'court-v1', 'court-v2'].includes(r.kingRule)) base.kingRule = r.kingRule;
      if (signalName === 'Queen' || r.isQueenAltLine === true) {
        base.isQueenAltLine = true;
        if (num(r.openingLine) !== null) base.openingLine = num(r.openingLine);
        if (r.queenRule === true) base.queenRule = true;
      }
      return base;
    });
}
function summarizeRows(allResults) {
  const hits = allResults.filter(r => r.grade === 'hit');
  const misses = allResults.length - hits.length;
  return {
    available: true,
    allResults,
    hits,
    summary: {
      total: allResults.length,
      hits: hits.length,
      misses,
      pushes: 0,
      voids: 0,
      pending: 0,
      decided: allResults.length,
      hitRatePct: allResults.length ? (100 * hits.length) / allResults.length : null,
    },
  };
}
// Old public snapshots store the graded alternate in line, without queenAltLine.
function guestQueenRows(list) {
  const distance = r => r.openingLine > 0
    ? Math.round(Math.abs(10 * r.line - 7 * r.openingLine) * 1000) : Infinity;
  const best = new Map();
  for (const row of list) {
    const game = row.gameKey || row.espnGameId || row.game;
    const player = row.player?.trim().toLowerCase() || row.espnPlayerId;
    const key = game && player && row.market ? JSON.stringify([game, player, row.market]) : row;
    const old = best.get(key);
    if (!old || distance(row) < distance(old) ||
        (distance(row) === distance(old) && row.line < old.line)) best.set(key, row);
  }
  return [...best.values()];
}
function guestSignalBreakdown(doc, cached=false) {
  const out = {};
  for (const sig of GUEST_SIGNALS) {
    const raw = doc?.signalsBreakdown?.[sig];
    const list = publicSettledRows(raw?.allResults, cached, sig);
    const b = summarizeRows(sig === 'Queen' ? guestQueenRows(list) : list);
    b.available = Boolean(raw?.available || list.length);
    out[sig] = b;
  }
  return out;
}
function combineKingQueen(signalsBreakdown) {
  const seen = new Set();
  const combined = [];
  for (const sig of GUEST_SIGNALS) {
    for (const row of rows(signalsBreakdown?.[sig]?.allResults)) {
      const k = `${row.player}|${row.market}|${row.side}|${row.line}|${row.grade}`;
      if (seen.has(k)) {
        const prev = combined.find(x => `${x.player}|${x.market}|${x.side}|${x.line}|${x.grade}` === k);
        if (prev && Array.isArray(prev.signals) && !prev.signals.includes(sig)) prev.signals.push(sig);
        continue;
      }
      seen.add(k);
      combined.push({ ...row, signals: Array.isArray(row.signals) ? [...row.signals] : [sig] });
    }
  }
  return summarizeRows(combined);
}
const removed = r => Number.isSafeInteger(r?.count) && r.count > 0 && Number.isSafeInteger(r.hits) && Number.isSafeInteger(r.decided) ? {removedAfter:{count:r.count,hits:r.hits,decided:r.decided}} : {};

// Non-members Top Prop Results: settled King Signal + Queen Alt Lines results ONLY, zero pending bets.
export function guestSettledScorecard(doc, cached=false) {
  const signalsBreakdown = guestSignalBreakdown(doc, cached);
  const rawSb = doc?.signalsBreakdown;
  const hasRealBreakdown = Boolean(
    rawSb && typeof rawSb === 'object' && Object.keys(rawSb).some(k => rawSb[k]?.available || rows(rawSb[k]?.allResults).length)
  );
  const out = hasRealBreakdown
    ? combineKingQueen(signalsBreakdown)
    : summarizeRows(publicSettledRows(doc?.allResults, cached).filter(r => {
        if (!Array.isArray(r.signals) || !r.signals.length) return true;
        return r.signals.some(s => GUEST_SIGNALS.includes(s));
      }));
  return {
    ok: true,
    guest: true,
    slateDate: str(doc?.slateDate),
    availableDates: strings(doc?.availableDates),
    archivedDates: strings(doc?.archivedDates),
    ...out,
    ...removed(doc?.removedAfter),
    signalsAvailable: true,
    signalsBreakdown,
  };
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
 // Schema 3 includes settled King Signal + Queen Alt Lines breakdowns. Older schemas recompute from KV.
 if(record?.schema===3&&record?.projection?.slateDate===date&&completeProof(record.completion,date)) {
   return {
     ...guestSettledScorecard(record.projection, true),
     slateDate: date,
     availableDates: [date],
     archivedDates: [],
   };
 }
 return null;
}
export async function publishGuestScorecard(kv,graded) {
 if(!isSettledSlate(graded))return;
 const projection=guestSettledScorecard(graded);
 const key=publicCacheKey(projection.slateDate),next={schema:3,completion:graded.slateCompletion,projection};
 projection.availableDates=[projection.slateDate];projection.archivedDates=[];
 if(JSON.stringify(await kv.get(key))===JSON.stringify(next))return;
 await kv.set(key,next);
}
// Never read arbitrary requested current rows; choose newest independently verified
// complete slate (even honest empty), with no guest provider calls or writes.
// With a request (owner, 28 Dec 2026) a guest may also open an earlier day or "all", but only among days that passed that same check;
// anything else still gets the newest complete day.
export async function newestCompletedGuestScorecard(kv,dates,readGraded,requested=null){
 if(typeof requested==='string'){
  const days=[];
  for(const date of rows(dates)){const day=await newestCompletedGuestScorecard(kv,[date],readGraded);if(day.slateDate===date&&(!days.length||day.allResults.length))days.push(day);}
  if(days.length){
   const availableDates=days.map(d=>d.slateDate);
   if(requested==='all'){const {latestResults}=await import('./all-dates.mjs');return {...latestResults(days,availableDates),guest:true};}
   return {...(days.find(d=>d.slateDate===requested)||days[0]),availableDates,archivedDates:[]};
  }
 }
 for(const date of dates){
  const durable=await readPublishedGuestScorecard(kv,{slateDate:date});
  if(durable)return durable;
  const graded=await readGraded(date);
  if(isSettledSlate(graded))return {...guestSettledScorecard(graded),availableDates:[date],archivedDates:[]};
 }
 return {...guestSettledScorecard({slateDate:null,allResults:[]}),slateDate:null,unavailable:true,availableDates:[],archivedDates:[]};
}
export async function guestSignalRecords(kv, dates, readGraded, replay, keepKing = () => true) {
  const days = new Set();
  const kingHistory = [];
  const saved = [];
  const queenHistory = [];
  for (const date of new Set(rows(dates))) {
    const published = await readPublishedGuestScorecard(kv, { slateDate: date });
    const graded = (!published || replay) && readGraded ? await readGraded(date) : null;
    const fresh = graded && (isSettledSlate(graded) || replay) ? guestSettledScorecard(graded) : null;
    const kings = rows(graded?.signalsBreakdown?.King?.allResults);
    for (const r of kings) if (r.side === 'over') saved.push({ ...r, date });
    if (!published && !fresh) continue;
    for (const sig of GUEST_SIGNALS) {
      const unique = new Map();
      for (const day of [published, fresh]) {
        for (const row of rows(day?.signalsBreakdown?.[sig]?.allResults)) {
          const key = [row.espnGameId || row.game, row.espnPlayerId || row.player, row.market, row.side, row.line, sig === 'Queen' ? row.openingLine : null].join('|');
          unique.set(key, { ...row, date, snapshotKey: date + '-' + row.snapshotKey });
        }
      }
      if (unique.size || published || isSettledSlate(graded)) days.add(date);
      if (sig === 'King') kingHistory.push(...[...unique.values()].filter(keepKing));
      else queenHistory.push(...guestQueenRows(unique.values()));
    }
  }
  const additions = replay ? replay([...saved, ...kingHistory]) : [];
  for (const row of additions) {
    const [safe] = publicSettledRows([{ ...row, publicSettledEligible: true }], false, 'King');
    if (!safe) continue;
    days.add(row.date);
    kingHistory.push({ ...safe, date: row.date, replay: true, snapshotKey: 'public-replay-' + kingHistory.length });
  }
  queenHistory.sort((a,b) => b.date.localeCompare(a.date));
  kingHistory.sort((a,b) => b.date.localeCompare(a.date));
  const pack = entries => {
    const decided = entries.length;
    const hits = entries.filter(r => r.grade === 'hit').length;
    return { hits, misses: decided - hits, decided, hitRatePct: decided ? Math.round(1000 * hits / decided) / 10 : null };
  };
  const sorted = [...days].sort();
  const king = pack(kingHistory), queen = pack(queenHistory);
  const result = { ok: true, guest: true, slatesCounted: sorted.length, from: sorted[0] || null,
    to: sorted.at(-1) || null, king, queen };
  if (replay) result.settledHistory = { guest: true, from: result.from, kingHistory, queenHistory,
    kingReplay: kingHistory.some(r => r.replay), signals: { King: king, Queen: queen } };
  return result;
}
const done = r => {
 const values=[r?.outcome,r?.statResult,r?.result].map(v=>String(v||'').toUpperCase());
 if(hasUnsettled(r))return null;
 const hit=values.some(v=>['HIT','WON','WIN'].includes(v)),miss=values.some(v=>['MISS','LOST','LOSS'].includes(v));return hit&&!miss?'HIT':miss&&!hit?'MISS':null;
};
const projectLadderLeg = l => ({
 player: str(l?.player),
 market: str(l?.market),
 line: typeof l?.line === 'number' ? l.line : str(l?.line),
 game: str(l?.game),
});
export function guestSettledTiffany(view) {
 const days=rows(view?.days).filter(r=>done(r)&&Array.isArray(r.legs)&&r.legs.length&&r.legs.every(l=>!hasUnsettled(l))).map(r=>({
  day:num(r.day),date:str(r.date),game:str(r.game),result:done(r),outcome:done(r),
  legs:r.legs.map(projectLadderLeg)
 }));
 return {guest:true,locked:true,source:'Ai_Tiffany',name:'Ladder Challenge',total:10,totalDays:10,days,resultedBets:days,betHistory:days,pendingPicks:[],pendingSlot:null,pendingBet:null,twoLegParlay:null,lastThreeProps:[],tiffanyAiPicks:[]};
}
// Public Ladder Challenge view for non-members on /challenge-center (owner, 28 Dec 2026):
// Lets guests play Straight Shot on the 3D staircase and see AI pending bets on the orange level,
// without exposing private member balances or account IDs.
export function guestLadderOfficial(view) {
 const isPendingRow = r => r && r.publishToMembers !== false && r.reference !== true && r.trackingOnly !== true && (
   r.pendingSlot === true || ['PENDING', 'REPLAY', 'OPEN'].includes(String(r.outcome || r.result || r.statResult || '').toUpperCase())
 );
 const projectDay = r => {
  const settled = done(r);
  const pending = !settled && isPendingRow(r);
  if (!settled && !pending) return null;
  const legs = rows(r.legs).filter(l => l && (l.player || l.market)).map(projectLadderLeg);
  if (!legs.length && settled) return null;
  return {
   day: num(r.day),
   date: str(r.date),
   game: str(r.game),
   result: settled || 'PENDING',
   outcome: settled || 'PENDING',
   ...(pending ? { pendingSlot: true } : {}),
   ...(num(r.odds) !== null ? { odds: num(r.odds) } : {}),
   legs,
  };
 };
 const days = rows(view?.days).map(projectDay).filter(Boolean);
 const resultedBets = days.filter(d => d.result === 'HIT' || d.result === 'MISS');
 const pendingFromDays = days.filter(d => d.result === 'PENDING');
 const projectedSlot = view?.pendingSlot ? projectDay({ ...view.pendingSlot, pendingSlot: true }) : null;
 const pendingPicks = rows(view?.pendingPicks).map(r => projectDay({ ...r, pendingSlot: true })).filter(Boolean);
 const allPending = pendingPicks.length ? pendingPicks : (projectedSlot ? [projectedSlot] : pendingFromDays);
 const pendingSlot = projectedSlot || allPending[0] || null;
 const doneCount = num(view?.done) !== null ? num(view.done) : resultedBets.filter(d => d.result === 'HIT').length;
 const level = num(view?.level) !== null ? num(view.level) : Math.min(10, doneCount + 1);
 return {
  guest: true,
  locked: false,
  source: 'Ai_Tiffany',
  name: 'Ladder Challenge',
  total: 10,
  totalDays: 10,
  level,
  done: doneCount,
  days,
  resultedBets,
  betHistory: resultedBets,
  pendingPicks: allPending,
  pendingSlot,
  pendingBet: pendingSlot,
  twoLegParlay: null,
  lastThreeProps: days.slice(-3),
  tiffanyAiPicks: allPending,
 };
}
const publicName = r => /@/.test(String(r?.displayName||''))?'Member':str(r?.displayName)||'Member';
export function guestAggregateLeaderboards(board) {
 const progress=rows(board?.progress).filter(r=>!r.staff && (r.id==='tiffany_ai'||num(r.hits)>0)).map(r=>({guest:true,displayName:publicName(r),rank:num(r.rank),hits:num(r.hits),record:/^\d+-\d+$/.test(r.record||'')?r.record:'',strike:num(r.strike),weekStreak:num(r.weekStreak),units:num(r.units)}));
 const ladder=rows(board?.ladderLeaders).filter(r=>!r.staff && num(r.ladderRuns)>0).map(r=>({guest:true,displayName:publicName(r),rank:num(r.rank),ladderRuns:num(r.ladderRuns),ladderWins:num(r.ladderWins),ladderStrike:num(r.ladderStrike)}));
 return {guest:true,progress,ladderLeaders:ladder,ladder,tiffany:null,activeClimbers:[],allTimeFinishers:[]};
}
