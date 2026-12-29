/* Token Leaders (owner, 27 Dec 2026). Sends the site the shots a signed-in member makes, a few seconds at a time, and draws the board.
   Guests can play Straight Shot for free with no account needed, earn free tokens locally, and automatically bring those tokens over
   to their account the moment they sign up or sign in. Tokens are for the game only: no cash value, and nothing to do with Play Coins. */
(function (root) {
  const KEEP = 80;
  const GUEST_STORE_KEY = "ck_guest_free_tokens_v1";
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-US");

  function loadGuestBag() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(GUEST_STORE_KEY);
      if (!raw) return { events: [], tokens: 0, best: 0, makes: 0, clean: 0, times: 1 };
      const parsed = JSON.parse(raw);
      return {
        events: Array.isArray(parsed.events) ? parsed.events.slice(-KEEP) : [],
        tokens: Math.max(0, Math.floor(Number(parsed.tokens) || 0)),
        best: Math.max(0, Math.floor(Number(parsed.best) || 0)),
        makes: Math.max(0, Math.floor(Number(parsed.makes) || 0)),
        clean: Math.max(0, Math.floor(Number(parsed.clean) || 0)),
        times: Math.max(1, Math.floor(Number(parsed.times) || 1)),
      };
    } catch {
      return { events: [], tokens: 0, best: 0, makes: 0, clean: 0, times: 1 };
    }
  }

  function saveGuestBag(bag) {
    try {
      if (!root.localStorage) return;
      if (!bag || (!bag.events.length && !bag.tokens)) {
        root.localStorage.removeItem(GUEST_STORE_KEY);
      } else {
        root.localStorage.setItem(GUEST_STORE_KEY, JSON.stringify({ ...bag, events: (bag.events || []).slice(-KEEP) }));
      }
    } catch {}
  }

  function rows(data, guest) {
    const line = (r) => `<li class="${r.mine ? "is-me" : ""}">${r.rank <= 3 ? `<img src="/art/ladder/token-rank-${r.rank}.webp" alt="Number ${r.rank}" width="36" height="36">` : `<b>${r.rank}</b>`}${/^ck:/.test(r.id || "") ? `<a href="/profile?member=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : `<span>${esc(r.name)}</span>`}<strong>${num(r.tokens)}</strong></li>`;
    if (!data) {
      const gTokens = Math.max(0, Math.floor(Number(guest?.tokens) || 0));
      if (gTokens > 0) {
        return `<p class="tb-guest-tally" data-testid="guest-free-tokens"><b>${num(gTokens)} free tokens earned!</b> Sign up free to bring your tokens straight over to your Member Card &amp; leaderboard.</p><p class="tb-guest-links"><a href="/join">Start Free &amp; Keep Tokens</a> · <a href="/sign-in">Sign In</a></p>`;
      }
      return `<p>Play Straight Shot free — no account needed! Earn free tokens now and bring them straight over to your account when you sign up. <a href="/join">Start Free</a></p>`;
    }
    if (!data.top.length) return "<p>No tokens yet. Make the first basket and take number 1.</p>";
    const out = data.me.rank && !data.top.some((r) => r.mine) ? `<p>You are number ${data.me.rank} of ${data.players} with ${num(data.me.tokens)} tokens.</p>` : "";
    return `<ol>${data.top.map(line).join("")}</ol>${out}`;
  }

  if (typeof document === "undefined") { root.CKTokenBoard = { rows }; return; }
  let box = null, signed = false, ready = false, sending = false, queue = [], timer = 0, last = null;
  let guestBag = loadGuestBag();

  function draw(data) {
    const slot = document.querySelector("[data-token-board]") || document.querySelector(".sa-arena"); if (!slot) return;
    if (!box) { box = document.createElement("section"); box.className = "tb"; box.setAttribute("aria-label", "Token leaders"); slot.append(box); }
    const html = `<div class="tb-frame">${rows(data, guestBag)}</div>`; if (box.innerHTML !== html) box.innerHTML = html;
  }

  function take(data) {
    last = data; draw(data);
    // Shots still waiting to be sent are not in the site's count yet, so the court waits for them.
    if (!queue.length && !sending) root.CKStreetHoop?.adopt?.(data.me);
  }

  const read = (r) => (r && r.ok ? r.json().then((d) => (d && d.me && Array.isArray(d.top) ? d : null)).catch(() => null) : null);
  const call = (init) => fetch("/api/ladder/tokens", { credentials: "same-origin", cache: "no-store", ...init });

  async function send(leaving) {
    clearTimeout(timer); timer = 0;
    if (!signed || sending || !queue.length) return;
    const events = queue; queue = []; sending = true;
    try {
      const r = await call({ method: "POST", keepalive: !!leaving, headers: { "content-type": "application/json" }, body: JSON.stringify({ events }) });
      sending = false;
      if (r.ok) { const d = await read(r); if (d) take(d); } else if (r.status === 401 || r.status === 403) signed = false; else if (r.status >= 500) queue = events.concat(queue).slice(-KEEP);
    } catch { sending = false; queue = events.concat(queue).slice(-KEEP); }
    if (queue.length) wait();
  }

  const wait = () => { if (!timer) timer = setTimeout(() => send(), 5000); };

  function recordGuestEvent(e) {
    if (!Array.isArray(e)) return;
    const [type, kind] = e;
    if (type === "s" && typeof kind === "string") {
      if (!guestBag.events.length) guestBag.events.push(["g", 1, ""]);
      guestBag.events.push(["s", kind]);
      if (guestBag.events.length > KEEP) guestBag.events = [["g", 1, ""], ...guestBag.events.slice(-(KEEP - 1))];
      const H = root.CKStreetHoop;
      if (H && typeof H.count === "function") {
        const after = H.count(guestBag, kind, { fire: false, fixed: 0 });
        guestBag.tokens = after.tokens;
        guestBag.best = after.best;
        guestBag.makes = after.makes;
        guestBag.clean = after.clean;
        guestBag.times = after.times;
      } else if (kind === "swish" || kind === "roll") {
        guestBag.tokens += 10;
      }
      saveGuestBag(guestBag);
      draw(null);
      root.CKStreetHoop?.adopt?.({ tokens: guestBag.tokens, best: guestBag.best });
    }
  }

  function note(e) {
    if (ready && !signed) {
      recordGuestEvent(e);
      return;
    }
    queue.push(e); if (queue.length > KEEP) queue = queue.slice(-KEEP);
    if (ready) wait();
  }

  async function carryOverGuestTokens() {
    const saved = loadGuestBag();
    if (!saved.events.length) return;
    const events = saved.events.slice(-KEEP);
    saveGuestBag(null);
    guestBag = { events: [], tokens: 0, best: 0, makes: 0, clean: 0, times: 1 };
    queue = events.concat(queue).slice(-KEEP);
    await send(false);
  }

  root.CKTokenBoard = { note, rows, saved: () => (last && last.me) || { tokens: guestBag.tokens, best: guestBag.best }, guestTokens: () => guestBag.tokens };

  async function start() {
    const r = await call().catch(() => null), data = await read(r);
    signed = !!data; ready = true;
    if (data) {
      last = data;
      draw(data);
      root.CKStreetHoop?.adopt?.(data.me);
      await carryOverGuestTokens();
      if (queue.length) wait();
    } else {
      queue = [];
      guestBag = loadGuestBag();
      draw(null);
      if (guestBag.tokens > 0) root.CKStreetHoop?.adopt?.({ tokens: guestBag.tokens, best: guestBag.best });
    }
  }

  addEventListener("pagehide", () => send(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(true); });
  setInterval(async () => { if (!signed || queue.length || sending || document.visibilityState !== "visible") return; const r = await call().catch(() => null); const d = await read(r); if (d && !queue.length) take(d); }, 45000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
