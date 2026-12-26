// Rocket Ladder level unlock cards transferred from Tiffany's old Launch Pad
// Collectible NFT Prize vault (commit f1f491f / PR #270) plus Launch Pad
// achievement badges and original Rocket Ladder tier names.

export const CK_ROCKET_LEVEL_NAMES = [
  "Starter",
  "Ignition",
  "Blue Flame",
  "Reinforced Hull",
  "Twin Engines",
  "Orbit",
  "Advanced Flight",
  "Hyperdrive",
  "Elite",
  "Victory",
];

export const CK_LADDER_TIER_NAMES = [
  "Rookie",
  "Prospect",
  "Rising Star",
  "Starter",
  "Sixth Man",
  "All-Star",
  "Franchise",
  "Superstar",
  "MVP",
  "Legend",
];

export const CK_LADDER_MULTIPLIERS = [1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.4, 3.0, 3.8, 5.0];

export const CK_ROCKET_LEVEL_CARDS = [
  {
    level: 1,
    rocketName: "Starter",
    badge: "🚀",
    description: "Complete your first verified Ladder Challenge level.",
    name: "Rookie Launch NFT",
    rarity: "COMMON",
    tier: "common",
    edition: "#001",
    perk: "Collectible Starter Foil Card",
    boostPoints: 0,
  },
  {
    level: 2,
    rocketName: "Ignition",
    badge: "🔥",
    description: "Build momentum with your second verified level.",
    name: "Ignition Spark NFT",
    rarity: "COMMON",
    tier: "common",
    edition: "#002",
    perk: "Flame-Edge Collectible Card",
    boostPoints: 0,
  },
  {
    level: 3,
    rocketName: "Blue Flame",
    badge: "💠",
    description: "Reach the third stage of your Ladder Challenge journey.",
    name: "Blue Flame Holo NFT",
    rarity: "UNCOMMON",
    tier: "uncommon",
    edition: "#003",
    perk: "Holographic Blue Prism Card",
    boostPoints: 0,
  },
  {
    level: 4,
    rocketName: "Reinforced Hull",
    badge: "🛡️",
    description: "Strengthen your run with a fourth completed level.",
    name: "Iron Shield Foil NFT",
    rarity: "RARE",
    tier: "rare",
    edition: "#004",
    perk: "Metallic Shield Collectible Card",
    boostPoints: 0,
  },
  {
    level: 5,
    rocketName: "Twin Engines",
    badge: "⚡",
    description: "Unlock twin-engine flight at level five.",
    name: "Twin Engines Surge NFT",
    rarity: "RARE",
    tier: "rare",
    edition: "#005",
    perk: "NFT Prize Card + 5X Boost + 5 BP",
    boostPoints: 5,
  },
  {
    level: 6,
    rocketName: "Orbit",
    badge: "🪐",
    description: "Reach Orbit at level six.",
    name: "Orbital Rings Holo NFT",
    rarity: "EPIC",
    tier: "epic",
    edition: "#006",
    perk: "Zero-G Orbital Foil NFT + 5 BP",
    boostPoints: 5,
  },
  {
    level: 7,
    rocketName: "Advanced Flight",
    badge: "🌌",
    description: "Push beyond Orbit with a seventh completed level.",
    name: "Deep Space Flight NFT",
    rarity: "EPIC",
    tier: "epic",
    edition: "#007",
    perk: "Cosmic Nebula Holo NFT + 5 BP",
    boostPoints: 5,
  },
  {
    level: 8,
    rocketName: "Hyperdrive",
    badge: "💫",
    description: "Reach Hyperdrive at level eight.",
    name: "Hyperdrive Prism NFT",
    rarity: "LEGENDARY",
    tier: "legendary",
    edition: "#008",
    perk: "Gold-Edge Hyperdrive NFT + 5 BP",
    boostPoints: 5,
  },
  {
    level: 9,
    rocketName: "Elite",
    badge: "👑",
    description: "Enter the Elite tier at level nine.",
    name: "Court Kingz Crown NFT",
    rarity: "LEGENDARY",
    tier: "legendary",
    edition: "#009",
    perk: "Royal Gold Crown NFT + 5 BP",
    boostPoints: 5,
  },
  {
    level: 10,
    rocketName: "Victory",
    badge: "🏆",
    description: "Complete all ten existing Ladder Challenge levels.",
    name: "Kingz Victory Grail NFT",
    rarity: "MYTHIC",
    tier: "mythic",
    edition: "#010 · 1/1",
    perk: "Mythic Championship Grail NFT",
    boostPoints: 5,
  },
];

export function ckClampLadderLevel(level) {
  const n = Number(level);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(10, Math.round(n)));
}

export const CK_NFT_LEVEL1_ONLY_NOTE = "Only ladders started from Level 1 qualify for NFT Card prizes. Late starters who follow mid-ladder can follow bets, but do not unlock or claim NFT Card prizes.";

export function ckNftPrizeEligible({ startedFromLevel = 1, followMidLadder = false } = {}) {
  return followMidLadder !== true && Number(startedFromLevel) === 1;
}

export function ckLevelCardsFor(currentLevel, options = {}) {
  const active = ckClampLadderLevel(currentLevel);
  const eligible = options.eligible !== false;
  return CK_ROCKET_LEVEL_CARDS.map((card) => {
    const reached = card.level <= active;
    const unlocked = eligible && reached;
    return {
      ...card,
      prizeType: "NFT Card",
      prizeLabel: `Level ${card.level} NFT Card Prize`,
      ladderTier: CK_LADDER_TIER_NAMES[card.level - 1],
      multiplier: CK_LADDER_MULTIPLIERS[card.level - 1],
      eligible,
      reached,
      unlocked,
      current: card.level === active,
      status: unlocked ? "Unlocked" : "Locked",
      lockLabel: unlocked
        ? "Unlocked NFT Card"
        : eligible
          ? `Unlock at Level ${card.level}`
          : "Level 1 start required",
    };
  });
}

export function ckLevelCardSummary(currentLevel, options = {}) {
  const cards = ckLevelCardsFor(currentLevel, options);
  const unlocked = cards.filter((card) => card.unlocked);
  const locked = cards.filter((card) => !card.unlocked);
  return {
    currentLevel: ckClampLadderLevel(currentLevel),
    eligible: options.eligible !== false,
    prizeType: "NFT Card",
    note: CK_NFT_LEVEL1_ONLY_NOTE,
    unlockedCount: unlocked.length,
    lockedCount: locked.length,
    unlocked,
    locked,
    cards,
  };
}
