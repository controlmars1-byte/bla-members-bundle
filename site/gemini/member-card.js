/* Profile stat card (owner, 26 Dec 2026): weekly P&L, hits and misses, total strike rates and total P&L since joining.
   /profile shows your own. /profile?member=<id> shows another member's. Play Coins only; no email, balance or open bets. */
(function () {
  const main = document.querySelector("main.ck-profile-page-wrap");
  if (!main) return;
  const id = new URLSearchParams(location.search).get("member") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n > 0 ? "+" : n < 0 ? "\u2212" : "") + "$" + Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(n) || 0) ? 0 : 2, maximumFractionDigits: 2 });
  const tone = (n) => (n > 0 ? " is-up" : n < 0 ? " is-down" : "");
  const tile = (label, value, cls) => `<div class="ckmc-tile${cls || ""}"><span>${label}</span><b>${value}</b></div>`;
  // A basketball with the strike rate running around its rim.
  function ball(label, pct, sub) {
    const c = 2 * Math.PI * 46, on = pct == null ? 0 : c * Math.min(100, Math.max(0, pct)) / 100;
    return `<div class="ckmc-ball" role="img" aria-label="${esc(label)}: ${pct == null ? "no results yet" : pct + " percent"}, ${esc(sub)}"><svg viewBox="0 0 108 108" aria-hidden="true"><defs><radialGradient id="ckmcB" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffb35c"/><stop offset=".55" stop-color="#e2701c"/><stop offset="1" stop-color="#7a2f06"/></radialGradient></defs>
      <circle cx="54" cy="54" r="39" fill="url(#ckmcB)"/><g fill="none" stroke="#2a1204" stroke-width="2.4" opacity=".75"><path d="M15 54h78M54 15v78M27 26c15 16 15 40 0 56M81 26c-15 16-15 40 0 56"/></g>
      <circle cx="54" cy="54" r="46" fill="none" stroke="#0a1512" stroke-width="9"/><circle cx="54" cy="54" r="46" fill="none" stroke="#2bff8d" stroke-width="6" stroke-linecap="round" stroke-dasharray="${on.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 54 54)"/></svg>
      <b>${pct == null ? "\u2014" : pct + "%"}</b><span>${label}</span><small>${esc(sub)}</small></div>`;
  }
  function html(d) {
    const s = d.stats;
    return `<article class="ckmc" data-testid="member-card"><div class="ckmc-face"><i class="ckmc-shine" aria-hidden="true"></i>
      <header><span class="ck-avatar ckmc-dp" data-ckmc-dp></span><div><h1>${esc(d.displayName)}</h1><p>${d.level ? `On Ladder Level ${d.level}` : "Court Kingz member"}</p></div></header>
      <h2>This week</h2><div class="ckmc-row">${tile("Weekly P&amp;L", money(s.weekPnl), tone(s.weekPnl))}${tile("Weekly hits", s.weekHits, s.weekHits ? " is-up" : "")}${tile("Weekly missed", s.weekMissed, s.weekMissed ? " is-down" : "")}</div>
      <h2>Since the beginning</h2><div class="ckmc-balls">${ball("Total strike", s.totalStrike, `${s.hits} hit, ${s.missed} missed`)}${ball("10-level ladders", s.ladderStrike, `${s.ladderWins} of ${s.ladderRuns} completed`)}</div>
      <div class="ckmc-total${tone(s.totalPnl)}"><span>Total P&amp;L</span><b>${money(s.totalPnl)}</b></div>
      <footer>Play Coins only, no cash value</footer></div></article>`;
  }
  function tilt(card) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const face = card.querySelector(".ckmc-face");
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      face.style.setProperty("--rx", (-y * 9).toFixed(2) + "deg"); face.style.setProperty("--ry", (x * 13).toFixed(2) + "deg"); face.style.setProperty("--sx", ((x + .5) * 100).toFixed(0) + "%");
    });
    for (const ev of ["pointerleave", "pointercancel", "pointerup"]) card.addEventListener(ev, () => { face.style.removeProperty("--rx"); face.style.removeProperty("--ry"); });
  }
  (async function () {
    const box = document.createElement("div");
    box.className = "ckmc-wrap"; main.prepend(box);
    if (id) main.classList.add("ckmc-only"); // someone else's page: only their card
    const r = await fetch("/api/account/member-card" + (id ? "?id=" + encodeURIComponent(id) : ""), { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    if (!d) { box.innerHTML = id ? `<p class="ckmc-none">That member's card can't be shown right now. <a href="/leaderboard">Back to the leaderboard</a></p>` : ""; return; }
    if (d.mine) main.classList.remove("ckmc-only");
    box.innerHTML = html(d) + (d.mine ? '<p class="ckmc-none">This is the card other members see.</p>' : '<p class="ckmc-none"><a href="/leaderboard">Back to the leaderboard</a></p>');
    const dp = box.querySelector("[data-ckmc-dp]");
    if (window.CKProfile) window.CKProfile.paintAvatar(dp, d.avatar, d.displayName);
    tilt(box.querySelector(".ckmc"));
  })();
})();
