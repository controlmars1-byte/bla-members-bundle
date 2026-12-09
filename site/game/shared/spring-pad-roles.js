// A layout is fixed for the whole race (including retries at a checkpoint).
// Using the race seed also lets replay/authority reproduce the rendered roles.
export function springPadRoles(seed, crossingZ, padCount) {
  if (!Number.isInteger(seed) || padCount < 3) return { red: -1, green: -1 };
  let hash = (seed ^ Math.imul(crossingZ + 1, 0x9e3779b1)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  // Use the approach row for both special pads; the center pad across the
  // opening remains an ordinary fallback. Keep at least one approach blue.
  const approachCount = padCount - 1;
  const red = hash % approachCount;
  const next = (hash >>> 16) % (approachCount - 1);
  return { red, green: next < red ? next : next + 1 };
}
