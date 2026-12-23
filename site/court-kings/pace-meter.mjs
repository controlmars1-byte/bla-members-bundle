// Presentation only: all pace, stat and score inputs come from the existing breakdown.
export function paceMeterView(b) {
  if (!b?.paceAvailable || !Number.isFinite(b.teamPace) || b.teamPace <= 0 || !Number.isFinite(b.paceChange)) return null;
  const percent = Number((100 * b.paceChange / b.teamPace).toFixed(1));
  const speed = percent > 0 ? 'Faster' : percent < 0 ? 'Slower' : 'Normal';
  // The middle is normal; ±5% fills the visual scale. Never cap the displayed numbers.
  const marker = 50 + 9 * Math.max(-5, Math.min(5, percent));
  const possessions = Number(Math.abs(b.paceChange).toFixed(1));
  const headline = percent ? Math.abs(percent).toFixed(1) + '% ' + speed.toLowerCase() + ' than usual' : 'About the usual speed';
  const trips = possessions ? 'About ' + possessions + (b.paceChange > 0 ? ' more' : ' fewer') + (possessions === 1 ? ' turn' : ' turns') + ' with the ball per team in 48 minutes.' : 'About the usual number of turns with the ball.';
  return { speed, marker, headline, trips };
}
