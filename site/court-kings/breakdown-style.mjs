// Presentation only. Match established Score Heat bands without changing rankings.
export function breakdownScorePresentation(score) {
  if (!Number.isFinite(score)) return { fill: 0, label: '—', tone: 'unknown', value: null };
  const value = Math.max(0, Math.min(100, score));
  return { fill: value, label: value.toFixed(1), tone: value >= 65 ? 'green' : value >= 50 ? 'orange' : 'red', value };
}

// Use the scorer's signed contributions and availability, not the displayed rank.
export function propIndicatorTone(available, value, neutralLimit = 0) {
  if (!available || !Number.isFinite(value)) return 'unknown';
  return value > neutralLimit ? 'green' : value < -neutralLimit ? 'red' : 'orange';
}
