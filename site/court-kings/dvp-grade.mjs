// Grade the opponent's allowance, not the likelihood that an over or under hits.
const bands = ['F−','F','E','D','C','C+','B','B+','A','A+'];
export function dvpGrade(rank) {
  if (!Number.isInteger(rank) || rank < 1 || rank > 30) return null;
  const label = bands[Math.floor((rank - 1) / 3)];
  return {label, tone: rank >= 19 ? 'open' : rank <= 9 ? 'tight' : 'mid'};
}
export function dvpMark(rank) {
  const grade = dvpGrade(rank);
  return grade ? `<span class="cks-dvp-letter cks-dvp-${grade.tone}" aria-label="Opponent allowance grade ${grade.label}">${grade.label}</span>` : '—';
}
