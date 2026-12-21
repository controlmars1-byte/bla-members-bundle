(function () {
  const preview = window.CKLeaderboardPreview;
  const avatarSizeClass = "w-8 h-8 rounded-full";
  const TIERS = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  const BADGES = ["🥇", "🥈", "🥉"];
  const COLORS = [
    "from-amber-400 to-yellow-600",
    "from-slate-300 to-slate-500",
    "from-amber-600 to-orange-800",
    "from-emerald-400 to-teal-600",
    "from-emerald-500 to-green-700",
  ];

  function medal(rank) {
    return rank <= 3 ? BADGES[rank - 1] : "#" + rank;
  }

  function playerCell(row) {
    const name = row.displayName || row.name || "Member";
    const avatar = window.CKProfile ? window.CKProfile.avatarHtml(row.avatar, name) : name.slice(0, 2).toUpperCase();
    return `<div class="flex items-center gap-2.5">
      <div class="w-8 h-8 rounded-full bg-gradient-to-br ${COLORS[(row.rank - 1) % COLORS.length]} flex items-center justify-center text-[11px] font-black text-slate-950 shadow overflow-hidden">${avatar}</div>
      <span class="font-bold text-white">${name}</span>
    </div>`;
  }

  function renderProgress(rows) {
    const body = document.getElementById("progress-body");
    if (!body) return;
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="5" class="py-10 text-center text-slate-400">No member progress is published yet.</td></tr>`;
      return;
    }
    body.innerHTML = rows.map((row) => `
      <tr class="${row.rank === 1 ? "row-highlight" : "hover:bg-white/[0.02]"} transition-colors">
        <td class="py-3 px-4 font-extrabold ${row.rank <= 3 ? "text-amber-300" : "text-emerald-400"}">${medal(row.rank)}</td>
        <td class="py-3 px-4">${playerCell(row)}</td>
        <td class="py-3 px-4 font-bold text-white tabular-nums">${Number(row.units || 0).toFixed(2)} U · ${row.record || "0-0"}</td>
        <td class="py-3 px-4 font-semibold text-amber-300 tabular-nums">${row.bankrollProgress || "—"}</td>
        <td class="py-3 px-4 font-black text-emerald-400 tabular-nums">${row.strike == null ? "—" : row.strike + "%"}</td>
      </tr>`).join("");
  }

  function renderLadder(rows, tiffany) {
    const body = document.getElementById("leaderboard-body");
    if (!body) return;
    const list = (Array.isArray(rows) ? rows : []).filter((row) => Number(row.level) >= 10);
    const tiffanyRow = tiffany ? `
      <tr class="row-highlight">
        <td class="py-3 px-4 font-extrabold text-amber-300">AI</td>
        <td class="py-3 px-4"><span class="font-bold text-white">Tiffany_ai (AI Ladders)</span></td>
        <td class="py-3 px-4 text-slate-200 font-semibold">Level ${tiffany.level || 5} — ${tiffany.tier || "Sixth Man"}</td>
        <td class="py-3 px-4 font-bold text-white tabular-nums">Official</td>
        <td class="py-3 px-4 font-semibold text-amber-300">AI Ladder</td>
        <td class="py-3 px-4 font-black text-emerald-400">Published picks</td>
        <td class="py-3 px-4 text-right"><button type="button" class="lb-follow px-2 py-1 rounded-lg text-[11px] font-black uppercase bg-emerald-500/20 text-emerald-200 border border-emerald-400/30" data-target="tiffany_ai">Follow</button></td>
      </tr>` : "";
    if (!list.length) {
      body.innerHTML = tiffanyRow + `<tr><td colspan="7" class="py-10 text-center text-slate-400">Ladder Rankings unlock at Level 10 and rank by total amount. No member has finished the full 10-level ladder yet.</td></tr>`;
      bindFollow();
      return;
    }
    body.innerHTML = tiffanyRow + list.map((row) => {
      const level = Number(row.level) || 1;
      const tier = row.tier || TIERS[level - 1] || "Rookie";
      return `
        <tr class="${row.rank === 1 ? "row-highlight" : "hover:bg-white/[0.02]"} transition-colors">
          <td class="py-3 px-4 font-extrabold ${row.rank <= 3 ? "text-amber-300" : "text-emerald-400"}">${row.badge || medal(row.rank)}</td>
          <td class="py-3 px-4">${playerCell({ ...row, rank: row.rank })}</td>
          <td class="py-3 px-4 text-slate-200 font-semibold">Level ${level} — ${tier}${row.completedLadders ? " · " + row.completedLadders + " completed" : ""}</td>
          <td class="py-3 px-4 font-bold text-white tabular-nums">${Number(row.completedLadders || 0)} L10</td>
          <td class="py-3 px-4 font-semibold text-amber-300">${row.streak || "—"}</td>
          <td class="py-3 px-4 font-black text-emerald-400 tabular-nums">${row.payout || ("$" + Number(row.amount || 0).toFixed(2))}</td>
          <td class="py-3 px-4 text-right"><button type="button" class="lb-follow px-2 py-1 rounded-lg text-[11px] font-black uppercase bg-emerald-500/20 text-emerald-200 border border-emerald-400/30" data-target="${row.id || row.displayName}">Follow</button></td>
        </tr>`;
    }).join("");
    bindFollow();
  }

  function bindFollow() {
    document.querySelectorAll(".lb-follow").forEach((btn) => {
      btn.addEventListener("click", () => followTarget(btn.dataset.target));
    });
  }

  document.querySelectorAll("[data-board]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-board]").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-selected", on ? "true" : "false");
      });
      document.querySelectorAll("[data-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.panel !== btn.dataset.board;
      });
    });
  });

  async function followTarget(target) {
    const res = await fetch("/api/ladder/follow", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ target }),
    });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    const json = await res.json().catch(() => ({}));
    const status = document.getElementById("lb-follow-status");
    if (status) status.textContent = json.label || "Not following";
  }

  document.getElementById("lb-follow-tiffany")?.addEventListener("click", () => followTarget("tiffany_ai"));
  document.getElementById("lb-unfollow")?.addEventListener("click", async () => {
    const res = await fetch("/api/ladder/follow", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "unfollow" }),
    });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    const json = await res.json().catch(() => ({}));
    const status = document.getElementById("lb-follow-status");
    if (status) status.textContent = json.label || "Not following";
  });

  function paint(live) {
    if (!preview) return;
    preview.paintBoard({
      limit: 35,
      rocketBodyId: "full-rocket-lb",
      proBodyId: "full-pro-lb",
      liveRocket: live && (live.ladderLeaders || live.ladder),
      livePro: live && live.progress,
    });
  }

  async function loadLeaderboard() {
    try {
      const followRes = await fetch("/api/ladder/follow", { credentials: "same-origin" });
      const follow = followRes.ok ? await followRes.json() : null;
      const status = document.getElementById("lb-follow-status");
      if (status && follow) status.textContent = follow.label || "Not following";
    } catch (e) {}
    try {
      const data = await fetch("/api/public/leaderboards", { credentials: "same-origin" }).then((r) => r.json());
      paint(data);
      renderProgress(Array.isArray(data.progress) ? data.progress : []);
      renderLadder(Array.isArray(data.ladder) ? data.ladder : [], data.tiffany || null);
    } catch (e) {
      paint(null);
      renderProgress([]);
      renderLadder([], null);
    }
  }

  if (preview) preview.bindTabs(document.querySelector("[data-full-leaderboard]"));
  paint(null);
  loadLeaderboard();
  window.CKLeaderboardPage = { refresh: loadLeaderboard };
  const hookLive = () => { if (window.CKLiveRefresh) window.CKLiveRefresh.register(() => loadLeaderboard()); };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
