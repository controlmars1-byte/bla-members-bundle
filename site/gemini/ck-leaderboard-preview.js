/* Shared Court Kingz preview leaderboard data and render helpers. */
(function (global) {
  const TIERS = ['Rookie', 'Prospect', 'Rising Star', 'Starter', 'Sixth Man', 'All-Star', 'Franchise', 'Superstar', 'MVP', 'Legend'];
  const ROCKET_DEMO = [
    { name: "LegendLane_10", level: 10, completions: 5, coins: 12480, glyph: "👑", c1: "#fbbf24", c2: "#b45309", demo: true },
    { name: "RimRoyalty", level: 10, completions: 4, coins: 10120, glyph: "🏆", c1: "#f59e0b", c2: "#92400e", demo: true },
    { name: "PaintKingAU", level: 10, completions: 2, coins: 8740, glyph: "🤴", c1: "#34d399", c2: "#065f46", demo: true },
    { name: "DunkMaster_99", level: 9, coins: 5740, glyph: "🏀", c1: "#fb923c", c2: "#9a3412", demo: true },
    { name: "GlassCleanerX", level: 8, coins: 4920, glyph: "🎯", c1: "#38bdf8", c2: "#075985", demo: true },
    { name: "CurryCooks", level: 8, coins: 3250, glyph: "🔥", c1: "#f97316", c2: "#9a3412", demo: true },
    { name: "ArcSniper_7", level: 7, coins: 2880, glyph: "⭐", c1: "#a78bfa", c2: "#5b21b6", demo: true },
    { name: "BallerPro_23", level: 7, coins: 2180, glyph: "🏟️", c1: "#2dd4bf", c2: "#115e59", demo: true },
    { name: "MidRangeMia", level: 6, coins: 1960, glyph: "💫", c1: "#f472b6", c2: "#9d174d", demo: true },
    { name: "CourtGeneral", level: 6, coins: 1500, glyph: "🛡️", c1: "#4ade80", c2: "#166534", demo: true },
    { name: "SixthSense_5", level: 5, coins: 1320, glyph: "⚡", c1: "#facc15", c2: "#854d0e", demo: true },
    { name: "HoopsKing_06", level: 5, coins: 1040, glyph: "🚀", c1: "#22d3ee", c2: "#155e75", demo: true },
    { name: "StarterStack", level: 4, coins: 860, glyph: "🌱", c1: "#818cf8", c2: "#3730a3", demo: true },
    { name: "RisingRico", level: 4, coins: 720, glyph: "🎲", c1: "#fb7185", c2: "#9f1239", demo: true },
    { name: "ProspectPia", level: 3, coins: 640, glyph: "✨", c1: "#86efac", c2: "#166534", demo: true },
    { name: "RookieRay", level: 3, coins: 410, glyph: "🟢", c1: "#fdba74", c2: "#9a3412", demo: true },
    { name: "BenchSpark", level: 2, coins: 280, glyph: "🪙", c1: "#67e8f9", c2: "#0e7490", demo: true },
    { name: "FirstClimb_01", level: 2, coins: 190, glyph: "⏱️", c1: "#6ee7b7", c2: "#047857", demo: true },
    { name: "CoinStarter", level: 2, coins: 150, glyph: "📈", c1: "#fde68a", c2: "#a16207", demo: true },
    { name: "TipOffTy", level: 1, coins: 100, glyph: "🧭", c1: "#c4b5fd", c2: "#6d28d9", demo: true },
    { name: "SkyHookSam", level: 10, completions: 3, coins: 9800, glyph: "🧊", c1: "#34d399", c2: "#064e3b", demo: true },
    { name: "CornerThree", level: 10, completions: 1, coins: 6100, glyph: "⚓", c1: "#38bdf8", c2: "#0c4a6e", demo: true },
    { name: "PickAndRoll", level: 8, coins: 4010, glyph: "♨️", c1: "#67e8f9", c2: "#164e63", demo: true },
    { name: "FastBreakFi", level: 7, coins: 2550, glyph: "📉", c1: "#fbbf24", c2: "#78350f", demo: true },
    { name: "BoardBoss", level: 6, coins: 1710, glyph: "2️⃣", c1: "#818cf8", c2: "#312e81", demo: true },
    { name: "PaintPatrol", level: 5, coins: 1180, glyph: "🕒", c1: "#fb7185", c2: "#881337", demo: true },
    { name: "WingStopper", level: 4, coins: 790, glyph: "📋", c1: "#f59e0b", c2: "#7c2d12", demo: true },
    { name: "ClutchCarlo", level: 3, coins: 530, glyph: "📓", c1: "#4ade80", c2: "#14532d", demo: true },
    { name: "LateClockLou", level: 2, coins: 330, glyph: "🔎", c1: "#2dd4bf", c2: "#134e4a", demo: true },
    { name: "BenchMob", level: 1, coins: 175, glyph: "🌙", c1: "#c4b5fd", c2: "#4c1d95", demo: true },
    { name: "WarmupWes", level: 1, coins: 130, glyph: "🧾", c1: "#fdba74", c2: "#7c2d12", demo: true },
    { name: "RookieRio", level: 1, coins: 110, glyph: "🪜", c1: "#86efac", c2: "#14532d", demo: true }
  ];
  const PRO_DEMO = [
    { name: "VegaClosing", units: 48.6, strike: 71, coins: 18640, level: 10, glyph: "👑", c1: "#fbbf24", c2: "#b45309", demo: true },
    { name: "NorthLineDesk", units: 44.2, strike: 69, coins: 17210, level: 10, glyph: "🏆", c1: "#f59e0b", c2: "#92400e", demo: true },
    { name: "QuietBankroll", units: 41.8, strike: 68, coins: 15980, level: 9, glyph: "🤴", c1: "#34d399", c2: "#065f46", demo: true },
    { name: "AltLineAda", units: 39.4, strike: 67, coins: 14820, level: 9, glyph: "🏀", c1: "#fb923c", c2: "#9a3412", demo: true },
    { name: "HarborUnits", units: 36.1, strike: 66, coins: 13640, level: 8, glyph: "🎯", c1: "#38bdf8", c2: "#075985", demo: true },
    { name: "LateSteamLou", units: 33.7, strike: 65, coins: 12490, level: 8, glyph: "🔥", c1: "#f97316", c2: "#9a3412", demo: true },
    { name: "PaceAndPrice", units: 31.5, strike: 64, coins: 11880, level: 7, glyph: "⭐", c1: "#a78bfa", c2: "#5b21b6", demo: true },
    { name: "SoftMarketMo", units: 29.2, strike: 63, coins: 10940, level: 7, glyph: "🏟️", c1: "#2dd4bf", c2: "#115e59", demo: true },
    { name: "TwoLegTheo", units: 27.8, strike: 62, coins: 10110, level: 6, glyph: "💫", c1: "#f472b6", c2: "#9d174d", demo: true },
    { name: "MinutesMaven", units: 25.4, strike: 61, coins: 9460, level: 6, glyph: "🛡️", c1: "#4ade80", c2: "#166534", demo: true },
    { name: "BoardControl", units: 23.9, strike: 60, coins: 8820, level: 5, glyph: "⚡", c1: "#facc15", c2: "#854d0e", demo: true },
    { name: "EdgeNotebook", units: 22.1, strike: 59, coins: 8140, level: 5, glyph: "🚀", c1: "#22d3ee", c2: "#155e75", demo: true },
    { name: "PriceCheckPat", units: 20.6, strike: 58, coins: 7520, level: 4, glyph: "🌱", c1: "#818cf8", c2: "#3730a3", demo: true },
    { name: "RestDayRita", units: 18.8, strike: 57, coins: 6910, level: 4, glyph: "🎲", c1: "#fb7185", c2: "#9f1239", demo: true },
    { name: "CleanSlipSam", units: 17.2, strike: 56, coins: 6340, level: 3, glyph: "✨", c1: "#86efac", c2: "#166534", demo: true },
    { name: "UnitLadderLee", units: 15.5, strike: 55, coins: 5780, level: 3, glyph: "🟢", c1: "#fdba74", c2: "#9a3412", demo: true },
    { name: "MatchupMiles", units: 13.9, strike: 54, coins: 5210, level: 2, glyph: "🪙", c1: "#67e8f9", c2: "#0e7490", demo: true },
    { name: "CloseOnlyKai", units: 12.4, strike: 53, coins: 4680, level: 2, glyph: "⏱️", c1: "#6ee7b7", c2: "#047857", demo: true },
    { name: "FormFirstFay", units: 10.8, strike: 52, coins: 4120, level: 2, glyph: "📈", c1: "#fde68a", c2: "#a16207", demo: true },
    { name: "StarterStake", units: 9.1, strike: 51, coins: 3560, level: 1, glyph: "🧭", c1: "#c4b5fd", c2: "#6d28d9", demo: true },
    { name: "SharpClose", units: 46.0, strike: 70, coins: 17880, level: 10, glyph: "🧊", c1: "#34d399", c2: "#064e3b", demo: true },
    { name: "LineMoveLia", units: 38.2, strike: 67, coins: 15110, level: 9, glyph: "⚓", c1: "#38bdf8", c2: "#0c4a6e", demo: true },
    { name: "RestEdgeRen", units: 32.4, strike: 64, coins: 12990, level: 8, glyph: "♨️", c1: "#67e8f9", c2: "#164e63", demo: true },
    { name: "PacePilot", units: 28.0, strike: 62, coins: 11220, level: 7, glyph: "📉", c1: "#fbbf24", c2: "#78350f", demo: true },
    { name: "QuietClose", units: 24.6, strike: 60, coins: 9800, level: 6, glyph: "2️⃣", c1: "#818cf8", c2: "#312e81", demo: true },
    { name: "AltMarketAsh", units: 21.0, strike: 58, coins: 8600, level: 5, glyph: "🕒", c1: "#fb7185", c2: "#881337", demo: true },
    { name: "UnitNoteUma", units: 18.1, strike: 56, coins: 7400, level: 4, glyph: "📋", c1: "#f59e0b", c2: "#7c2d12", demo: true },
    { name: "BoardReadBo", units: 15.0, strike: 54, coins: 6200, level: 3, glyph: "📓", c1: "#4ade80", c2: "#14532d", demo: true },
    { name: "PriceLane", units: 12.2, strike: 52, coins: 5100, level: 2, glyph: "🔎", c1: "#2dd4bf", c2: "#134e4a", demo: true },
    { name: "FormDesk", units: 9.8, strike: 50, coins: 4000, level: 1, glyph: "🌙", c1: "#c4b5fd", c2: "#4c1d95", demo: true },
    { name: "SoftClose", units: 7.4, strike: 49, coins: 3100, level: 1, glyph: "🧾", c1: "#fdba74", c2: "#7c2d12", demo: true },
    { name: "StarterSlip", units: 5.2, strike: 48, coins: 2400, level: 1, glyph: "🪜", c1: "#86efac", c2: "#14532d", demo: true }
  ];

  function rocketCompletions(row) {
    const level = Math.max(1, Math.min(10, Number(row.level) || 1));
    if (level < 10) return 0;
    const raw = Number(row.completions != null ? row.completions : row.completedLadders);
    return Math.max(1, Number.isFinite(raw) && raw > 0 ? raw : 1);
  }
  function rocketCombinedScore(row) {
    const level = Math.max(1, Math.min(10, Number(row.level) || 1));
    const completions = rocketCompletions(row);
    const coins = Number(row.coins) || 0;
    return (level * 100000) + (completions * 8000) + coins;
  }
  function rankRocket(rows) {
    // Strike rate over finished 10-level ladders first; level, completions and coins only split ties.
    return rows.slice().sort((a, b) => (b.ladderStrike ?? -1) - (a.ladderStrike ?? -1) || rocketCombinedScore(b) - rocketCombinedScore(a) || String(a.name).localeCompare(String(b.name)));
  }
  function rankPro(rows) {
    // Hit rate first, then weeks in a row in profit.
    return rows.slice().sort((a, b) => (b.strike ?? -1) - (a.strike ?? -1) || (Number(b.weekStreak) || 0) - (Number(a.weekStreak) || 0) || (Number(b.units) || 0) - (Number(a.units) || 0) || (Number(b.coins) || 0) - (Number(a.coins) || 0) || String(a.name).localeCompare(String(b.name)));
  }
  function medal(rank) {
    return rank === 1 ? "🥇 #1" : rank === 2 ? "🥈 #2" : rank === 3 ? "🥉 #3" : "#" + rank;
  }
  function avatar(row) {
    return `<span class="lb-avatar w-8 h-8 rounded-full" style="background:linear-gradient(135deg,${row.c1 || "#34d399"},${row.c2 || "#065f46"})" aria-hidden="true">${row.glyph || "🏀"}</span>`;
  }
  function mergeLive(demo, live, kind) {
    // The admin is never ranked, and a member needs at least one hit to be listed. AI Tiffany is always there.
    const listed = (row) => row && (row.id === "tiffany_ai" || row.hits === undefined || (!row.staff && Number(row.hits) > 0));
    const liveRows = (Array.isArray(live) ? live : []).filter(listed).map((row, idx) => ({
      guest: row.guest === true,
      name: row.displayName || row.name || "Member",
      level: Math.max(1, Math.min(10, Number(row.level) || 1)),
      coins: Number(row.coins != null ? row.coins : row.balance != null ? row.balance : row.amount || 0),
      completions: Number(row.completions != null ? row.completions : row.completedLadders || 0),
      coinsKnown: [row.coins, row.balance, row.amount].some((v) => v != null && Number.isFinite(Number(v))),
      units: Number(row.units || 0),
      strike: row.strike == null ? null : Number(row.strike),
      weekStreak: Number(row.weekStreak) || 0,
      ladderStrike: row.ladderStrike == null ? null : Number(row.ladderStrike),
      ladderWins: Number(row.ladderWins) || 0,
      ladderRuns: Number(row.ladderRuns) || 0,
      glyph: ["👑","🏀","🎯","🤴","🔥","⭐","🏆","🏟️"][idx % 8],
      c1: "#34d399",
      c2: "#065f46",
      demo: false,
      id: row.guest === true ? null : row.id || row.displayName,
    }));
    const seen = new Set(liveRows.map((row) => String(row.name).toLowerCase()));
    // Made-up preview names are gone once the real board has loaded (owner, 25 Dec 2026: start fresh).
    const padded = Array.isArray(live) ? [] : demo.filter((row) => !seen.has(String(row.name).toLowerCase()));
    const rank = kind === "pro" ? rankPro : rankRocket;
    return rank(liveRows).concat(rank(padded));
  }

  function completionBadge(row) {
    const n = rocketCompletions(row);
    if (!n) return "";
    return ` <span class="lb-complete-mult" title="${n} full ladder completion${n === 1 ? "" : "s"}" style="display:inline-flex;align-items:center;margin-left:6px;padding:1px 7px;border-radius:999px;border:1px solid rgba(250,204,21,0.58);background:rgba(250,204,21,0.16);color:#facc15;font-size:11px;font-weight:900;letter-spacing:0.04em;vertical-align:middle;line-height:1.35">x${n}</span>`;
  }
  const safeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // A member's name opens their stat card.
  // AI Tiffany is not a member, so her name opens her own page.
  const nameLink=row=>row.id==='tiffany_ai'&&!row.guest&&!row.demo?`<a class="lb-name" href="/bot">${safeText(row.name)}</a>`:row.guest||row.demo||!row.id||row.id==='tiffany_ai'||!/^ck:/.test(row.id)?safeText(row.name):`<a class="lb-name" href="/profile?member=${encodeURIComponent(row.id)}">${safeText(row.name)}</a>`;
// Ladder board: Copy, Swap and a bell. Pro Bettor board: Copy and a bell. member-copy.js decides which are usable.
  const copyButton=(row,kind)=>{
    if(row.guest||row.demo||!row.id||!document.querySelector('[data-copy-status]'))return '';
    const id=safeText(row.id),name=safeText(row.name);
    return ` <span class="lb-actions" role="group" aria-label="Actions for ${name}" data-scout-ignore><button type="button" class="lb-act" disabled data-ck-copy="${id}" data-act="copy" data-scout-ignore>Copy</button>${kind==='pro'?'':`<button type="button" class="lb-act is-swap" disabled data-ck-copy="${id}" data-act="swap" data-scout-ignore>Swap</button>`}<button type="button" class="lb-act is-bell" disabled data-ck-watch="${id}" data-name="${name}" data-scout-ignore aria-pressed="false" aria-label="Notify me about ${name}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M12 2.5a6 6 0 0 0-6 6c0 6-2.6 7.6-2.6 7.6h17.2S18 14.5 18 8.5a6 6 0 0 0-6-6zM9.8 19.2a2.3 2.3 0 0 0 4.4 0z"/></svg></button></span>`;
  };
  function scoutAttrs(row, rank) {
    const tier = TIERS[(Number(row.level) || 1) - 1] || "Rookie";
    const payload = safeText(JSON.stringify({
      id: row.id || null,
      displayName: row.name,
      name: row.name,
      rank,
      level: row.level,
      tier,
      coins: row.coins,
      units: row.units,
      strike: row.strike,
      demo: !!row.demo,
      guest: !!row.guest,
    }));
    const label = `Open scout card for ${safeText(row.name)}`;
    if (row.demo || !row.id) {
      return `data-scout-player="${safeText(row.name)}" data-scout-row="${payload}" tabindex="0" aria-label="${label}"`;
    }
    return `data-scout-id="${safeText(row.id)}" data-scout-row="${payload}" tabindex="0" aria-label="${label}"`;
  }
  function rocketRowHtml(row, rank) {
    const tier = TIERS[(Number(row.level) || 1) - 1] || "Rookie";
    return `<tr class="ck-scout-row ${rank === 1 ? "bg-gradient-to-r from-amber-400/[0.09] to-transparent " : ""}hover:bg-white/[0.03] transition" data-demo-row="${row.demo ? "rocket" : "live"}" ${scoutAttrs(row, rank)}>
      <td class="py-3 px-3 sm:px-6 font-black ${rank <= 3 ? "text-amber-300" : "text-emerald-400"}">${medal(rank)}</td>
      <td class="py-3 px-3 sm:px-6"><div class="flex items-center gap-2 sm:gap-3">${avatar(row)}<span class="font-bold text-white">${nameLink(row)}</span>${copyButton(row)}</div></td>
      <td class="py-3 px-3 sm:px-6 text-slate-200 font-semibold">${row.guest ? "Settled results" : `Level ${row.level} — ${tier}${completionBadge(row)}`}${row.ladderRuns ? ` · ${row.ladderStrike}% strike` : ""}</td>
      <td class="py-3 px-3 sm:px-6 font-black text-emerald-400 text-right tabular-nums">${row.guest ? "—" : wholeCoins(row.coins)}</td>
    </tr>`;
  }
  function proRowHtml(row, rank) {
    return `<tr class="ck-scout-row ${rank === 1 ? "bg-gradient-to-r from-amber-400/[0.09] to-transparent " : ""}hover:bg-white/[0.03] transition" data-demo-row="${row.demo ? "pro" : "live"}" ${scoutAttrs(row, rank)}>
      <td class="py-3 px-4 sm:px-6 font-black ${rank <= 3 ? "text-amber-300" : "text-emerald-400"}">${medal(rank)}</td>
      <td class="py-3 px-4 sm:px-6"><div class="flex items-center gap-3">${avatar(row)}<span class="font-bold text-white">${nameLink(row)}</span>${copyButton(row,"pro")}</div></td>
      <td class="py-3 px-4 sm:px-6 font-bold text-white tabular-nums">${Number(row.units || 0).toFixed(1)} U</td>
      <td class="py-3 px-4 sm:px-6 font-semibold text-amber-300 tabular-nums">${row.strike == null ? "—" : row.strike + "%"}</td>
      <td class="py-3 px-4 sm:px-6 font-black text-emerald-400 text-right tabular-nums">${row.guest ? "—" : wholeCoins(row.coins)}</td>
    </tr>`;
  }

  // Whole Play Coins on screen; the exact balance is in the hover text. Ranking still uses the exact number.
  function wholeCoins(value) {
    const n = Number(value) || 0;
    const exact = n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return `<span title="${exact} Play Coins">${Math.round(n).toLocaleString("en-US")}</span>`;
  }

  // The full Leaderboard page: real members only, ranks 1 to 50, never a made-up name or balance.
  const dash = '<span aria-hidden="true">—</span><span class="sr-only">none</span>';
  function fullRank(rank) {
    return rank <= 3 ? `<img class="lbg-medal" src="/art/leaderboard/medal-${rank}.webp" alt="#${rank}" width="120" height="${rank === 1 ? 160 : 126}" />` : `#${rank}`;
  }
  function fullRows(rows, kind) {
    const cols = kind === "pro" ? 5 : 4;
    return Array.from({ length: 50 }, (_, i) => {
      const rank = i + 1, row = rows[i];
      const line = rank === 21 ? `<tr class="lbg-line"><td colspan="${cols}">Top 20 · Scroll for 21–50</td></tr>` : "";
      if (!row) return `${line}<tr class="is-open"><td>${fullRank(rank)}</td><td>Open spot</td>${`<td>${dash}</td>`.repeat(cols - 2)}</tr>`;
      const middle = kind === "pro"
        ? `<td>${row.strike == null ? dash : row.strike + "% hit rate"}</td><td>${row.weekStreak ? `${row.weekStreak} week${row.weekStreak === 1 ? "" : "s"} up` : dash}</td><td>${Number(row.units || 0).toFixed(1)} U</td>`
        : `<td>${row.ladderRuns ? `${row.ladderStrike}% strike <small>(${row.ladderWins} of ${row.ladderRuns})</small>` : dash}</td><td>${row.guest ? "Settled results" : `Level ${row.level}${completionBadge(row)}`}</td>`;
      return `${line}<tr class="ck-scout-row${rank === 1 ? " is-first" : ""}" data-demo-row="live" ${scoutAttrs(row, rank)}><td>${fullRank(rank)}</td><td><div class="flex items-center gap-2">${avatar(row)}<span class="font-bold">${nameLink(row)}</span>${copyButton(row,kind)}</div></td>${middle}</tr>`;
    }).join("");
  }

  function paintBoard(opts) {
    const rocketBody = document.getElementById(opts.rocketBodyId);
    const proBody = document.getElementById(opts.proBodyId);
    const limit = opts.limit || 0;
    const rocket = mergeLive(opts.liveOnly ? [] : ROCKET_DEMO, opts.liveRocket, "rocket");
    const pro = mergeLive(opts.liveOnly ? [] : PRO_DEMO, opts.livePro, "pro");
    const rocketLimit = opts.rocketLimit || limit;
    const rocketView = rocketLimit ? rocket.slice(0, rocketLimit) : rocket;
    const proView = limit ? pro.slice(0, limit) : pro;
    if (rocketBody) rocketBody.innerHTML = opts.liveOnly ? fullRows(rocketView, "rocket") : rocketView.map((row, idx) => rocketRowHtml(row, idx + 1)).join("");
    if (proBody) proBody.innerHTML = opts.liveOnly ? fullRows(proView, "pro") : proView.map((row, idx) => proRowHtml(row, idx + 1)).join("");
    if(document.querySelector('[data-copy-status]'))document.dispatchEvent(new Event('ck:copy-rows'));
    const demoLeft = rocketView.some((row) => row.demo) || proView.some((row) => row.demo);
    document.querySelectorAll("[data-lb-demo-badge]").forEach((el) => { el.hidden = !demoLeft; });
    if (global.CKScoutCard) global.CKScoutCard.bindRoot(document);
  }

  function bindTabs(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-lb-tab]").forEach((btn) => {
      if (btn.closest(".lbg-tabs")) btn.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const other = [...scope.querySelectorAll("[data-lb-tab]")].find((b) => b !== btn);
        other.focus(); other.click();
      });
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-lb-tab");
        scope.querySelectorAll("[data-lb-tab]").forEach((other) => {
          const on = other === btn;
          other.classList.toggle("is-on", on);
          other.setAttribute("aria-selected", on ? "true" : "false");
        });
        const title = scope.querySelector("[data-lb-preview-title]");
        if (title) title.textContent = tab === "pro" ? title.dataset.proHeading : title.dataset.rocketHeading;
        scope.querySelectorAll("[data-lb-board]").forEach((panel) => {
          panel.hidden = panel.getAttribute("data-lb-board") !== tab;
        });
      });
    });
  }

  function bootCompactWidgets() {
    document.querySelectorAll("[data-compact-leaderboard]").forEach((root) => bindTabs(root));
    const jobs = [
      { rocket: "bot-rocket-lb", pro: "bot-pro-lb", limit: 5 },
      { rocket: "challenge-rocket-lb", pro: "challenge-pro-lb", limit: 10, rocketLimit: 10 },
    ];
    const paint = (live) => {
      jobs.forEach((job) => {
        if (!document.getElementById(job.rocket)) return;
        paintBoard({
          rocketBodyId: job.rocket,
          proBodyId: job.pro,
          limit: job.limit,
          rocketLimit: job.rocketLimit,
          liveRocket: live && (live.ladderLeaders || live.ladder),
          livePro: live && live.progress,
        });
      });
    };
    if (jobs.some((job) => document.getElementById(job.rocket))) {
      fetch("/api/public/leaderboards", { credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : { ladderLeaders: [], progress: [] }))
        .then((data) => paint(data))
        .catch(() => paint({ ladderLeaders: [], progress: [] }));
    }
  }

  global.CKLeaderboardPreview = {
    TIERS, ROCKET_DEMO, PRO_DEMO, rankRocket, rankPro, mergeLive, paintBoard, bindTabs, rocketCompletions, rocketCombinedScore,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootCompactWidgets);
  else bootCompactWidgets();
})(window);
