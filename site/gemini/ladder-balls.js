/* One basketball for each Ladder Challenge the member is in, up to seven. Tap a ball to see that ladder's props.
   It shows entries the server already holds. From here you can cash a ladder out. Swap lives on the leaderboard rows. Both cash-out taps take two taps. */
(function (root) {
  const MAX = 7;
  const legText = (l) => [l.player, l.line, l.market].filter((v) => v !== undefined && v !== null && String(v).trim() !== "" && !/^yes$/i.test(String(v))).join(" ");
  const pickOf = (bet) => (((bet && bet.legs) || []).filter((l) => l && l.player).map(legText));

  // follow = the ladder this member follows, own = the member's own ladder. Each real entry is one ball, in the order it was joined.
  function entries({ follow, own } = {}) {
    const out = [];
    const joined = follow && Array.isArray(follow.ladders) ? follow.ladders : follow && follow.following && follow.target ? [follow] : [];
    for (const f of joined) {
      const view = f.followedLadder || {}, bet = view.pendingBet || null;
      const coins = f.entryPaid ? Number(f.coins) || 0 : 0;
      out.push({ id: "follow:" + f.target, target: f.target, name: view.sourceLabel || f.targetName || "Member", level: Number(f.myLevel || view.level || f.currentLevel) || null, picks: pickOf(bet), odds: Number(bet && bet.odds) || null, status: pickOf(bet).length ? "Pending" : "Next pick not published yet", coins, canCashOut: f.canCashOut === true && coins > 0, canSwap: f.canSwap === true, wins: Number(f.wins) || 0, after: Number(f.cashoutMinWins) || 4, joinedAt: f.joinedAt || "" });
    }
    if (own && !own.finished) {
      const p = own.pick;
      out.push({ id: "own", joinedAt: own.entryId || "", name: "My own ladder", level: Number(own.level) || null, picks: ((p && p.legs) || []).map((l) => [l.player, l.side ? l.side[0].toUpperCase() + l.side.slice(1) : "", l.lineNum ?? l.line, l.market].filter((v) => v !== "" && v !== undefined && v !== null).join(" ")), odds: Number(p && p.odds) || null, status: p ? { PENDING: "Pending", HIT: "Hit", MISS: "Miss", VOID: "Void" }[p.status] || "Pending" : "Add your next pick from Props", coins: own.paid ? Number(own.stake) || 0 : 0, canCashOut: own.canCashOut === true, wins: Number(own.wins) || 0, after: Number(own.cashOutAfter) || 4, target: "own", canSwap: own.paid === true && !(own.pick && own.pick.status === "PENDING" && (own.pick.legs || []).some((l) => !(Date.parse(l.tipUTC) > Date.now()))) });
    }
    return out.slice(0, MAX);
  }
  const api = { entries, MAX };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.CKLadderBalls = api;
  if (typeof document === "undefined") return;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let list = [], open = null, looking = null;
  // The court's basketball waits on the member's own level in the ladder they tapped last, or their first ladder.
  function seatBall() {
    if (open) looking = open;
    const at = list.find((e) => e.id === looking) || list[0];
    root.CKStreetArena?.seat?.(at && at.level, at ? `${at.id}@${at.joinedAt || ""}` : "");
    return at;
  }
  // Tiffany's ladder shows only its level, with no name in front (owner, 27 Dec 2026). A member's ladder keeps the name.
  const title = (e, name) => [e.target === "tiffany_ai" ? "" : name, e.level ? `Level ${e.level}` : ""].filter(Boolean).join(" · ") || "Your ladder";
  // The picks of the ladder on the court, always in view under it. The state is the server's own word for the entry.
  function live(e) {
    if (!e) return "";
    const state = /^hit$/i.test(e.status) ? "hit" : /^(miss|void)$/i.test(e.status) ? "miss" : "pending", word = e.picks.length ? e.status : "Waiting";
    return `<section class="lb-live" aria-label="Your live picks"><header><span>${title(e, /^ck:/.test(e.target || "") ? `<a class="lb-name" href="/profile?member=${encodeURIComponent(e.target)}">${esc(e.name)}</a>` : esc(e.name))}</span><span class="lb-pill" data-state="${state}">${esc(word)}</span></header>${e.picks.length ? `<ul>${e.picks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : `<ul><li>${esc(e.status)}</li></ul>`}</section>`;
  }
  function paint(host) {
    const chosen = list.find((e) => e.id === open);
    const near = seatBall();
    host.innerHTML = list.length
      ? `${live(near)}<div class="lb-row" role="group" aria-label="Your Ladder Challenges">${list.map((e, i) => `<button type="button" class="lb-ball" data-ball="${esc(e.id)}" aria-expanded="${e.id === open}" aria-controls="lb-panel" aria-label="Ladder ${i + 1}: ${esc(e.name)}${e.level ? ", level " + e.level : ""}"><img src="/art/ladder/balls/${i + 1}.webp" alt="" width="224" height="223"></button>`).join("")}</div>
        <div id="lb-panel" class="lb-panel" aria-live="polite" ${chosen ? "" : "hidden"}>${chosen ? `<strong>${title(chosen, esc(chosen.name))}</strong>${chosen.picks.map((p) => `<span>${esc(p)}</span>`).join("")}<small>${chosen.odds ? `Odds ${chosen.odds.toFixed(2)} · ` : ""}${esc(chosen.status)}</small>${chosen.coins ? `<small>${chosen.coins.toLocaleString("en-US", { maximumFractionDigits: 2 })} coins riding · ${chosen.canCashOut ? "You can cash out now" : `Cash out opens after ${chosen.after} hits (${chosen.wins} so far)`}</small>` : ""}${chosen.canCashOut ? `<button type="button" class="lb-cash" data-cash-out>Cash out ${chosen.coins.toLocaleString("en-US", { maximumFractionDigits: 2 })} coins</button>` : ""}<span role="status" data-cash-note></span>` : ""}</div>`
      : `<p class="lb-empty">You're not in a Ladder Challenge yet. Join one and your first basketball appears here.</p>`;
  }
  function bind(host) {
    if (host.dataset.bound) return;
    host.dataset.bound = "1";
    host.addEventListener("click", async (e) => {
      const cash = e.target.closest("[data-cash-out]");
      if (cash) {
        if (!cash.dataset.armed) { cash.dataset.armed = "1"; cash.textContent = "Tap again to cash out and end this ladder"; return; }
        cash.disabled = true;
        const own = open === "own", chosen = list.find((x) => x.id === open);
        const r = await fetch(own ? "/api/ladder/personal" : "/api/ladder/follow", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(own ? { mode: "member-game", action: "cashout" } : { action: "cashout", target: chosen.target }) }).catch(() => null);
        const d = r ? await r.json().catch(() => ({})) : {};
        if (r && r.ok) { open = null; await load(); window.dispatchEvent(new Event("ck:coins-change")); }
        else { cash.disabled = false; const note = host.querySelector("[data-cash-note]"); if (note) note.textContent = d.error || "Could not cash out. Please try again."; }
        return;
      }
      const b = e.target.closest("[data-ball]");
      if (!b) return;
      open = open === b.dataset.ball ? null : b.dataset.ball;
      paint(host);
      [...host.querySelectorAll("[data-ball]")].find((x) => x.dataset.ball === b.dataset.ball)?.focus({ preventScroll: true });
    });
  }
  async function load() {
    const shell = document.querySelector(".canvas-shell");
    if (!shell) return;
    let host = document.getElementById("ladder-balls");
    if (!host) {
      host = document.createElement("div"); host.id = "ladder-balls";
      shell.after(host);
    }
    bind(host);
    const get = (u) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [follow, own] = await Promise.all([get("/api/ladder/follow"), get("/api/ladder/personal?mode=member-game")]);
    if (!follow && !own) { host.hidden = true; return; } // signed out or unreachable: say nothing rather than "not in a ladder"
    host.hidden = false;
    list = entries({ follow, own: own && own.run });
    paint(host);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load); else load();
  // Keep the picks under the court fresh with the page's own live updates, at most once every 30 seconds, and never while a ladder is being cashed out.
  let at = Date.now();
  const follow = () => root.CKLiveRefresh?.register?.(() => { if (Date.now() - at < 30000 || document.querySelector("#ladder-balls [data-armed]")) return; at = Date.now(); return load(); });
  if (root.CKLiveRefresh) follow(); else document.addEventListener("DOMContentLoaded", follow);
  api.refresh = load;
})(typeof window !== "undefined" ? window : globalThis);
