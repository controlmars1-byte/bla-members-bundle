/* Pure helpers for the fixed, source-selectable Rocket Ladder day board. */
export function ladderDayStatus(card) {
  if (!card) return "NOT PUBLISHED";
  const values = [card.outcome, card.statResult, card.result]
    .map((value) => String(value || "").toUpperCase())
    .filter(Boolean);
  if (values.some((value) => ["HIT", "WON", "WIN"].includes(value))) return "HIT";
  if (values.some((value) => ["LOST", "LOSS"].includes(value))) return "LOST";
  if (values.some((value) => ["VOID", "MISS"].includes(value))) {
    return values.find((value) => ["VOID", "MISS"].includes(value));
  }
  if (card.pendingSlot === true || values.includes("PENDING")) return "PENDING";
  return "NOT PUBLISHED";
}

const rank = (card) => {
  const status = ladderDayStatus(card);
  return status === "HIT" || status === "LOST" || status === "VOID" || status === "MISS" ? 2
    : status === "PENDING" ? 1 : 0;
};

export function buildLadderDaySlots(records = []) {
  const byDay = new Map();
  for (const card of Array.isArray(records) ? records : []) {
    const day = Number(card && card.day);
    if (!Number.isInteger(day) || day < 1 || day > 10) continue;
    const current = byDay.get(day);
    if (!current || rank(card) > rank(current)
      || (rank(card) === rank(current) && (card.legs || []).length > (current.legs || []).length)) {
      byDay.set(day, { ...card, day });
    }
  }
  return Array.from({ length: 10 }, (_, index) => {
    const day = index + 1;
    return byDay.get(day) || {
      day,
      notPublished: true,
      outcome: "NOT PUBLISHED",
      result: "NOT PUBLISHED",
      legs: [],
      labels: [],
      note: "No published pick for this day.",
    };
  });
}
