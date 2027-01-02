import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dayNumber } from './king-prop-rule.mjs';
import { formatEtSlateDate } from './site/court-kings/top-group.mjs';
import { observedRegular } from './regular-observations.mjs';

// The two fixed, read-only mounts and verification pins are independent.
// No evaluator content, lineup, quote source or evidence goes to the browser.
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

async function loadPrivate(path, encoded, pin, name, stamp) {
  try {
    let mounted = null;
    try { mounted = await readFile(path); }
    catch (err) { if (err?.code !== 'ENOENT') return null; }
    const bytes = choosePinnedModuleBytes(mounted,encoded,pin);
    if (!bytes) return null;
    const mod = await import('data:text/javascript;base64,' + bytes.toString('base64'));
    return mod.STAMP === stamp && typeof mod[name] === 'function' ? mod[name] : null;
  } catch { return null; }
}
const points = process.env.CK_KING_V3_ENABLED === '1' ? await loadPrivate(
  '/etc/secrets/ck-king-v3-private.mjs',process.env.CK_KING_V3_PRIVATE_MODULE_B64,
  '499c9a894b9467a35cee44c2a96803eda81af527815f3d3a48ac5d1d81d5a991','evaluateKingV3','King V3') : null;
const threes = process.env.CK_KING_3PM_ENABLED === '1' ? await loadPrivate(
  '/etc/secrets/ck-king-3pm-private.mjs',process.env.CK_KING_3PM_PRIVATE_MODULE_B64,
  '1ad0125918fe1644bb90fe7c08d5cf5c39282a509706dfb837acd2682fde7599','evaluateVerifiedKing3PM','King 3PM') : null;

export function evaluateRegularLane({slate, market, nowMs, currentLineup, evaluate} = {}) {
  const three = market === 'fg3m';
  const stamp = three ? 'King 3PM' : 'King V3';
  const verify = evaluate === undefined ? (three ? threes : points) : evaluate;
  const unavailable = {status:'unknown',ids:[],until:nowMs,evaluatedAt:nowMs};
  if (!Array.isArray(slate?.props) || slate.stale || !Number.isFinite(nowMs) ||
      !['pts','fg3m'].includes(market) || typeof verify !== 'function') return unavailable;
  const today = formatEtSlateDate(nowMs), captureDay = dayNumber(today), ids = new Set();
  let unknown = false, until = nowMs + 120000;
  for (const row of slate.props) {
    if (row?.market !== market || row.side !== 'over' || row.isAltLine || row.isQueenAltLine ||
        row.selectionKind === 'alt' || row.status === 'Out' || row.gameState && row.gameState !== 'pre') continue;
    const tipMs = Date.parse(row.tipISO);
    if (!(tipMs > nowMs) || formatEtSlateDate(tipMs) !== today) continue;
    const e = observedRegular(row,nowMs);
    if (!e || e.historyThrough !== captureDay-1) { unknown=true; continue; }
    try {
      const {playerId,gameId,team,offerId} = e;
      const identity = {playerId,gameId,team};
      let decision;
      if (three) {
        const starter = currentLineup?.(row);
        if (!starter || !(starter.expires > nowMs)) { unknown=true; continue; }
        const line = {...identity,offerId,market,side:'over',tier:'regular',line:e.line,book:e.book,verified:true};
        decision = verify({...identity,offerId,tipMs,nowMs,
          quote:{...line,sport:'NBA',source:e.source,twoSided:true,capturedMs:e.capturedMs,overOdds:e.overOdds,underOdds:e.underOdds},
          approvedScore:{...line,score:e.score,capturedMs:e.scoreMs},
          starter:{...identity,verified:true,status:'confirmed',source:'team-lineup',isStarter:starter.isStarter,confirmedMs:starter.confirmedMs},
          history:{...identity,completeThroughPregame:true,appearances:structuredClone(e.appearances)}
        });
        until=Math.min(until,starter.expires);
      } else {
        decision = verify({...identity,verifiedRegularPointsOver:true,approvedSiteScore:e.score,
          projection:structuredClone(e.projection),appearances:structuredClone(e.appearances),
          historyThrough:e.historyThrough,captureDay,tipMs,nowMs});
      }
      if (decision?.status==='qualifies' && decision.stamp===stamp &&
          decision.lane===(three?'king-3pm':'king-v3') && decision.destination==='king-props') {
        ids.add(row.id);
        until=Math.min(until,e.expires);
      } else if (decision?.status!=='reject') unknown = true;
    } catch { unknown=true; }
  }
  return {status:unknown?'unknown':'evaluated',ids:[...ids],evaluatedAt:nowMs,until};
}
