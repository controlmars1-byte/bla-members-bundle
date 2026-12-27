/* Profile stat card (owner, 26 Dec 2026): weekly P&L, hits and misses, total strike rates and total P&L since joining.
   Upgraded to a 3D holographic collectible trading card with Three.js r170 spinning PBR basketballs.
   /profile shows your own. /profile?member=<id> shows another member's. Play Coins only; no email, balance or open bets. */
(function () {
  const main = document.querySelector("main.ck-profile-page-wrap");
  if (!main) return;
  const id = new URLSearchParams(location.search).get("member") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n > 0 ? "+" : n < 0 ? "\u2212" : "") + "$" + Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(n) || 0) ? 0 : 2, maximumFractionDigits: 2 });
  const tone = (n) => (n > 0 ? " is-up" : n < 0 ? " is-down" : "");
  const tile = (label, value, cls) => `<div class="ckmc-tile${cls || ""}"><span>${label}</span><b>${value}</b></div>`;

  // Ensure the shared Three.js r170 spinning basketball module is loaded.
  function ensureBall3d() {
    if (window.CKNavBall3D) {
      window.CKNavBall3D.mountAll();
      return;
    }
    if (document.querySelector('script[src^="/gemini/ck-nav-ball3d.js"]')) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/gemini/ck-nav-ball3d.js?v=2";
    document.head.appendChild(script);
  }

  // A 3D spinning PBR basketball framed by a glowing beveled strike-rate ring.
  function ball(label, pct, sub, idx) {
    const c = 2 * Math.PI * 47, on = pct == null ? 0 : c * Math.min(100, Math.max(0, pct)) / 100;
    const accent = pct == null ? "gold" : pct >= 50 ? "green" : "red";
    const stroke = pct == null ? "#f5c451" : pct >= 50 ? "#2bff8d" : "#ff5c6c";
    const dir = idx % 2 === 0 ? "1" : "-1";
    const speed = idx % 2 === 0 ? "0.95" : "0.78";
    return `<div class="ckmc-ball" role="img" aria-label="${esc(label)}: ${pct == null ? "no results yet" : pct + " percent"}, ${esc(sub)}">
      <div class="ckmc-ball-stage">
        <span class="ckmc-ball-3d" data-ck-ball3d="card-${idx}" data-ball-style="classic" data-ball-accent="${accent}" data-ball-dir="${dir}" data-ball-speed="${speed}" aria-hidden="true"></span>
        <svg class="ckmc-ball-ring" viewBox="0 0 110 110" aria-hidden="true">
          <defs>
            <linearGradient id="ckmcRim${idx}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="rgba(255,255,255,0.24)"/>
              <stop offset="1" stop-color="rgba(0,0,0,0.65)"/>
            </linearGradient>
          </defs>
          <circle cx="55" cy="55" r="47" fill="none" stroke="rgba(6,14,12,0.92)" stroke-width="10"/>
          <circle cx="55" cy="55" r="51.5" fill="none" stroke="url(#ckmcRim${idx})" stroke-width="1.4"/>
          <circle cx="55" cy="55" r="47" fill="none" stroke="${stroke}" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="${on.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 55 55)"/>
        </svg>
        <b>${pct == null ? "\u2014" : pct + "%"}</b>
      </div>
      <span>${label}</span><small>${esc(sub)}</small>
    </div>`;
  }

  function html(d) {
    const s = d.stats;
    const copiers = Math.max(0, Number(d.copiers) || 0);
    const copyText = copiers === 1 ? "1 member copying bets" : `${copiers.toLocaleString("en-US")} members copying bets`;
    return `<article class="ckmc" data-testid="member-card"><div class="ckmc-face">
      <i class="ckmc-holo" aria-hidden="true"></i>
      <i class="ckmc-shine" aria-hidden="true"></i>
      <header class="ckmc-head"><span class="ck-avatar ckmc-dp" data-ckmc-dp></span><div><span class="ckmc-edition">3D COLLECTOR CARD</span><h1>${esc(d.displayName)}</h1><p>${d.level ? `On Ladder Level ${d.level}` : "Court Kingz member"}</p><span class="ckmc-copiers" data-testid="member-card-copiers">${esc(copyText)}</span></div></header>
      <h2>This week</h2><div class="ckmc-row">${tile("Weekly P&amp;L", money(s.weekPnl), tone(s.weekPnl))}${tile("Weekly hits", s.weekHits, s.weekHits ? " is-up" : "")}${tile("Weekly missed", s.weekMissed, s.weekMissed ? " is-down" : "")}</div>
      <h2>Since the beginning</h2><div class="ckmc-balls">${ball("Total strike", s.totalStrike, `${s.hits} hit, ${s.missed} missed`, 0)}${ball("10-level ladders", s.ladderStrike, `${s.ladderWins} of ${s.ladderRuns} completed`, 1)}</div>
      <div class="ckmc-total${tone(s.totalPnl)}"><span>Total P&amp;L</span><b>${money(s.totalPnl)}</b></div>
      <footer>Play Coins only, no cash value</footer></div></article>`;
  }

  function tilt(card) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const face = card.querySelector(".ckmc-face");
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      const x = nx - 0.5, y = ny - 0.5;
      face.style.setProperty("--rx", (-y * 12).toFixed(2) + "deg");
      face.style.setProperty("--ry", (x * 16).toFixed(2) + "deg");
      face.style.setProperty("--sx", (nx * 100).toFixed(1) + "%");
      face.style.setProperty("--sy", (ny * 100).toFixed(1) + "%");
    });
    card.addEventListener("pointerdown", () => {
      window.CKNavBall3D?.boostInside?.(card);
    }, { passive: true });
    for (const ev of ["pointerleave", "pointercancel", "pointerup"]) {
      card.addEventListener(ev, () => {
        face.style.removeProperty("--rx");
        face.style.removeProperty("--ry");
        face.style.removeProperty("--sx");
        face.style.removeProperty("--sy");
      });
    }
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
    ensureBall3d();
  })();
})();
