/* Signed-in Props picks: the running units tally in the Bet Slip.
   The "My Props Picks" box above My Progress was removed (owner, 29 Dec 2026). Bets are listed under BETS in My Progress. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/props");
  if (PATH !== "/dashboard" && PATH !== "/props") return;

  let book = { picks: [], unit: 10, bankroll: 500, netUnits: 0 };

  function netUnits(picks) {
    let units = 0;
    for (const pick of picks || []) {
      if (pick.result === "WON") units += (pick.units || 0) * Math.max(0, (pick.odds || 1.91) - 1);
      else if (pick.result === "LOST") units -= pick.units || 0;
    }
    return Math.round(units * 100) / 100;
  }

  let painting = false;
  let paintTimer = 0;
  let tallyObs = null;

  function isOwnPaintNode(node) {
    const el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el || !el.closest) return false;
    return Boolean(el.closest("[data-units-tally]"));
  }

  function observeTallies() {
    if (!tallyObs || !document.body) return;
    tallyObs.observe(document.body, { childList: true, subtree: true });
  }

  function paintSlipTallies() {
    if (painting) return;
    painting = true;
    try {
      if (tallyObs) tallyObs.disconnect();
      document.querySelectorAll(".cks-slip-list li, [data-testid='ck-slip-items'] > *").forEach((item) => {
        let tally = item.querySelector("[data-units-tally]");
        if (!tally) {
          tally = document.createElement("div");
          tally.setAttribute("data-units-tally", "");
          tally.style.cssText = "margin-top:6px;font-size:11px;font-weight:800;color:#34d399";
          item.appendChild(tally);
        }
        const pending = (book.picks || []).filter((p) => p.result === "PENDING");
        const pendingUnits = pending.reduce((sum, p) => sum + (Number(p.units) || 0), 0);
        const next = `Units now ${book.netUnits >= 0 ? "+" : ""}${book.netUnits.toFixed(2)} U · slip risk ${pendingUnits.toFixed(2)} U`;
        if (tally.textContent !== next) tally.textContent = next;
      });
    } finally {
      painting = false;
      observeTallies();
    }
  }

  function schedulePaint() {
    if (painting || paintTimer) return;
    paintTimer = setTimeout(() => {
      paintTimer = 0;
      paintSlipTallies();
    }, 150);
  }

  async function loadPicks() {
    const res = await fetch("/api/props/picks", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = await res.json();
    book = {
      picks: Array.isArray(data.picks) ? data.picks : [],
      unit: Number(data.unit) || 10,
      bankroll: Number(data.bankroll) || 500,
      netUnits: netUnits(data.picks),
    };
    paintSlipTallies();
  }

  // Staking lives in the Bet Slip (site/court-kings/slip-drawer.js): one place, one save, the real player and line.

  async function boot() {
    try {
      const sess = await fetch("/api/session", { credentials: "same-origin" });
      if (!sess.ok) return;
      document.documentElement.classList.add("ck-auth-on");
      await loadPicks();
      tallyObs = new MutationObserver((records) => {
        if (painting) return;
        const oursOnly = records.every((rec) => {
          if (isOwnPaintNode(rec.target)) return true;
          const added = [...(rec.addedNodes || [])];
          const removed = [...(rec.removedNodes || [])];
          return added.concat(removed).every((node) => isOwnPaintNode(node));
        });
        if (oursOnly) return;
        schedulePaint();
      });
      observeTallies();
    } catch (e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.CKPropsPicks = { refresh: () => loadPicks() };
})();
