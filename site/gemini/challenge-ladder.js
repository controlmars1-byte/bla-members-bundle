(function () {
  const lastThreeEl = document.getElementById("tiffany-last-three");
  const pendingEl = document.getElementById("tiffany-pending");
  const followStatus = document.getElementById("follow-status");
  const followStake = document.getElementById("follow-stake");
  const memberSelect = document.getElementById("follow-member");
  const allowCopy = document.getElementById("allow-copy");
  const autoPrepare = document.getElementById("auto-prepare");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function cardHtml(card) {
    const legs = (card.legs || []).map((leg) => {
      const label = [leg.player, leg.line, leg.market].filter(Boolean).join(" · ");
      const meta = [leg.game, leg.odds ? Number(leg.odds).toFixed(2) : null, leg.book, leg.availability].filter(Boolean).join(" · ");
      return `<div class="rounded-lg bg-slate-950/70 border border-emerald-400/20 px-3 py-2">
        <div class="font-bold text-white">${esc(label || (card.labels || []).join(" + "))}</div>
        <div class="text-[11px] text-emerald-200">${esc(meta)}</div>
      </div>`;
    }).join("");
    const title = `Day ${card.day || "—"} · ${card.date || "Published"} · ${card.result || "PENDING"}${card.statResult ? " · " + card.statResult : ""}`;
    return `<div class="rounded-xl border border-amber-400/25 bg-emerald-950/40 p-3">
      <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-200">${esc(title)}</div>
      <div class="text-[12px] text-white mt-1">${esc(card.game || "")}</div>
      <div class="mt-2 flex flex-col gap-1.5">${legs || `<div class="text-white">${esc((card.labels || []).join(" + ") || "No published legs")}</div>`}</div>
      ${card.note ? `<p class="text-[11px] text-white mt-2">${esc(card.note)}</p>` : ""}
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

  function selectedPct() {
    const input = document.getElementById("entry-input");
    return Number(input && input.value) === 2 ? 2 : 1;
  }

  function paintFollow(follow) {
    if (followStatus) followStatus.textContent = follow.label || "Not following";
    if (followStake) {
      followStake.textContent = follow.following
        ? `Auto-calculated stake: ${follow.stakePct}% of port = $${Number(follow.stake || 0).toFixed(2)}`
        : "Choose Tiffany_ai or a ranked member, then 1% or 2% of your port.";
    }
    if (autoPrepare) autoPrepare.checked = follow.autoPrepare !== false;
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

  async function refreshMemberOptions() {
    if (!memberSelect) return;
    const boards = await json("/api/public/leaderboards");
    const rows = Array.isArray(boards.json.ladder) ? boards.json.ladder : [];
    memberSelect.innerHTML = `<option value="">Select a ranked member</option>` + rows
      .filter((row) => row.followable !== false && Number(row.level) >= 10)
      .map((row) => `<option value="${esc(row.id || row.displayName)}">${esc(row.displayName)} · Level ${row.level}</option>`)
      .join("");
  }

  async function boot() {
    const official = await json("/api/ladder/official");
    if (official.ok) {
      renderCards(lastThreeEl, official.json.lastThreeProps, "No published Ai_Tiffany ladder props yet.");
      renderCards(pendingEl, official.json.pendingPicks, "No pending Ai_Tiffany ladder picks.");
    }
    await refreshMemberOptions();
    const session = await json("/api/session");
    if (!session.ok) return;
    const follow = await json("/api/ladder/follow");
    if (follow.ok) paintFollow(follow.json);
    const personal = await json("/api/ladder/personal");
    if (personal.ok && allowCopy) allowCopy.checked = !!personal.json.allowCopy;
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  }

  document.getElementById("btn-follow-tiffany")?.addEventListener("click", async () => {
    const res = await json("/api/ladder/follow", "POST", { target: "tiffany_ai", stakePct: selectedPct(), autoPrepare: autoPrepare ? autoPrepare.checked : true });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow Tiffany_ai."); return; }
    paintFollow(res.json);
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  });

  document.getElementById("btn-follow-member")?.addEventListener("click", async () => {
    const target = memberSelect && memberSelect.value;
    if (!target) return;
    const res = await json("/api/ladder/follow", "POST", { target, stakePct: selectedPct(), autoPrepare: autoPrepare ? autoPrepare.checked : true });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow that member."); return; }
    paintFollow(res.json);
    const slip = await json("/api/ladder/auto-slip");
    if (slip.ok) paintSlip(slip.json);
  });

  document.getElementById("btn-unfollow")?.addEventListener("click", async () => {
    const res = await json("/api/ladder/follow", "POST", { action: "unfollow" });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (res.ok) paintFollow(res.json);
  });

  allowCopy?.addEventListener("change", async () => {
    const res = await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: allowCopy.checked });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok && res.status === 409) {
      await json("/api/ladder/personal", "POST", { action: "start", stakePct: selectedPct() });
      await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: allowCopy.checked });
    }
  });

  autoPrepare?.addEventListener("change", async () => {
    const follow = await json("/api/ladder/follow");
    if (!follow.ok || !follow.json.following) return;
    await json("/api/ladder/follow", "POST", { target: follow.json.target, stakePct: follow.json.stakePct || selectedPct(), autoPrepare: autoPrepare.checked });
  });

  boot().catch(() => {});
})();
