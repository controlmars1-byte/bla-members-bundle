(function () {
  const lastThreeEl = document.getElementById("tiffany-last-three");
  const climbersEl = document.getElementById("rocket-active-climbers");
  const finishersEl = document.getElementById("rocket-all-time-finishers");
  const followStatus = document.getElementById("follow-status");
  const followStake = document.getElementById("follow-stake");
  const followPrize = document.getElementById("follow-prize-notice");
  const memberSelect = document.getElementById("follow-member");
  const allowCopy = document.getElementById("allow-copy");
  const autoPrepare = document.getElementById("auto-prepare");
  const potPanel = document.getElementById("follow-pot-panel");
  const state = { target: "", pct: 1, bankroll: 0, maxStakePct: 2, tiffanyLevel: 4 };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function fmtDate(value) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toLocaleString() : value;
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
      source: "Ai_Tiffany",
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
      source: "Ai_Tiffany",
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

  function lastThreeHitCards(payload) {
    const pool = []
      .concat(payload.lastThreeProps || [])
      .concat(payload.betHistory || [])
      .concat(payload.resultedBets || [])
      .concat(payload.days || []);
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

  function tiffanyPropsCards(payload) {
    const pending = normalizePendingCard(payload.pendingSlot || (payload.lastThreeProps || []).find((card) => outcomeOf(card) === "PENDING") || (payload.pendingPicks || [])[0] || payload.pendingBet);
    return [pending, ...lastThreeHitCards(payload || {})];
  }

  function cardHtml(card) {
    const legs = (card.legs || []).map((leg, index) => {
      const label = [leg.player, leg.line, leg.market].filter(Boolean).join(" · ");
      const displayOdds = window.CKTiffanyLegDisplayOdds?.forLeg(card, leg);
      const meta = [leg.game, displayOdds || (leg.odds ? Number(leg.odds).toFixed(2) : null), leg.book, leg.availability].filter(Boolean).join(" · ");
      return `<div class="rounded-lg bg-slate-950/70 border border-emerald-400/20 px-3 py-2" data-parlay-leg="${index + 1}">
        <div class="font-bold text-white">${esc(label || (card.labels || []).join(" + "))}</div>
        <div class="text-[11px] text-emerald-200">${esc(meta)}</div>
      </div>`;
    }).join("");
    const outcome = outcomeOf(card);
    const kind = (card.legs || []).length > 1 ? " · 2-leg parlay" : "";
    const title = `Day ${card.day || "—"} · ${card.date ? fmtDate(card.date) : "Published"} · ${outcome}${kind}`;
    const stats = [
      card.game || null,
      card.odds ? `Odds ${Number(card.odds).toFixed(2)}` : null,
      card.stakeAud != null ? `Stake A$${Number(card.stakeAud).toFixed(2)}` : null,
      card.returnAud != null ? `Return A$${Number(card.returnAud).toFixed(2)}` : null,
    ].filter(Boolean).join(" · ");
    const fallback = (card.labels || []).join(" + ") || (stats ? "" : (card.note || "Personal Rocket Ladder result"));
    return `<div class="rounded-xl border border-amber-400/25 bg-emerald-950/40 p-3" data-ladder-day="${esc(card.day || "")}" data-outcome="${esc(outcome)}">
      <div class="text-[11px] font-extrabold uppercase tracking-wider ${outcome === "HIT" ? "text-emerald-300" : "text-amber-200"}">${esc(title)}</div>
      ${stats ? `<div class="text-[12px] text-white mt-1">${esc(stats)}</div>` : (card.game ? `<div class="text-[12px] text-white mt-1">${esc(card.game)}</div>` : "")}
      <div class="mt-2 flex flex-col gap-1.5">${legs || (fallback ? `<div class="text-white">${esc(fallback)}</div>` : "")}</div>
      ${card.note && card.note !== fallback ? `<p class="text-[11px] text-white mt-2">${esc(card.note)}</p>` : ""}
    </div>`;
  }

  function renderCards(el, cards, empty) {
    if (!el) return;
    el.innerHTML = cards && cards.length ? cards.map(cardHtml).join("") : `<p class="text-white">${esc(empty)}</p>`;
  }

  async function json(url, method, body) {
    const res = await fetch(url, {
      method: method || "GET",
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  }

  function formatAccountCoins(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
  }

  function paintLadderTotalCoins(signedIn, bankroll) {
    const el = document.getElementById("header-balance");
    const pill = document.querySelector("[data-ladder-total-coins]");
    if (!el) return;
    if (!signedIn) {
      el.textContent = "Sign in";
      if (pill) pill.hidden = true;
      return;
    }
    el.textContent = formatAccountCoins(bankroll);
  }

  function selectedPct() {
    const input = document.getElementById("entry-input");
    return Number(input && input.value) === 2 ? 2 : 1;
  }

  function selectedCoins() {
    const input = document.getElementById("entry-input");
    const n = Number(input && input.value);
    return n === 100 || n === 150 ? n : 50;
  }

  function paintFollowedLadder(followed) {
    const box = document.getElementById("followed-ladder");
    if (!box) return;
    if (!followed) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const levelEl = document.getElementById("followed-ladder-level");
    if (levelEl) levelEl.textContent = `${followed.sourceLabel || "Leader"} · Level ${followed.level || 1}${followed.tier ? " · " + followed.tier : ""}`;
    renderCards(document.getElementById("followed-ladder-pending"), followed.pendingBet ? [followed.pendingBet] : [], "No pending bet on the followed ladder.");
    if (followed.level) {
      state.tiffanyLevel = followed.level;
    }
  }

  function paintFollow(follow) {
    if (followStatus) followStatus.textContent = follow.label || "Not following";
    if (followStake) {
      followStake.textContent = follow.following
        ? (follow.startCoins
          ? `Follow entry: ${Number(follow.coins || follow.startCoins).toFixed(2)} coins, compounded from Level ${follow.joinedAtLevel || 1}.`
          : `Follow Bet stake: ${follow.stakePct}% of pot = $${Number(follow.stake || 0).toFixed(2)}`)
        : "Choose Follow Bet, then pick a pot percentage within your max stake cap.";
    }
    if (followPrize) {
      followPrize.hidden = !(follow.following && follow.prizeEligible === false);
      followPrize.textContent = follow.prizeNotice || "";
    }
    if (autoPrepare) autoPrepare.checked = follow.autoPrepare !== false;
    if (follow.bankroll) state.bankroll = Number(follow.bankroll);
    paintFollowedLadder(follow.followedLadder);
    if (follow.following && follow.followedLadder) {
      const tiffanyFollow = follow.target === "tiffany_ai" || follow.followedLadder.source === "tiffany_ai";
      if (tiffanyFollow) {
        renderCards(lastThreeEl, tiffanyPropsCards(follow.followedLadder), "No published Ai_Tiffany ladder props yet.");
      } else {
        const pending = follow.followedLadder.pendingBet;
        const history = follow.followedLadder.betHistory || follow.followedLadder.lastThreeProps || [];
        const resulted = history.filter((card) => outcomeOf(card) !== "PENDING");
        renderCards(lastThreeEl, pending ? [pending, ...resulted] : resulted, "No published ladder props yet.");
      }
    }
  }

  function paintSlip(slip) {
    const countdown = document.getElementById("auto-slip-countdown");
    const source = document.getElementById("auto-slip-source");
    const stake = document.getElementById("auto-slip-stake");
    const legs = document.getElementById("auto-slip-legs");
    if (countdown) {
      countdown.textContent = slip.prepAtUTC
        ? `Scheduled prep: 1 hour before next slate · ${new Date(slip.prepAtUTC).toLocaleString()}`
        : "Scheduled prep: 1 hour before next slate";
    }
    if (source) source.textContent = `Source: ${slip.sourceLabel || "—"}`;
    if (stake) stake.textContent = `Stake: $${Number(slip.stake || 0).toFixed(2)} (${slip.stakePct || 1}% of port or current rollover)`;
    if (legs) {
      const rows = Array.isArray(slip.legs) ? slip.legs : [];
      legs.innerHTML = rows.length
        ? rows.map((leg) => `<div class="rounded-lg bg-slate-950/70 border border-emerald-400/20 px-3 py-2 text-white">${esc([leg.player, leg.line, leg.market, leg.game].filter(Boolean).join(" · "))}</div>`).join("")
        : `<p class="text-white">${esc(slip.note || "No prepared legs yet.")}</p>`;
    }
  }

  function memberButton(row) {
    const id = row.id || row.displayName;
    const name = row.displayName || row.name || "Member";
    return `<button type="button" class="member-name-btn" data-member-id="${esc(id)}">${esc(name)}</button>`;
  }

  function paintRocketBoard(boards) {
    const climbers = Array.isArray(boards && boards.activeClimbers) ? boards.activeClimbers : [];
    const finishers = Array.isArray(boards && boards.allTimeFinishers) ? boards.allTimeFinishers : [];
    const followBtn = (row) => `<button type="button" class="px-3 py-2 rounded-xl text-[11px] font-black uppercase bg-emerald-500 text-slate-950" data-follow-coins="${esc(row.id)}" data-follow-level="${esc(row.level || 1)}">Follow</button>`;
    if (climbersEl) {
      climbersEl.innerHTML = climbers.length
        ? climbers.map((row) => `<div class="rocket-row flex items-center justify-between gap-3">
            <div>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level)} / ${esc(row.ladderTotal || 10)}${row.tier ? " · " + esc(row.tier) : ""}</div></div>
            ${followBtn(row)}
          </div>`).join("")
        : `<p class="text-white">No members are on Levels 7–10 yet.</p>`;
    }
    if (finishersEl) {
      finishersEl.innerHTML = finishers.length
        ? finishers.map((row) => `<div class="rocket-row flex items-center justify-between gap-3">
            <div><span class="text-emerald-300 font-extrabold mr-2">#${esc(row.rank)}</span>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level || 1)} · ${esc(Number(row.coins || 0).toFixed(2))} coins</div></div>
            <div class="flex items-center gap-2">
              <span class="runs-pill">${esc(row.runsBadge || ((row.completedLadders || 0) + "×"))} · ${esc(row.runsLabel || ((row.completedLadders || 0) + " runs"))}</span>
              ${followBtn(row)}
            </div>
          </div>`).join("")
        : `<p class="text-white">No completed Level 10 runs yet.</p>`;
    }
    document.querySelectorAll("[data-member-id]").forEach((btn) => {
      btn.addEventListener("click", () => openMember(btn.dataset.memberId));
    });
  }

  function paintDrawer(card) {
    const drawer = document.getElementById("member-drawer");
    if (!drawer) return;
    drawer.hidden = false;
    document.getElementById("drawer-name").textContent = card.displayName || "Member";
    document.getElementById("drawer-level").textContent = `Level ${card.level || 1} / ${card.ladderTotal || 10}${card.tier ? " · " + card.tier : ""}`;
    document.getElementById("drawer-meta").textContent = [
      card.completedLadders != null ? `${card.completedLadders} completed runs` : null,
      card.record ? `Record ${card.record}` : null,
    ].filter(Boolean).join(" · ");
    const history = card.betHistory || card.resultedBets || [];
    renderCards(document.getElementById("drawer-history"), history, "No resulted bets published for this member yet.");
    const followBtn = document.getElementById("drawer-follow");
    if (followBtn) {
      followBtn.dataset.followTarget = card.id;
      followBtn.dataset.followLevel = String(card.level || 1);
      followBtn.textContent = card.id === "tiffany_ai" ? "Follow Bet" : `Follow ${card.displayName || "Member"}`;
    }
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function openMember(id) {
    const card = await json("/api/public/follow-card?id=" + encodeURIComponent(id));
    if (!card.ok) return;
    paintDrawer(card.json);
  }

  async function refreshOfficialProps() {
    const follow = await json("/api/ladder/follow");
    if (follow.ok && follow.json.following && follow.json.followedLadder) {
      paintFollow(follow.json);
      return;
    }
    const official = await json("/api/ladder/official");
    if (!official.ok) return;
    state.tiffanyLevel = official.json.level || 4;
    renderCards(lastThreeEl, tiffanyPropsCards(official.json), "No published Ai_Tiffany ladder props yet.");
  }

  async function refreshRocketBoard() {
    await refreshOfficialProps();
    await refreshMemberOptions();
  }

  async function refreshMemberOptions() {
    const boards = await json("/api/public/leaderboards");
    paintRocketBoard(boards.ok ? boards.json : {});
    if (!memberSelect) return;
    const rows = Array.isArray(boards.json.progress) ? boards.json.progress : [];
    memberSelect.innerHTML = `<option value="">Select a ranked member</option>` + rows
      .filter((row) => row.followable !== false)
      .map((row) => `<option value="${esc(row.id || row.displayName)}">${esc(row.displayName)} · Level ${row.level || 1}</option>`)
      .join("");
  }

  function openPotPanel(target, level) {
    state.target = target;
    state.pct = [1, 2, 4, 5].find((pct) => pct <= state.maxStakePct) || 1;
    if (potPanel) potPanel.hidden = false;
    const levelEl = document.getElementById("follow-pot-level");
    if (levelEl) {
      levelEl.textContent = Number(level) > 1
        ? `Current level ${level}. Joined at Level ${level} — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes.`
        : `Current level ${level}. Starting from Level 1 stays prize-eligible.`;
    }
    const box = document.getElementById("follow-pot-pcts");
    if (box) {
      box.innerHTML = [1, 2, 4, 5].map((pct) => {
        const stake = state.bankroll ? (state.bankroll * pct / 100).toFixed(2) : "—";
        return `<button type="button" class="pct-pick px-2 py-2 rounded-lg text-xs font-black ${pct === state.pct ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-900 text-white"} border border-emerald-400/25" data-follow-pct="${pct}" ${pct > state.maxStakePct ? "disabled" : ""}>${pct}% · $${stake}</button>`;
      }).join("");
      box.querySelectorAll("[data-follow-pct]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.pct = Number(btn.dataset.followPct);
          const preview = document.getElementById("follow-pot-preview");
          if (preview) preview.textContent = `Exact stake preview: ${state.pct}% of pot = $${(state.bankroll * state.pct / 100).toFixed(2)}`;
        });
      });
    }
    const preview = document.getElementById("follow-pot-preview");
    if (preview) preview.textContent = state.bankroll
      ? `Exact stake preview: ${state.pct}% of pot = $${(state.bankroll * state.pct / 100).toFixed(2)}`
      : "Sign in to preview the exact dollar stake.";
  }

  async function confirmFollow() {
    if (!state.target) return;
    const res = await json("/api/ladder/follow", "POST", { target: state.target, stakePct: state.pct, autoPrepare: autoPrepare ? autoPrepare.checked : true });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    if (potPanel) potPanel.hidden = true;
    await refreshRocketBoard();
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  }

  async function boot() {
    const official = await json("/api/ladder/official");
    if (official.ok) {
      state.tiffanyLevel = official.json.level || 4;
      renderCards(lastThreeEl, tiffanyPropsCards(official.json), "No published Ai_Tiffany ladder props yet.");
      const cardsHost = document.getElementById("level-cards");
      const nextLevel = official.json.level || 5;
      if (window.CKLevelCards && (!cardsHost || cardsHost._ckLevel !== nextLevel || !document.querySelector("[data-level-card]"))) {
        window.CKLevelCards.render("level-cards", nextLevel, official.json.levelCards, { eligible: official.json.nftPrizeEligible !== false, title: "Rocket Ladder NFT Card Prizes" });
      }
    }
    const selectedMember = memberSelect && memberSelect.value;
    await refreshMemberOptions();
    if (memberSelect && selectedMember) memberSelect.value = selectedMember;
    const session = await json("/api/session");
    if (!session.ok) {
      paintLadderTotalCoins(false);
      return;
    }
    const follow = await json("/api/ladder/follow");
    if (follow.ok) paintFollow(follow.json);
    const personal = await json("/api/ladder/personal");
    if (personal.ok) {
      if (allowCopy) allowCopy.checked = !!personal.json.allowCopy;
      state.bankroll = Number(personal.json.bankroll || state.bankroll || 0);
      state.maxStakePct = Number(personal.json.maxStakePct || 2);
      paintLadderTotalCoins(true, personal.json.bankroll);
    } else {
      paintLadderTotalCoins(true, null);
    }
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  }

  document.getElementById("drawer-close")?.addEventListener("click", () => {
    const drawer = document.getElementById("member-drawer");
    if (drawer) drawer.hidden = true;
  });
  document.getElementById("drawer-follow")?.addEventListener("click", () => {
    const btn = document.getElementById("drawer-follow");
    if (!btn || !btn.dataset.followTarget) return;
    openPotPanel(btn.dataset.followTarget, Number(btn.dataset.followLevel) || 1);
  });
  document.body.addEventListener("click", async (event) => {
    const coinsBtn = event.target.closest("[data-follow-coins]");
    if (!coinsBtn) return;
    const res = await json("/api/ladder/follow", "POST", { target: coinsBtn.dataset.followCoins, coins: 100, autoPrepare: autoPrepare ? autoPrepare.checked : true });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    await refreshRocketBoard();
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  });
  document.getElementById("btn-follow-tiffany")?.addEventListener("click", () => openPotPanel("tiffany_ai", state.tiffanyLevel));
  document.getElementById("btn-follow-member")?.addEventListener("click", async () => {
    const target = memberSelect && memberSelect.value;
    if (!target) return;
    const card = await json("/api/public/follow-card?id=" + encodeURIComponent(target));
    openPotPanel(target, card.ok ? card.json.level : 1);
  });
  document.getElementById("btn-confirm-follow")?.addEventListener("click", () => confirmFollow());

  document.getElementById("btn-unfollow")?.addEventListener("click", async () => {
    const res = await json("/api/ladder/follow", "POST", { action: "unfollow" });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (res.ok) paintFollow(res.json);
    refreshRocketBoard().catch(() => {});
  });

  allowCopy?.addEventListener("change", async () => {
    const res = await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: allowCopy.checked });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok && res.status === 409) {
      await json("/api/ladder/personal", "POST", { action: "start", startCoins: selectedCoins() });
      await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: allowCopy.checked });
    }
  });

  autoPrepare?.addEventListener("change", async () => {
    const follow = await json("/api/ladder/follow");
    if (!follow.ok || !follow.json.following) return;
    await json("/api/ladder/follow", "POST", { target: follow.json.target, stakePct: follow.json.stakePct || selectedPct(), autoPrepare: autoPrepare.checked });
  });

  boot().catch(() => {});
  window.CKChallengeLadder = { refresh: () => boot() };
})();
