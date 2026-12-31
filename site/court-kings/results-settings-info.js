import { summarizeScorecard } from './top-group.mjs';

const names = new Map([['King','King Props'],['Queen','Queen Alt Lines']]);

export function describeSignalAudit(data, date, signal) {
  const label = names.get(signal) || 'All Results';
  const prefix = date + ' · ' + label + ': ';
  if (data?.slateDate !== date || (signal && !names.has(signal))) return prefix + 'No saved breakdown.';
  const group = signal ? data.signalsBreakdown?.[signal] : data;
  if ((signal && !group?.available) || !Array.isArray(group?.allResults)) return prefix + 'No saved breakdown.';
  const shared = signal === 'King' ? data.settledHistory?.kingHistory
    : signal === 'Queen' ? data.settledHistory?.queenHistory : null;
  const rows = Array.isArray(shared)
    ? shared.filter(row => row.date === date).concat(group.allResults.filter(row => row.grade !== 'hit' && row.grade !== 'miss'))
    : group.allResults;
  const s = summarizeScorecard(rows.filter(e => String(e?.side || '').toLowerCase() !== 'under'));
  const rate = s.decided ? s.hitRatePct.toFixed(1) + '% hit rate' : 'No decided hit rate yet';
  return prefix + rate + ' · ' + s.hits + ' wins / ' + s.decided + ' decided · ' + s.pending + ' pending · ' + s.pushes + ' pushes · ' + s.voids + ' voids.';
}

async function openAudit() {
  const details = document.getElementById('signal-results-info');
  const go = window.CK_INFO_GO?.at === 'signal-results-info' ? window.CK_INFO_GO : null; // opened inside the dashboard Settings page
  if (!details || (!go && location.hash !== '#signal-results-info')) return;
  details.open = true;
  const output = document.getElementById('signal-results-audit');
  const params = new URLSearchParams(go ? go.search : location.search);
  const date = params.get('slate') || '', signal = params.get('signal') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (signal && !names.has(signal))) return;
  output.textContent = 'Loading saved results…';
  try {
    const response = await fetch('/api/court-kings/scorecard?date=' + encodeURIComponent(date), {credentials:'same-origin',headers:{Accept:'application/json'}});
    if (!response.ok) throw new Error('unavailable');
    output.textContent = describeSignalAudit(await response.json(), date, signal);
  } catch {
    output.textContent = date + ' · ' + (names.get(signal) || 'All Results') + ': Saved results are unavailable.';
  }
}
if (typeof document !== 'undefined') void openAudit();
