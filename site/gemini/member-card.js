/* Profile stat card (owner, 26 Dec 2026): weekly P&L, hits and misses, total strike rates and total P&L since joining.
   Upgraded to a 3D holographic collectible trading card with Three.js r170 spinning PBR basketballs,
   no-dash clean spheres, bigger Mega Crown Ball, and token spins that are swiped by hand.
   /profile shows your own. /profile?member=<id> shows another member's. Play Coins only; no email, balance or open bets. */
(function () {
  const main = document.querySelector("main.ck-profile-page-wrap");
  if (!main) return;
  const id = new URLSearchParams(location.search).get("member") || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n > 0 ? "+" : n < 0 ? "\u2212" : "") + "$" + Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(Number(n) || 0) ? 0 : 2, maximumFractionDigits: 2 });
  const tone = (n) => (n > 0 ? " is-up" : n < 0 ? " is-down" : "");
  const tile = (label, value, cls) => `<div class="ckmc-tile${cls || ""}"><span>${label}</span><b>${value}</b></div>`;
  let spinAudioCtx = null;
  function playSpinSound(jackpot, isBig) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      spinAudioCtx = spinAudioCtx || new Ctx();
      if (spinAudioCtx.state === "suspended") spinAudioCtx.resume().catch(() => {});
      const now = spinAudioCtx.currentTime;
      const notes = jackpot
        ? [
            { f: 784, t: 0, d: 0.1, g: 0.14, k: "triangle" },
            { f: 987.77, t: 0.08, d: 0.12, g: 0.16, k: "triangle" },
            { f: 1318.51, t: 0.16, d: 0.16, g: 0.18, k: "sine" },
            { f: 1567.98, t: 0.25, d: 0.28, g: 0.2, k: "sine" },
            { f: 2637.02, t: 0.25, d: 0.24, g: 0.09, k: "sine" },
          ]
        : isBig
        ? [
            { f: 880, t: 0, d: 0.09, g: 0.15, k: "triangle" },
            { f: 1174.66, t: 0.075, d: 0.12, g: 0.16, k: "sine" },
            { f: 1567.98, t: 0.15, d: 0.24, g: 0.18, k: "sine" },
            { f: 2349.32, t: 0.15, d: 0.18, g: 0.07, k: "sine" },
          ]
        : [
            { f: 987.77, t: 0, d: 0.085, g: 0.15, k: "triangle" },
            { f: 1318.51, t: 0.07, d: 0.22, g: 0.17, k: "sine" },
            { f: 2637.02, t: 0.07, d: 0.16, g: 0.07, k: "sine" },
          ];
      for (const n of notes) {
        const osc = spinAudioCtx.createOscillator(), amp = spinAudioCtx.createGain();
        osc.type = n.k;
        osc.frequency.setValueAtTime(n.f, now + n.t);
        amp.gain.setValueAtTime(0.0001, now + n.t);
        amp.gain.exponentialRampToValueAtTime(n.g, now + n.t + 0.012);
        amp.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
        osc.connect(amp); amp.connect(spinAudioCtx.destination);
        osc.start(now + n.t); osc.stop(now + n.t + n.d + 0.02);
      }
    } catch (_) {}
  }

  // Ensure the shared Three.js r170 spinning basketball module is loaded.
  function ensureBall3d() {
    if (window.CKNavBall3D) {
      window.CKNavBall3D.mountAll();
      return;
    }
    if (document.querySelector('script[src^="/gemini/ck-nav-ball3d.js"]')) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/gemini/ck-nav-ball3d.js?v=5";
    document.head.appendChild(script);
  }

  // A 3D spinning PBR basketball framed by a glowing beveled ring.
  // No white dash line when pct is null; right ball (idx === 1) is the larger Mega Crown Ball.
  function ball(label, pct, sub, idx, mine, spin) {
    const isBig = idx === 1;
    const which = isBig ? "big" : "small";
    const info = mine && spin ? spin[which] : null;
    const ready = info ? Math.max(0, Number(info.ready) || 0) : 0;
    const c = 2 * Math.PI * 47, on = pct == null ? 0 : c * Math.min(100, Math.max(0, pct)) / 100;
    const accent = isBig ? "gold" : pct == null ? "green" : pct >= 50 ? "green" : "red";
    const stroke = isBig ? "#ffd54f" : pct == null ? "#2bff8d" : pct >= 50 ? "#2bff8d" : "#ff5c6c";
    const dir = idx % 2 === 0 ? "1" : "-1";
    const speed = isBig ? "0.88" : "1.05";
    const pctHtml = pct == null ? "" : `<b>${pct}%</b>`;
    const readyCls = mine && info ? (ready > 0 ? " is-spin-ready" : " is-spin-locked") : "";
    let spinCtlHtml = "";
    if (mine && info) {
      const top = Number(info.max || 0).toLocaleString("en-US");
      spinCtlHtml = ready > 0
        ? `<button type="button" class="ckmc-spin-btn${isBig ? " is-mega" : ""}" data-ckmc-spin-btn="${which}" data-testid="profile-spin-${which}"><strong>${isBig ? "MEGA SPIN" : "SPIN"}${ready > 1 ? ` \u00d7${ready}` : ""}</strong><em>Up to ${top} tokens</em></button><span class="ckmc-swipe-tip" data-ckmc-say="${which}" role="status">Swipe the ball to spin it</span>`
        : `<span class="ckmc-spin-lock" data-testid="profile-spin-lock-${which}">${isBig ? `Finish Level 10 of a ladder to spin for up to ${top} tokens` : `Get 10 hits in a row to spin for up to ${top} tokens`}</span>`;
    }
    return `<div class="ckmc-ball ${isBig ? "ckmc-ball-big" : "ckmc-ball-small"}${readyCls}" data-ckmc-ball-wrap="${which}" role="region" aria-label="${esc(label)}: ${pct == null ? "no results yet" : pct + " percent"}, ${esc(sub)}">
      <div class="ckmc-ball-stage"${mine && ready > 0 ? ` data-ckmc-spin="${which}"` : ""}>
        <span class="ckmc-ball-3d" data-ck-ball3d="card-${idx}" data-ball-style="classic" data-ball-accent="${accent}" data-ball-dir="${dir}" data-ball-speed="${speed}" aria-hidden="true"></span>
        <svg class="ckmc-ball-ring" viewBox="0 0 110 110" aria-hidden="true">
          <defs>
            <linearGradient id="ckmcRim${idx}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="rgba(255,255,255,0.28)"/>
              <stop offset="1" stop-color="rgba(0,0,0,0.65)"/>
            </linearGradient>
          </defs>
          <circle cx="55" cy="55" r="47" fill="none" stroke="rgba(6,14,12,0.92)" stroke-width="10"/>
          <circle cx="55" cy="55" r="51.5" fill="none" stroke="url(#ckmcRim${idx})" stroke-width="1.4"/>
          <circle cx="55" cy="55" r="47" fill="none" stroke="${stroke}" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="${on.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 55 55)"/>
        </svg>
        ${pctHtml}
        <span class="ckmc-spin-pop" data-ckmc-pop="${which}" aria-live="polite"></span>
      </div>
      <span>${label}</span><small>${esc(sub)}</small>
      ${spinCtlHtml}
    </div>`;
  }

  function spinBarHtml(d) {
    if (!d.mine || !d.spin) return "";
    const sp = d.spin;
    const n = (sp.small?.ready || 0) + (sp.big?.ready || 0);
    return `<div class="ckmc-token-bar" data-testid="member-card-tokens">
      <a href="/challenge-center" class="ckmc-token-pill" title="View Token Leaders">\uD83E\uDE99 <b data-ckmc-token-total>${Number(sp.tokens || 0).toLocaleString("en-US")}</b> Tokens</a>
      <span class="ckmc-streak-pill" data-ckmc-waiting>${n ? `${n} ${n === 1 ? "spin" : "spins"} ready` : "No spins ready"}</span>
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
      <h2>Since the beginning</h2>
      ${spinBarHtml(d)}
      <div class="ckmc-balls">${ball("Total strike", s.totalStrike, `${s.hits} hit, ${s.missed} missed`, 0, d.mine, d.spin)}${ball("10-level ladders", s.ladderStrike, `${s.ladderWins} of ${s.ladderRuns} completed`, 1, d.mine, d.spin)}</div>
      <div class="ckmc-total${tone(s.totalPnl)}"><span>Total P&amp;L</span><b>${money(s.totalPnl)}</b></div>
      <footer>Play Coins only, no cash value \u00b7 Tokens are for fun &amp; Token Leaders</footer></div></article>`;
  }

  function tilt(card) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const face = card.querySelector(".ckmc-face");
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      const x = nx - 0.5, y = ny - 0.5;
      face.style.setProperty("--rx", (-y * 10).toFixed(2) + "deg");
      face.style.setProperty("--ry", (x * 14).toFixed(2) + "deg");
      face.style.setProperty("--sx", (nx * 100).toFixed(1) + "%");
      face.style.setProperty("--sy", (ny * 100).toFixed(1) + "%");
    });
    card.addEventListener("pointerdown", (e) => {
      if (!e.target.closest("[data-ckmc-spin],[data-ckmc-spin-btn]")) window.CKNavBall3D?.boostInside?.(card);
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

  function renderCard(box, d) {
    box.innerHTML = html(d) + (d.mine ? '<p class="ckmc-none">This is the card other members see.</p>' : '<p class="ckmc-none"><a href="/leaderboard">Back to the leaderboard</a></p>');
    const dp = box.querySelector("[data-ckmc-dp]");
    if (window.CKProfile) window.CKProfile.paintAvatar(dp, d.avatar, d.displayName);
    tilt(box.querySelector(".ckmc"));
    ensureBall3d();
  }

  // One swipe of the ball is one spin. The button does the same for a keyboard or anyone who can't swipe.
  function bindSpins(box, state) {
    let spinning = false, drag = null;
    const part = (name, which) => box.querySelector(`[data-ckmc-${name}="${which}"]`);
    const say = (which, words) => { const p = part("say", which); if (p) p.textContent = words; };
    async function spin(which, swipe, mouse) {
      if (spinning || !(state.card?.spin?.[which]?.ready > 0)) return;
      spinning = true;
      const wrap = part("ball-wrap", which);
      wrap?.classList.add("is-spinning");
      window.CKNavBall3D?.spinBurst?.(wrap);
      say(which, "Spinning\u2026");
      box.querySelectorAll("[data-ckmc-spin-btn]").forEach((b) => { b.disabled = true; });
      const [r] = await Promise.all([
        fetch("/api/account/profile-spin", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ ball: which, ...(swipe ? { swipe, mouse } : {}) }) })
          .then(async (x) => ({ ok: x.ok, d: await x.json().catch(() => null) })).catch(() => null),
        new Promise((done) => setTimeout(done, 900)),
      ]);
      wrap?.classList.remove("is-spinning");
      if (!r?.ok || !r.d?.ok) {
        spinning = false;
        box.querySelectorAll("[data-ckmc-spin-btn]").forEach((b) => { b.disabled = false; });
        say(which, r?.d?.error || "That didn't go through. Check your connection and try again.");
        return;
      }
      const won = Number(r.d.won) || 0;
      playSpinSound(which === "big", which === "big");
      state.card = { ...state.card, spin: r.d.spin };
      renderCard(box, state.card);
      const next = part("ball-wrap", which), pop = part("pop", which);
      next?.classList.add("is-won");
      setTimeout(() => next?.classList.remove("is-won"), 1600);
      if (pop) { pop.textContent = `+${won.toLocaleString("en-US")} TOKENS`; pop.classList.add("is-show"); setTimeout(() => pop.classList.remove("is-show"), 2600); }
      spinning = false;
    }
    box.addEventListener("pointerdown", (e) => {
      const st = e.target.closest(".ckmc-ball-stage[data-ckmc-spin]");
      if (!st || e.button > 0 || drag || spinning) return;
      e.preventDefault();
      try { st.setPointerCapture(e.pointerId); } catch (_) { /* the swipe still works */ }
      drag = { id: e.pointerId, which: st.dataset.ckmcSpin, at: [[e.clientX, e.clientY, e.timeStamp]] };
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const list = e.getCoalescedEvents?.();
      for (const p of list && list.length ? list : [e]) drag.at.push([p.clientX, p.clientY, p.timeStamp]);
      if (drag.at.length > 400) drag.at.splice(0, 200);
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { which, at } = drag;
      drag = null;
      if (e.type === "pointercancel") return;
      // The quickest stretch of the swipe, over at least 40 thousandths of a second so one jumpy reading doesn't count.
      let best = null, top = 0;
      for (let i = 0; i < at.length; i++) {
        let path = 0;
        for (let j = i + 1; j < at.length; j++) {
          path += Math.hypot(at[j][0] - at[j - 1][0], at[j][1] - at[j - 1][1]);
          const ms = at[j][2] - at[i][2];
          if (ms < 40) continue;
          const d = Math.hypot(at[j][0] - at[i][0], at[j][1] - at[i][1]);
          if (d >= 12 && d / ms > top) { top = d / ms; best = { d: Math.round(d), path: Math.round(path), ms: Math.round(ms) }; }
          if (ms > 160) break;
        }
      }
      if (!best) { say(which, "Swipe across the ball, then let go"); return; }
      spin(which, best, e.pointerType === "mouse");
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    box.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ckmc-spin-btn]");
      if (btn) spin(btn.dataset.ckmcSpinBtn);
    });
  }

  (async function () {
    const box = document.createElement("div");
    box.className = "ckmc-wrap"; main.prepend(box);
    if (id) main.classList.add("ckmc-only"); // someone else's page: only their card
    const r = await fetch("/api/account/member-card" + (id ? "?id=" + encodeURIComponent(id) : ""), { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    if (!d) { box.innerHTML = id ? `<p class="ckmc-none">That member's card can't be shown right now. <a href="/leaderboard">Back to the leaderboard</a></p>` : ""; return; }
    if (d.mine) main.classList.remove("ckmc-only");
    const state = { card: d };
    renderCard(box, d);
    if (d.mine) bindSpins(box, state);
  })();
})();
