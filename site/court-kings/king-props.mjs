// Each rule supplies its own picks. A second rule never has veto power over the first.
export function combineKingProps(...groups) {
  const selected = new Map();
  for (const group of groups) for (const row of group || []) {
    const key = [row.espnGameId || row.gameKey || row.game, row.espnPlayerId || row.playerKey || row.player,
      row.market, row.side, row.line].join('|');
    if (!selected.has(key)) selected.set(key, row);
  }
  return [...selected.values()];
}

export function regularPoints(row, nowMs) {
  return Boolean(row?.id && row.market === 'pts' && row.side === 'over' && Number.isFinite(row.line) && row.line > 0 &&
    !row.isQueenAltLine && !row.isAltLine && row.selectionKind !== 'alt' && !row.stale && !row.oddsStale &&
    row.status !== 'Out' && (!row.gameState || row.gameState === 'pre') && Date.parse(row.tipISO) > nowMs);
}

// Only the signed-in slate carries server-confirmed IDs. Expired lineup evidence cannot
// be revived by a cached tab, changing sorting, or switching to a different game.
export function kingPropRows(slate, nowMs) {
  const batch = slate?.kingProps;
  if (slate?.stale || !Array.isArray(batch?.ids) || !(batch.until > nowMs)) return [];
  const ids = new Set(batch.ids);
  return (slate.props || []).filter(r => ids.has(r?.id) && regularPoints(r, nowMs));
}

// Keep the existing selector and ledger strictly independent. These lists
// can intersect, but a qualifying ID never promotes a row in another lane.
function stampedRows(slate, nowMs, lane, market) {
  const batch = slate?.kingProps?.[lane];
  if (slate?.stale || !Array.isArray(batch?.ids) || !(batch.until>nowMs) ||
      !(batch.evaluatedAt<=nowMs)) return [];
  const ids = new Set(batch.ids);
  return (slate.props||[]).filter(r => r?.id && ids.has(r.id) && r.market===market &&
    r.side==='over' && Number.isFinite(r.line) && r.line>0 && !r.isQueenAltLine &&
    !r.isAltLine && r.selectionKind!=='alt' && !r.stale && !r.oddsStale && !r.unauthorized &&
    r.status!=='Out' && (!r.gameState || r.gameState==='pre') && Date.parse(r.tipISO)>nowMs);
}
export const kingV3PropRows = (slate,nowMs) => stampedRows(slate,nowMs,'v3','pts');
export const king3PMPropRows = (slate,nowMs) => stampedRows(slate,nowMs,'threePm','fg3m');

export function kingBoxRows(visible, legacyIds, slate, nowMs) {
  const labels = new Map();
  for (const row of kingV3PropRows(slate,nowMs)) labels.set(row.id, {row,label:'King V3'});
  for (const row of king3PMPropRows(slate,nowMs)) labels.set(row.id, {row,label:'King 3PM'});
  const rows = [];
  for (const row of visible) {
    if (row.side!=='over' || row.isAltLine || row.isQueenAltLine || row.selectionKind==='alt') continue;
    const match=labels.get(row.id), src=match?.row;
    const certified=src && row.market===src.market && row.line===src.line &&
      row.espnPlayerId===src.espnPlayerId && row.espnGameId===src.espnGameId;
    if (certified) rows.push({...row,kingBoxStamp:match.label});
    else if (row.market==='pts' && legacyIds.has(row.id)) rows.push(row);
  }
  return rows;
}
export function kingBoxLabel(r,label) {
  return r.kingBoxStamp==='King V3' || r.kingBoxStamp==='King 3PM' ? label+' · '+r.kingBoxStamp : label;
}
