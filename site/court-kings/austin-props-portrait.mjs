// Decoration only for the three explicitly opted-in Props rankings renderers.
const SURFACES = new Set(['beginner-card', 'pro-mobile-card', 'pro-desktop-row']);
const HOODIE = Object.freeze({
  path: '/court-kings/heads/1630559-lakers-hoodie.5f24bf217e9c86e3.webp',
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

export function austinPropsPortraitFor(row, surface) {
  if (!SURFACES.has(surface) || row?.team !== 'LAL') return null;
  const direct = exactId(row.nbaPlayerId);
  const season = exactId(row.nbaStats?.nbaPlayerId);
  const espn = exactId(row.espnPlayerId);
  if (direct === null || season === null || espn === null) return null;
  if ((direct && direct !== '1630559') || (season && season !== '1630559') || (espn && espn !== '4066457')) return null;
  return direct || season || espn ? HOODIE : null;
}
