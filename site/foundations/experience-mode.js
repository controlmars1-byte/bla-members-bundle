// COURT KINGZ — Shared Dual-Mode (Beginner & Pro) Experience Store, Plain-English Translators & Glossary
// Pure presentation & device-preference helpers. Zero network I/O, zero AI API calls,
// and zero modification to any Court Kings scoring, ranking, or Kelly staking calculation.

export const EXPERIENCE_MODE_KEY = 'ck.experience.mode.v1';
export const ONBOARDING_DONE_KEY = 'ck.experience.onboarding.v1';

const EXPLICIT_MEMBER_ACTION_KEYS = Object.freeze([
  'ck.foundations.appearance.v1',
  'ck.universal.props.v1',
  'ck.stats.watchlist.v1',
  'ck.foundation.creator-draft.v1',
]);

const defaultStorage = () => {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
};

export function normalizeExperienceMode(value) {
  if (value === 'beginner') return 'beginner';
  if (value === 'pro') return 'pro';
  return null;
}

export function hasExistingMemberFootprint(getStorage = defaultStorage, homeData = null) {
  if (Array.isArray(homeData?.entries) && homeData.entries.length > 0) return true;
  if (Array.isArray(homeData?.bets) && homeData.bets.length > 0) return true;
  try {
    const storage = getStorage?.();
    if (!storage) return false;
    if (
      EXPLICIT_MEMBER_ACTION_KEYS.some(key => {
        const val = storage.getItem(key);
        return val !== null && val !== '' && val !== '[]';
      })
    ) {
      return true;
    }
    // Ignore React's automatic first-render defaults ('f' style and 'gold'/'violet' palette); count explicit non-default choices
    const savedStyle = storage.getItem('npb.mb.style');
    if (savedStyle && savedStyle !== 'f') return true;
    const savedPalette = storage.getItem('npb.mb.palette');
    if (savedPalette && savedPalette !== 'violet' && savedPalette !== 'gold') return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolves the active member experience mode:
 * - Explicit saved preference ('beginner' or 'pro') always wins.
 * - Existing members with saved COURT KINGZ settings/history retain 'pro' unless they switch.
 * - Brand-new members default to 'beginner'.
 */
export function resolveInitialExperienceMode(getStorage = defaultStorage, homeData = null) {
  try {
    const saved = normalizeExperienceMode(getStorage?.()?.getItem(EXPERIENCE_MODE_KEY));
    if (saved) return saved;
  } catch {}
  return hasExistingMemberFootprint(getStorage, homeData) ? 'pro' : 'beginner';
}

export function getExperienceMode(root = globalThis.document?.documentElement, getStorage = defaultStorage) {
  const fromDom = normalizeExperienceMode(root?.dataset?.ckMode);
  if (fromDom) return fromDom;
  const resolved = resolveInitialExperienceMode(getStorage);
  if (root?.dataset) root.dataset.ckMode = resolved;
  return resolved;
}

export function setExperienceMode(
  nextMode,
  { root = globalThis.document?.documentElement, getStorage = defaultStorage, dispatch = true } = {}
) {
  const mode = normalizeExperienceMode(nextMode) || 'pro';
  if (root?.dataset) root.dataset.ckMode = mode;
  let saved = false;
  try {
    const storage = getStorage?.();
    if (storage) {
      storage.setItem(EXPERIENCE_MODE_KEY, mode);
      saved = true;
    }
  } catch {}
  if (dispatch && typeof globalThis.window?.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.window.dispatchEvent(new globalThis.CustomEvent('ck:experience-mode', { detail: { mode, saved } }));
  }
  return { mode, saved };
}

export function isOnboardingCompleted(getStorage = defaultStorage) {
  try {
    const storage = getStorage?.();
    if (!storage) return false;
    if (storage.getItem(ONBOARDING_DONE_KEY) === '1') return true;
    // Existing users who already had saved settings prior to the dual-mode upgrade are not interrupted
    if (!storage.getItem(EXPERIENCE_MODE_KEY) && hasExistingMemberFootprint(getStorage)) return true;
    return false;
  } catch {
    return false;
  }
}

export function completeOnboarding(
  chosenMode = null,
  { root = globalThis.document?.documentElement, getStorage = defaultStorage } = {}
) {
  try {
    getStorage?.()?.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {}
  if (normalizeExperienceMode(chosenMode)) {
    return setExperienceMode(chosenMode, { root, getStorage, dispatch: true });
  }
  if (typeof globalThis.window?.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.window.dispatchEvent(
      new globalThis.CustomEvent('ck:onboarding-change', { detail: { open: false } })
    );
  }
  return { mode: getExperienceMode(root, getStorage), saved: true };
}

export function resetOnboardingForReplay(getStorage = defaultStorage) {
  try {
    getStorage?.()?.removeItem(ONBOARDING_DONE_KEY);
  } catch {}
  if (typeof globalThis.window?.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
    globalThis.window.dispatchEvent(
      new globalThis.CustomEvent('ck:onboarding-change', { detail: { open: true, replay: true } })
    );
  }
}

// ─── Plain-English Market & Filter Vocabulary ────────────────────────────────

export const BEGINNER_MARKET_LABELS = Object.freeze({
  all: 'All categories',
  pts: 'Points scored',
  reb: 'Rebounds collected',
  ast: 'Assists made',
  fg3m: 'Three-point shots made',
  fgm: 'Field goals made',
  pra: 'Points + rebounds + assists',
  pr: 'Points + rebounds',
  pa: 'Points + assists',
  ra: 'Rebounds + assists',
  stl: 'Steals',
  blk: 'Blocked shots',
});

export const BEGINNER_LEADERBOARD_NAMES = Object.freeze({
  PTS: 'Top 50 point scorers',
  REB: 'Top 50 rebounders',
  AST: 'Top 50 assist providers',
  '3PM': 'Top 50 three-point scorers',
  PRA: 'Top 50 points, rebounds and assists',
  PR: 'Top 50 points and rebounds',
  PA: 'Top 50 points and assists',
  RA: 'Top 50 rebounds and assists',
  STL: 'Top 50 steals',
  BLK: 'Top 50 blocked shots',
});

export function beginnerMarketLabel(marketId, fallback = '') {
  const key = String(marketId || '').toLowerCase();
  return BEGINNER_MARKET_LABELS[key] || fallback || marketId;
}

export function beginnerLeaderboardLabel(code, year) {
  const base = BEGINNER_LEADERBOARD_NAMES[code] || `Top 50 ${code}`;
  return year ? `${base} (${year})` : base;
}

// ─── Reusable Basketball & Statistical Glossary (Click/Tap Accessible) ───────

export const CK_GLOSSARY = Object.freeze({
  pts: {
    title: 'What are Points scored?',
    body: 'The total points a player scores in a game from free throws (1 point), regular field goals (2 points), and shots behind the three-point arc (3 points).',
  },
  reb: {
    title: 'What is a Rebound?',
    body: 'A rebound happens when a player collects the ball after a missed shot—either by their own teammate or by the opposing team.',
  },
  ast: {
    title: 'What is an Assist?',
    body: 'An assist happens when a player passes the ball to a teammate who scores directly from that pass.',
  },
  fg3m: {
    title: 'What are Three-point shots made?',
    body: 'The number of shots a player successfully makes from behind the three-point arc during a game.',
  },
  fg3a: {
    title: 'What are Three-point attempts?',
    body: 'The number of shots a player takes from behind the three-point line, whether they score or miss. Higher attempts show steady shooting opportunity.',
  },
  fgm: {
    title: 'What are Field goals made?',
    body: 'The total number of baskets a player makes from the floor during regular play (counting both two-point shots and three-point shots, excluding free throws).',
  },
  stl: {
    title: 'What is a Steal?',
    body: 'A steal is credited when a defensive player legally takes the ball away from an opposing player or intercepts a pass.',
  },
  blk: {
    title: 'What is a Blocked shot?',
    body: 'A block happens when a defender legally deflects an opponent’s shot attempt to prevent it from going in.',
  },
  pra: {
    title: 'What does Points + rebounds + assists mean?',
    body: 'A combined target that adds a player’s points scored, rebounds collected, and assists made together into one total for the game.',
  },
  pr: {
    title: 'What does Points + rebounds mean?',
    body: 'A combined target that adds a player’s points scored and rebounds collected together for the game.',
  },
  pa: {
    title: 'What does Points + assists mean?',
    body: 'A combined target that adds a player’s points scored and assists made together for the game.',
  },
  ra: {
    title: 'What does Rebounds + assists mean?',
    body: 'A combined target that adds a player’s rebounds collected and assists made together for the game.',
  },
  mpg: {
    title: 'What does min (Playing time) mean?',
    body: 'min = minutes per game (the average minutes a player spends on the court in games they actually play). For example: +27 min means 27 or more minutes per game, +30 min means 30 or more, and -28 min means under 28 minutes per game. Missed games are excluded rather than counted as zero.',
  },
  role_change: {
    title: 'What does a Playing-time change mean?',
    body: 'Compares a player’s average minutes across their last 5 actual appearances against their full-season average so you can see if their court time has recently climbed or dropped.',
  },
  dvp: {
    title: 'How does Opponent defence work?',
    body: 'Ranks all 30 NBA teams on how much they allow in this statistic against players at the same position. Rank #1 is the toughest defence (allows the fewest), while Rank #30 is the softest defence (allows the most).',
  },
  tough_matchup: {
    title: 'What is a Tough matchup?',
    body: 'The opposing team usually allows fewer results in this statistic against similar players (verified across all 30 NBA teams and at least 10 opponent games).',
  },
  pace: {
    title: 'What is Game pace?',
    body: 'How quickly teams play and how many possessions they usually have in a 48-minute game. Faster-paced games create more possessions for both teams; slower-paced games create fewer.',
  },
  zones: {
    title: 'What are Shot zones?',
    body: 'Maps the six areas of the half-court where a player actually takes their shots and checks how well tonight’s opponent defends those exact spots.',
  },
  l10: {
    title: 'What is Recent performance (Last 10 games)?',
    body: 'Shows how often the player finished above or below this statistical target across up to their last 10 verified game appearances. Games that finished exactly on a whole-number target are counted separately as ties (pushes).',
  },
  score: {
    title: 'What does the Matchup Score (0–100) mean?',
    body: 'Every option starts at 50.0 (neutral) and adjusts using four verified NBA factors: opponent position defence (±20), shot locations (±8), recent 10-game history (±16), and game pace (±6). It is a research indicator—NOT a percentage chance of winning—and never uses bookmaker prices.',
  },
  small_sample: {
    title: 'What does Limited history (Small Sample) mean?',
    body: 'This player has appeared in fewer than 8 NBA regular-season games so far, so their season averages can swing more easily from game to game.',
  },
  stale: {
    title: 'What does Stale or Unavailable mean?',
    body: 'Stale means we are showing the last verified snapshot because the upstream NBA feed has not refreshed recently. Unavailable means we do not have enough verified data yet—Court Kingz never fills missing numbers with zeros.',
  },
  ranks_distinction: {
    title: 'Opponent Defensive Rank vs Player Production Rank',
    body: 'Opponent Defensive Rank (#1 allows the fewest, #30 allows the most) measures how tough the opposing team is against that position. Player Production Rank (#1 = highest player season total) measures a player’s own output. Raw low season totals are never auto-required for Under Signals so playing time is never double-counted.',
  },
  leaderboards: {
    title: 'How do Season Top 50 Leaderboards work?',
    body: 'Ranks all NBA players league-wide by official Regular Season TOTALS (not per-game averages). For combined stats like PRA, PR, PA, and RA, each component total is summed before ranking. Ties share the same competition rank (1, 2, 2, 4).',
  },
  per36: {
    title: 'What is Low Per-36 Production?',
    body: 'Measures how much a player produces per 36 minutes on the court compared with players at the same position (minimum 15 games and 300 total minutes), separating scoring/rebounding rate from raw playing time.',
  },
  h2h: {
    title: 'What is Head-to-head (Previous games vs opponent)?',
    body: 'Shows how the player performed in earlier verified games against tonight’s exact opposing team.',
  },
  kelly: {
    title: 'What is the Fractional Kelly Stakes Calculator?',
    body: 'An optional bankroll-planning calculator that sizes a stake based on your bankroll, listed decimal odds, and your estimated edge (typically ¼ Kelly for conservative variance control). It never places bets automatically.',
  },
  coins: {
    title: 'What are Virtual Coins?',
    body: 'Free in-app virtual units with no cash value used for community challenges and Tiffany_AI practice slips inside Court Kingz.',
  },
});

export function explainTargetLine({ side, line, marketId }) {
  const num = Number(line);
  const statName = beginnerMarketLabel(marketId, 'in this category').toLowerCase();
  if (!Number.isFinite(num)) {
    return {
      title: 'What is the Statistical target?',
      body: 'The statistical benchmark being compared against the player’s historical averages and tonight’s opponent.',
    };
  }
  const isHalf = Math.abs((num % 1) - 0.5) < 1e-6;
  if (side === 'under') {
    const maxNeeded = isHalf ? Math.floor(num) : num - 1;
    const tieNote = isHalf ? '' : ` Finishing on exactly ${num} is a tie (push).`;
    return {
      title: `What does Under ${num} ${statName} mean?`,
      body: `The player would need to record ${maxNeeded} ${statName} or fewer to finish below that target.${tieNote}`,
      short: `Needs ${maxNeeded} or fewer ${statName} to stay below ${num}.`,
    };
  }
  const minNeeded = isHalf ? Math.ceil(num) : num + 1;
  const tieNote = isHalf ? '' : ` Finishing on exactly ${num} is a tie (push).`;
  return {
    title: `What does Over ${num} ${statName} mean?`,
    body: `The player would need to record at least ${minNeeded} ${statName} to finish above that target.${tieNote}`,
    short: `Needs at least ${minNeeded} ${statName} to clear ${num}.`,
  };
}

// ─── Deterministic Plain-English Data Translators ────────────────────────────

const ORDINAL_FEWEST = Object.freeze({
  1: 'the fewest',
  2: 'the second-fewest',
  3: 'the third-fewest',
  4: 'the fourth-fewest',
  5: 'the fifth-fewest',
});

const ORDINAL_MOST = Object.freeze({
  30: 'the most',
  29: 'the second-most',
  28: 'the third-most',
  27: 'the fourth-most',
  26: 'the fifth-most',
});

export function describeRecentTargetHistory(row) {
  if (!row) return 'We don’t have enough verified recent games yet.';
  const hits = Number.isInteger(row.hits) ? row.hits : null;
  const misses = Number.isInteger(row.misses) ? row.misses : null;
  const pushes = Number.isInteger(row.pushes) ? row.pushes : 0;
  const decisions = hits !== null && misses !== null ? hits + misses : 0;
  const totalGames = Number.isInteger(row.sampleSize) && row.sampleSize > 0 ? row.sampleSize : decisions + pushes;
  const verb = row.side === 'under' ? 'Finished below this target' : 'Reached above this target';

  if (decisions > 0 && totalGames > 0) {
    const pushText = pushes > 0 ? ` (${pushes} finished right on ${row.line})` : '';
    const windowLabel = totalGames === 1 ? '1 verified game' : `the last ${totalGames} games`;
    return `${verb} in ${hits} of ${windowLabel}${pushText}.`;
  }
  if (typeof row.hitPct === 'number' && Number.isFinite(row.hitPct)) {
    return `${verb} ${Math.round(row.hitPct)}% of the time in tracked recent games.`;
  }
  return 'We don’t have enough verified recent games yet.';
}

export function describeOpponentDefensePlain(row) {
  const rank = row?.dvpRank;
  if (typeof rank !== 'number' || !Number.isFinite(rank) || rank < 1 || rank > 30) {
    return null;
  }
  const opp = row?.opp ? `${row.opp}` : 'This opponent';
  if (ORDINAL_FEWEST[rank]) {
    return `${opp} allows ${ORDINAL_FEWEST[rank]} in this category against similar players (#${rank} of 30).`;
  }
  if (ORDINAL_MOST[rank]) {
    return `${opp} allows ${ORDINAL_MOST[rank]} in this category against similar players (#${rank} of 30).`;
  }
  if (rank <= 10) {
    return `${opp} has a strong defence against similar players (ranks #${rank} of 30, where #1 allows the fewest).`;
  }
  if (rank >= 21) {
    return `${opp} has a softer defence against similar players (ranks #${rank} of 30, where #30 allows the most).`;
  }
  return `${opp} plays average defence against similar players (ranks #${rank} of 30).`;
}

export function describePlayingTimeChangePlain(ns) {
  if (!ns || typeof ns.seasonMpg !== 'number' || !Number.isFinite(ns.seasonMpg)) return null;
  if (ns.isFullLast5 && typeof ns.deltaMpg === 'number' && Number.isFinite(ns.deltaMpg)) {
    const abs = Math.abs(ns.deltaMpg);
    if (ns.deltaMpg >= 2.0) {
      return `Playing ${abs.toFixed(1)} more minutes per game recently (${ns.recentMpg.toFixed(1)} in last 5 games vs ${ns.seasonMpgDisplay} season average).`;
    }
    if (ns.deltaMpg <= -2.0) {
      return `Playing ${abs.toFixed(1)} fewer minutes per game recently (${ns.recentMpg.toFixed(1)} in last 5 games vs ${ns.seasonMpgDisplay} season average).`;
    }
    return `Playing steady minutes recently (${ns.recentMpg.toFixed(1)} minutes across the last 5 games).`;
  }
  if (ns.isPartialRecent && typeof ns.recentMpg === 'number') {
    return `Averaged ${ns.recentMpg.toFixed(1)} minutes across ${ns.recentGames} verified recent appearances (partial sample).`;
  }
  return null;
}

export function buildBeginnerConsiderations(row) {
  const bullets = [];
  const ns = row?.nbaStats;
  const b = row?.breakdown;

  // 1. Minutes change (Role Rising = green, Role Falling = red)
  if (ns?.isFullLast5 && typeof ns.deltaMpg === 'number') {
    if (ns.deltaMpg >= 2.0 || ns.roleRising) {
      bullets.push({
        tone: 'green',
        text: `Playing ${Math.abs(ns.deltaMpg).toFixed(1)} more minutes per game recently (${ns.recentMpg.toFixed(1)} min in last 5 games)`,
      });
    } else if (ns.deltaMpg <= -2.0 || ns.roleFalling) {
      bullets.push({
        tone: 'red',
        text: `Playing ${Math.abs(ns.deltaMpg).toFixed(1)} fewer minutes per game recently (${ns.recentMpg.toFixed(1)} min in last 5 games)`,
      });
    }
  }

  // 2. Opponent defence
  const defLine = describeOpponentDefensePlain(row);
  if (defLine) {
    const helpsSide = b?.defenseAvailable && b.defensePts > 0;
    const hurtsSide = b?.defenseAvailable && b.defensePts < 0;
    bullets.push({
      tone: helpsSide ? 'green' : hurtsSide ? 'amber' : 'neutral',
      text: defLine,
    });
  }

  // 3. Game speed / pace
  if (b?.paceAvailable && typeof b.paceChange === 'number' && Math.abs(b.paceChange) >= 0.6) {
    const faster = b.paceChange > 0;
    const helps = b.pacePts > 0.05;
    bullets.push({
      tone: helps ? 'green' : 'amber',
      text: faster
        ? `Faster matchup speed expected (+${b.paceChange.toFixed(1)} possessions vs ${row.team || 'team'} average)`
        : `Slower matchup speed expected (${b.paceChange.toFixed(1)} possessions vs ${row.team || 'team'} average)`,
    });
  }

  // 4. Sample size or data quality warnings
  if (ns?.smallSample) {
    bullets.push({
      tone: 'amber',
      text: `There isn’t much season history available yet (${ns.gp} games played)`,
    });
  } else if (row?.sampleSize > 0 && row.sampleSize < 6) {
    bullets.push({
      tone: 'amber',
      text: `Limited tracked game-log sample (${row.sampleSize} recent appearances)`,
    });
  }

  if (row?.questionable) {
    bullets.push({
      tone: 'amber',
      text: 'Listed as questionable on the latest team injury report',
    });
  }

  return bullets.slice(0, 4);
}

/**
 * Deterministic "Understanding this player" explanation built strictly from verified statistics.
 * Never invents injury causes, coaching decisions, lineup rumours, or win probabilities.
 */
export function buildUnderstandingThisPlayer(row) {
  if (!row) return [];
  const sentences = [];
  const ns = row.nbaStats;
  const statLabel = beginnerMarketLabel(row.market, row.marketLabel || 'in this category').toLowerCase();

  // Season & recent averages
  if (ns && typeof ns.seasonMarketAvg === 'number' && typeof row.recentStatAvg === 'number' && row.sampleSize > 0) {
    sentences.push(
      `${row.player} has averaged ${ns.seasonMarketAvg.toFixed(1)} ${statLabel} across ${ns.gp} regular-season games, and ${row.recentStatAvg.toFixed(1)} across their last ${row.sampleSize} tracked appearances.`
    );
  } else if (ns && typeof ns.seasonMarketAvg === 'number') {
    sentences.push(
      `${row.player} has averaged ${ns.seasonMarketAvg.toFixed(1)} ${statLabel} across ${ns.gp} verified regular-season games.`
    );
  } else if (typeof row.recentStatAvg === 'number' && row.sampleSize > 0) {
    sentences.push(
      `Across the last ${row.sampleSize} tracked appearances, ${row.player} averaged ${row.recentStatAvg.toFixed(1)} ${statLabel}.`
    );
  }

  // Target comparison
  sentences.push(describeRecentTargetHistory(row));

  // Playing time
  if (ns && typeof ns.seasonMpg === 'number') {
    const roleNote = describePlayingTimeChangePlain(ns);
    if (roleNote) {
      sentences.push(roleNote);
    } else {
      sentences.push(`They average ${ns.seasonMpgDisplay} minutes of playing time per game.`);
    }
  }

  // 3-point shooting opportunity when relevant
  if ((row.market === 'fg3m' || row.market === 'pts') && ns && typeof ns.fg3aPerGame === 'number' && ns.fg3aPerGame > 0) {
    sentences.push(
      `From three-point range, they attempt ${ns.fg3aPerGame.toFixed(1)} shots per game and make ${ns.fg3mPerGame !== null ? ns.fg3mPerGame.toFixed(1) : '—'}${ns.fg3Pct !== null ? ` (${ns.fg3Pct.toFixed(1)}%)` : ''}.`
    );
  }

  // Opponent defence & pace
  const defText = describeOpponentDefensePlain(row);
  if (defText) sentences.push(defText);

  if (ns?.smallSample) {
    sentences.push(`Note: only ${ns.gp} season appearances are recorded so far, which is a small historical sample.`);
  }
  if (!ns) {
    sentences.push('Official full-season NBA totals are currently unavailable for this player, so season-level filters stay neutral.');
  }

  return sentences;
}
