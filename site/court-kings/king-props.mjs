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

// Independently authorized pregame lane; never included in legacy King IDs or counts.
export function kingV3PropRows(slate, nowMs) {
  const v3=slate?.kingProps?.v3;
  if (slate?.stale || !Array.isArray(v3?.ids) || !(slate.kingProps.until>nowMs) || !(v3.until>nowMs)) return [];
  const ids=new Set(v3.ids);
  return (slate.props||[]).filter(r=>ids.has(r?.id)&&regularPoints(r,nowMs));
}
