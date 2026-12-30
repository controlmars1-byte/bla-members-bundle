/* Token Leaders and shot awards require membership. */
(function (root) {
  const KEEP = 80;
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n) => Number(n || 0).toLocaleString("en-US");

  function rows(data) {
    const line = (r) => `<li class="${r.mine ? "is-me" : ""}">${r.rank <= 3 ? `<img src="/art/ladder/token-rank-${r.rank}.webp" alt="Number ${r.rank}" width="36" height="36">` : `<b>${r.rank}</b>`}${/^ck:/.test(r.id || "") ? `<a href="/profile?member=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : `<span>${esc(r.name)}</span>`}<strong>${num(r.tokens)}</strong></li>`;
    if (!data) return '<p><a href="/sign-in">Sign in</a> to earn tokens and see your ranking.</p>';
    if (!data.top.length) return "<p>No tokens yet. Make the first basket and take number 1.</p>";
    const out = data.me.rank && !data.top.some((r) => r.mine) ? `<p>You are number ${data.me.rank} of ${data.players} with ${num(data.me.tokens)} tokens.</p>` : "";
    // Preserve server ranks, including gaps. Never fabricate 11–15 or insert the private "me" row.
    const bands = [[], [], []], seen = new Set();
    for (const r of data.top) {
      if (!Number.isInteger(r?.rank) || r.rank < 1 || r.rank > 15 || seen.has(r.rank) ||
          !Number.isSafeInteger(r.tokens) || r.tokens <= 0) continue;
      bands[Math.floor((r.rank - 1) / 5)].push(r);
      seen.add(r.rank);
    }
    if (!seen.size) return "<p>No rankings available.</p>";
    const groups = bands.map((rows, index) => {
      if (!rows.length) return "";
      rows.sort((a,b) => a.rank - b.rank);
      const range = (index * 5 + 1) + "–" + (index * 5 + 5);
      return `<div class="tb-band"><div class="tb-frame"><ol start="${rows[0].rank}" aria-label="Ranks ${range}">${rows.map(line).join("")}</ol></div></div>`;
    }).filter(Boolean);
    return `<div class="tb-ranks" data-bands="${groups.length}">${groups.join("")}</div>${out}`;
  }

  if (typeof document === "undefined") { root.CKTokenBoard = { rows }; return; }
  let box = null, signed = false, ready = false, sending = false, queue = [], timer = 0, last = null;
  function draw(data) {
    const slot = document.querySelector("[data-token-board]") || document.querySelector(".sa-arena"); if (!slot) return;
    if (!box) { box = document.createElement("section"); box.className = "tb"; box.setAttribute("aria-label", "Token leaders"); slot.append(box); }
    const content = rows(data);
    const html = content.startsWith('<div class="tb-ranks"') ? content : `<div class="tb-frame">${content}</div>`; if (box.innerHTML !== html) box.innerHTML = html;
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

  function note(e) {
    if (!signed) return;
    queue.push(e); if (queue.length > KEEP) queue = queue.slice(-KEEP);
    if (ready) wait();
  }

  root.CKTokenBoard = { note, rows, saved: () => last?.me || {tokens:0,best:0} };
  async function start() {
    const r = await call().catch(() => null), data = await read(r);
    signed = !!data; ready = true;
    if (data) {
      last = data;
      draw(data);
      root.CKStreetHoop?.adopt?.(data.me);
      if (queue.length) wait();
    } else {
      queue = [];
      draw(null);
    }
  }

  addEventListener("pagehide", () => send(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(true); });
  setInterval(async () => { if (!signed || queue.length || sending || document.visibilityState !== "visible") return; const r = await call().catch(() => null); const d = await read(r); if (d && !queue.length) take(d); }, 45000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
