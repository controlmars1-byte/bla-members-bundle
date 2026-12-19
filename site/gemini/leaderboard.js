(function () {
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

  function renderLadder(rows) {
    const body = document.getElementById("leaderboard-body");
    const list = (rows || []).filter((row) => Number(row.completedLadders) >= 1 && Number(row.level) >= 10);
    if (!list.length) {
      body.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400">Ladder Rankings unlock after a member completes Level 10. No member has finished the full 10-level ladder yet.</td></tr>`;
      return;
    }
    body.innerHTML = list.map((row) => {
      const level = 10;
      const tier = row.tier || "Legend";
      return `
        <tr class="${row.rank === 1 ? "row-highlight" : "hover:bg-white/[0.02]"} transition-colors">
          <td class="py-3 px-4 font-extrabold ${row.rank <= 3 ? "text-amber-300" : "text-emerald-400"}">${row.badge || medal(row.rank)}</td>
          <td class="py-3 px-4">${playerCell({ ...row, rank: row.rank })}</td>
          <td class="py-3 px-4 text-slate-200 font-semibold">Level ${level} — ${tier} · ${row.completedLadders} completed</td>
          <td class="py-3 px-4 font-bold text-white tabular-nums">${Number(row.points || 0).toLocaleString()} pts</td>
          <td class="py-3 px-4 font-semibold text-amber-300">${row.streak || "—"}</td>
          <td class="py-3 px-4 font-black text-emerald-400 text-right tabular-nums">${row.payout || "—"}</td>
        </tr>`;
    }).join("");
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

  fetch("/api/public/leaderboards", { credentials: "same-origin" })
    .then((r) => r.json())
    .then((data) => {
      renderProgress(Array.isArray(data.progress) ? data.progress : []);
      renderLadder(Array.isArray(data.ladder) ? data.ladder : []);
    })
    .catch(() => {
      renderProgress([]);
      renderLadder([]);
    });
})();
