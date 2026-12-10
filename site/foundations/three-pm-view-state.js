/**
 * Presentation only. The caller provides the existing verified box-score and
 * accepted-entry decisions. This does not verify records, poll, or settle entries.
 */
export function buildThreePmViewState({round, feed, entryProgress, authenticated, lastConfirmedAt} = {}) {
  const count = feed?.verified === true && Number.isSafeInteger(feed.count) && feed.count >= 0 ? feed.count : null;
  const stale = count !== null && feed?.stale === true;
  const problem = feed?.unavailable === true;
  const fresh = count !== null && !stale && !problem && authenticated === true;
  const entryReady = authenticated === true && entryProgress?.entryReady === true &&
    Number.isSafeInteger(entryProgress.threshold) && entryProgress.threshold > 0;
  const success = entryReady && fresh && entryProgress.hit === true &&
    entryProgress.count === count && count >= entryProgress.threshold;
  const roundConfirmed = round?.confirmed === true;
  const goal = roundConfirmed && Number.isSafeInteger(round.goal) && round.goal > 0 ? round.goal : null;
  const roundStatus = !roundConfirmed || feed?.status === 'upcoming' ? 'pending' :
    !fresh ? 'unavailable' : feed.status === 'final' ? 'final' : 'live';
  const roundStatusLabel = {pending:'Pending',unavailable:'Unavailable',live:'Live',final:'Final'}[roundStatus];
  const roundTitle = !roundConfirmed ? 'No open round confirmed' : roundStatus === 'live' ? 'Round in progress' :
    roundStatus === 'final' ? 'Final box score' : 'Round open';
  const roundCopy = roundConfirmed ? 'Read-only tracking for the accepted round.' :
    'Approved selections and entry details will appear when a round is ready.';
  const dataStatus = feed?.paused === true ? 'Updates paused' : feed?.signIn === true ? 'Sign in for verified box scores' :
    problem || stale ? (count === null ? 'Verified feed unavailable' : 'Feed delayed · last verified total') :
    count === null ? 'Waiting for verified round data' : feed.status === 'final' ? 'Verified final box score' :
    feed.status === 'upcoming' ? 'Verified box score · upcoming game' : 'Verified live box score';
  const countNote = count === null ? 'No verified made-three count yet' :
    stale || problem ? 'Last verified total · feed delayed' : feed.status === 'final' ? 'Final box-score total' : 'Current box-score total';
  const personalState = !authenticated ? 'signed-out' : !entryReady ? 'pending' : !fresh ? 'unavailable' : success ? 'success' : 'progress';
  const confirmedTime = count !== null && Number.isFinite(lastConfirmedAt) && lastConfirmedAt > 0 ? lastConfirmedAt : null;
  const goalNote = goal === null ? 'Round-wide target not connected' : !fresh ? 'Round-wide target · waiting for fresh data' :
    entryProgress?.goalReached === true ? 'Round goal reached in the observed count' : 'Made threes toward the round goal';
  return {roundStatus, roundStatusLabel, roundTitle, roundCopy, dataStatus, lastConfirmedAt:confirmedTime,
    count, countNote, goal, goalNote, personalState, success, stale};
}
