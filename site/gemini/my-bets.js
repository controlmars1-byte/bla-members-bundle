/* My Progress > Bets: My Bets, Copy Bets and Results, read from /api/account/my-bets.
   Shows saved bets only. It never places, settles or changes one. The pictures show only when a box has no pending bets. */
(function (root) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const day = (at) => { const d = new Date(at); return isNaN(d) ? "" : d.toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Sydney" }); };
  const SAY = { HIT: "Hit", MISS: "Missed", VOID: "Void", PENDING: "Pending" };
  function rowHtml(r) {
    const play = r.type === "Copy" ? r.kind : r.type;
    const what = play === "Ladder" ? `Ladder Challenge${r.level ? ` · Level ${r.level}` : ""}` : play === "Parlay" ? `${(r.legs || []).length || 2}-leg parlay` : play || "Bet";
    const kind = r.type === "Copy" ? `${r.who || "Member"} · ${what}` : what;
    const legs = r.legs && r.legs.length ? r.legs.map((l) => `<b>${esc(l.player)}</b>${l.pick ? " " + esc(l.pick) : ""}`).join("<br>") : "Pick details were not saved";
    const facts = [r.odds ? `${r.odds.toFixed(2)}x` : "", r.stake ? `Stake ${num(r.stake)}${r.unit ? " " + r.unit : ""}` : "", r.pnl != null && r.status !== "PENDING" ? `${r.pnl > 0 ? "+" : r.pnl < 0 ? "\u2212" : ""}${num(Math.abs(r.pnl))}${r.unit ? " " + r.unit : ""}` : "", day(r.at)].filter(Boolean).join(" · ");
    return `<li class="ckmb-row" data-status="${esc(r.status)}"><span class="ckmb-main"><small>${esc(kind)}</small><span>${legs}</span><small>${esc(facts)}</small></span><span class="ckmb-side"><em>${r.cancelled ? "Cancelled" : SAY[r.status] || "Pending"}</em>${r.canCancel ? `<button type="button" class="ckmb-cancel" data-ckmb-cancel="${esc(r.id)}">Cancel bet</button>` : ""}</span></li>`;
  }
  function boxHtml(rows, empty, art) {
    if (rows.length) return `<ul class="ckmb-list">${rows.map(rowHtml).join("")}</ul>`;
    return `${art ? `<img class="ckmb-art" src="${art}" alt="" loading="lazy" decoding="async">` : ""}<p class="ckmb-empty">${esc(empty)}</p>`;
  }
  const headHtml = (title, n) => `<h3 class="mb-subhead ckmb-head">${title}${n ? `<i>${n} pending</i>` : ""}</h3>`;
  // The member being copied, and which of their bets come through.
  const COPY_WHAT = [["ladder", "Ladder only"], ["pro", "Pro Bettor only"], ["both", "Both"]];
  const copyingHtml = (c) => c ? `<div class="ckmb-what" role="group" aria-label="What to copy from ${esc(c.name)}"><p>Copying <b>${esc(c.name)}</b></p><div>${COPY_WHAT.map(([k, label]) => `<button type="button" data-ckmb-what="${k}" aria-pressed="${c.what === k}">${label}</button>`).join("")}</div></div>` : "";
  const amt = (n) => { const v = Math.abs(Number(n) || 0); return Number(v).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }); };
  const usd = (n) => (Number(n) < 0 ? "\u2212" : "") + "$" + amt(n);
  const signedUsd = (n) => (Number(n) > 0 ? "+" : Number(n) < 0 ? "\u2212" : "") + "$" + amt(n);

  // Sample down to at most max points while keeping first, last, min and max milestones.
  function sampleSeries(values, dates, max = 10) {
    if (values.length <= max) return values.map((v, i) => ({ v, at: dates[i] }));
    const out = [];
    for (let i = 0; i < max; i++) {
      const idx = Math.round((i * (values.length - 1)) / (max - 1));
      out.push({ v: values[idx], at: dates[idx] });
    }
    return out;
  }

  // 3D Isometric Bankroll Tower + Peak Range Meter for Coins balance history.
  function lineHtml(label, values, dates) {
    if (values.length < 2) return "";
    const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
    const first = values[0], last = values[values.length - 1], delta = last - first;
    const tone = delta > 0 ? "is-pos" : delta < 0 ? "is-neg" : "is-flat";
    const pctPos = Math.max(4, Math.min(100, Math.round(((last - lo) / span) * 100)));
    const pts = sampleSeries(values, dates, 10);
    const bars = pts.map((p, i) => {
      const h = Math.max(18, Math.round(18 + ((p.v - lo) / span) * 76));
      const isLast = i === pts.length - 1;
      const isPeak = p.v === hi && hi > lo;
      const barTone = isLast ? (delta < 0 ? "is-warn" : "is-live") : isPeak ? "is-peak" : "";
      return `<div class="ckmb-col ${barTone}" style="--h:${h}%" title="${esc(`${day(p.at) || "Point"}: ${usd(p.v)}`)}"><span class="ckmb-col-val">${isLast || isPeak ? esc(num(p.v)) : ""}</span><i class="ckmb-col-bar" aria-hidden="true"></i></div>`;
    }).join("");
    const aria = `${label}: from ${num(first)} to ${num(last)}, low ${num(lo)}, high ${num(hi)}`;
    return `<figure class="ckmb-chart ckmb-chart-3d ckmb-vault">
      <figcaption>
        <span class="ckmb-title">${esc(label)}</span>
        <span class="ckmb-badges">
          <b class="ckmb-hero-val">${esc(usd(last))}</b>
          <em class="ckmb-delta ${tone}">${esc(signedUsd(delta))}</em>
        </span>
      </figcaption>
      <div class="ckmb-stage" role="img" aria-label="${esc(aria)}">
        <div class="ckmb-gridlines" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="ckmb-cols">${bars}</div>
      </div>
      <div class="ckmb-meter" aria-hidden="true">
        <div class="ckmb-meter-track"><div class="ckmb-meter-fill ${tone}" style="width:${pctPos}%"></div><i class="ckmb-meter-pip" style="left:${pctPos}%"></i></div>
      </div>
      <small><span>${esc(day(dates[0]))}</span><span>Low ${esc(num(lo))} · Peak ${esc(num(hi))}</span><span>${esc(day(dates[dates.length - 1]))}</span></small>
    </figure>`;
  }

  // 3D Betting Form Tape + Per-Bet 3D P&L Waterfall (purpose-built for sports betting tracks).
  function trackHtml(settled) {
    if (!settled.length) return "";
    let net = 0, wins = 0, losses = 0, streak = 0, streakType = "";
    for (const r of settled) {
      const p = Number(r.pnl) || 0;
      net += p;
      if (p > 0 || r.status === "HIT") {
        wins++;
        streak = streakType === "W" ? streak + 1 : 1;
        streakType = "W";
      } else if (p < 0 || r.status === "MISS") {
        losses++;
        streak = streakType === "L" ? streak + 1 : 1;
        streakType = "L";
      }
    }
    const recent = settled.slice(-10);
    const maxAbs = Math.max(1, ...recent.map((r) => Math.abs(Number(r.pnl) || 0)));
    const decided = wins + losses;
    const hitPct = decided ? Math.round((wins / decided) * 100) : null;
    const netTone = net > 0 ? "is-pos" : net < 0 ? "is-neg" : "is-flat";

    const chips = recent.map((r) => {
      const p = Number(r.pnl) || 0;
      const code = p > 0 || r.status === "HIT" ? "W" : p < 0 || r.status === "MISS" ? "L" : "V";
      const cls = code === "W" ? "is-win" : code === "L" ? "is-loss" : "is-void";
      return `<span class="ckmb-chip ${cls}" title="${esc(`${code} ${signedUsd(p)} · ${day(r.at)}`)}">${code}</span>`;
    }).join("");

    const pillars = recent.map((r) => {
      const p = Number(r.pnl) || 0;
      const cls = p > 0 ? "is-up" : p < 0 ? "is-down" : "is-flat";
      const h = Math.max(20, Math.round((Math.abs(p) / maxAbs) * 84));
      return `<div class="ckmb-wf-slot ${cls}" title="${esc(`${signedUsd(p)} · ${day(r.at)}`)}">
        <div class="ckmb-wf-top">${p >= 0 ? `<span class="ckmb-wf-val">${esc(signedUsd(p))}</span><i class="ckmb-wf-bar" style="--h:${h}%"></i>` : ""}</div>
        <div class="ckmb-wf-bot">${p < 0 ? `<i class="ckmb-wf-bar" style="--h:${h}%"></i><span class="ckmb-wf-val">${esc(signedUsd(p))}</span>` : ""}</div>
      </div>`;
    }).join("");

    const streakLabel = streak >= 2 ? `${streak}${streakType} streak` : hitPct != null ? `${wins}W-${losses}L · ${hitPct}%` : `${settled.length} settled`;
    const aria = `My bets P&L: net ${signedUsd(net)}, ${wins} wins, ${losses} losses${hitPct != null ? ", " + hitPct + " percent hit rate" : ""}`;
    return `<figure class="ckmb-chart ckmb-chart-3d ckmb-track">
      <figcaption>
        <span class="ckmb-title">My bets P&amp;L</span>
        <span class="ckmb-badges">
          <b class="ckmb-hero-val ${netTone}">${esc(signedUsd(net))}</b>
          <em class="ckmb-delta ${streakType === "L" ? "is-neg" : "is-pos"}">${esc(streakLabel)}</em>
        </span>
      </figcaption>
      <div class="ckmb-form-row" aria-label="Recent bet results">
        <span class="ckmb-form-lbl">FORM</span>
        <div class="ckmb-chips">${chips}</div>
      </div>
      <div class="ckmb-wf" role="img" aria-label="${esc(aria)}">
        <i class="ckmb-wf-zero" aria-hidden="true"></i>
        <div class="ckmb-wf-cols">${pillars}</div>
      </div>
      <small><span>${esc(day(settled[0].at))}</span><span>${wins}W · ${losses}L${hitPct != null ? ` (${hitPct}%)` : ""}</span><span>${esc(day(settled[settled.length - 1].at))}</span></small>
    </figure>`;
  }

  function chartsHtml(coins, bets) {
    const points = (coins && coins.progress && coins.progress.points) || [];
    const settled = bets.done.filter((r) => r.pnl != null && r.unit === "Coins").slice().reverse();
    return lineHtml("My Coins balance", points.map((p) => p.balance), points.map((p) => p.at)) + trackHtml(settled);
  }
  // New bets from someone this member copies, each shown once on this device.
  const freshCopies = (items, seen) => (items || []).filter((i) => i && i.copied && i.unread && !seen.includes(i.id));
  const api = { rowHtml, boxHtml, lineHtml, trackHtml, chartsHtml, freshCopies, copyingHtml };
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
    put(host, "ckmb-mine", mine.length || !byHand ? headHtml("My Bets", mine.length) + boxHtml(mine, "No pending bets. Your singles, 2-leg parlays and Ladder Challenge picks show here.", "/art/hiw-illustrated-dribble.webp") : "");
    put(host, "ckmb-copy", `${headHtml("Copy Bets", bets.copy.length)}${copyingHtml(bets.copying)}${boxHtml(bets.copy, "No pending copy bets. Copy a member and their singles, 2-leg parlays and Ladder Challenge picks show here.", "/art/hiw-neon-hoop-ball.webp")}`);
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
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest && e.target.closest("[data-ckmb-what]");
    if (!btn || btn.disabled || btn.getAttribute("aria-pressed") === "true") return;
    const all = btn.parentElement.querySelectorAll("button");
    all.forEach((b) => { b.disabled = true; });
    const r = await fetch("/api/ladder/follow", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "copy-what", what: btn.dataset.ckmbWhat }) }).catch(() => null);
    all.forEach((b) => { b.disabled = false; });
    if (!r || !r.ok) { toast([{ title: "Could not change what you copy. Please try again." }], true); return; }
    window.dispatchEvent(new Event("ck:bets-change"));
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
