/* My Progress, connected to the Coins ledger: Bankroll, Next payout, P&L, strike and the balance line.
   Reads /api/account/my-coins only. Members whose Coins account isn't open yet keep their old figures. */
(function () {
  const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  let data = null, busy = false, last = 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function tile(label, value, note, tone) {
    const t = el("div", "ck-prog3d-tile");
    t.append(el("span", "", label), el("b", "kpi" + (tone ? " is-" + tone : ""), value), el("small", "ck-prog-note", note));
    return t;
  }
  function line(points) {
    const NS = "http://www.w3.org/2000/svg", w = 320, h = 90, ys = points.map((p) => p.balance), lo = Math.min(...ys), hi = Math.max(...ys);
    const at = (p, i) => (6 + i * (w - 12) / (points.length - 1)).toFixed(1) + "," + (hi === lo ? h / 2 : 8 + (hi - p.balance) * (h - 16) / (hi - lo)).toFixed(1);
    const svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "polyline");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Coin balance, from ${num(points[0].balance)} to ${num(points[points.length - 1].balance)}`);
    path.setAttribute("points", points.map(at).join(" ")); svg.append(path);
    return svg;
  }
  function paint() {
    const box = document.querySelector(".ck-prog3d"), linked = data && data.progress;
    if (!box || !data) return;
    const head = box.querySelector(".ck-prog3d-head"), old = box.querySelector(".ck-prog3d-grid:not(.is-coins)");
    if (!head || !old) return;
    // Coins account not open yet: same boxes, with the member's earlier record and no open picks.
    const was = (i) => ((old.querySelectorAll(".ck-prog3d-tile > b")[i] || {}).textContent || "").replace(/(US|A)?\$/, "");
    const wasStrike = (old.querySelector(".ck-prog3d-tile.is-ring .ck-prog3d-rmeta > b") || {}).textContent || "";
    const p = linked || { nextPayout: null, open: 0, pnl: Number(was(2).replace("\u2212", "-").replace(/[+,]/g, "")) || 0, won: 0, lost: 0, strike: null, said: wasStrike, points: [] };
    box.dataset.coins = "on";
    let grid = box.querySelector(".ck-prog3d-grid.is-coins");
    const strike = old.querySelectorAll(".ck-prog3d-tile.is-ring");
    const key = JSON.stringify([data.balance, data.inPlay, p]);
    if (!grid || grid.dataset.key !== key) {
      const next = el("div", "ck-prog3d-grid is-coins");
      next.dataset.key = key;
      next.append(
        tile("Bankroll", num(data.balance), "Coins"),
        tile("Next payout", p.nextPayout == null ? "\u2014" : num(p.nextPayout), p.nextPayout == null ? "No open picks" : "Coins if " + p.nextPick + " wins", p.nextPayout == null ? "" : "pos"),
        tile("My P&L", (p.pnl > 0 ? "+" : p.pnl < 0 ? "\u2212" : "") + num(Math.abs(p.pnl)), "Coins", p.pnl > 0 ? "pos" : p.pnl < 0 ? "neg" : ""),
        tile("My strike", p.strike == null ? (/[1-9]/.test(p.said || "") ? p.said : "\u2014") : p.strike + "%", p.strike == null && !/[1-9]/.test(p.said || "") ? "No results yet" : p.strike == null ? "So far" : p.won + " won, " + p.lost + " lost"),
        tile("Bot strike", strike[1] ? strike[1].querySelector("b").textContent : "\u2014", "Tiffany AI")
      );
      if (grid) grid.replaceWith(next); else head.after(next);
      grid = next;
    }
    const mine = box.querySelector('[data-testid="my-progress"]');
    if (mine && !mine.querySelector(".ck-coin-line") && p.points.length > 1) {
      const wrap = el("figure", "ck-coin-line");
      wrap.append(el("figcaption", "", "My Coin balance"), line(p.points));
      mine.prepend(wrap); mine.dataset.line = "on";
    }
  }
  async function load() {
    if (busy || !document.querySelector(".ck-prog3d")) return;
    busy = true; last = Date.now();
    try {
      const r = await fetch("/api/account/my-coins", { credentials: "same-origin", cache: "no-store" });
      if (r.ok) { data = await r.json(); const l = document.querySelector(".ck-coin-line"); if (l) l.remove(); paint(); }
    } catch (_) { /* the old figures stay on screen */ }
    finally { busy = false; }
  }
  window.addEventListener("ck:coins-change", load);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - last > 15000) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const box = document.querySelector(".ck-prog3d");
      if (!box) return;
      if (!data) { if (Date.now() - last > 5000) load(); return; }
      paint();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
  load();
})();
