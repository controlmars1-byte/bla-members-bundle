// "All dates" on Top Prop Results (owner, 28 Dec 2026): the newest finished results from every saved day, 20 at most.
// Going back further is done by month, then date. Grades are taken exactly as each day already has them.
import { summarizeScorecard } from './top-group.mjs';
export const ALL_DATES = 'all';
export const ALL_DATES_MAX = 20;
const SHOWN = ['King', 'Queen'];
const finished = r => r?.grade === 'hit' || r?.grade === 'miss';
function newest(days, pick) {
  const allResults = [];
  for (const day of days) for (const row of pick(day) || []) {
    if (allResults.length === ALL_DATES_MAX) break;
    if (finished(row)) allResults.push({ ...row, date: day.slateDate, snapshotKey: `${day.slateDate}|${row.snapshotKey || ''}` });
  }
  return { allResults, hits: allResults.filter(r => r.grade === 'hit'), summary: summarizeScorecard(allResults) };
}
/** days: graded days, newest first. */
export function latestResults(days, availableDates) {
  const signalsBreakdown = Object.fromEntries(SHOWN.map(k => [k, { available: days.some(d => d.signalsBreakdown?.[k]?.available), signal: k, ...newest(days, d => d.signalsBreakdown?.[k]?.allResults) }]));
  const lane = days.filter(d => d.queenV2);
  const queenV2 = lane.length ? { label: 'Queen V2', status: lane.every(d => d.queenV2.status === 'evaluated') ? 'evaluated' : 'unknown', ...newest(lane, d=>d.queenV2.allResults) } : null;
  return { ...(queenV2 ? { queenV2 } : {}), ok: true, slateDate: ALL_DATES, availableDates, archivedDates: [], missingSnapshotGames: [], signalsAvailable: true, signalsBreakdown, ...newest(days, d => d.allResults) };
}
/** Reads days newest first, a few at a time, and stops once every list is full. */
export async function readLatestResults(dates, readDay, atOnce = 4) {
  const days = [];
  for (let i = 0; i < dates.length; i += atOnce) {
    days.push(...(await Promise.all(dates.slice(i, i + atOnce).map(readDay))).filter(Boolean));
    const got = latestResults(days, dates);
    if ([got, ...SHOWN.map(k => got.signalsBreakdown[k])].every(x => x.allResults.length === ALL_DATES_MAX)) return got;
  }
  return latestResults(days, dates);
}
