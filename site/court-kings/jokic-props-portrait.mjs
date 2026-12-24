// Owner-approved Jokić hoodie export (actual 1024px WebP; not a native PNG/provenance entry).
// Use only explicitly scoped Props surfaces; preserve the prior Meshy image and normal fallback.
const SURFACES = new Set(['beginner-card', 'pro-mobile-card', 'pro-desktop-row', 'props-top50', 'props-drawer']);
const HOODIE = Object.freeze({
  path: '/court-kings/heads/203999-jokic-hoodie.bc3ab7464debaecb.webp',
  pad: 0,
  shift: 0,
  clip: 0,
});

function exactId(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isSafeInteger(value))) return null;
  const id = String(value);
  return /^[1-9][0-9]{0,11}$/.test(id) ? id : null;
}

export function jokicPropsPortraitFor(row, surface) {
  if (!SURFACES.has(surface) || row?.team !== 'DEN') return null;
  const direct = exactId(row.nbaPlayerId);
  const season = exactId(row.nbaStats?.nbaPlayerId);
  const espn = exactId(row.espnPlayerId);
  if (direct === null || season === null || espn === null) return null;
  if ((direct && direct !== '203999') || (season && season !== '203999') || (espn && espn !== '3112335')) return null;
  return direct === '203999' || season === '203999' || espn === '3112335' ? HOODIE : null;
}
