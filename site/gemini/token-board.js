/* Token Leaders (owner, 27 Dec 2026). Sends the site the shots a signed-in member makes, a few seconds at a time, and draws the board.
   The site works out the tokens. Tokens are for the game only: no value, and nothing to do with Play Coins. */
(function (root) {
  const KEEP = 80, esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  function rows(data) {
    const line = (r) => `<li class="${r.mine ? "is-me" : ""}">${r.rank <= 3 ? `<img src="/art/ladder/token-rank-${r.rank}.webp" alt="Number ${r.rank}" width="36" height="36">` : `<b>${r.rank}</b>`}${/^ck:/.test(r.id || "") ? `<a href="/profile?member=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : `<span>${esc(r.name)}</span>`}<strong>${num(r.tokens)}</strong></li>`;
    if (!data) return "<p>Sign in to play for a place on the board.</p>";
    if (!data.top.length) return "<p>No tokens yet. Make the first basket and take number 1.</p>";
    const out = data.me.rank && !data.top.some((r) => r.mine) ? `<p>You are number ${data.me.rank} of ${data.players} with ${num(data.me.tokens)} tokens.</p>` : "";
    return `<ol>${data.top.map(line).join("")}</ol>${out}`;
  }
  if (typeof document === "undefined") { root.CKTokenBoard = { rows }; return; }
  let box = null, signed = false, ready = false, sending = false, queue = [], timer = 0, last = null;
  function draw(data) {
    const arena = document.querySelector(".sa-arena"); if (!arena) return;
    if (!box) { box = document.createElement("section"); box.className = "tb"; box.setAttribute("aria-label", "Token leaders"); arena.append(box); }
    const html = `<div class="tb-frame">${rows(data)}</div>`; if (box.innerHTML !== html) box.innerHTML = html;
  }
  function take(data) {
    last = data; draw(data);
    // Shots still waiting to be sent are not in the site's count yet, so the court waits for them.
    if (!queue.length && !sending) root.CKStreetHoop?.adopt?.(data.me);
  }
  const read = (r) => (r && r.ok ? r.json().then((d) => (d && d.me && Array.isArray(d.top) ? d : null)).catch(() => null) : null); // anything but a full answer is no answer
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
  function note(e) {
    if (ready && !signed) return;
    queue.push(e); if (queue.length > KEEP) queue = queue.slice(-KEEP);
    if (ready) wait();
  }
  root.CKTokenBoard = { note, rows, saved: () => last && last.me };
  async function start() {
    const r = await call().catch(() => null), data = await read(r);
    signed = !!data; ready = true;
    // The first thing noted is only which game is open, so the saved count can be shown straight away.
    if (data) { last = data; draw(data); root.CKStreetHoop?.adopt?.(data.me); if (queue.length) wait(); } else { queue = []; draw(null); }
  }
  addEventListener("pagehide", () => send(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(true); });
  setInterval(async () => { if (!signed || queue.length || sending || document.visibilityState !== "visible") return; const r = await call().catch(() => null); const d = await read(r); if (d && !queue.length) take(d); }, 45000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
