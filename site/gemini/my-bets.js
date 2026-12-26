/* My Progress > Charts & Bets: My Bets, Copy Bets and Results, read from /api/account/my-bets.
   Shows saved bets only. It never places, settles or changes one. The pictures show only when a box has no pending bets. */
(function (root) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const day = (at) => { const d = new Date(at); return isNaN(d) ? "" : d.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Sydney" }); };
  const SAY = { HIT: "Hit", MISS: "Missed", VOID: "Void", PENDING: "Pending" };
  function rowHtml(r) {
    const kind = r.type === "Copy" ? `Copy · ${r.who || "Member"}${r.level ? ` · Day ${r.level}` : ""}` : r.type === "Ladder" ? `Ladder Challenge${r.level ? ` · Level ${r.level}` : ""}` : r.type;
    const legs = r.legs && r.legs.length ? r.legs.map((l) => `<b>${esc(l.player)}</b>${l.pick ? " " + esc(l.pick) : ""}`).join("<br>") : "Pick details were not saved";
    const facts = [r.odds ? `${r.odds.toFixed(2)}x` : "", r.stake ? `Stake ${num(r.stake)}${r.unit ? " " + r.unit : ""}` : "", r.pnl != null && r.status !== "PENDING" ? `${r.pnl > 0 ? "+" : r.pnl < 0 ? "\u2212" : ""}${num(Math.abs(r.pnl))}${r.unit ? " " + r.unit : ""}` : "", day(r.at)].filter(Boolean).join(" · ");
    return `<li class="ckmb-row" data-status="${esc(r.status)}"><span class="ckmb-main"><small>${esc(kind)}</small><span>${legs}</span><small>${esc(facts)}</small></span><span class="ckmb-side"><em>${r.cancelled ? "Cancelled" : SAY[r.status] || "Pending"}</em>${r.canCancel ? `<button type="button" class="ckmb-cancel" data-ckmb-cancel="${esc(r.id)}">Cancel bet</button>` : ""}</span></li>`;
  }
  function boxHtml(rows, empty, art) {
    if (rows.length) return `<ul class="ckmb-list">${rows.map(rowHtml).join("")}</ul>`;
    return `${art ? `<img class="ckmb-art" src="${art}" alt="" loading="lazy" decoding="async">` : ""}<p class="ckmb-empty">${esc(empty)}</p>`;
  }
  // One line over the member's own saved Coins balances. Fewer than two points is not a chart.
  function lineHtml(label, values, dates) {
    if (values.length < 2) return "";
    const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
    const pts = values.map((v, i) => `${(6 + 288 * i / (values.length - 1)).toFixed(1)},${(78 - 66 * (v - lo) / span).toFixed(1)}`).join(" ");
    return `<figure class="ckmb-chart"><figcaption>${esc(label)} <b>${num(values[values.length - 1])}</b></figcaption><svg viewBox="0 0 300 86" preserveAspectRatio="none" role="img" aria-label="${esc(`${label}: from ${num(values[0])} to ${num(values[values.length - 1])}, low ${num(lo)}, high ${num(hi)}`)}"><polyline points="${pts}"/></svg><small><span>${esc(day(dates[0]))}</span><span>Low ${num(lo)} · High ${num(hi)}</span><span>${esc(day(dates[dates.length - 1]))}</span></small></figure>`;
  }
  function chartsHtml(coins, bets) {
    const points = (coins && coins.progress && coins.progress.points) || [];
    const settled = bets.done.filter((r) => r.pnl != null && r.unit === "Coins").slice().reverse();
    let sum = 0;
    const run = settled.map((r) => (sum += r.pnl));
    return lineHtml("My Coins balance", points.map((p) => p.balance), points.map((p) => p.at)) + (run.length ? lineHtml("My bets P&L", [0, ...run], [settled[0].at, ...settled.map((r) => r.at)]) : "");
  }
  // New bets from someone this member copies, each shown once on this device.
  const freshCopies = (items, seen) => (items || []).filter((i) => i && i.copied && i.unread && !seen.includes(i.id));
  const api = { rowHtml, boxHtml, lineHtml, chartsHtml, freshCopies };
  if (!root.document) { root.CKMyBets = api; return; }

  let bets = null, coins = null, busy = false, last = 0;
  const get = (p) => fetch("/api/account/" + p, { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  function put(host, cls, html) {
    let el = host.querySelector(":scope > ." + cls);
    if (!el) { el = document.createElement("section"); el.className = "ckmb " + cls; host.append(el); }
    if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
  }
  function paint() {
    const host = document.getElementById("bla-mybets");
    if (!host || !bets) return;
    host.classList.add("ckmb-on");
    // Bets typed in by hand keep their Won / Lost / Void buttons in the older table, so they are not listed twice.
    const byHand = !!host.querySelector("[data-testid='my-bets'] .mb-pend, #my-bets .mb-pend, table .mb-pend");
    host.classList.toggle("ckmb-hand", byHand);
    host.classList.toggle("ckmb-multis", !!host.querySelector(".mm-list"));
    const mine = byHand ? bets.mine.filter((r) => !r.manual) : bets.mine;
    put(host, "ckmb-mine", mine.length || !byHand ? boxHtml(mine, "No pending bets.", "/art/hiw-illustrated-dribble.webp") : "");
    put(host, "ckmb-copy", `<h3 class="mb-subhead">Copy bets</h3>${boxHtml(bets.copy, "No pending copy bets.", "/art/hiw-neon-hoop-ball.webp")}`);
    put(host, "ckmb-done", `<h3 class="mb-subhead">Results</h3>${boxHtml(bets.done, "Hits and misses show here after the game.", "")}<p class="ckmb-empty">Play Coins only. This site never places bets.</p>`);
    const drawer = host.parentElement, charts = drawer && coins && coins.linked ? chartsHtml(coins, bets) : "";
    if (!drawer) return;
    drawer.classList.toggle("ckmb-has-charts", !!charts);
    let c = drawer.querySelector(":scope > .ckmb-charts");
    if (charts && !c) { c = document.createElement("div"); c.className = "ckmb-charts"; host.before(c); }
    if (c && c.dataset.html !== charts) { c.dataset.html = charts; c.innerHTML = charts; }
  }
  async function load() {
    if (busy || !document.getElementById("bla-mybets")) return;
    busy = true; last = Date.now();
    const [b, c] = await Promise.all([get("my-bets"), get("my-coins")]);
    busy = false;
    if (b && Array.isArray(b.mine)) bets = b;
    if (c) coins = c;
    paint();
  }
  for (const ev of ["ck:coins-change", "ck:bets-change"]) window.addEventListener(ev, () => { last = 0; load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!document.getElementById("bla-mybets")) return;
      if (bets) paint();
      if (Date.now() - last > (bets ? 30000 : 5000)) load();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
  load();

  // The alert: "Sam placed a bet. Check your Copy Bets." The app's own bell also lists it and sends the phone alert when alerts are on.
  const SEEN = "ck.copybets.seen";
  function toast(items, own) {
    let box = document.getElementById("ckmb-toast");
    if (!box) { box = document.createElement("div"); box.id = "ckmb-toast"; box.setAttribute("role", "status"); document.body.append(box); }
    const more = items.length > 1 ? ` (and ${items.length - 1} more)` : "", ask = typeof Notification !== "undefined" && Notification.permission === "default";
    box.innerHTML = `<p>${esc(items[0].title)}${more}</p><div>${own ? "" : '<button type="button" data-ckmb="see">See Copy Bets</button>'}${ask ? '<button type="button" data-ckmb="alerts">Turn on alerts</button>' : ""}<button type="button" data-ckmb="close" aria-label="Close">\u2715</button></div>`;
    box.hidden = false;
  }
  // Two taps: Cancel bet, then Yes, cancel. The server refuses once the game has started.
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest && e.target.closest("[data-ckmb-cancel]");
    if (!btn || btn.disabled) return;
    if (btn.dataset.sure !== "1") {
      btn.dataset.sure = "1"; btn.textContent = "Yes, cancel it";
      setTimeout(() => { if (btn.isConnected && !btn.disabled) { delete btn.dataset.sure; btn.textContent = "Cancel bet"; } }, 5000);
      return;
    }
    btn.disabled = true; btn.textContent = "Cancelling\u2026";
    let title = "Could not cancel that bet. Please try again.";
    try {
      const r = await fetch("/api/account/cancel-bet", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: btn.dataset.ckmbCancel }) });
      const d = await r.json().catch(() => ({}));
      title = r.ok ? d.message : d.error || title;
    } catch (_) { /* the message above is shown */ }
    btn.disabled = false; delete btn.dataset.sure; btn.textContent = "Cancel bet";
    toast([{ title }], true);
    window.dispatchEvent(new Event("ck:coins-change"));
  });
  async function alertsOn() {
    try {
      if (navigator.serviceWorker) await navigator.serviceWorker.register("/bla-notify-sw.js", { scope: "/bla-notify/" }).catch(() => null);
      if (await Notification.requestPermission() === "granted") localStorage.setItem("bla.nf.device", "1");
    } catch (_) { /* alerts stay off */ }
  }
  document.addEventListener("click", (e) => {
    const act = e.target.closest && e.target.closest("[data-ckmb]"), box = document.getElementById("ckmb-toast");
    if (!act || !box) return;
    if (act.dataset.ckmb === "alerts") { act.remove(); alertsOn(); return; }
    box.hidden = true;
    if (act.dataset.ckmb !== "see") return;
    window.dispatchEvent(new Event("ck:progress-open"));
    let tries = 0;
    const go = setInterval(() => { const at = document.querySelector(".ckmb-copy"); if (at) at.scrollIntoView({ behavior: "smooth", block: "center" }); if (at || ++tries > 20) clearInterval(go); }, 200);
  });
  async function check() {
    if (document.hidden || !document.querySelector(".ck-prog3d")) return;
    const r = await fetch("/api/notifications", { credentials: "same-origin", cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r) return;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem(SEEN) || "[]"); } catch (_) { /* first time */ }
    if (!Array.isArray(seen)) seen = [];
    const fresh = freshCopies(r.items, seen);
    if (!fresh.length) return;
    try { localStorage.setItem(SEEN, JSON.stringify([...seen, ...fresh.map((i) => i.id)].slice(-60))); } catch (_) { /* shown again next time */ }
    toast(fresh);
    last = 0; load();
  }
  setTimeout(check, 4000);
  setInterval(check, 60000);
})(typeof window !== "undefined" ? window : globalThis);
