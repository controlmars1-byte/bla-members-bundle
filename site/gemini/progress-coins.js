/* My Progress, connected to the Coins ledger: Bankroll, Next payout, Weekly P&L and strike.
   Reads /api/account/my-coins only. Members whose Coins account isn't open yet keep their old figures. */
(function () {
  // Play Coins shown with a dollar sign (owner, 26 Dec 2026). They have no cash value, and the Info page says so.
  const usd = (n) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2, maximumFractionDigits: 2 });
  let data = null, busy = false, last = 0;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function tile(label, value, tone) {
    const t = el("div", "ck-prog3d-tile");
    t.append(el("span", "", label), el("b", "kpi" + (tone ? " is-" + tone : ""), value));
    return t;
  }
  let king = null, queen = null, extrasLoaded = false;

  function extraBox(label, value, href, accent, testid) {
    const a = el("a", "ck-prog3d-tile ck-prog3d-extra");
    a.href = href;
    a.style.setProperty("--pt", accent);
    if (testid) a.setAttribute("data-testid", testid);
    a.append(el("span", "", label), el("b", "kpi", value));
    return a;
  }

  // Queen Alt and King Props (owner, 28 Dec 2026): the rate, then hits in green and misses in red. The same all-time figures as Top Prop Results.
  function recordBox(label, r, accent, testid) {
    const a = extraBox(label, r ? r.rate : "\u2014", "/dashboard#/?member=court-kings&view=scorecard", accent, testid);
    if (!r) return a;
    const line = el("small", "ck-prog3d-record");
    line.append(el("em", "is-hit", `${r.hits} ${r.hits === 1 ? "hit" : "hits"}`), " ", el("em", "is-miss", `${r.misses} ${r.misses === 1 ? "miss" : "misses"}`));
    a.append(line);
    return a;
  }
  const recordOf = (t, digits) => { const hits = Number(t && t.hits) || 0, misses = Number(t && t.misses) || 0; return hits + misses ? { rate: `${Number(((100 * hits) / (hits + misses)).toFixed(digits))}%`, hits, misses } : null; };

  function paintExtras(box, anchor) {
    let strip = box.querySelector(".ck-prog3d-extras");
    const key = JSON.stringify([queen, king]);
    if (strip && strip.dataset.key === key) return;
    const next = el("div", "ck-prog3d-extras");
    next.dataset.key = key;
    next.setAttribute("aria-label", "Court Kingz neon feature boxes");
    next.append(
      recordBox("Queen Alt", queen, "#ff4fb0", "prog-box-queen-alt"),
      recordBox("King Props", king, "#ffb52e", "prog-box-king-props")
    );
    if (strip) strip.replaceWith(next); else anchor.after(next);
  }

  function paint() {
    const box = document.querySelector(".ck-prog3d"), linked = data && data.progress;
    if (!box || !data) return;
    const head = box.querySelector(".ck-prog3d-head"), old = box.querySelector(".ck-prog3d-grid:not(.is-coins)");
    if (!head || !old) return;
    // Coins account not open yet: same boxes, with the member's earlier record and no open picks.
    const was = (i) => ((old.querySelectorAll(".ck-prog3d-tile > b")[i] || {}).textContent || "").replace(/(US|A)?\$/, "");
    const wasStrike = (old.querySelector(".ck-prog3d-tile.is-ring .ck-prog3d-rmeta > b") || {}).textContent || "";
    const p = linked || { nextPayout: null, open: 0, pnl: Number(was(2).replace("\u2212", "-").replace(/[+,]/g, "")) || 0, won: 0, lost: 0, strike: null, said: wasStrike };
    const st = data.stats || {}, week = Number(st.weekPnl) || 0;
    box.dataset.coins = "on";
    let grid = box.querySelector(".ck-prog3d-grid.is-coins");
    const strike = old.querySelectorAll(".ck-prog3d-tile.is-ring");
    const key = JSON.stringify([data.balance, data.inPlay, st, p]);
    if (!grid || grid.dataset.key !== key) {
      const next = el("div", "ck-prog3d-grid is-coins");
      next.dataset.key = key;
      next.append(
        tile("Bankroll", usd(data.balance)),
        tile("Next payout", p.nextPayout == null ? "\u2014" : usd(p.nextPayout), p.nextPayout == null ? "" : "pos"),
        tile("Weekly P&L", (week > 0 ? "+" : week < 0 ? "\u2212" : "") + usd(Math.abs(week)), week > 0 ? "pos" : week < 0 ? "neg" : ""),
        tile("Weekly hits", String(st.weekHits || 0), st.weekHits ? "pos" : ""),
        tile("Weekly missed", String(st.weekMissed || 0), st.weekMissed ? "neg" : ""),
        tile("My strike", st.totalStrike == null ? "\u2014" : st.totalStrike + "%"),
        tile("Bot strike", strike[1] ? strike[1].querySelector("b").textContent : "\u2014")
      );
      if (grid) grid.replaceWith(next); else head.after(next);
      grid = next;
    }
    paintExtras(box, grid);
  }
  async function loadExtras() {
    if (extrasLoaded) return;
    extrasLoaded = true;
    try {
      const wr = await fetch("/api/court-kings/week-results", { credentials: "same-origin", cache: "no-store" }).catch(() => null);
      if (wr && wr.ok) {
        const wd = await wr.json().catch(() => null);
        const s = (wd && wd.signals) || {};
        queen = recordOf(s.Queen, 0); king = recordOf(s.King, 1);
      }
      paint();
    } catch (_) {}
  }
  async function load() {
    if (busy || !document.querySelector(".ck-prog3d")) return;
    busy = true; last = Date.now();
    try {
      const r = await fetch("/api/account/my-coins", { credentials: "same-origin", cache: "no-store" });
      if (r.ok) { data = await r.json(); paint(); loadExtras(); }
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
