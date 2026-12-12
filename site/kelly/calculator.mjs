// Calculation-only preview. No API, storage, login, wallet, or slip integration.
export const DEFAULT_KELLY_FRACTION = 0.5;
export const DEFAULT_MAX_STAKE_PERCENT = 10;
const FRACTIONS = new Set([0.25, 0.5, 1]);

function decimal(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function decimalPropPrice(value) {
  const n = decimal(value);
  return n !== null && n > 1 ? n : null;
}

// Rounding the selected dollar stake down avoids exceeding the input stake cap.
const floorCents = (n) => Math.floor(n * 100 + 1e-9) / 100;
const TOL = 8 * Number.EPSILON;

export function calculateKelly({ bankroll, odds, winPercent, fraction = DEFAULT_KELLY_FRACTION, capPercent = DEFAULT_MAX_STAKE_PERCENT } = {}) {
  const bk = decimal(bankroll);
  const dec = decimalPropPrice(odds);
  const pct = decimal(winPercent);
  const fr = decimal(fraction);
  const cap = decimal(capPercent);
  if (bk === null || bk <= 0 || bk > Number.MAX_SAFE_INTEGER / 100 ||
      dec === null || pct === null || pct < 1 || pct > 99 ||
      !FRACTIONS.has(fr) || cap === null || cap < 0 || cap > 100) return null;

  const implied = 1 / dec;
  const diff = pct / 100 - implied;
  const edge = Math.abs(diff) <= TOL ? 0 : diff;
  const full = edge > 0 ? edge / (1 - implied) : 0;
  const selected = full * fr;
  const limit = cap / 100;
  const capped = selected - limit > TOL;
  const applied = Math.min(selected, limit);
  return {
    impliedPercent: implied * 100,
    edgePercent: edge * 100,
    fullPercent: full * 100,
    fullStake: floorCents(bk * full),
    selectedPercent: applied * 100,
    selectedStake: floorCents(bk * applied),
    capped,
    noBet: edge <= 0,
  };
}

export function kellyHistoryRate(split, max) {
  if (!split || typeof split !== 'object') return null;
  const { hit, of, pct } = split;
  if (Number.isInteger(hit) && Number.isInteger(of) && of > 0 && of <= max && hit >= 0 && hit <= of) {
    return { pct: hit / of * 100, hit, of };
  }
  if (Number.isFinite(pct) && pct >= 0 && pct <= 100) return { pct };
  return null;
}

export function kellyRateForSamples(samples, max, line, side) {
  if (!Array.isArray(samples) || samples.length !== max || !samples.every(n => Number.isFinite(n)) ||
      !Number.isFinite(line) || !['over', 'under', 'at-least'].includes(side)) return null;
  const hit = samples.filter(n => side === 'over' ? n > line : side === 'under' ? n < line : n >= line).length;
  return kellyHistoryRate({ hit, of: samples.length }, max);
}
