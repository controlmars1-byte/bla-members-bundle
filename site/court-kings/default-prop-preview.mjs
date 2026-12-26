import { breakdownScorePresentation } from './breakdown-style.mjs';

// A default preview is distinct from a click. Choose the greatest displayed
// score among qualified King Signal rows first, then qualified Elite Props.
// Preserve ranking order on display ties; never elevate an unqualified row.
export function resolveDefaultProp(visible, kingIds) {
  let best = null;
  let score = -Infinity;
  let bestPriority = 0;
  for (const row of visible) {
    if (!Number.isFinite(row?.score)) continue;
    const priority = row.isKingSignal === true && kingIds.has(row.id) ? 2 : row.isPinnedTopGroup === true ? 1 : 0;
    if (!priority) continue;
    const displayed = Number(breakdownScorePresentation(row.score).label);
    if (priority > bestPriority || (priority === bestPriority && displayed > score)) {
      bestPriority = priority;
      score = displayed;
      best = row;
    }
  }
  return best;
}
