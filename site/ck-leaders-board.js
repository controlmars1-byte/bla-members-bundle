/* Live NBA Leaderboard + 10-Level Ladder Rankings on the Court Kingz Leaders page. */
(function () {
  const TIERS = ["Rookie", "Prospect", "Rising Star", "Starter", "Sixth Man", "All-Star", "Franchise", "Superstar", "MVP", "Legend"];
  const DESIGN_LEADERS = [
    { rank: 1, name: "DunkMaster_99", badge: "🥇", level: 9, tier: "MVP", points: 32450, streak: "12W Streak", payout: "$5,740.00", color: "linear-gradient(135deg,#fbbf24,#ca8a04)" },
    { rank: 2, name: "CurryCooks", badge: "🥈", level: 8, tier: "Superstar", points: 28120, streak: "9W Streak", payout: "$3,250.00", color: "linear-gradient(135deg,#cbd5e1,#64748b)" },
    { rank: 3, name: "BallerPro_23", badge: "🥉", level: 7, tier: "Franchise", points: 25900, streak: "7W Streak", payout: "$2,180.00", color: "linear-gradient(135deg,#d97706,#9a3412)" },
    { rank: 4, name: "CourtGeneral", badge: "#4", level: 6, tier: "All-Star", points: 21800, streak: "6W Streak", payout: "$1,500.00", color: "linear-gradient(135deg,#34d399,#0f766e)" },
    { rank: 5, name: "HoopsKing_06", badge: "#5", level: 5, tier: "Sixth Man", points: 19420, streak: "5W Streak", payout: "$1,040.00", color: "linear-gradient(135deg,#10b981,#15803d)" },
  ];

  let rows = DESIGN_LEADERS.slice();
  let loaded = false;

  function pathName() {
    return location.pathname.replace(/\/+$/, "") || "/";
  }

  function isDedicatedLeadersPage() {
    const path = pathName();
    return path === "/leaderboard" || path === "/leaders" || path === "/leaderboard.html";
  }

  function isLeadersView() {
    const hash = location.hash || "";
    return isDedicatedLeadersPage() || /member=leaderboard/.test(hash);
  }

  function ensureLeadersHash() {
    return;
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function renderRows() {
    return rows.map((row) => `<tr>
      <td class="ck-nba-rank">${esc(row.badge)}</td>
      <td>
        <div class="ck-nba-player">
          <div class="ck-nba-avatar" style="background:${row.color}">${esc(String(row.name).slice(0, 2).toUpperCase())}</div>
          <span>${esc(row.name)}</span>
        </div>
      </td>
      <td>Level ${esc(row.level)} — ${esc(row.tier)}</td>
      <td>${Number(row.points || 0).toLocaleString()} pts</td>
      <td class="ck-nba-streak">${esc(row.streak)}</td>
      <td class="ck-nba-payout">${esc(row.payout)}</td>
    </tr>`).join("");
  }

  function boardHtml() {
    return `<section class="ck-nba-leaders glass-card" id="ck-nba-leaders-page" data-testid="leaders-nba-leaderboard">
      <div class="ck-nba-leaders-head">
        <div>
          <span class="ck-nba-gold-dot"></span>
          <h2>Live NBA Leaderboard</h2>
        </div>
        <p>Your live climb updates your row highlight in real time</p>
      </div>
      <div class="ck-nba-rankings">
        <h3>10-Level Ladder Rankings</h3>
        <div class="ck-nba-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Current Level</th>
                <th>Points</th>
                <th>Win Streak</th>
                <th>Est. Payout</th>
              </tr>
            </thead>
            <tbody data-nba-leaders-body>${renderRows()}</tbody>
          </table>
        </div>
      </div>
    </section>`;
  }

  function paint() {
    const body = document.querySelector("[data-nba-leaders-body]");
    if (body) body.innerHTML = renderRows();
  }

  function mergeLive(data) {
    const next = DESIGN_LEADERS.map((row) => ({ ...row }));
    const boards = Array.isArray(data && data.leaderboards) ? data.leaderboards : [];
    const members = boards.find((board) => board && board.id === "members");
    const extras = Array.isArray(members && members.rows) ? members.rows : [];
    extras.forEach((row, i) => {
      if (/AI Watching/i.test(row && row.name || "")) return;
      const level = Math.max(1, Math.min(10, Number(row.level) || 1));
      next.push({
        rank: next.length + 1,
        name: row.name || "Member",
        badge: `#${next.length + 1}`,
        level,
        tier: TIERS[level - 1],
        points: 12000 - i * 350,
        streak: `${Math.max(1, level - 1)}W Streak`,
        payout: `$${(420 + level * 80).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        color: "linear-gradient(135deg,#34d399,#0f766e)",
      });
    });
    next.sort((a, b) => b.level - a.level || a.rank - b.rank);
    next.forEach((row, idx) => {
      row.rank = idx + 1;
      row.badge = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
    });
    rows = next;
    paint();
  }

  async function loadLive() {
    if (loaded) return;
    loaded = true;
    try {
      const res = await fetch("/api/public/challenge", { credentials: "same-origin" });
      if (res.ok) mergeLive(await res.json());
    } catch (e) {}
  }

  function mount() {
    ensureLeadersHash();
    const existing = document.getElementById("ck-nba-leaders-page");
    if (!isLeadersView()) {
      if (existing) existing.remove();
      return;
    }
    const host = document.querySelector(".mb-main") || document.querySelector("[data-testid='boost-leaderboard']")?.parentElement || document.getElementById("main") || document.getElementById("root");
    if (!host) return;
    if (existing && (host.contains(existing) || isDedicatedLeadersPage())) {
      paint();
      loadLive();
      return;
    }
    if (existing) existing.remove();
    const wrap = document.createElement("div");
    wrap.innerHTML = boardHtml();
    const board = wrap.firstElementChild;
    const boost = host.querySelector("[data-testid='boost-leaderboard']");
    if (boost) host.insertBefore(board, boost);
    else host.insertBefore(board, host.firstChild);
    loadLive();
  }

  let ticking = false;
  const tick = () => {
    if (ticking) return;
    ticking = true;
    obs.disconnect();
    try { mount(); } finally {
      ticking = false;
      obs.observe(document.documentElement, { childList: true, subtree: true });
    }
  };
  const obs = new MutationObserver(() => {
    if (!ticking) tick();
  });

  window.addEventListener("hashchange", tick);
  window.addEventListener("popstate", tick);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tick);
  else tick();
})();
