/* Player Scout Card popup for landing sample leaders and live /leaderboard rows. */
(function (global) {
  const SAMPLE_SCOUTS = {
    DunkMaster_99: {
      sample: true,
      id: "DunkMaster_99",
      displayName: "DunkMaster_99",
      initials: "DM",
      avatarTone: "gold",
      rank: 1,
      rankLabel: "#1",
      level: 9,
      tier: "MVP",
      winRate: 78.4,
      record: "29-8",
      roi: 18.6,
      netProfitCoins: 5740,
      netProfitUnits: 18.4,
      streak: "12W Streak",
      last5: ["W", "W", "W", "W", "W"],
      last5Picks: [
        { label: "Jokić Alt Rebounds 8+", odds: 1.62, result: "HIT" },
        { label: "Tatum Points + Assists 32+", odds: 1.71, result: "HIT" },
        { label: "Wembanyama Alt Rebounds 10+", odds: 1.58, result: "HIT" },
        { label: "Sabonis Alt Rebounds 11+", odds: 1.66, result: "HIT" },
        { label: "Davis Alt Rebounds 9+", odds: 1.74, result: "HIT" },
      ],
      favoriteMarkets: ["Alt Rebounds", "Points + Assists", "3PM"],
      topMarket: "Alt Rebounds",
      topMarketHitRate: 81,
      singlesPct: 78,
      parlaysPct: 22,
      oddsRange: "$1.55–$1.85",
      stakeStyle: "Ladder Challenge · 2% flat",
      riskTag: "High-Confidence Alts",
      scoutTake: "Follow when he posts alt rebounds in the $1.55–$1.80 band; skip the rare longer-priced parlay.",
    },
    CurryCooks: {
      sample: true,
      id: "CurryCooks",
      displayName: "CurryCooks",
      initials: "CC",
      avatarTone: "silver",
      rank: 2,
      rankLabel: "#2",
      level: 8,
      tier: "Superstar",
      winRate: 71.2,
      record: "27-11",
      roi: 14.1,
      netProfitCoins: 3250,
      netProfitUnits: 12.8,
      streak: "9W Streak",
      last5: ["W", "W", "W", "W", "W"],
      last5Picks: [
        { label: "Curry 3PM 4+", odds: 1.68, result: "HIT" },
        { label: "Lillard 3PM 3+", odds: 1.74, result: "HIT" },
        { label: "Edwards 3PM 3+", odds: 1.61, result: "HIT" },
        { label: "Booker Points + Assists 30+", odds: 1.57, result: "HIT" },
        { label: "Haliburton 3PM 3+", odds: 1.79, result: "HIT" },
      ],
      favoriteMarkets: ["3PM", "Points + Assists", "Alt Points"],
      topMarket: "3PM",
      topMarketHitRate: 74,
      singlesPct: 64,
      parlaysPct: 36,
      oddsRange: "$1.57–$1.82",
      stakeStyle: "Ladder Challenge · 2% flat",
      riskTag: "SGP Specialist",
      scoutTake: "Best followed on made-threes singles; his two-leg 3PM stacks hit less often than the straight props.",
    },
    BallerPro_23: {
      sample: true,
      id: "BallerPro_23",
      displayName: "BallerPro_23",
      initials: "BP",
      avatarTone: "bronze",
      rank: 3,
      rankLabel: "#3",
      level: 7,
      tier: "Franchise",
      winRate: 68.9,
      record: "24-11",
      roi: 11.4,
      netProfitCoins: 2180,
      netProfitUnits: 9.6,
      streak: "7W Streak",
      last5: ["W", "W", "W", "W", "W"],
      last5Picks: [
        { label: "Dončić Points + Assists 34+", odds: 1.64, result: "HIT" },
        { label: "Jokić Points + Assists 36+", odds: 1.59, result: "HIT" },
        { label: "Young Points + Assists 32+", odds: 1.72, result: "HIT" },
        { label: "Brunson Points + Assists 28+", odds: 1.55, result: "HIT" },
        { label: "Mitchell Alt Points 24+", odds: 1.69, result: "HIT" },
      ],
      favoriteMarkets: ["Points + Assists", "Alt Points", "Assists"],
      topMarket: "Points + Assists",
      topMarketHitRate: 72,
      singlesPct: 70,
      parlaysPct: 30,
      oddsRange: "$1.55–$1.78",
      stakeStyle: "Ladder Challenge · 1% flat",
      riskTag: "Steady Grinder",
      scoutTake: "Follow the Points + Assists singles around $1.55–$1.70; he sizes small and rarely chases plus-money.",
    },
    CourtGeneral: {
      sample: true,
      id: "CourtGeneral",
      displayName: "CourtGeneral",
      initials: "CG",
      avatarTone: "emerald",
      rank: 4,
      rankLabel: "#4",
      level: 6,
      tier: "All-Star",
      winRate: 66.1,
      record: "22-11",
      roi: 8.7,
      netProfitCoins: 1500,
      netProfitUnits: 7.1,
      streak: "6W Streak",
      last5: ["W", "W", "W", "W", "W"],
      last5Picks: [
        { label: "Holiday Assists 6+", odds: 1.63, result: "HIT" },
        { label: "Smart Assists 5+", odds: 1.70, result: "HIT" },
        { label: "Jrue Holiday Points + Assists 18+", odds: 1.58, result: "HIT" },
        { label: "White 3PM 2+", odds: 1.54, result: "HIT" },
        { label: "Conley Assists 5+", odds: 1.67, result: "HIT" },
      ],
      favoriteMarkets: ["Assists", "Points + Assists", "3PM"],
      topMarket: "Assists",
      topMarketHitRate: 69,
      singlesPct: 82,
      parlaysPct: 18,
      oddsRange: "$1.52–$1.72",
      stakeStyle: "2% flat",
      riskTag: "Steady Grinder",
      scoutTake: "A floor-general assist bettor. Follow the $1.50–$1.70 assist singles; he almost never parlays.",
    },
    HoopsKing_06: {
      sample: true,
      id: "HoopsKing_06",
      displayName: "HoopsKing_06",
      initials: "HK",
      avatarTone: "green",
      rank: 5,
      rankLabel: "#5",
      level: 5,
      tier: "Sixth Man",
      winRate: 63.4,
      record: "20-12",
      roi: 6.2,
      netProfitCoins: 1040,
      netProfitUnits: 5.4,
      streak: "5W Streak",
      last5: ["W", "W", "W", "W", "W"],
      last5Picks: [
        { label: "Maxey Points + 3PM parlay", odds: 1.81, result: "HIT" },
        { label: "Fox Alt Points 22+", odds: 1.60, result: "HIT" },
        { label: "Murray Points + Assists 28+", odds: 1.66, result: "HIT" },
        { label: "Garland Assists 7+", odds: 1.73, result: "HIT" },
        { label: "Herro 3PM 3+", odds: 1.77, result: "HIT" },
      ],
      favoriteMarkets: ["Points + Assists", "3PM", "Alt Points"],
      topMarket: "Points + Assists",
      topMarketHitRate: 64,
      singlesPct: 48,
      parlaysPct: 52,
      oddsRange: "$1.60–$1.85",
      stakeStyle: "Ladder Challenge · 1% flat",
      riskTag: "SGP Specialist",
      scoutTake: "Higher-variance mixer of singles and two-leg parlays. Follow only when the combined price stays near $1.60–$1.80.",
    },
  };

  const TIERS = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  const SCOUT_IGNORE = ".lb-follow, .lb-act, .lb-actions, [data-scout-ignore], [data-ck-copy], [data-ck-watch]";

  function buildDemoScout(name, row) {
    const level = Math.max(1, Math.min(10, Number(row && row.level) || 1));
    const rank = row && row.rank ? Number(row.rank) : null;
    return {
      sample: true,
      id: name,
      displayName: name,
      initials: String(name || "P").slice(0, 2).toUpperCase(),
      avatarTone: "emerald",
      rank,
      rankLabel: rank ? "#" + rank : "—",
      level,
      tier: (row && row.tier) || TIERS[level - 1] || "Rookie",
      winRate: row && row.strike != null ? Number(row.strike) : null,
      record: "—",
      roi: null,
      netProfitCoins: row && row.coins != null ? Number(row.coins) : null,
      netProfitUnits: row && row.units != null ? Number(row.units) : null,
      streak: "—",
      last5: [],
      last5Picks: [],
      favoriteMarkets: [],
      topMarket: null,
      topMarketHitRate: null,
      singlesPct: null,
      parlaysPct: null,
      oddsRange: null,
      stakeStyle: null,
      riskTag: "Demo Preview",
      scoutTake: "This is a demo leaderboard entry. Sign in and open the live Leaderboard to scout real climbers from their published results.",
    };
  }

  const AVATAR_TONES = {
    gold: "linear-gradient(135deg, #fcd34d, #d97706)",
    silver: "linear-gradient(135deg, #e2e8f0, #64748b)",
    bronze: "linear-gradient(135deg, #f59e0b, #9a3412)",
    emerald: "linear-gradient(135deg, #34d399, #0f766e)",
    green: "linear-gradient(135deg, #10b981, #14532d)",
  };

  const state = {
    open: false,
    mode: "sample",
    scout: null,
    lastFocus: null,
    followBusy: false,
    previewFollows: {},
    liveFollow: null,
    signedIn: false,
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function fmtPct(value, digits) {
    const n = num(value);
    if (n == null) return "—";
    const sign = n > 0 ? "+" : "";
    return sign + n.toFixed(digits == null ? 1 : digits) + "%";
  }

  function fmtOdds(value) {
    const n = num(value);
    return n == null ? "—" : "$" + n.toFixed(2);
  }

  function outcomeOf(card) {
    const raw = String((card && (card.outcome || card.result)) || "").toUpperCase();
    if (raw === "WON" || raw === "HIT") return "HIT";
    if (raw === "LOST" || raw === "MISS") return "MISS";
    if (raw === "VOID") return "VOID";
    return raw || "PENDING";
  }

  function settledBets(history) {
    return (Array.isArray(history) ? history : []).filter((card) => {
      const outcome = outcomeOf(card);
      return outcome === "HIT" || outcome === "MISS";
    });
  }

  function chronologicalSettled(history) {
    const list = Array.isArray(history) ? history : [];
    const settled = settledBets(list);
    const dated = settled.filter((bet) => bet && bet.date && Number.isFinite(Date.parse(bet.date)));
    if (dated.length >= 2) {
      return settled.slice().sort((a, b) => Date.parse(a.date || 0) - Date.parse(b.date || 0));
    }
    if (list[0] && outcomeOf(list[0]) === "PENDING") return settled.slice().reverse();
    return settled;
  }

  function marketOf(card) {
    const legs = Array.isArray(card && card.legs) ? card.legs : [];
    if (legs.length > 1) return "2-leg parlay";
    const market = (legs[0] && legs[0].market) || card.market || "";
    return String(market || "").trim();
  }

  function pickLabel(card) {
    if (Array.isArray(card.labels) && card.labels.length) return card.labels.filter(Boolean).join(" + ");
    const legs = Array.isArray(card.legs) ? card.legs : [];
    if (legs.length) {
      return legs.map((leg) => [leg.player, leg.line, leg.market].filter(Boolean).join(" ")).join(" + ");
    }
    return card.note || card.game || "Settled pick";
  }

  function recordParts(record) {
    const match = String(record || "").match(/(\d+)\s*[-–]\s*(\d+)/);
    if (!match) return { won: 0, lost: 0, decided: 0 };
    const won = Number(match[1]) || 0;
    const lost = Number(match[2]) || 0;
    return { won, lost, decided: won + lost };
  }

  function computeRoiFromBets(bets) {
    let staked = 0;
    let pnl = 0;
    for (const bet of bets) {
      const stake = num(bet.stakeAud != null ? bet.stakeAud : bet.units);
      const odds = num(bet.odds);
      if (!(stake > 0)) continue;
      staked += stake;
      if (outcomeOf(bet) === "HIT") pnl += stake * Math.max(0, (odds || 1) - 1);
      else pnl -= stake;
    }
    if (!(staked > 0)) return { roi: null, pnl: null };
    return { roi: Math.round((pnl / staked) * 1000) / 10, pnl: Math.round(pnl * 100) / 100 };
  }

  function currentStreak(betsNewestFirst) {
    if (!betsNewestFirst.length) return { label: "—", count: 0, kind: "" };
    const first = outcomeOf(betsNewestFirst[0]);
    let count = 0;
    for (const bet of betsNewestFirst) {
      if (outcomeOf(bet) !== first) break;
      count += 1;
    }
    return {
      count,
      kind: first,
      label: first === "HIT" ? count + "W Streak" : count + "L Streak",
    };
  }

  function favoriteMarkets(bets) {
    const counts = new Map();
    for (const bet of bets) {
      const legs = Array.isArray(bet.legs) && bet.legs.length ? bet.legs : [{ market: marketOf(bet) }];
      for (const leg of legs) {
        const market = String((leg && leg.market) || "").trim();
        if (!market) continue;
        const row = counts.get(market) || { market, n: 0, hits: 0 };
        row.n += 1;
        if (outcomeOf(bet) === "HIT") row.hits += 1;
        counts.set(market, row);
      }
    }
    return [...counts.values()].sort((a, b) => b.n - a.n || b.hits - a.hits);
  }

  function styleSplit(bets) {
    if (!bets.length) return { singlesPct: null, parlaysPct: null };
    let parlays = 0;
    for (const bet of bets) {
      const legs = Array.isArray(bet.legs) ? bet.legs : [];
      if (legs.length > 1 || /parlay/i.test(String(bet.note || ""))) parlays += 1;
    }
    const parlaysPct = Math.round((parlays / bets.length) * 100);
    return { singlesPct: 100 - parlaysPct, parlaysPct };
  }

  function oddsRangeOf(bets) {
    const odds = bets.map((bet) => num(bet.odds)).filter((n) => n != null && n > 1);
    if (!odds.length) return null;
    const min = Math.min(...odds);
    const max = Math.max(...odds);
    if (Math.abs(max - min) < 0.005) return fmtOdds(min);
    return fmtOdds(min) + "–" + fmtOdds(max);
  }

  function stakeStyleOf(card) {
    const pct = num(card.stakePct);
    if (pct === 1 || pct === 2) return "Ladder Challenge · " + pct + "% flat";
    return null;
  }

  function riskTagOf(scout) {
    if (scout.sample) return scout.riskTag;
    if (!scout.historyCount) return "Limited History";
    if ((scout.parlaysPct || 0) >= 45) return "SGP Specialist";
    if ((scout.topMarketHitRate || 0) >= 70 && /alt/i.test(scout.topMarket || "")) return "High-Confidence Alts";
    if ((scout.winRate || 0) >= 62 && (scout.parlaysPct || 0) < 30) return "Steady Grinder";
    if ((scout.roi || 0) < 0) return "Cold Stretch";
    return "Balanced Climber";
  }

  function scoutTakeOf(scout) {
    if (scout.sample) return scout.scoutTake;
    if (!scout.historyCount) {
      return "This climber has limited published history. Wait for more settled picks before following.";
    }
    const market = scout.topMarket ? scout.topMarket : "their main market";
    const hit = scout.topMarketHitRate != null ? scout.topMarketHitRate + "% hit rate" : "unpublished hit rate";
    const odds = scout.oddsRange || "their usual odds band";
    if ((scout.roi || 0) < 0) {
      return "Recent ROI is negative. Watch " + market + " (" + hit + ") before copying the next slip.";
    }
    if ((scout.parlaysPct || 0) >= 45) {
      return "Follow when the two-leg price stays inside " + odds + "; singles on " + market + " are the cleaner copy.";
    }
    return "Follow " + market + " (" + hit + ") when the price sits in " + odds + ".";
  }

  function buildLiveScout(card, row) {
    const history = Array.isArray(card.betHistory) ? card.betHistory : (card.resultedBets || []);
    const settled = chronologicalSettled(history);
    const newestFirst = settled.slice().reverse();
    const last5Cards = settled.slice(-5);
    const last5 = last5Cards.map((bet) => (outcomeOf(bet) === "HIT" ? "W" : "L"));
    const rec = recordParts(card.record || (row && row.record));
    const computed = computeRoiFromBets(settled);
    const markets = favoriteMarkets(settled);
    const split = styleSplit(settled);
    const streak = card.streak || (row && row.streak) || currentStreak(newestFirst).label;
    const winRate = card.strike != null ? card.strike : (row && row.strike != null ? row.strike : (rec.decided ? Math.round((rec.won / rec.decided) * 1000) / 10 : null));
    const roi = card.roi != null ? card.roi : (row && row.roi != null ? row.roi : computed.roi);
    const units = card.units != null ? card.units : (row && row.units);
    const coins = card.coins != null ? card.coins : (row && row.amount != null ? row.amount : null);
    const top = markets[0] || null;
    const scout = {
      sample: false,
      id: card.id || (row && row.id) || card.displayName,
      displayName: card.displayName || (row && row.displayName) || "Member",
      avatar: card.avatar || (row && row.avatar) || null,
      initials: String(card.displayName || "MB").slice(0, 2).toUpperCase(),
      avatarTone: "emerald",
      rank: card.rank || (row && row.rank) || null,
      rankLabel: card.rank === "AI" ? "AI" : (card.rank || (row && row.rank) ? "#" + (card.rank || row.rank) : "—"),
      level: card.level || (row && row.level) || 1,
      tier: card.tier || (row && row.tier) || "Rookie",
      winRate,
      record: card.record || (row && row.record) || (rec.decided ? rec.won + "-" + rec.lost : "0-0"),
      roi,
      netProfitCoins: coins,
      netProfitUnits: units,
      streak: streak || "—",
      last5,
      last5Picks: last5Cards.map((bet) => ({
        label: pickLabel(bet),
        odds: bet.odds,
        result: outcomeOf(bet),
      })),
      favoriteMarkets: markets.slice(0, 3).map((item) => item.market),
      topMarket: top ? top.market : null,
      topMarketHitRate: top && top.n ? Math.round((top.hits / top.n) * 100) : null,
      singlesPct: split.singlesPct,
      parlaysPct: split.parlaysPct,
      oddsRange: oddsRangeOf(settled),
      stakeStyle: stakeStyleOf(card),
      historyCount: settled.length,
      limited: settled.length < 3,
    };
    scout.riskTag = riskTagOf(scout);
    scout.scoutTake = scoutTakeOf(scout);
    return scout;
  }

  function ensureModal() {
    let modal = document.getElementById("ck-scout-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "ck-scout-modal";
    modal.hidden = true;
    modal.setAttribute("data-open-modal", "1");
    modal.innerHTML = `
      <div class="ck-scout-backdrop" data-scout-close></div>
      <div class="ck-scout-dialog" role="dialog" aria-modal="true" aria-labelledby="ck-scout-title" tabindex="-1">
        <div class="ck-scout-head">
          <div class="ck-scout-identity">
            <div class="ck-scout-avatar" data-scout-avatar></div>
            <div>
              <h2 class="ck-scout-name" id="ck-scout-title" data-scout-name></h2>
              <div class="ck-scout-meta" data-scout-meta></div>
            </div>
          </div>
          <button type="button" class="ck-scout-close" data-scout-close aria-label="Close scout card">×</button>
        </div>
        <div class="ck-scout-body" data-scout-body></div>
        <div class="ck-scout-foot">
          <button type="button" class="ck-scout-follow" data-scout-follow>Follow Player</button>
          <p class="ck-scout-follow-note" data-scout-follow-note hidden></p>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", (event) => {
      if (event.target.closest("[data-scout-close]")) close();
    });
    modal.querySelector("[data-scout-follow]").addEventListener("click", onFollowClick);
    return modal;
  }

  function paintAvatar(el, scout) {
    el.style.background = AVATAR_TONES[scout.avatarTone] || AVATAR_TONES.emerald;
    if (global.CKProfile && scout.avatar) {
      el.innerHTML = global.CKProfile.avatarHtml(scout.avatar, scout.displayName);
      return;
    }
    el.textContent = scout.initials || String(scout.displayName || "P").slice(0, 2).toUpperCase();
  }

  function statHtml(label, value, cls) {
    return `<div class="ck-scout-stat"><span>${esc(label)}</span><strong class="${cls || ""}">${esc(value)}</strong></div>`;
  }

  function paint(scout) {
    const modal = ensureModal();
    paintAvatar(modal.querySelector("[data-scout-avatar]"), scout);
    modal.querySelector("[data-scout-name]").textContent = scout.displayName;
    const pills = [
      `<span class="ck-scout-pill ck-scout-pill-rank">${esc(scout.rankLabel || "—")}</span>`,
      `<span class="ck-scout-pill ck-scout-pill-tier">Level ${esc(scout.level)} — ${esc(scout.tier)}</span>`,
    ];
    if (scout.sample) pills.push(`<span class="ck-scout-pill ck-scout-pill-sample">Sample Profile</span>`);
    modal.querySelector("[data-scout-meta]").innerHTML = pills.join("");

    const roiCls = scout.roi == null ? "ck-scout-muted" : (scout.roi >= 0 ? "ck-scout-pos" : "ck-scout-neg");
    const profitBits = [];
    if (scout.netProfitUnits != null && scout.netProfitUnits !== "") {
      const units = num(scout.netProfitUnits);
      profitBits.push((units > 0 ? "+" : "") + (units == null ? scout.netProfitUnits : units.toFixed(2)) + " U");
    }
    if (scout.netProfitCoins != null && scout.netProfitCoins !== "") {
      const coins = num(scout.netProfitCoins);
      profitBits.push((coins == null ? scout.netProfitCoins : coins.toLocaleString("en-US")) + " coins");
    }
    const profit = profitBits.join(" · ") || "—";
    const profitCls = num(scout.netProfitUnits) == null && num(scout.netProfitCoins) == null
      ? "ck-scout-muted"
      : ((num(scout.netProfitUnits) || num(scout.netProfitCoins) || 0) >= 0 ? "ck-scout-pos" : "ck-scout-neg");

    const wl = [];
    for (let i = 0; i < 5; i += 1) {
      const mark = scout.last5[i];
      if (mark === "W") wl.push(`<i class="is-w">W</i>`);
      else if (mark === "L") wl.push(`<i class="is-l">L</i>`);
      else wl.push(`<i class="is-empty">·</i>`);
    }

    const picks = scout.last5Picks.length
      ? `<div class="ck-scout-picks">${scout.last5Picks.map((pick) => `
          <div class="ck-scout-pick">
            <b title="${esc(pick.label)}">${esc(pick.label)}</b>
            <em>${esc(fmtOdds(pick.odds))}</em>
            <span class="${pick.result === "HIT" ? "hit" : "miss"}">${esc(pick.result === "HIT" ? "HIT" : "MISS")}</span>
          </div>`).join("")}</div>`
      : `<p class="ck-scout-empty">No settled picks published yet. Last-5 form will appear after this climber records results.</p>`;

    const markets = scout.favoriteMarkets.length
      ? scout.favoriteMarkets.join(" · ")
      : "Not enough settled picks to rank markets yet.";
    const topHit = scout.topMarket
      ? `${scout.topMarket}${scout.topMarketHitRate != null ? " · " + scout.topMarketHitRate + "% hit rate" : ""}`
      : "Market hit rate unavailable.";
    const style = scout.singlesPct == null
      ? "Betting style unlocks after settled picks are published."
      : `${scout.singlesPct}% singles / ${scout.parlaysPct}% multi · ${scout.oddsRange || "odds range unpublished"} · ${scout.stakeStyle || "stake size unpublished"}`;

    modal.querySelector("[data-scout-body]").innerHTML = `
      <section>
        <p class="ck-scout-section-label">Core stats</p>
        <div class="ck-scout-stats">
          ${statHtml("Win Rate", scout.winRate == null ? "—" : Number(scout.winRate).toFixed(1) + "%")}
          ${statHtml("W–L Record", scout.record || "—")}
          ${statHtml("ROI", scout.roi == null ? "—" : fmtPct(scout.roi), roiCls)}
          ${statHtml("Net Profit", profit, profitCls)}
          ${statHtml("Streak / Ladder", (scout.streak || "—") + " · L" + scout.level)}
        </div>
      </section>
      <section>
        <p class="ck-scout-section-label">Last 5 results</p>
        <div class="ck-scout-wl" aria-label="Last 5 results">${wl.join("")}</div>
        ${picks}
      </section>
      <section>
        <p class="ck-scout-section-label">Betting pattern &amp; scout profile</p>
        <div class="ck-scout-pattern">
          <article class="ck-scout-pattern-card">
            <h4>Favorite markets</h4>
            <p>${esc(markets)}</p>
            <p>${esc(topHit)}</p>
          </article>
          <article class="ck-scout-pattern-card">
            <h4>Betting style</h4>
            <p>${esc(style)}</p>
          </article>
          <article class="ck-scout-pattern-card">
            <h4>Consistency / risk</h4>
            <p>${esc(scout.riskTag || "—")}</p>
          </article>
          <article class="ck-scout-pattern-card ck-scout-take">
            <h4>Scout take</h4>
            <p>${esc(scout.scoutTake || "")}</p>
          </article>
        </div>
      </section>`;

    paintFollow();
  }

  function followingThis(scout) {
    if (!scout) return false;
    if (scout.sample) return !!state.previewFollows[scout.id];
    const follow = state.liveFollow;
    if (!follow || !follow.following) return false;
    return follow.target === scout.id || follow.targetName === scout.displayName;
  }

  function paintFollow() {
    const modal = ensureModal();
    const btn = modal.querySelector("[data-scout-follow]");
    const note = modal.querySelector("[data-scout-follow-note]");
    const scout = state.scout;
    const on = followingThis(scout);
    btn.disabled = !!state.followBusy;
    btn.classList.toggle("is-on", on);
    btn.textContent = on ? "Following" : "Follow Player";
    if (!scout) {
      note.hidden = true;
      return;
    }
    if (scout.sample) {
      note.hidden = !on;
      note.innerHTML = state.signedIn
        ? `Preview follow saved for this sample profile. Open the live <a href="/leaderboard">Leaderboard</a> to follow real climbers.`
        : `Preview follow saved. <a href="/sign-in">Sign In</a> to follow real climbers on the live <a href="/leaderboard">Leaderboard</a>.`;
      return;
    }
    if (!state.signedIn) {
      note.hidden = false;
      note.innerHTML = `<a href="/sign-in">Sign In</a> to follow this climber and copy their ladder.`;
      return;
    }
    note.hidden = true;
    note.textContent = "";
  }

  async function refreshSession() {
    try {
      const res = await fetch("/api/session", { credentials: "same-origin" });
      state.signedIn = res.ok;
    } catch (e) {
      state.signedIn = false;
    }
  }

  async function refreshLiveFollow() {
    try {
      const res = await fetch("/api/ladder/follow", { credentials: "same-origin" });
      state.liveFollow = res.ok ? await res.json() : null;
      if (res.status === 401) state.signedIn = false;
    } catch (e) {
      state.liveFollow = null;
    }
  }

  async function onFollowClick() {
    const scout = state.scout;
    if (!scout || state.followBusy) return;
    if (scout.sample) {
      state.previewFollows[scout.id] = !state.previewFollows[scout.id];
      paintFollow();
      return;
    }
    if (!state.signedIn) {
      location.assign("/sign-in");
      return;
    }
    state.followBusy = true;
    paintFollow();
    try {
      const on = followingThis(scout);
      const res = await fetch("/api/ladder/follow", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(on ? { action: "unfollow" } : { target: scout.id, stakePct: 1, autoPrepare: true }),
      });
      if (res.status === 401) {
        location.assign("/sign-in");
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const note = ensureModal().querySelector("[data-scout-follow-note]");
        note.hidden = false;
        note.textContent = json.error || "Could not update follow.";
        return;
      }
      state.liveFollow = json;
      const status = document.getElementById("lb-follow-status");
      if (status) status.textContent = json.label || "Not following";
      document.querySelectorAll(".lb-follow").forEach((btn) => {
        const match = btn.dataset.target === scout.id || btn.dataset.target === scout.displayName;
        if (json.following && match) btn.textContent = "Following";
        else if (!json.following && match) btn.textContent = "Follow";
      });
    } finally {
      state.followBusy = false;
      paintFollow();
    }
  }

  function openModal(scout, mode) {
    const modal = ensureModal();
    state.open = true;
    state.mode = mode;
    state.scout = scout;
    state.lastFocus = document.activeElement;
    paint(scout);
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    const closeBtn = modal.querySelector(".ck-scout-close");
    if (closeBtn) closeBtn.focus();
  }

  function close() {
    const modal = document.getElementById("ck-scout-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    state.open = false;
    document.body.style.overflow = "";
    if (state.lastFocus && typeof state.lastFocus.focus === "function") state.lastFocus.focus();
  }

  async function openSample(id, row) {
    const scout = { ...(SAMPLE_SCOUTS[id] || buildDemoScout(id, row || {})) };
    if (row && row.rank && scout.sample) {
      scout.rank = Number(row.rank) || scout.rank;
      scout.rankLabel = scout.rank ? "#" + scout.rank : scout.rankLabel;
    }
    await refreshSession();
    openModal(scout, "sample");
  }

  async function openLive(id, row) {
    await refreshSession();
    await refreshLiveFollow();
    let card = null;
    try {
      const res = await fetch("/api/public/follow-card?id=" + encodeURIComponent(id), { credentials: "same-origin" });
      card = res.ok ? await res.json() : null;
      if (res.status === 401) card = null;
    } catch (e) {
      card = null;
    }
    if (!card) {
      card = {
        id,
        displayName: (row && (row.displayName || row.name)) || id,
        avatar: row && row.avatar,
        rank: row && row.rank,
        units: row && row.units,
        record: row && row.record,
        strike: row && row.strike,
        level: row && row.level,
        tier: row && row.tier,
        roi: row && row.roi,
        coins: row && row.amount,
        streak: row && row.streak,
        betHistory: [],
        resultedBets: [],
      };
    }
    openModal(buildLiveScout(card, row || {}), "live");
  }

  function rowFromEvent(event) {
    const followBtn = event.target.closest(".lb-follow, [data-scout-ignore]");
    if (followBtn) return null;
    return event.target.closest("[data-scout-player], [data-scout-id]");
  }

  function rowPayload(el) {
    try { return el && el.dataset.scoutRow ? JSON.parse(el.dataset.scoutRow) : {}; } catch (e) { return {}; }
  }

  function activate(el) {
    if (!el) return;
    const row = rowPayload(el);
    if (el.dataset.scoutPlayer) {
      openSample(el.dataset.scoutPlayer, row);
      return;
    }
    if (el.dataset.scoutId) {
      openLive(el.dataset.scoutId, row);
    }
  }

  function bindRoot(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-scout-player], [data-scout-id]").forEach((el) => {
      if (el.classList.contains("ck-scout-open") && el.closest("tr[data-scout-player], tr[data-scout-id]")) return;
      if (el.dataset.scoutBound === "1") return;
      el.dataset.scoutBound = "1";
      if (el.tagName === "TR") {
        el.classList.add("ck-scout-row");
      } else if (el.tagName !== "BUTTON") {
        if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
        if (!el.getAttribute("role")) el.setAttribute("role", "button");
      }
      el.addEventListener("click", (event) => {
        if (event.target.closest(SCOUT_IGNORE)) return;
        if (event.target.closest("a.lb-name")) event.preventDefault();
        activate(el.closest("[data-scout-player], [data-scout-id]") || el);
      });
      el.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.target.closest(SCOUT_IGNORE)) return;
        event.preventDefault();
        activate(el);
      });
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) {
      event.preventDefault();
      close();
    }
  });

  function bootLanding() {
    bindRoot(document.getElementById("leaderboard") || document);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootLanding);
  } else {
    bootLanding();
  }

  global.CKScoutCard = {
    samples: SAMPLE_SCOUTS,
    openSample,
    openLive,
    close,
    bindRoot,
    buildLiveScout,
  };
})(window);
