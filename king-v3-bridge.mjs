import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { dayNumber } from './king-prop-rule.mjs';
import { formatEtSlateDate } from './site/court-kings/top-group.mjs';
import { regularPoints } from './site/court-kings/king-props.mjs';

// Fixed deployment secret, pinned to the approved bytes. No browser inputs,
// remote module sources or private evaluator details enter the public repo.
const file = '/etc/secrets/ck-king-v3-private.mjs';
const sha = '51f7372d9d33c1c3bfc92cea79202bf8dc50eefeaa6c1eda1befce947893cace';
let privateEvaluate = null;
if (process.env.CK_KING_V3_ENABLED === '1') {
  try {
    const bytes = await readFile(file);
    if (createHash('sha256').update(bytes).digest('hex') === sha) {
      const mod = await import(pathToFileURL(file).href);
      if (mod.STAMP === 'King V3' && typeof mod.evaluateKingV3 === 'function') privateEvaluate = mod.evaluateKingV3;
    }
  } catch { /* Fail closed. */ }
}
export function evaluateKingV3Candidates({feed, verifiedV2Rows, nowMs, version, evaluate = privateEvaluate} = {}) {
  if (!feed || version !== 'v2' || !Array.isArray(verifiedV2Rows) || typeof evaluate !== 'function')
    return { status:'unknown', ids:[] };
  const captureDay = dayNumber(formatEtSlateDate(nowMs));
  if (feed.historyThrough !== captureDay - 1) return {status:'unknown',ids:[]};
  let unknown = false;
  const ids = new Set();
  for (const row of verifiedV2Rows) {
    if (!regularPoints(row,nowMs) || !row.espnPlayerId || !row.espnGameId) { unknown = true; continue; }
    const p = feed.players?.[row.espnPlayerId];
    if (!p) { unknown = true; continue; }
    try {
      const result = evaluate({verifiedV2:true,confirmedStarter:true,completedMinutes:p.minutes,lastCompletedDay:p.last,
        captureDay,historyThrough:feed.historyThrough,tipMs:Date.parse(row.tipISO),nowMs});
      if (result?.status === 'qualifies' && result.stamp === 'King V3') ids.add(row.id);
      else if (result?.status !== 'reject') unknown = true;
    } catch { unknown = true; }
  }
  return { status:unknown?'unknown':'evaluated',ids:[...ids] };
}
