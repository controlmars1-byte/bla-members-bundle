import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dayNumber } from './king-prop-rule.mjs';
import { formatEtSlateDate } from './site/court-kings/top-group.mjs';
import { regularPoints } from './site/court-kings/king-props.mjs';

// Fixed deployment secret, pinned to the approved bytes. No browser inputs,
// remote module sources or private evaluator details enter the public repo.
const file = '/etc/secrets/ck-king-v3-private.mjs';
const sha = '51f7372d9d33c1c3bfc92cea79202bf8dc50eefeaa6c1eda1befce947893cace';
// Only verified fixed bytes may enter the module loader. If both sources are
// present they must be identical; a conflicting source disables the lane.
export function choosePinnedModuleBytes(fileBytes, encoded, expectedHash) {
  const cap = 65536;
  let envBytes = null;
  if (encoded !== undefined) {
    if (typeof encoded !== 'string' || !encoded.length || encoded.length > Math.ceil(cap/3)*4) return null;
    envBytes = Buffer.from(encoded,'base64');
    if (envBytes.toString('base64') !== encoded) return null;
  }
  if (fileBytes && envBytes && !Buffer.from(fileBytes).equals(envBytes)) return null;
  const bytes = fileBytes || envBytes;
  if (!bytes || !bytes.length || bytes.length > cap) return null;
  return createHash('sha256').update(bytes).digest('hex') === expectedHash ? Buffer.from(bytes) : null;
}
let privateEvaluate = null;
if (process.env.CK_KING_V3_ENABLED === '1') {
  try {
    let fromFile = null;
    try { fromFile = await readFile(file); } catch (err) { if (err?.code !== 'ENOENT') throw err; }
    const bytes = choosePinnedModuleBytes(fromFile,process.env.CK_KING_V3_PRIVATE_MODULE_B64,sha);
    if (bytes) {
      // Immutable exact verified bytes, not mutable file or arbitrary environment code.
      const mod = await import('data:text/javascript;base64,' + bytes.toString('base64'));
      if (mod.STAMP === 'King V3' && typeof mod.evaluateKingV3 === 'function') privateEvaluate = mod.evaluateKingV3;
    }
  } catch { /* Fail closed without logging source or credentials. */ }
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
