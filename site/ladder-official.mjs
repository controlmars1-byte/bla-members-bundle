// Official Rocket Ladder Challenge data copied from the published Ladder Challenge
// records in the members bundle (Ai_Tiffany / Ladder Challenge days).
// Never invent picks, odds, or results: missing fields stay null.

import { CK_NFT_LEVEL1_ONLY_NOTE, ckLevelCardSummary, ckLevelCardsFor, ckNftPrizeEligible } from "./ladder-level-cards.mjs";

export { CK_NFT_LEVEL1_ONLY_NOTE, ckLevelCardSummary, ckLevelCardsFor, ckNftPrizeEligible };

export const CK_MIN_LADDER_ODDS = 1.35;

export const CK_LADDER_TIERS = [
  { level: 1, name: "Rookie", mult: 1.2 },
  { level: 2, name: "Prospect", mult: 1.4 },
  { level: 3, name: "Rising Star", mult: 1.6 },
  { level: 4, name: "Starter", mult: 1.8 },
  { level: 5, name: "Sixth Man", mult: 2.0 },
  { level: 6, name: "All-Star", mult: 2.2 },
  { level: 7, name: "Franchise", mult: 2.4 },
  { level: 8, name: "Superstar", mult: 3.0 },
  { level: 9, name: "MVP", mult: 3.8 },
  { level: 10, name: "Legend", mult: 5.0 },
];

export const CK_OFFICIAL_LADDER = {
  name: "Ladder Challenge",
  source: "Ai_Tiffany",
  goalAud: 10000,
  totalDays: 10,
  startDate: "2026-12-06",
  startStakeAud: 50,
  note: "Day 1 verified against career ledger C001 (Queta 3+ and Tatum 4+ 2PM SGM at 1.40, BOS vs DET, won). Ladder stake is A$50, separate from the A$3 career stake.",
  days: [
    {
      day: 1,
      date: "2026-12-06",
      legs: ["Queta 3+ 2PM", "Tatum 4+ 2PM"],
      game: "BOS vs DET",
      odds: 1.4,
      stakeAud: 50,
      result: "WON",
      returnAud: 70,
      note: "Queta 3, Tatum 6. Boston 117–103.",
      slipLegs: [
        { player: "Neemias Queta", market: "2PM", line: "3+", lineNum: 3, side: "over", odds: 1.26, book: "Dabble", game: "BOS vs DET" },
        { player: "Jayson Tatum", market: "2PM", line: "4+", lineNum: 4, side: "over", odds: 1.11, book: "Dabble", game: "BOS vs DET" },
      ],
    },
    {
      day: 2,
      date: "2026-12-07",
      legs: ["Jokić Points 18+", "Sabonis AR 16+"],
      game: "SAC @ DEN",
      odds: 1.88,
      stakeAud: 70,
      result: "WON",
      returnAud: 131.6,
      note: "Same-book PointsBet. Combined 1.88 (1.18 × 1.59).",
      slipLegs: [
        { player: "Nikola Jokić", market: "Points", line: "18+", lineNum: 18, side: "over", odds: 1.18, book: "PointsBet", game: "SAC @ DEN" },
        { player: "Domantas Sabonis", market: "AR", line: "16+", lineNum: 16, side: "over", odds: 1.59, book: "PointsBet", game: "SAC @ DEN" },
      ],
    },
    {
      day: 3,
      date: "2026-12-09",
      legs: ["Victor Wembanyama 40+ PRA", "Stephon Castle 4+ Assists"],
      game: "SAS @ MEM",
      result: "WON",
      statResult: "HIT",
      note: "Wembanyama 50 PRA (40+ target), Castle 4 assists (4+ target). Confirmed HIT.",
      slipLegs: [
        { player: "Victor Wembanyama", market: "PRA", line: "40+", lineNum: 40, side: "over", game: "SAS @ MEM" },
        { player: "Stephon Castle", market: "Assists", line: "4+", lineNum: 4, side: "over", game: "SAS @ MEM" },
      ],
    },
    {
      day: 4,
      date: "2026-12-11",
      result: "WON",
      statResult: "HIT",
      publishToMembers: true,
      trackingOnly: false,
      legs: ["Walker Kessler — Double-double", "Victor Wembanyama — 8+ made two-pointers"],
      trackingLegs: [
        { player: "Walker Kessler", market: "Double-double", line: "Yes", game: "UTA @ LAL", localDate: "Fri 11 Dec AEDT" },
        { player: "Victor Wembanyama", market: "Made two-pointers", line: "8+", game: "SAS @ BOS", localDate: "Sat 12 Dec AEDT", availability: "Questionable" },
      ],
      game: "UTA @ LAL · SAS @ BOS",
      note: "Two-day challenge. Combined odds unavailable. Confirmed HIT.",
    },
    {
      day: 5,
      date: "2026-12-20",
      game: "ORL @ ATL",
      result: "WON",
      statResult: "HIT",
      publishToMembers: true,
      legs: ["Dyson Daniels 8+ Rebounds"],
      slipLegs: [
        { player: "Dyson Daniels", market: "Rebounds", line: "8+", lineNum: 8, side: "over", odds: 1.56 },
      ],
      odds: 1.56,
      note: "Level 5 single. Dyson Daniels 8+ Rebounds at 1.56. Daniels 9 rebounds in Hawks 99-91 win over Orlando (Sun 20 Dec AEDT). Confirmed HIT.",
    },
    {
      day: 6,
      date: "2026-12-23",
      game: "DET @ OKC",
      publishToMembers: true,
      legs: ["Shai Gilgeous-Alexander Over 29.5 Points"],
      slipLegs: [
        { player: "Shai Gilgeous-Alexander", market: "Points", line: "Over 29.5", lineNum: 29.5, side: "over", odds: 1.9 },
      ],
      odds: 1.9,
      // Settled 24 Dec 2026 with owner approval, from the official NBA final box score (31 points).
      result: "WON",
      statResult: "HIT",
      source: "https://statsdmz.nba.com/pdfs/20261222/20261222_DETOKC_book.pdf#page=1",
      note: "Level 6 retry: Shai Gilgeous-Alexander Over 29.5 Points (30+) vs Detroit, NBA event 0022600421 (Dec 22 US / Dec 23 Melbourne). Scored 31 in the official NBA box score. Confirmed HIT. Odds 1.90 are owner-supplied only and NOT independently market-verified. Play Coins only.",
      // Audit trail: earlier attempts at this level stay here, untouched, and never count toward progress.
      priorAttempts: [
        {
          legs: ["Jaylen Wells Over 2.5 Rebounds"],
          slipLegs: [
            { player: "Jaylen Wells", market: "Rebounds", line: "Over 2.5", lineNum: 2.5, side: "over", odds: 1.84 },
          ],
          game: "MEM vs NOP",
          date: "2026-12-22",
          odds: 1.84,
          result: "VOID",
          declaredBy: "owner",
          declaredNote: "Owner-declared void (reported injury). Not an official result; kept for audit.",
        },
      ],
    },
  ],
};

export const CK_TIFFANY_AI_PICKS = [
  {
    id: "2026-12-07-tiffany-ai-murray-pra-30",
    player: "Jamal Murray",
    team: "DEN",
    game: "SAC @ DEN",
    tip: "Mon 7 Dec · 1:00pm AEDT",
    tipAEDT: "2026-12-07T13:00:00+11:00",
    market: "PRA",
    line: "30+",
    price: 1.4,
    book: "PointsBet",
    publishToMembers: true,
  },
  {
    id: "2026-12-07-tiffany-ai-murray-1st-bet",
    name: "Tiffany_Ai 1st bet",
    betNumber: "1st bet",
    player: "Jamal Murray",
    game: "SAC @ DEN",
    publishToMembers: true,
    legs: [
      { player: "Jamal Murray", market: "PRA", line: "30+", price: 1.4, book: "PointsBet" },
      { player: "Jamal Murray", market: "2PM", line: "5+", price: 1.4, book: "Dabble" },
    ],
    combinedPrice: null,
    combinedPriceNote: "combined price n/a, legs on different books",
  },
  {
    id: "2026-12-07-tiffany-ai-3rd-bet",
    name: "Tiffany_Ai 3rd bet",
    betNumber: "3rd bet",
    player: "Walker Kessler / Franz Wagner",
    game: "LAL @ OKC · ORL @ CLE",
    publishToMembers: true,
    legs: [
      { player: "Walker Kessler", market: "Rebounds", line: "8.5+", price: 1.26, game: "LAL @ OKC" },
      { player: "Franz Wagner", market: "PR", line: "23.5+", price: 1.22, game: "ORL @ CLE" },
    ],
    combinedPrice: null,
  },
  {
    id: "2026-12-07-tiffany-ai-5th-bet-multi",
    name: "Tiffany_Ai 5th bet",
    betNumber: "5th bet",
    player: "Nikola Jokić / Domantas Sabonis",
    game: "SAC @ DEN",
    publishToMembers: true,
    combinedPrice: 1.5,
    legs: [
      { player: "Nikola Jokić", market: "Points", line: "18+", price: 1.18, book: "PointsBet", game: "SAC @ DEN" },
      { player: "Domantas Sabonis", market: "PRA", line: "25+", price: 1.27, book: "PointsBet", game: "SAC @ DEN" },
    ],
  },
];

const r2 = (n) => Math.round(Number(n) * 100) / 100;

// Running ladder multiplier: the odds of each won day multiplied together, Day 1 onward, so
// startStake x multiplier = what the stake has grown to. Days without recorded odds are listed
// in missingDays and left out of the product; nothing is estimated.
export const CK_LADDER_JOIN_STAKES = Object.freeze([50, 100, 200]);
export const CK_LADDER_JOIN_RULE = "Join Tiffany's ladder or a member's ladder at any time with 50, 100 or 200 coins. You start at the level the ladder is on that day, and your coins grow by each winning day's odds from the day you join. Earlier days you missed are not added, so a member who started at Level 1 has had more winning days multiply their coins. A bigger entry can help make up for joining late. Ladders joined after Level 1 are follow-only: no prizes or NFT cards.";

export function ckOfficialLadderCompound(days = CK_OFFICIAL_LADDER.days, { fromDay = 1, stake = CK_OFFICIAL_LADDER.startStakeAud } = {}) {
  let mult = 1;
  const pricedDays = [];
  const missingDays = [];
  for (const day of days) {
    if (Number(day.day) < fromDay) continue;
    if (!(day.result === "WON" || day.statResult === "HIT")) break;
    const odds = Number(day.odds);
    if (Number.isFinite(odds) && odds > 1) { mult *= odds; pricedDays.push(day.day); }
    else missingDays.push(day.day);
  }
  const start = Number(stake) || CK_OFFICIAL_LADDER.startStakeAud;
  return {
    fromDay,
    multiplier: Math.round(mult * 100) / 100,
    pricedDays,
    missingDays,
    complete: missingDays.length === 0,
    startStake: start,
    stakeNow: Math.round(start * mult * 100) / 100,
  };
}

export function ckOfficialLadderLevel(days = CK_OFFICIAL_LADDER.days) {
  let done = 0;
  for (const day of days) {
    if (day.result === "WON" || day.statResult === "HIT") done += 1;
    else break;
  }
  const total = CK_OFFICIAL_LADDER.totalDays;
  const complete = done >= total;
  const level = complete ? total : Math.min(total, done + 1);
  const tier = CK_LADDER_TIERS[level - 1];
  return { done, total, level, complete, tier: tier.name, multiplier: tier.mult, progressPct: level * 10 };
}

export function ckLadderDayLegs(day) {
  if (!day) return [];
  if (Array.isArray(day.trackingLegs) && day.trackingLegs.length) {
    return day.trackingLegs.map((leg) => ({
      player: leg.player,
      market: leg.market,
      line: leg.line,
      game: leg.game || day.game || "",
      odds: Number.isFinite(Number(leg.odds)) ? Number(leg.odds) : null,
      book: leg.book || null,
      availability: leg.availability || null,
    }));
  }
  if (Array.isArray(day.slipLegs) && day.slipLegs.length) {
    return day.slipLegs.map((leg) => ({
      player: leg.player,
      market: leg.market,
      line: leg.line,
      game: leg.game || day.game || "",
      odds: Number.isFinite(Number(leg.odds)) ? Number(leg.odds) : null,
      book: leg.book || null,
      availability: leg.availability || null,
    }));
  }
  return (day.legs || []).map((label) => ({ player: String(label), market: "", line: "", game: day.game || "", odds: null, book: null }));
}

export function ckLadderOutcome(day) {
  if (!day) return "PENDING";
  if (day.result === "LOST" || day.result === "VOID") return day.result;
  if (day.result === "WON" || day.statResult === "HIT") return "HIT";
  if (day.statResult === "MISS") return "MISS";
  return "PENDING";
}

export function ckDisplayOutcome(value) {
  const raw = String(value || "PENDING").toUpperCase();
  if (raw === "WON" || raw === "WIN" || raw === "HIT") return "HIT";
  if (raw === "LOST" || raw === "LOSS") return "LOST";
  if (raw === "VOID" || raw === "MISS") return raw;
  return "PENDING";
}

export function ckOfficialLadderCard(day) {
  if (!day) return null;
  return {
    day: day.day,
    date: day.date || null,
    game: day.game || null,
    result: day.result || null,
    statResult: day.statResult || null,
    outcome: ckLadderOutcome(day),
    odds: Number.isFinite(Number(day.odds)) ? Number(day.odds) : null,
    stakeAud: Number.isFinite(Number(day.stakeAud)) ? Number(day.stakeAud) : null,
    returnAud: Number.isFinite(Number(day.returnAud)) ? Number(day.returnAud) : null,
    trackingOnly: day.trackingOnly === true,
    declaredBy: day.declaredBy || null,
    declaredNote: day.declaredNote || null,
    priorAttempts: Array.isArray(day.priorAttempts) ? day.priorAttempts.map((x) => ({ ...x })) : [],
    publishToMembers: day.publishToMembers === true || day.result === "WON" || day.statResult === "HIT",
    note: day.note || null,
    legs: ckLadderDayLegs(day),
    labels: Array.isArray(day.legs) ? day.legs.slice() : [],
    source: "Ai_Tiffany",
  };
}

export function ckCardDisplayOutcome(card) {
  if (!card) return "PENDING";
  if (card.pendingSlot === true || String(card.outcome || "").toUpperCase() === "PENDING") return "PENDING";
  const values = [card.outcome, card.statResult, card.result].map((value) => String(value || "").toUpperCase()).filter(Boolean);
  if (values.some((value) => value === "HIT" || value === "WON" || value === "WIN")) return "HIT";
  if (values.some((value) => value === "LOST" || value === "LOSS")) return "LOST";
  if (values.some((value) => value === "VOID" || value === "MISS")) return values.find((value) => value === "VOID" || value === "MISS");
  return "PENDING";
}

export function ckDisplayLadderCard(card) {
  if (!card) return null;
  const outcome = ckCardDisplayOutcome(card);
  return {
    ...card,
    outcome,
    result: outcome === "HIT" ? "HIT" : (card.result === "WON" || card.result === "WIN" ? "HIT" : (card.result || outcome)),
    statResult: card.statResult === "HIT" || outcome === "HIT" ? (card.statResult || (outcome === "HIT" ? "HIT" : card.statResult)) : card.statResult,
  };
}

export function ckActivePendingSlot(days = CK_OFFICIAL_LADDER.days) {
  const progress = ckOfficialLadderLevel(days);
  const current = days.find((day) => day.day === progress.level) || null;
  if (current && ckLadderOutcome(current) === "PENDING" && Array.isArray(current.legs) && current.legs.length) {
    return { ...ckOfficialLadderCard(current), outcome: "PENDING", pendingSlot: true, placeholder: false };
  }
  // A voided leg stays in the history but is not carried onto the new pending card.
  const voided = current && ckLadderOutcome(current) === "VOID";
  return {
    day: progress.level,
    date: !voided && current && current.date || null,
    game: !voided && current && current.game || null,
    result: "PENDING",
    statResult: null,
    outcome: "PENDING",
    odds: null,
    stakeAud: null,
    returnAud: null,
    trackingOnly: true,
    publishToMembers: true,
    pendingSlot: true,
    placeholder: true,
    note: `Level ${progress.level} pending next pick`,
    legs: [],
    labels: [],
    source: "Ai_Tiffany",
  };
}

export function ckLastTiffanyProps(days = CK_OFFICIAL_LADDER.days) {
  // Props box: current pending slot first, then the last 3 HIT props only.
  const pending = ckDisplayLadderCard(ckActivePendingSlot(days));
  const hits = ckResultedTiffanyBets(days)
    .filter((card) => ckCardDisplayOutcome(card) === "HIT")
    .slice()
    .reverse()
    .slice(0, 3);
  return [pending, ...hits];
}

export function ckPendingTiffanyPicks(days = CK_OFFICIAL_LADDER.days) {
  return [ckDisplayLadderCard(ckActivePendingSlot(days))];
}

export function ckResultedTiffanyBets(days = CK_OFFICIAL_LADDER.days) {
  return days
    .filter((day) => ckLadderOutcome(day) === "HIT" || ckLadderOutcome(day) === "LOST" || ckLadderOutcome(day) === "MISS")
    .map((day) => ckDisplayLadderCard(ckOfficialLadderCard(day)));
}

export function ckTiffanyBetHistory(days = CK_OFFICIAL_LADDER.days) {
  const pending = ckDisplayLadderCard(ckActivePendingSlot(days));
  const resulted = ckResultedTiffanyBets(days).slice().reverse();
  return [pending, ...resulted];
}

export function ckOfficialRollover(days = CK_OFFICIAL_LADDER.days) {
  let balance = CK_OFFICIAL_LADDER.startStakeAud;
  const history = [];
  for (const day of days) {
    const stake = Number.isFinite(Number(day.stakeAud)) ? Number(day.stakeAud) : balance;
    if (day.result === "WON") {
      const ret = Number.isFinite(Number(day.returnAud))
        ? Number(day.returnAud)
        : Number.isFinite(Number(day.odds))
          ? r2(stake * Number(day.odds))
          : stake;
      history.push({ day: day.day, result: "WON", stake, balanceAfter: ret });
      balance = ret;
    } else if (day.result === "LOST") {
      history.push({ day: day.day, result: "LOST", stake, balanceAfter: 0 });
      balance = 0;
      break;
    } else {
      history.push({ day: day.day, result: day.result || "PENDING", statResult: day.statResult || null, stake, balanceAfter: balance });
    }
  }
  return { startStake: CK_OFFICIAL_LADDER.startStakeAud, balance, history };
}

export function ckLevelTargets(startStake, days = CK_OFFICIAL_LADDER.days) {
  let stake = r2(startStake);
  const targets = [];
  for (let level = 1; level <= CK_OFFICIAL_LADDER.totalDays; level++) {
    const day = days.find((row) => row.day === level) || null;
    const odds = day && Number.isFinite(Number(day.odds)) && Number(day.odds) > 1 ? Number(day.odds) : null;
    const target = odds ? r2(stake * odds) : null;
    targets.push({
      level,
      stake,
      odds,
      target,
      published: !!day,
      note: odds ? null : day ? "Published odds unavailable for this rung." : "Awaiting published Ai_Tiffany rung.",
    });
    if (target) stake = target;
  }
  return targets;
}

// Merges a verified, auto-settled result onto its matching day, without ever
// touching days that already carry a manually-entered result. Only fields a
// settlement produces (result/statResult/returnAud/note/verifiedAt/source/
// legResults) are overlaid; nothing is invented for days with no override.
export function ckApplyLadderOverrides(days = CK_OFFICIAL_LADDER.days, overridesByDay = {}) {
  if (!overridesByDay || typeof overridesByDay !== "object") return days;
  return days.map((day) => {
    const ov = overridesByDay[String(day.day)];
    if (!ov || day.result === "WON" || day.result === "LOST" || day.result === "VOID") return day;
    return {
      ...day,
      result: ov.result,
      statResult: ov.statResult,
      returnAud: Number.isFinite(Number(ov.returnAud)) ? Number(ov.returnAud) : day.returnAud,
      note: ov.note || day.note,
      settledBy: "auto-box-score",
      verifiedAt: ov.verifiedAt || null,
      source: ov.source || null,
    };
  });
}

export function ckOfficialLadderView(overridesByDay = {}) {
  const days = ckApplyLadderOverrides(CK_OFFICIAL_LADDER.days, overridesByDay);
  const progress = ckOfficialLadderLevel(days);
  const rollover = ckOfficialRollover(days);
  return {
    name: CK_OFFICIAL_LADDER.name,
    source: "Ai_Tiffany",
    sourceLabel: "Tiffany_ai (AI Ladders)",
    startDate: CK_OFFICIAL_LADDER.startDate,
    startStakeAud: CK_OFFICIAL_LADDER.startStakeAud,
    goalAud: CK_OFFICIAL_LADDER.goalAud,
    totalDays: CK_OFFICIAL_LADDER.totalDays,
    level: progress.level,
    done: progress.done,
    total: progress.total,
    complete: progress.complete,
    tier: progress.tier,
    multiplier: progress.multiplier,
    compound: ckOfficialLadderCompound(days),
    joinToday: ckLadderJoinToday(days),
    progressPct: progress.progressPct,
    rolloverBalance: rollover.balance,
    rollover,
    days: days.map(ckOfficialLadderCard),
    lastThreeProps: ckLastTiffanyProps(days),
    pendingPicks: ckPendingTiffanyPicks(days),
    pendingSlot: ckDisplayLadderCard(ckActivePendingSlot(days)),
    resultedBets: ckResultedTiffanyBets(days),
    betHistory: ckTiffanyBetHistory(days),
    tiffanyAiPicks: CK_TIFFANY_AI_PICKS.filter((row) => row.publishToMembers !== false),
    minCombinedOdds: CK_MIN_LADDER_ODDS,
    startedFromLevel: 1,
    nftPrizeEligible: true,
    nftPrizeNote: CK_NFT_LEVEL1_ONLY_NOTE,
    levelCards: ckLevelCardsFor(progress.level, { eligible: true }),
    levelCardSummary: ckLevelCardSummary(progress.level, { eligible: true }),
    neverPlacesBets: true,
  };
}

// Published Unit Value Professional bet. Null until Tiffany posts the next waiting card.
// Never invent picks, odds, units, or bookmakers.
export const CK_TIFFANY_UNIT_VALUE_PRO = null;

function ckAlertIsoDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00.000Z`;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function ckAlertNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function ckTiffanyAlertLadderBet(official) {
  const slot = official && (official.pendingSlot || (Array.isArray(official.pendingPicks) ? official.pendingPicks[0] : null));
  if (!slot || slot.placeholder === true) return null;
  const outcome = String(slot.outcome || slot.result || "").toUpperCase();
  if (outcome && outcome !== "PENDING") return null;
  const legs = Array.isArray(slot.legs) ? slot.legs.filter((leg) => leg && (leg.player || leg.market || leg.line)) : [];
  if (!legs.length) return null;
  const first = legs[0] || {};
  const labels = Array.isArray(slot.labels) && slot.labels.length
    ? slot.labels
    : legs.map((leg) => [leg.player, leg.line, leg.market].filter(Boolean).join(" "));
  const pick = labels.filter(Boolean).join(" + ") || null;
  return {
    leg: slot.day || official.level || null,
    level: official.level || slot.day || null,
    player: legs.length === 1 ? (first.player || null) : legs.map((leg) => leg.player).filter(Boolean).join(" / ") || null,
    pick,
    market: legs.length === 1 ? (first.market || null) : legs.map((leg) => leg.market).filter(Boolean).join(" + ") || null,
    line: legs.length === 1 ? (first.line || null) : legs.map((leg) => leg.line).filter(Boolean).join(" + ") || null,
    odds: ckAlertNumber(slot.odds) ?? ckAlertNumber(first.odds),
    bookmaker: first.book || first.bookmaker || slot.book || slot.bookmaker || null,
    status: "PENDING",
    postedAt: ckAlertIsoDate(slot.postedAt || slot.date),
    legs: legs.map((leg) => ({
      player: leg.player || null,
      market: leg.market || null,
      line: leg.line || null,
      odds: ckAlertNumber(leg.odds),
      bookmaker: leg.book || leg.bookmaker || null,
      game: leg.game || null,
    })),
  };
}

export function ckTiffanyAlertUnitValueBet(row) {
  if (!row || row.publishToMembers === false) return null;
  const status = String(row.status || row.outcome || row.result || "PENDING").toUpperCase();
  if (status && status !== "PENDING" && status !== "WAITING") return null;
  const legs = Array.isArray(row.legs) ? row.legs.filter(Boolean) : [];
  const pick = row.pick || row.player || (legs.length ? legs.map((leg) => [leg.player, leg.line, leg.market].filter(Boolean).join(" ")).filter(Boolean).join(" + ") : null);
  if (!pick) return null;
  return {
    pick,
    market: row.market || (legs.length === 1 ? legs[0].market || null : legs.map((leg) => leg.market).filter(Boolean).join(" + ") || null),
    units: ckAlertNumber(row.units),
    odds: ckAlertNumber(row.odds ?? row.price ?? row.combinedPrice),
    bookmaker: row.bookmaker || row.book || (legs.length === 1 ? legs[0].book || legs[0].bookmaker || null : null),
    status: "PENDING",
    postedAt: ckAlertIsoDate(row.postedAt || row.date),
  };
}

export function ckTiffanyAlertMessage(ladderChallenge, unitValuePro) {
  const names = [];
  if (ladderChallenge) names.push("Ladder Challenge");
  if (unitValuePro) names.push("Unit Value Pro");
  if (!names.length) return "No Tiffany AI bets are waiting right now.";
  if (names.length === 1) return `Tiffany AI posted 1 bet waiting: ${names[0]}`;
  return `Tiffany AI posted ${names.length} bets waiting: ${names.join(" + ")}`;
}

export function ckTiffanyAlertFingerprint(ladderChallenge, unitValuePro) {
  return JSON.stringify({ ladderChallenge: ladderChallenge || null, unitValuePro: unitValuePro || null });
}

// A member joining today starts at the ladder's current level (the next day to play).
// Their coins only grow from that day; a Day 1 starter keeps everything already won.
export function ckLadderJoinToday(days = CK_OFFICIAL_LADDER.days) {
  const settled = [];
  for (const day of days) { if (day.result === "WON" || day.statResult === "HIT") settled.push(Number(day.day)); else break; }
  const joinDay = settled.length + 1;
  const dayOne = ckOfficialLadderCompound(days);
  return {
    joinDay,
    joinLevel: joinDay,
    stakes: CK_LADDER_JOIN_STAKES.map((stake) => ({ stake, now: stake })),
    dayOneStarter: { stake: dayOne.startStake, now: dayOne.stakeNow, multiplier: dayOne.multiplier, missingDays: dayOne.missingDays },
    rule: CK_LADDER_JOIN_RULE,
  };
}
