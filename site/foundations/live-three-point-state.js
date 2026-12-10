/**
 * Read-only three-point display state. No balances, betting or settlement.
 * Source: server.mjs GET /api/nba?feed=boxscore&gameId=##########,
 * whose response is the NBA liveData boxscore {game:{homeTeam,awayTeam}}.
 * A normalized snapshot verifies identity and shape; it is an aggregate box-score
 * observation, NOT play-by-play evidence of an individual shot. Callers must fetch
 * the existing authenticated proxy and must not turn these steps into rewards.
 * Keep state through polling/reconnection. First load and stale reconnection sync
 * the existing count without replaying historical celebrations.
 */

const MAX_THREES = 200;
const GAME_ID = /^\d{10}$/;
const PLAYER_ID = /^\d{1,12}$/;
const safeTime = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const idOf = value => (typeof value === 'number' || typeof value === 'string') ? String(value) : '';
const countOf = value => {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 && count <= MAX_THREES ? count : null;
};

export function createLiveThreePointState({gameId, playerId} = {}) {
  const game = idOf(gameId), player = idOf(playerId);
  if (!GAME_ID.test(game) || !PLAYER_ID.test(player)) throw new TypeError('Choose a verified NBA game and player ID.');
  return {gameId:game, playerId:player, count:null, highWaterCount:null, gameStatus:null, lastReceivedAt:null, lastRequestStartedAt:null, sourceUpdatedAt:null, unavailableReason:null, seenEventIds:[], provenance:'aggregate-boxscore'};
}

/** requestStartedAt must be captured BEFORE fetching, so slow earlier polls lose. */
export function readNbaThreePointSnapshot(payload, {gameId, playerId, receivedAt=Date.now(), requestStartedAt=receivedAt} = {}) {
  const expectedGame=idOf(gameId), expectedPlayer=idOf(playerId);
  const invalid = reason => ({verified:false, gameId:expectedGame, playerId:expectedPlayer, reason});
  if (!GAME_ID.test(expectedGame) || !PLAYER_ID.test(expectedPlayer)) return invalid('Choose a verified game and player.');
  if (!safeTime(receivedAt) || !safeTime(requestStartedAt) || requestStartedAt > receivedAt) return invalid('The feed check time is invalid.');
  const game=payload?.game;
  if (!game || idOf(game.gameId) !== expectedGame) return invalid('The box score does not match the selected game.');
  const status=Number(game.gameStatus);
  if (![1,2,3].includes(status)) return invalid('The game status is unavailable.');
  const players=[...(Array.isArray(game.homeTeam?.players) ? game.homeTeam.players : []), ...(Array.isArray(game.awayTeam?.players) ? game.awayTeam.players : [])];
  const matches=players.filter(player => idOf(player?.personId) === expectedPlayer);
  if (matches.length !== 1) return invalid('The selected player is missing or ambiguous in this box score.');
  const count=countOf(matches[0].statistics?.threePointersMade);
  if (count === null) return invalid('The made-three count is unavailable.');
  return {verified:true, gameId:expectedGame, playerId:expectedPlayer, count, gameStatus:status, receivedAt, requestStartedAt, sourceUpdatedAt:null, provenance:'aggregate-boxscore'};
}

export function markLiveThreePointUnavailable(state, {now=Date.now(), reason='The NBA feed is unavailable.'} = {}) {
  return {...state, unavailableReason:String(reason).slice(0,240), lastFailureAt:now};
}

export function getLiveThreePointStatus(state, {now=Date.now(), staleAfterMs=30000} = {}) {
  if (state.count === null) return {status:'pending',stale:false,message:state.unavailableReason || 'Waiting for a verified box score.'};
  const stale=Boolean(state.unavailableReason) || (state.gameStatus !== 3 && ((now-state.lastReceivedAt)>staleAfterMs || (state.sourceUpdatedAt !== null && (now-state.sourceUpdatedAt)>staleAfterMs)));
  if (stale) return {status:'stale',stale:true,message:state.unavailableReason || 'Last known count. Waiting for a fresh feed check.'};
  return {status:state.gameStatus===3 ? 'final' : state.gameStatus===2 ? 'live' : 'upcoming',stale:false,message:'NBA box-score count. Individual shot events are not supplied by this feed.'};
}

/**
 * steps are UI-only {from,to,key}. A stat correction updates count immediately but
 * never replays already observed count thresholds. Optional eventId is supported
 * for a future verified adapter; this NBA aggregate adapter does not invent one.
 */
export function applyLiveThreePointSnapshot(state, snapshot, {now=Date.now(), staleAfterMs=30000} = {}) {
  const output=(next,kind,message,steps=[])=>({state:next,steps,kind,message});
  if (!snapshot?.verified) return output(markLiveThreePointUnavailable(state,{now,reason:snapshot?.reason || 'The feed could not be verified.'}),'pending','Waiting for a verified box score.');
  if (snapshot.gameId !== state.gameId || snapshot.playerId !== state.playerId) return output(state,'ignored','A response for a different selection was ignored.');
  const count=countOf(snapshot.count);
  const receivedAt=snapshot.receivedAt, requestStartedAt=snapshot.requestStartedAt ?? receivedAt;
  if (count===null || ![1,2,3].includes(snapshot.gameStatus) || !safeTime(receivedAt) || !safeTime(requestStartedAt) || requestStartedAt>receivedAt) return output(markLiveThreePointUnavailable(state,{now,reason:'Invalid box-score values.'}),'pending','Waiting for a valid made-three count.');
  const sourceUpdatedAt=snapshot.sourceUpdatedAt ?? null;
  if (sourceUpdatedAt!==null && (!safeTime(sourceUpdatedAt) || sourceUpdatedAt>receivedAt+5000)) return output(state,'ignored','An invalid source timestamp was ignored.');
  if ((state.lastRequestStartedAt!==null && requestStartedAt<state.lastRequestStartedAt) || (state.sourceUpdatedAt!==null && sourceUpdatedAt!==null && sourceUpdatedAt<state.sourceUpdatedAt)) return output(state,'ignored','An older feed response was ignored.');
  const eventId=typeof snapshot.eventId==='string' && snapshot.eventId.length>0 && snapshot.eventId.length<=160 ? snapshot.eventId : null;
  const priorEvents=state.seenEventIds || [];
  if (eventId && priorEvents.includes(eventId)) {
    if (count!==state.count) return output(state,'ignored','A conflicting duplicate event was ignored.');
    return output({...state,lastReceivedAt:receivedAt,lastRequestStartedAt:requestStartedAt,unavailableReason:null},'duplicate','This update was already shown.');
  }
  const wasStale=getLiveThreePointStatus(state,{now,staleAfterMs}).stale;
  const isStale=(now-receivedAt)>staleAfterMs || (sourceUpdatedAt!==null && (now-sourceUpdatedAt)>staleAfterMs);
  const next={...state,count,highWaterCount:Math.max(state.highWaterCount ?? count,count),gameStatus:snapshot.gameStatus,lastReceivedAt:receivedAt,lastRequestStartedAt:requestStartedAt,sourceUpdatedAt,unavailableReason:null,seenEventIds:eventId ? [...priorEvents,eventId].slice(-2048) : [...priorEvents],provenance:'aggregate-boxscore'};
  if (state.count===null) return output(next,'baseline','Current total loaded; earlier threes are not replayed.');
  if (count<state.count) return output(next,'correction','The provider corrected the total. Previous celebrations will not replay.');
  if (wasStale || isStale) return output(next,'resync','Latest total synced after a delay; earlier threes are not replayed.');
  if (snapshot.gameStatus!==2) return output(next,snapshot.gameStatus===3 ? 'final' : 'upcoming','The current total is shown without live celebrations.');
  if (count <= state.highWaterCount) return output(next,'duplicate','The total is unchanged or already observed.');
  const steps=[];
  for (let n=state.highWaterCount+1;n<=count;n++) steps.push({from:n-1,to:n,key:`${state.gameId}:${state.playerId}:${n}`});
  return output(next,'increase',`${steps.length} newly observed made-three ${steps.length===1 ? 'count' : 'counts'}.`,steps);
}

// Compatibility aliases for the early visual integration. These never represent
// One-Way Middling legs, wagers, rewards, or completed challenges.
export const createLiveLadderState=createLiveThreePointState;
export const readNbaLadderSnapshot=readNbaThreePointSnapshot;
export const applyLiveLadderSnapshot=applyLiveThreePointSnapshot;
export const markLiveLadderUnavailable=markLiveThreePointUnavailable;
export const getLiveLadderStatus=getLiveThreePointStatus;

/** Translate a saved entry condition into its first successful integer count.
 * Explicit operator controls inclusive/exclusive semantics; side is a fallback.
 * This function does not fetch, create, accept or settle any member entry.
 */
export function parseEntryThreshold(entry = {}) {
  if (!entry || typeof entry!=='object' || Array.isArray(entry)) return {valid:false,threshold:null,line:null,operator:null,reason:'A saved entry condition is required.'};
  const rawOperator=entry.operator ?? entry.side;
  const operator=['over','gt','>'].includes(rawOperator) ? 'over' : ['at-least','gte','>=','inclusive'].includes(rawOperator) ? 'at-least' : null;
  const invalid=reason=>({valid:false,threshold:null,line:null,operator:operator || null,reason});
  if (!operator) return invalid('A verified Over or inclusive operator is required.');
  let rawLine=entry.line;
  const hasPlus=typeof rawLine==='string' && rawLine.trim().endsWith('+');
  if (hasPlus && operator!=='at-least') return invalid('A plus target requires an inclusive operator.');
  if (typeof rawLine==='string') {
    rawLine=rawLine.trim();
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)\+?$/.test(rawLine)) return invalid('The saved entry line is invalid.');
    if (hasPlus) rawLine=rawLine.slice(0,-1);
  } else if (typeof rawLine!=='number') return invalid('The saved entry line is missing.');
  const line=Number(rawLine);
  if (!Number.isFinite(line) || line<=0 || line>MAX_THREES) return invalid('The saved entry line must be a positive finite count.');
  const threshold=operator==='over' ? Math.floor(line)+1 : Math.ceil(line);
  if (!Number.isSafeInteger(threshold) || threshold>MAX_THREES) return invalid('The saved entry threshold is outside the supported count range.');
  return {valid:true,threshold,line,operator,reason:null};
}

export function getEntryThreshold(entry) { return parseEntryThreshold(entry).threshold; }

/**
 * Caller must supply an actual accepted record returned by the authenticated
 * server. source/verified/accepted are adapter fields, not security evidence.
 * Until that endpoint is available, pass null; no success can be shown.
 * The challenge goal is independent from the member's personal entry threshold.
 */
export function evaluateEntryProgress(state, entry, {memberId,goal=null,now=Date.now(),staleAfterMs=30000} = {}) {
  const target=typeof goal==='number' && Number.isSafeInteger(goal) && goal>0 && goal<=MAX_THREES ? goal : null;
  const count=state && countOf(state.count);
  const result={entryReady:false,threshold:null,count:count ?? null,hit:null,goal:target,goalProgress:count!==null && count!==undefined && target!==null ? Math.min(count/target,1) : null,goalReached:null,status:'pending',reason:'Waiting for your verified accepted entry.'};
  if (!state || !GAME_ID.test(idOf(state.gameId)) || !PLAYER_ID.test(idOf(state.playerId))) return {...result,reason:'Choose a verified game and player.'};
  const recordId=typeof entry?.entryId==='string' ? entry.entryId : '';
  if (!entry || entry.source!=='server' || entry.verified!==true || entry.accepted!==true || !recordId || recordId.length>128 || (entry.status!==undefined && !['accepted','active'].includes(entry.status))) return result;
  if (typeof memberId!=='string' || !memberId || entry.memberId!==memberId) return {...result,reason:'The saved entry does not belong to the current member.'};
  if (idOf(entry.gameId)!==state.gameId || idOf(entry.playerId)!==state.playerId) return {...result,reason:'The saved entry does not match the selected game and player.'};
  const parsed=parseEntryThreshold(entry);
  if (!parsed.valid) return {...result,reason:parsed.reason};
  const ready={...result,entryReady:true,threshold:parsed.threshold};
  const freshness=getLiveThreePointStatus(state,{now,staleAfterMs});
  if (count===null || count===undefined || freshness.status==='pending') return {...ready,reason:'Waiting for the verified made-three count.'};
  if (freshness.stale) return {...ready,status:'stale',reason:'Last known count only. Success is unconfirmed while the feed is stale.'};
  return {...ready,hit:count>=parsed.threshold,goalReached:target===null ? null : count>=target,status:freshness.status,reason:count>=parsed.threshold ? 'Your saved entry threshold is reached.' : 'Your saved entry threshold has not been reached.'};
}
