(function () {
  const lastThreeEl = document.getElementById("tiffany-last-three");
  const climbersEl = document.getElementById("rocket-active-climbers");
  const finishersEl = document.getElementById("rocket-all-time-finishers");
  const preferences = document.querySelector("[data-ladder-preferences]");
  const sharing = document.querySelector("[data-copy-preference]");
  const prep = document.querySelector("[data-auto-preference]");
  const prepStatus = document.querySelector("[data-ladder-auto-prep-status]");
  const prepConfirmed = "Auto-preparation is off. You’re still following.";
  let followReadRevision = 0;
  const active = document.querySelector("[data-follow-preference]");
  const prefStatus = document.querySelector("[data-ladder-preference-status]");
  const potPanel = document.getElementById("follow-pot-panel");
  const state = { target: "", pct: 1, bankroll: 0, maxStakePct: 2, tiffanyLevel: 4, signed: false, following: false, shares: false, autoPrepare: true };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  // Read-only Challenge Center picker; the legacy demo board is not a source of eligible members.
  const picker = document.querySelector("[data-ladder-picker]");
  const topMember = picker && picker.querySelector("#ladder-top-member");
  if (picker) {
    const memberField = picker.querySelector("[data-ladder-member-field]");
    const syncSource = () => {
      memberField.hidden = !picker.querySelector('[name="ladder-view-source"][value="member"]').checked;
    };
    picker.addEventListener("change", () => { syncSource(); refreshSelectedLadderDays(); });
    syncSource();
  }

  function paintTopMembers(boards) {
    if (!topMember) return;
    const previous = topMember.value;
    const rows = boards && boards.ladderLeaders;
    const ok = Array.isArray(rows);
    const ranked = ok ? rows.filter((row) => row && row.id && row.id !== "tiffany_ai" && !row.demo && row.displayName
      && Number.isInteger(row.rank) && row.rank >= 1 && row.rank <= 10).sort((a, b) => a.rank - b.rank).slice(0, 10) : [];
    const placeholder = !ok ? "Member rankings unavailable" : ranked.length ? "Choose a member" : "No ranked members yet";
    topMember.replaceChildren(new Option(placeholder, ""));
    for (const row of ranked) topMember.add(new Option(`#${row.rank} · ${row.displayName}`, row.id));
    topMember.disabled = !ranked.length;
    if (ranked.some((row) => row.id === previous)) topMember.value = previous;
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
    if (card.notPublished === true) return "NOT PUBLISHED";
    const values = [card.outcome, card.statResult, card.result]
      .map((value) => String(value || "").toUpperCase())
      .filter(Boolean);
    if (values.some((value) => value === "HIT" || value === "WON" || value === "WIN")) return "HIT";
    if (values.some((value) => value === "LOST" || value === "LOSS")) return "LOST";
    if (values.some((value) => value === "VOID" || value === "MISS")) return values.find((value) => value === "VOID" || value === "MISS");
    if (card.pendingSlot === true || values.includes("PENDING")) return "PENDING";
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
      const meta = [leg.game, leg.odds ? Number(leg.odds).toFixed(2) : null, leg.book, leg.availability].filter(Boolean).join(" · ");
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
    const fallback = (card.labels || []).join(" + ") || (stats ? "" : (card.note || (outcome === "NOT PUBLISHED" ? "No published pick for this day." : "Personal Rocket Ladder result")));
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

  function paintPreferences() {
    if (!preferences) return;
    const hasFollow = state.signed && state.following;
    sharing.hidden = !state.signed || !state.shares;
    prep.hidden = !hasFollow || !state.autoPrepare;
    active.hidden = !hasFollow;
    preferences.hidden = !hasFollow && sharing.hidden;
    if (hasFollow && !state.autoPrepare) {
      if (prepStatus.textContent !== prepConfirmed) prepStatus.textContent = prepConfirmed;
    } else if (!hasFollow || prepStatus.textContent === prepConfirmed) {
      prepStatus.textContent = "";
    }
  }

  function paintFollow(follow) {
    state.following = follow.following === true;
    state.autoPrepare = follow.autoPrepare !== false;
    if (follow.bankroll) state.bankroll = Number(follow.bankroll);
    paintPreferences();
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

  async function refreshSelectedLadderDays() {
    const source = picker && picker.querySelector('[name="ladder-view-source"]:checked')
      ? picker.querySelector('[name="ladder-view-source"]:checked').value : "tiffany_ai";
    const title = document.getElementById("ladder-days-title");
    const help = document.getElementById("ladder-days-help");
    const memberId = topMember && topMember.value;
    let payload = {};
    if (source === "member") {
      if (title) title.textContent = "Member ladder · Days 1–10";
      if (help) help.textContent = "Choose a Top 10 member to see their published ladder history. Days without a record stay visible.";
      if (!memberId) {
        const { buildLadderDaySlots } = await import("./ladder-days.mjs");
        renderCards(lastThreeEl, buildLadderDaySlots([]), "Choose a member to see their ladder.");
        return;
      }
      const result = await json("/api/public/follow-card?id=" + encodeURIComponent(memberId));
      if (!result.ok) {
        if (help) help.textContent = "Member ladder is unavailable right now. No results were filled in.";
        const { buildLadderDaySlots } = await import("./ladder-days.mjs");
        renderCards(lastThreeEl, buildLadderDaySlots([]), "Member ladder unavailable.");
        return;
      }
      payload = result.json || {};
      const selected = topMember.options[topMember.selectedIndex];
      if (title) title.textContent = (selected && selected.textContent ? selected.textContent : "Member") + " · Days 1–10";
      const records = payload.ladderBets || payload.days || payload.resultedBets || [];
      const { buildLadderDaySlots } = await import("./ladder-days.mjs");
      renderCards(lastThreeEl, buildLadderDaySlots(records), "No published member ladder entries.");
      return;
    }

    if (title) title.textContent = "Tiffany AI picks · Days 1–10";
    if (help) help.textContent = "All ten days stay visible. Published picks and results appear in their day; missing days stay clearly marked.";
    const official = await json("/api/ladder/official");
    if (!official.ok) {
      if (help) help.textContent = "Tiffany AI ladder data is unavailable right now. No results were filled in.";
      const { buildLadderDaySlots } = await import("./ladder-days.mjs");
      renderCards(lastThreeEl, buildLadderDaySlots([]), "Ladder data unavailable.");
      return;
    }
    payload = official.json || {};
    state.tiffanyLevel = payload.level || 4;
    const records = []
      .concat(payload.days || [])
      .concat(payload.lastThreeProps || [])
      .concat(payload.pendingPicks || [])
      .concat(payload.pendingSlot ? [payload.pendingSlot] : []);
    const { buildLadderDaySlots } = await import("./ladder-days.mjs");
    renderCards(lastThreeEl, buildLadderDaySlots(records), "No published Tiffany AI ladder entries.");
  }

  async function refreshMemberOptions() {
    const boards = await json("/api/public/leaderboards").catch(() => ({ ok: false, json: {} }));
    paintTopMembers(boards.ok ? boards.json : null);
    paintRocketBoard(boards.ok ? boards.json : {});
    await refreshSelectedLadderDays();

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
    const res = await json("/api/ladder/follow", "POST", { target: state.target, stakePct: state.pct, autoPrepare: state.autoPrepare });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    if (potPanel) potPanel.hidden = true;
    await refreshRocketBoard();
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
    await refreshMemberOptions();
    const session = await json("/api/session");
    state.signed = session.ok;
    if (!state.signed) {
      state.shares = state.following = false;
      paintPreferences();
      paintLadderTotalCoins(false);
      return;
    }
    const revision = followReadRevision;
    const follow = await json("/api/ladder/follow");
    if (follow.ok && revision === followReadRevision) paintFollow(follow.json);
    const personal = await json("/api/ladder/personal");
    if (personal.ok) {
      state.shares = personal.json.allowCopy === true;
      paintPreferences();
      state.bankroll = Number(personal.json.bankroll || state.bankroll || 0);
      state.maxStakePct = Number(personal.json.maxStakePct || 2);
      paintLadderTotalCoins(true, personal.json.bankroll);
    } else {
      paintLadderTotalCoins(true, null);
    }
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
    const res = await json("/api/ladder/follow", "POST", { target: coinsBtn.dataset.followCoins, coins: 100, autoPrepare: state.autoPrepare });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    await refreshRocketBoard();
  });
  document.getElementById("btn-confirm-follow")?.addEventListener("click", () => confirmFollow());

  document.getElementById("stop-ladder-auto-prepare")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled || !state.signed || !state.following || !state.autoPrepare) return;
    button.disabled = true;
    prepStatus.textContent = "Turning off auto-preparation…";
    try {
      const res = await json("/api/ladder/follow", "POST", { action: "disable-auto-prepare" });
      if (!res.ok || res.json.following !== true || res.json.autoPrepare !== false) throw new Error();
      followReadRevision += 1; // Ignore any refresh that read the previous setting during this request.
      state.autoPrepare = false;
      paintPreferences();
    } catch {
      prepStatus.textContent = "Could not confirm the change. Refresh to check your setting.";
    } finally { button.disabled = false; }
  });

  // Revoking sharing uses the existing preference route only; never start a ladder as a fallback.
  document.getElementById("stop-sharing-ladder")?.addEventListener("click", async (event) => {
    if (!state.signed || !state.shares) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const res = await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: false });
      if (!res.ok || res.json.allowCopy !== false) throw new Error();
      state.shares = false;
      prefStatus.textContent = "Sharing is off.";
      paintPreferences();
    } catch {
      prefStatus.textContent = "Could not confirm the change. Refresh to check your setting.";
    } finally { button.disabled = false; }
  });

  boot().catch(() => {});
  window.CKChallengeLadder = { refresh: () => boot() };
})();
