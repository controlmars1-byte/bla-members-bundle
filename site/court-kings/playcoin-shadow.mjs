// Pure, unmounted stage-zero proof. No persistence or production wallet mutations.
// Amounts and opening values are integer hundredths of nonredeemable Play Coins.
const validAmount = n => Number.isSafeInteger(n) && n >= 0;
const account = s => typeof s === 'string' && s.length > 0;

export function unitHundredths(verifiedBalance, savedPctBasisPoints) {
  if (!validAmount(verifiedBalance) || !Number.isSafeInteger(savedPctBasisPoints) || savedPctBasisPoints <= 0 || savedPctBasisPoints > 10000) return null;
  const rounded = (BigInt(verifiedBalance) * BigInt(savedPctBasisPoints) + 5000n) / 10000n;
  return Number(rounded);
}

export function reconcileShadow(opening, postings) {
  const balances = new Map(Object.entries(opening ?? {}));
  const keys = new Set();
  for (const amount of balances.values()) if (!validAmount(amount)) throw new Error('Invalid opening value');
  for (const p of postings) {
    if (!account(p.key) || keys.has(p.key)) throw new Error('Duplicate or missing posting key');
    if (!account(p.debit) || !account(p.credit) || p.debit === p.credit || !validAmount(p.amount) || !p.amount) throw new Error('Malformed posting');
    if (!balances.has(p.debit) || !balances.has(p.credit)) throw new Error('Unknown account');
    const debit = balances.get(p.debit) - p.amount, credit = balances.get(p.credit) + p.amount;
    if (!validAmount(debit) || !validAmount(credit)) throw new Error('Insufficient or overflowing balance');
    balances.set(p.debit, debit); balances.set(p.credit, credit); keys.add(p.key);
  }
  return Object.fromEntries(balances);
}

export function inspectLegacyPick(pick) {
  // Legacy units/odds may be present, but never imply a valid quote/stake snapshot.
  return {id: typeof pick?.id === 'string' ? pick.id : null,
    units: Number.isFinite(pick?.units) && pick.units > 0 ? pick.units : null,
    verifiedStake: null, verifiedOdds: null, certifiedResult: null};
}
