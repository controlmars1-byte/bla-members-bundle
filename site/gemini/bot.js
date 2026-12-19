(function () {
  const state = { ladderPath: "personal", unitMode: "single", ladderPct: 1 };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function cardHtml(card) {
    const legs = (card.legs || []).map((leg) => `<div class="leg-card">${esc([leg.player, leg.line, leg.market, leg.game].filter(Boolean).join(" · "))}</div>`).join("");
    return `<div class="leg-card"><div class="text-[11px] font-extrabold uppercase text-amber-200">Day ${esc(card.day || "—")} · ${esc(card.result || "PENDING")}</div>${legs || esc((card.labels || []).join(" + "))}</div>`;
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

  function paintTiffany(tiffany) {
    document.getElementById("tiffany-level").textContent = `Rocket Ladder Level ${tiffany.level || 4} · ${tiffany.tier || "Starter"}`;
    document.getElementById("tiffany-last-three").innerHTML = (tiffany.lastThreeProps || []).map(cardHtml).join("") || `<p class="text-white">No published Ai_Tiffany ladder props.</p>`;
    document.getElementById("tiffany-pending").innerHTML = (tiffany.pendingPicks || []).map(cardHtml).join("") || `<p class="text-white">No pending picks.</p>`;
    document.getElementById("tiffany-parlay").innerHTML = tiffany.twoLegParlay ? cardHtml(tiffany.twoLegParlay) : `<p class="text-white">No published two-leg parlay yet.</p>`;
  }

  function paintChoices() {
    document.querySelectorAll("[data-ladder-path]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.ladderPath === state.ladderPath));
    document.querySelectorAll("[data-unit-mode]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.unitMode === state.unitMode));
    document.querySelectorAll("[data-ladder-pct]").forEach((btn) => btn.classList.toggle("is-on", Number(btn.dataset.ladderPct) === state.ladderPct));
    document.getElementById("single-fields").hidden = state.unitMode !== "single";
    document.getElementById("parlay-fields").hidden = state.unitMode !== "parlay";
  }

  async function boot() {
    const data = await api("/api/bot-hub");
    if (data.ok) paintTiffany(data.json.tiffany || {});
    const boards = await api("/api/public/leaderboards");
    const rows = ((boards.json && boards.json.ladder) || []).filter((row) => Number(row.level) >= 10);
    document.getElementById("bot-member").innerHTML = `<option value="">Select a Level 10 member</option>` + rows.map((row) => `<option value="${esc(row.id || row.displayName)}">${esc(row.displayName)}</option>`).join("");
    if (!data.json.yourBot) return;
    const you = data.json.yourBot;
    state.ladderPath = you.ladderPath || "personal";
    state.unitMode = you.unitMode || "single";
    state.ladderPct = you.ladderPct === 2 ? 2 : 1;
    document.getElementById("your-cap").textContent = `Bankroll $${Number(you.bankroll || 0).toFixed(2)} · max stake ${you.maxStakePct}% = $${Number(you.maxStake || 0).toFixed(2)}`;
    document.querySelectorAll("[data-ladder-pct]").forEach((btn) => {
      btn.disabled = Number(btn.dataset.ladderPct) > Number(you.maxStakePct || 2);
    });
    const slip = you.slip || {};
    document.getElementById("your-slip").innerHTML = `
      <p>Source: ${esc(slip.sourceLabel || "—")}</p>
      <p>Stake: $${Number(slip.stake || 0).toFixed(2)}</p>
      <p>Prep: 1 hour before next slate${slip.prepAtUTC ? " · " + esc(new Date(slip.prepAtUTC).toLocaleString()) : ""}</p>
      ${(slip.legs || []).map((leg) => `<div class="leg-card">${esc([leg.player, leg.line, leg.market].filter(Boolean).join(" · "))}</div>`).join("")}
    `;
    paintChoices();
  }

  document.querySelectorAll("[data-ladder-path]").forEach((btn) => btn.addEventListener("click", () => { state.ladderPath = btn.dataset.ladderPath; paintChoices(); }));
  document.querySelectorAll("[data-unit-mode]").forEach((btn) => btn.addEventListener("click", () => { state.unitMode = btn.dataset.unitMode; paintChoices(); }));
  document.querySelectorAll("[data-ladder-pct]").forEach((btn) => btn.addEventListener("click", () => { state.ladderPct = Number(btn.dataset.ladderPct) === 2 ? 2 : 1; paintChoices(); }));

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
      };
    }
    if (state.unitMode === "parlay") {
      payload.legs = [
        { player: document.getElementById("parlay-p1").value.trim(), market: document.getElementById("parlay-m1").value.trim(), line: document.getElementById("parlay-l1").value.trim() },
        { player: document.getElementById("parlay-p2").value.trim(), market: document.getElementById("parlay-m2").value.trim(), line: document.getElementById("parlay-l2").value.trim() },
      ];
    }
    const res = await api("/api/bot-hub", "POST", payload);
    const status = document.getElementById("bot-status");
    if (res.status === 401) { location.assign("/sign-in"); return; }
    status.textContent = res.ok ? "Bot paths saved. Review-only slips never place real bets." : (res.json.error || "Could not save bot paths.");
    if (res.ok) boot();
  });

  paintChoices();
  boot().catch(() => {});
})();
