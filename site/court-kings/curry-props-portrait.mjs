// Approved Curry decoration for the three opt-in Props Rankings surfaces only.
const SURFACES = new Set(['beginner-card', 'pro-mobile-card', 'pro-desktop-row']);
const HOODIE = Object.freeze({
  path: '/court-kings/heads/201939-warriors-hoodie.ef085f89f4680ed9.webp',
  pad: 0,
  shift: 0,
  clip: 0,
});

function exactId(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return null;
  const checked = String(value);
  return /^[1-9][0-9]{0,11}$/.test(checked) ? checked : null;
}

export function curryPropsPortraitFor(row, surface) {
  if (!SURFACES.has(surface) || row?.team !== 'GSW') return null;
  const direct = exactId(row.nbaPlayerId);
  const season = exactId(row.nbaStats?.nbaPlayerId);
  const espn = exactId(row.espnPlayerId);
  if (direct === null || season === null || espn === null) return null;
  if ((direct && direct !== '201939') || (season && season !== '201939') || (espn && espn !== '3975')) return null;
  return direct === '201939' || season === '201939' ? HOODIE : null;
}
