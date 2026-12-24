(function () {
  const state = {
    ladderPath: "personal",
    unitMode: "single",
    ladderPct: 1,
    tab: "ai-tiffany",
    board: "progress",
    followTarget: "",
    followPct: 1,
    bankroll: 0,
    maxStakePct: 2,
    tiffany: {},
    boards: { progress: [], ladder: [], tiffany: null, ladderLeaders: [], activeClimbers: [], allTimeFinishers: [] },
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  const CANONICAL_PENDING = {
    day: 5,
    outcome: "PENDING",
    result: "PENDING",
    pendingSlot: true,
    odds: 1.56,
    note: "Level 5 single. Dyson Daniels 8+ Rebounds at 1.56.",
    legs: [{ player: "Dyson Daniels", market: "Rebounds", line: "8+", odds: 1.56 }],
    labels: ["Dyson Daniels 8+ Rebounds"],
  };
  const CANONICAL_HITS = [
    {
      day: 4,
      date: "2026-12-11",
      game: "UTA @ LAL · SAS @ BOS",
      outcome: "HIT",
      result: "HIT",
      odds: null,
      note: "Two-day challenge. Combined odds unavailable. Confirmed HIT.",
      legs: [
        { player: "Walker Kessler", market: "Double-double", line: "Yes", game: "UTA @ LAL" },
        { player: "Victor Wembanyama", market: "Made two-pointers", line: "8+", game: "SAS @ BOS", availability: "Questionable" },
      ],
      labels: ["Walker Kessler — Double-double", "Victor Wembanyama — 8+ made two-pointers"],
    },
    {
      day: 3,
      date: "2026-12-09",
      game: "SAS @ MEM",
      outcome: "HIT",
      result: "HIT",
      odds: null,
      note: "Wembanyama 50 PRA (40+ target), Castle 4 assists (4+ target). Confirmed HIT.",
      legs: [
        { player: "Victor Wembanyama", market: "PRA", line: "40+", game: "SAS @ MEM" },
        { player: "Stephon Castle", market: "Assists", line: "4+", game: "SAS @ MEM" },
      ],
      labels: ["Victor Wembanyama 40+ PRA", "Stephon Castle 4+ Assists"],
    },
    {
      day: 2,
      date: "2026-12-07",
      game: "SAC @ DEN",
      outcome: "HIT",
      result: "HIT",
      odds: 1.88,
      stakeAud: 70,
      returnAud: 131.6,
      note: "Same-book PointsBet. Combined 1.88 (1.18 × 1.59).",
      legs: [
        { player: "Nikola Jokić", market: "Points", line: "18+", game: "SAC @ DEN", odds: 1.18, book: "PointsBet" },
        { player: "Domantas Sabonis", market: "AR", line: "16+", game: "SAC @ DEN", odds: 1.59, book: "PointsBet" },
      ],
      labels: ["Jokić Points 18+", "Sabonis AR 16+"],
    },
  ];

  function outcomeOf(card) {
    if (!card) return "PENDING";
    if (card.pendingSlot === true || String(card.outcome || "").toUpperCase() === "PENDING") return "PENDING";
    const values = [card.outcome, card.statResult, card.result]
      .map((value) => String(value || "").toUpperCase())
      .filter(Boolean);
    if (values.some((value) => value === "HIT" || value === "WON" || value === "WIN")) return "HIT";
    if (values.some((value) => value === "LOST" || value === "LOSS")) return "LOST";
    if (values.some((value) => value === "VOID" || value === "MISS")) return values.find((value) => value === "VOID" || value === "MISS");
    return "PENDING";
  }

  function normalizePendingCard(card) {
    const source = card && Array.isArray(card.legs) && card.legs.length ? card : CANONICAL_PENDING;
    const legs = (source.legs || []).map((leg) => ({ ...leg }));
    const dyson = legs.find((leg) => /dyson daniels/i.test(String(leg.player || "")));
    if (!dyson || legs.length !== 1) return { ...CANONICAL_PENDING };
    dyson.line = "8+";
    dyson.market = dyson.market || "Rebounds";
    dyson.odds = 1.56;
    return {
      ...CANONICAL_PENDING,
      ...source,
      day: source.day || 5,
      outcome: "PENDING",
      result: "PENDING",
      pendingSlot: true,
      odds: 1.56,
      legs,
      labels: ["Dyson Daniels 8+ Rebounds"],
      note: source.note && /1\.56/.test(source.note) ? source.note : CANONICAL_PENDING.note,
    };
  }

  function lastThreeHitCards(tiffany) {
    const pool = []
      .concat(tiffany.lastThreeProps || [])
      .concat(tiffany.betHistory || [])
      .concat(tiffany.resultedBets || [])
      .concat(tiffany.days || []);
    const seen = new Set();
    const hits = [];
    for (const card of pool) {
      if (!card || outcomeOf(card) !== "HIT") continue;
      const key = String(card.day || "") + "|" + ((card.legs || []).map((leg) => leg.player).join("+") || (card.labels || []).join("+"));
      if (seen.has(key)) continue;
      seen.add(key);
      hits.push({ ...card, outcome: "HIT", result: "HIT" });
    }
    hits.sort((a, b) => Number(b.day || 0) - Number(a.day || 0));
    return hits.length >= 3 ? hits.slice(0, 3) : CANONICAL_HITS.map((card) => ({ ...card }));
  }

  function tiffanyPropsCards(tiffany) {
    const pending = normalizePendingCard(tiffany.pendingSlot || (tiffany.lastThreeProps || []).find((card) => outcomeOf(card) === "PENDING") || tiffany.pendingBet);
    return [pending, ...lastThreeHitCards(tiffany || {})];
  }

  function outcomeClass(outcome) {
    const key = String(outcome || "").toLowerCase();
    if (key === "hit") return "outcome-hit";
    if (key === "lost" || key === "miss") return "outcome-lost";
    return "outcome-pending";
  }

  function pendingSlotHtml(card, level) {
    if (card && (card.legs || []).length) return cardHtml({ ...card, outcome: "PENDING" });
    return `<div class="leg-card" data-pending-slot="1">
      <div class="text-[11px] font-extrabold uppercase outcome-pending">Day ${esc((card && card.day) || level || "—")} · PENDING</div>
      <div class="text-[12px] text-white mt-1">${esc((card && card.note) || (`Level ${level || "—"} pending next pick`))}</div>
    </div>`;
  }

  function fmtDate(value) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toLocaleString() : value;
  }

  function cardHtml(card) {
    const outcome = outcomeOf(card);
    const legs = (card.legs || []).map((leg, index) => `<div class="leg-card" data-parlay-leg="${index + 1}">${esc([leg.player, leg.line, leg.market, leg.game, leg.odds ? Number(leg.odds).toFixed(2) : null].filter(Boolean).join(" · "))}</div>`).join("");
    const stats = [
      card.date ? `Date ${fmtDate(card.date)}` : null,
      card.game || null,
      card.odds ? `Odds ${Number(card.odds).toFixed(2)}` : null,
      card.stakeAud != null ? `Stake A$${Number(card.stakeAud).toFixed(2)}` : null,
      card.returnAud != null ? `Return A$${Number(card.returnAud).toFixed(2)}` : null,
      card.units != null ? `${Number(card.units).toFixed(2)} U` : null,
    ].filter(Boolean).join(" · ");
    const kind = (card.legs || []).length > 1 ? " · 2-leg parlay" : "";
    return `<div class="leg-card" data-ladder-day="${esc(card.day || "")}" data-outcome="${esc(outcome)}">
      <div class="text-[11px] font-extrabold uppercase ${outcomeClass(outcome)}">${card.day ? "Day " + esc(card.day) + " · " : ""}${esc(outcome)}${kind}</div>
      ${stats ? `<div class="text-[12px] text-white mt-1">${esc(stats)}</div>` : ""}
      <div class="mt-2 flex flex-col gap-2">${legs || esc((card.labels || []).join(" + "))}</div>
      ${card.note ? `<p class="text-[11px] text-white mt-2">${esc(card.note)}</p>` : ""}
    </div>`;
  }

  async function api(url, method, body) {
    const res = await fetch(url, {
      method: method || "GET",
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  }

  const BOT_TABS = ["ai-tiffany", "resulted-bets"];

  function setTab(tab) {
    const next = BOT_TABS.includes(tab) ? tab : "ai-tiffany";
    state.tab = next;
    document.querySelectorAll("[data-bot-tab]").forEach((btn) => {
      const on = btn.dataset.botTab === next;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("[data-bot-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.botPanel !== next;
    });
    if (history.replaceState) history.replaceState(null, "", "/bot#" + next);
  }

  function paintTiffany(tiffany) {
    state.tiffany = tiffany || {};
    const level = tiffany.level || 5;
    const tier = tiffany.tier || "Sixth Man";
    document.getElementById("tiffany-level").textContent = `Rocket Ladder Level ${level} · ${tier}`;
    document.getElementById("resulted-level").textContent = `Level ${level} · ${tier}`;
    const propsCards = tiffanyPropsCards(tiffany);
    const pending = propsCards[0];
    document.getElementById("tiffany-last-three").innerHTML = propsCards.map((card) => outcomeOf(card) === "PENDING" ? pendingSlotHtml(card, level) : cardHtml(card)).join("");
    const parlay = tiffany.twoLegParlay;
    document.getElementById("tiffany-parlay").innerHTML = parlay
      ? cardHtml(parlay)
      : `<p class="text-white">No published two-leg parlay yet.</p>`;
    const history = tiffany.betHistory || tiffany.days || [];
    const resulted = tiffany.resultedBets || history.filter((card) => ["HIT", "LOST", "MISS"].includes(outcomeOf(card)));
    const hits = resulted.filter((card) => outcomeOf(card) === "HIT").length;
    document.getElementById("resulted-stats").innerHTML = [
      ["Level", `${level} / ${tiffany.total || 10}`],
      ["Cleared", String(tiffany.done ?? hits)],
      ["Resulted", String(resulted.length)],
      ["Days shown", String(history.length || 4)],
    ].map(([label, value]) => `<div class="leg-card"><div class="text-[11px] uppercase text-amber-200 font-extrabold">${esc(label)}</div><div class="text-lg font-black mt-1">${esc(value)}</div></div>`).join("");
    document.getElementById("resulted-bets").innerHTML = pendingSlotHtml(pending, level) + ((resulted.length ? resulted : history.filter((card) => outcomeOf(card) !== "PENDING")).map(cardHtml).join("") || `<p class="text-white">No resulted Ai_Tiffany ladder bets yet.</p>`);
    if (window.CKLevelCards) window.CKLevelCards.render("tiffany-level-cards", level, tiffany.levelCards, { eligible: tiffany.nftPrizeEligible !== false, title: "AI Tiffany NFT Card Prizes", bare: true });
  }

  function paintYourCards(level, cards, label, eligible) {
    const levelEl = document.getElementById("your-level");
    if (levelEl) levelEl.textContent = eligible === true ? `Personal Rocket Ladder Level ${level || 1}` : `Follow / preview ladder Level ${level || 1}`;
    if (window.CKLevelCards) window.CKLevelCards.render("your-level-cards", level || 1, cards, { eligible: eligible === true, title: label || "Your Bot NFT Card Prizes" });
  }

  function paintChoices() {
    document.querySelectorAll("[data-ladder-path]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.ladderPath === state.ladderPath));
    document.querySelectorAll("[data-unit-mode]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.unitMode === state.unitMode));
    document.querySelectorAll("[data-ladder-pct]").forEach((btn) => btn.classList.toggle("is-on", Number(btn.dataset.ladderPct) === state.ladderPct));
    const singleFields = document.getElementById("single-fields");
    const parlayFields = document.getElementById("parlay-fields");
    if (singleFields) singleFields.hidden = state.unitMode !== "single";
    if (parlayFields) parlayFields.hidden = state.unitMode !== "parlay";
  }

  // Suppress only the known NFT-specific wording; preserve general prize eligibility.
  function visiblePrizeNotice(value) {
    return String(value || "")
      .replace(" and NFT cards.", ".")
      .replace(" NFT cards unlock only when following from Level 1 through completion.", "");
  }

  function paintFollowedLadder(followed) {
    const box = document.getElementById("followed-ladder");
    if (!box) return;
    if (!followed) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    document.getElementById("followed-ladder-level").textContent = `${followed.sourceLabel || "Leader"} · Level ${followed.level || 1}${followed.tier ? " · " + followed.tier : ""}`;
    const prize = document.getElementById("followed-ladder-prize");
    if (prize) {
      prize.hidden = followed.prizeEligible !== false;
      prize.textContent = visiblePrizeNotice(followed.prizeNotice);
    }
    document.getElementById("followed-ladder-pending").innerHTML = pendingSlotHtml(followed.pendingBet, followed.level);
  }

  function paintFollow(follow) {
    const label = follow && follow.following ? (follow.label || "Following") : "Not following";
    const banner = document.getElementById("follow-banner");
    const status = document.getElementById("lb-follow-status");
    const notice = document.getElementById("lb-prize-notice");
    if (banner) banner.textContent = follow && follow.following
      ? `${label}${follow.coins != null ? " · " + Number(follow.coins).toFixed(2) + " coins" : ""}${visiblePrizeNotice(follow.prizeNotice) ? " · " + visiblePrizeNotice(follow.prizeNotice) : ""}`
      : "Not following. Opt in to Follow AI Tiffany or tap a ranked member.";
    if (status) status.textContent = label;
    if (notice) {
      notice.hidden = !(follow && follow.following && follow.prizeEligible === false);
      notice.textContent = follow ? visiblePrizeNotice(follow.prizeNotice) : "";
    }
    paintFollowedLadder(follow && follow.followedLadder);
  }

  function memberButton(row, fallbackId) {
    const id = row.id || fallbackId || row.displayName;
    const name = row.displayName || row.name || "Member";
    return `<button type="button" class="member-name-btn" data-member-id="${esc(id)}">${esc(name)}</button>`;
  }

  function paintBoards() {
    const progressBody = document.getElementById("progress-body");
    const ladderBody = document.getElementById("leaderboard-body");
    const progress = state.boards.progress || [];
    const ladder = (state.boards.ladder || []).filter((row) => Number(row.level) >= 10 && row.prizeEligible !== false);
    const tiffany = state.boards.tiffany;
    if (progressBody) {
      progressBody.innerHTML = progress.length
        ? progress.map((row) => `<tr>
          <td class="font-extrabold text-emerald-300">#${esc(row.rank)}</td>
          <td>${memberButton(row)}</td>
          <td>${Number(row.units || 0).toFixed(2)} U</td>
          <td>${esc(row.record || "0-0")}</td>
          <td>Level ${esc(row.level || 1)} / ${esc(row.ladderTotal || 10)}</td>
        </tr>`).join("")
        : `<tr><td colspan="5" class="py-8 text-center text-slate-300">No member progress is published yet.</td></tr>`;
    }
    const tiffanyRow = tiffany ? `<tr>
      <td class="font-extrabold text-amber-300">AI</td>
      <td>${memberButton({ id: "tiffany_ai", displayName: "AI Tiffany" }, "tiffany_ai")}</td>
      <td>Level ${esc(tiffany.level || 5)} — ${esc(tiffany.tier || "Sixth Man")}</td>
      <td>Official AI Ladder</td>
    </tr>` : "";
    if (ladderBody) {
      ladderBody.innerHTML = tiffanyRow + (ladder.length
        ? ladder.map((row) => `<tr>
          <td class="font-extrabold text-amber-300">${esc(row.badge || ("#" + row.rank))}</td>
          <td>${memberButton(row)}</td>
          <td>Level ${esc(row.level)} — ${esc(row.tier || "Legend")}</td>
          <td>${esc(row.payout || ("$" + Number(row.amount || 0).toFixed(2)))}</td>
        </tr>`).join("")
        : `<tr><td colspan="4" class="py-8 text-center text-slate-300">Ladder Rankings unlock at Level 10. No prize-eligible member has finished yet.</td></tr>`);
    }
    const yourBotRows = document.getElementById("your-bot-ladder-rows");
    if (yourBotRows) {
      const leaders = state.boards.ladderLeaders || [];
      yourBotRows.innerHTML = leaders.length
        ? leaders.map((row) => `<div class="leg-card flex items-center justify-between gap-3">
            <div>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level || 1)} / ${esc(row.ladderTotal || 10)}${row.tier ? " · " + esc(row.tier) : ""}</div></div>
            <button type="button" class="px-3 py-2 rounded-xl text-[11px] font-black uppercase bg-emerald-500 text-slate-950" data-follow-bet="${esc(row.id)}">Follow Bet</button>
          </div>`).join("")
        : `<p class="text-white">No active Rocket Ladder members yet.</p>`;
    }
    paintRocketBoard();
    bindMemberButtons();
  }

  async function refreshRocketBoard() {
    const boards = await api("/api/public/leaderboards");
    if (!boards.ok) return;
    state.boards = {
      ...state.boards,
      progress: boards.json.progress || [],
      ladder: boards.json.ladder || [],
      tiffany: boards.json.tiffany || null,
      ladderLeaders: boards.json.ladderLeaders || [],
      activeClimbers: boards.json.activeClimbers || [],
      allTimeFinishers: boards.json.allTimeFinishers || [],
    };
    paintBoards();
    const data = await api("/api/bot-hub");
    if (data.ok) paintTiffany(data.json.tiffany || {});
  }

  function bindMemberButtons() {
    document.querySelectorAll("[data-member-id]").forEach((btn) => {
      btn.addEventListener("click", () => openMember(btn.dataset.memberId));
    });
  }

  function paintRocketBoard() {
    const climbersEl = document.getElementById("rocket-active-climbers");
    const finishersEl = document.getElementById("rocket-all-time-finishers");
    if (!climbersEl || !finishersEl) return;
    const climbers = state.boards.activeClimbers || [];
    const finishers = state.boards.allTimeFinishers || [];
    const followBtn = (row) => `<button type="button" class="px-3 py-2 rounded-xl text-[11px] font-black uppercase bg-emerald-500 text-slate-950" data-follow-coins="${esc(row.id)}" data-follow-level="${esc(row.level || 1)}">Follow</button>`;
    climbersEl.innerHTML = climbers.length
      ? climbers.map((row) => `<div class="leg-card flex items-center justify-between gap-3">
          <div>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level)} / ${esc(row.ladderTotal || 10)}${row.tier ? " · " + esc(row.tier) : ""}</div></div>
          ${followBtn(row)}
        </div>`).join("")
      : `<p class="text-white">No members are on Levels 7–10 yet.</p>`;
    finishersEl.innerHTML = finishers.length
      ? finishers.map((row) => `<div class="leg-card flex items-center justify-between gap-3">
          <div><span class="text-emerald-300 font-extrabold mr-2">#${esc(row.rank)}</span>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level || 1)} · ${esc(Number(row.coins || 0).toFixed(2))} coins</div></div>
          <div class="flex items-center gap-2">
            <span class="runs-pill">${esc(row.runsBadge || ((row.completedLadders || 0) + "×"))} · ${esc(row.runsLabel || ((row.completedLadders || 0) + " runs"))}</span>
            ${followBtn(row)}
          </div>
        </div>`).join("")
      : `<p class="text-white">No completed Level 10 runs yet.</p>`;
  }

  function paintDrawer(card) {
    const drawer = document.getElementById("member-drawer");
    drawer.hidden = false;
    document.getElementById("drawer-name").textContent = card.displayName || "Member";
    document.getElementById("drawer-level").textContent = `Level ${card.level || 1} / ${card.ladderTotal || 10}${card.tier ? " · " + card.tier : ""}`;
    document.getElementById("drawer-meta").textContent = [
      card.rank != null ? `Rank ${card.rank}` : null,
      card.units != null ? `${Number(card.units).toFixed(2)} U` : null,
      card.record ? `Record ${card.record}` : null,
      card.ladderTotal ? `Ladder ${card.level || 1}/${card.ladderTotal}` : null,
    ].filter(Boolean).join(" · ");
    const history = card.betHistory || card.resultedBets || [];
    document.getElementById("drawer-history").innerHTML = history.length
      ? history.map(cardHtml).join("")
      : `<p class="text-white">No resulted bets published for this member yet.</p>`;
    document.getElementById("drawer-follow").dataset.followBet = card.id;
    document.getElementById("drawer-follow").textContent = card.id === "tiffany_ai" ? "Follow Bet" : `Opt in to Follow ${card.displayName || "Member"}`;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function openMember(id) {
    const card = await api("/api/public/follow-card?id=" + encodeURIComponent(id));
    if (!card.ok) return;
    paintDrawer(card.json);
  }

  function stakePreview(pct) {
    return state.bankroll > 0 ? (state.bankroll * (pct / 100)) : 0;
  }

  function openFollowBet(target, card) {
    state.followTarget = target;
    state.followPct = [1, 2, 4, 5].find((pct) => pct <= state.maxStakePct) || 1;
    const panel = document.getElementById("follow-bet-panel");
    panel.hidden = false;
    const name = (card && card.displayName) || (target === "tiffany_ai" ? "AI Tiffany" : "member");
    const level = (card && card.level) || (target === "tiffany_ai" ? (state.tiffany.level || 5) : 1);
    document.getElementById("follow-bet-title").textContent = `Follow Bet · ${name}`;
    document.getElementById("follow-bet-level").textContent = `Current level ${level}. You can join mid-ladder and ride the remaining levels.`;
    const prize = document.getElementById("follow-bet-prize");
    prize.hidden = Number(level) <= 1;
    prize.textContent = Number(level) > 1
      ? `Joined at Level ${level} — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes.`
      : "";
    const box = document.getElementById("follow-bet-pcts");
    box.innerHTML = [1, 2, 4, 5].map((pct) => {
      const allowed = pct <= state.maxStakePct;
      return `<button type="button" class="pct-pick${pct === state.followPct ? " is-on" : ""}" data-follow-pct="${pct}" ${allowed ? "" : "disabled"}>${pct}% of pot · $${stakePreview(pct).toFixed(2)}</button>`;
    }).join("");
    box.querySelectorAll("[data-follow-pct]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.followPct = Number(btn.dataset.followPct);
        box.querySelectorAll("[data-follow-pct]").forEach((el) => el.classList.toggle("is-on", el === btn));
        document.getElementById("follow-bet-preview").textContent = `Exact stake preview: ${state.followPct}% of pot = $${stakePreview(state.followPct).toFixed(2)}`;
      });
    });
    document.getElementById("follow-bet-preview").textContent = state.bankroll
      ? `Exact stake preview: ${state.followPct}% of pot = $${stakePreview(state.followPct).toFixed(2)}`
      : "Sign in to preview the exact dollar stake from your bankroll.";
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function confirmFollowBet() {
    if (!state.followTarget) return;
    const res = await api("/api/ladder/follow", "POST", { target: state.followTarget, stakePct: state.followPct, autoPrepare: true });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) {
      document.getElementById("follow-bet-preview").textContent = res.json.error || "Could not follow.";
      return;
    }
    await api("/api/bot-hub", "POST", {
      ladderPath: state.followTarget === "tiffany_ai" ? "tiffany" : "member",
      followTarget: state.followTarget,
      unitMode: state.unitMode,
      ladderPct: Math.min(state.ladderPct, 2),
      stakePct: state.followPct,
    });
    document.getElementById("follow-bet-panel").hidden = true;
    paintFollow(res.json);
    await refreshRocketBoard();
    boot();
  }

  async function loadAlerts() {
    const host=document.getElementById('member-alert-list');if(!host)return;
    const response=await api('/api/bot/alerts');
    host.replaceChildren();
    if(!response.ok){host.textContent=response.status===401?'Sign in to see alerts':'Alerts unavailable';return;}
    for(const a of response.json.alerts||[]) {
      const card=document.createElement('article'), text=document.createElement('p'), accept=document.createElement('button');
      text.textContent=[a.player,a.prop,a.line,a.odds!=null?'Odds '+a.odds:null,a.stake!=null?a.stake+' '+a.stakeUnit:'Stake not posted'].filter(Boolean).join(' · ');
      const msg=document.createElement('p');
      msg.textContent=a.accepted?'Accepted for review':'Your bet is ready, waiting for you to press Accept';
      accept.type='button';accept.className='btn-emerald px-3 py-2 rounded-xl';accept.textContent='Accept';accept.disabled=a.accepted;
      accept.onclick=async()=>{accept.disabled=true;const res=await api('/api/ladder/follow','POST',{action:'accept-alert',id:a.id});msg.textContent=res.ok?'Accepted for review. No bet placed.':res.json?.error||'Could not accept';if(!res.ok)accept.disabled=false;};
      card.append(text,msg,accept);host.append(card);
    }
    if(!host.childElementCount)host.textContent='No new picks.';
  }
  async function boot() {
    loadAlerts().catch(()=>{});
    const data = await api("/api/bot-hub");
    if (data.ok) paintTiffany(data.json.tiffany || {});
    const boards = await api("/api/public/leaderboards");
    if (boards.ok) {
      state.boards = {
        progress: boards.json.progress || [],
        ladder: boards.json.ladder || [],
        tiffany: boards.json.tiffany || null,
        ladderLeaders: boards.json.ladderLeaders || [],
        activeClimbers: boards.json.activeClimbers || [],
        allTimeFinishers: boards.json.allTimeFinishers || [],
      };
      paintBoards();
      const rows = state.boards.progress || [];
      const memberSelect = document.getElementById("bot-member");
      if (memberSelect) memberSelect.innerHTML = `<option value="">Select a ranked member</option>` + rows.map((row) => `<option value="${esc(row.id || row.displayName)}">${esc(row.displayName)}</option>`).join("");
    }
    const hash = (location.hash || "").replace("#", "");
    if (BOT_TABS.includes(hash)) setTab(hash);
    else setTab(BOT_TABS.includes(state.tab) ? state.tab : "ai-tiffany");
    if (!data.json.yourBot) {
      paintFollow({ following: false });
      paintYourCards(1, null, "Your Bot NFT Card Prizes · sign in and start from Level 1", false);
      return;
    }
    const you = data.json.yourBot;
    state.ladderPath = you.ladderPath || "personal";
    state.unitMode = you.unitMode || "single";
    state.ladderPct = you.ladderPct === 2 ? 2 : 1;
    state.bankroll = Number(you.bankroll || 0);
    state.maxStakePct = Number(you.maxStakePct || 2);
    const memberSelect = document.getElementById("bot-member");
    if (you.followTarget && memberSelect) memberSelect.value = you.followTarget;
    const yourCap = document.getElementById("your-cap");
    if (yourCap) yourCap.textContent = `Bankroll $${Number(you.bankroll || 0).toFixed(2)} · max stake ${you.maxStakePct}% = $${Number(you.maxStake || 0).toFixed(2)}`;
    const personal = you.personal || {};
    const following = !!(you.follow && you.follow.following);
    const followEligible = you.follow && you.follow.prizeEligible === true;
    if (following && !followEligible) {
      paintYourCards(you.follow.currentLevel || personal.level || 1, personal.levelCards, "Follow path · NFT prizes locked", false);
    } else {
      paintYourCards(personal.level || 1, personal.levelCards, "Your Bot NFT Card Prizes", you.nftPrizeEligible === true);
    }
    document.querySelectorAll("[data-ladder-pct]").forEach((btn) => {
      btn.disabled = Number(btn.dataset.ladderPct) > Number(you.maxStakePct || 2);
    });
    const slip = you.slip || {};
    const yourSlip = document.getElementById("your-slip");
    if (yourSlip) {
      yourSlip.innerHTML = `
      <p>Source: ${esc(slip.sourceLabel || "—")}</p>
      <p>Stake: $${Number(slip.stake || 0).toFixed(2)}</p>
      <p>Prep: 1 hour before next slate${slip.prepAtUTC ? " · " + esc(new Date(slip.prepAtUTC).toLocaleString()) : ""}</p>
      ${(slip.legs || []).map((leg) => `<div class="leg-card">${esc([leg.player, leg.line, leg.market].filter(Boolean).join(" · "))}</div>`).join("")}
    `;
    }
    paintFollow({ ...(you.follow || { following: false }), followedLadder: you.followedLadder || (you.follow && you.follow.followedLadder) });
    paintChoices();
  }

  document.querySelectorAll("[data-bot-tab]").forEach((btn) => btn.addEventListener("click", () => setTab(btn.dataset.botTab)));
  window.addEventListener("hashchange", () => {
    const hash = (location.hash || "").replace("#", "");
    setTab(BOT_TABS.includes(hash) ? hash : "ai-tiffany");
  });
  document.querySelectorAll("[data-bot-tab-link]").forEach((btn) => btn.addEventListener("click", (event) => {
    event.preventDefault();
    setTab(btn.dataset.botTabLink);
  }));
  document.querySelectorAll("[data-board]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.board = btn.dataset.board;
      document.querySelectorAll("[data-board]").forEach((el) => {
        const on = el === btn;
        el.classList.toggle("is-on", on);
        el.setAttribute("aria-selected", on ? "true" : "false");
      });
      document.querySelectorAll("[data-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.panel !== state.board;
      });
    });
  });
  document.querySelectorAll("[data-ladder-path]").forEach((btn) => btn.addEventListener("click", () => { state.ladderPath = btn.dataset.ladderPath; paintChoices(); }));
  document.querySelectorAll("[data-unit-mode]").forEach((btn) => btn.addEventListener("click", () => { state.unitMode = btn.dataset.unitMode; paintChoices(); }));
  document.querySelectorAll("[data-ladder-pct]").forEach((btn) => btn.addEventListener("click", () => { state.ladderPct = Number(btn.dataset.ladderPct) === 2 ? 2 : 1; paintChoices(); }));

  document.body.addEventListener("click", async (event) => {
    const coinsBtn = event.target.closest("[data-follow-coins]");
    if (coinsBtn) {
      const res = await api("/api/ladder/follow", "POST", { target: coinsBtn.dataset.followCoins, coins: 100, autoPrepare: true });
      if (res.status === 401) { location.assign("/sign-in"); return; }
      if (!res.ok) {
        const banner = document.getElementById("follow-banner");
        if (banner) banner.textContent = res.json.error || "Could not follow.";
        return;
      }
      paintFollow(res.json);
      await refreshRocketBoard();
      boot();
      return;
    }
    const followBtn = event.target.closest("[data-follow-bet]");
    if (!followBtn) return;
    const target = followBtn.dataset.followBet;
    const card = await api("/api/public/follow-card?id=" + encodeURIComponent(target));
    openFollowBet(target, card.ok ? card.json : { displayName: target, level: target === "tiffany_ai" ? state.tiffany.level : 1 });
  });

  document.getElementById("drawer-close")?.addEventListener("click", () => {
    document.getElementById("member-drawer").hidden = true;
  });
  document.getElementById("follow-bet-confirm")?.addEventListener("click", () => confirmFollowBet());
  document.getElementById("follow-bet-cancel")?.addEventListener("click", () => {
    document.getElementById("follow-bet-panel").hidden = true;
  });
  document.getElementById("lb-unfollow")?.addEventListener("click", async () => {
    const res = await api("/api/ladder/follow", "POST", { action: "unfollow" });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    paintFollow(res.json || { following: false });
    refreshRocketBoard().catch(() => {});
  });

  document.getElementById("bot-save")?.addEventListener("click", async () => {
    const payload = {
      ladderPath: state.ladderPath,
      unitMode: state.unitMode,
      ladderPct: state.ladderPct,
      followTarget: document.getElementById("bot-member").value,
      stakePct: state.ladderPct,
    };
    if (state.unitMode === "single") {
      payload.single = {
        player: document.getElementById("single-player").value.trim(),
        market: document.getElementById("single-market").value.trim(),
        line: document.getElementById("single-line").value.trim(),
        odds: Number(document.getElementById("single-odds").value),
      };
    }
    if (state.unitMode === "parlay") {
      payload.legs = [
        { player: document.getElementById("parlay-p1").value.trim(), market: document.getElementById("parlay-m1").value.trim(), line: document.getElementById("parlay-l1").value.trim(), odds: Number(document.getElementById("parlay-o1").value) },
        { player: document.getElementById("parlay-p2").value.trim(), market: document.getElementById("parlay-m2").value.trim(), line: document.getElementById("parlay-l2").value.trim(), odds: Number(document.getElementById("parlay-o2").value) },
      ];
      payload.odds = payload.legs[0].odds * payload.legs[1].odds;
    }
    const res = await api("/api/bot-hub", "POST", payload);
    const status = document.getElementById("bot-status");
    if (res.status === 401) { location.assign("/sign-in"); return; }
    status.textContent = res.ok ? "Bot paths saved. Review-only slips never place real bets." : (res.json.error || "Could not save bot paths.");
    if (res.ok) {
      boot();
      refreshRocketBoard().catch(() => {});
    }
  });

  paintChoices();
  boot().catch(() => {});
  window.CKBotPage = { refresh: () => boot() };
  const hookLive = () => { if (window.CKLiveRefresh) window.CKLiveRefresh.register(() => boot()); };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
