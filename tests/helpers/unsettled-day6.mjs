// The official ladder as it stood before Level 6 was settled on 24 Dec 2026.
// Keeps the display-only checks for a verified-but-unsettled day meaningful.
import { CK_OFFICIAL_LADDER, ckOfficialLadderView } from '../../site/ladder-official.mjs';
export function unsettledLadderView() {
  const day = CK_OFFICIAL_LADDER.days.find((d) => d.day === 6);
  const { result, statResult } = day;
  delete day.result; delete day.statResult;
  try { return ckOfficialLadderView(); } finally { day.result = result; day.statResult = statResult; }
}
