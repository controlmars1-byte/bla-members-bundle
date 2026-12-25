/* One basketball for each Ladder Challenge the member is in, up to seven. Tap a ball to see that ladder's props.
   It shows entries the server already holds. From here you can cash a ladder out, or swap it to someone else's picks. Both take two taps. */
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
      out.push({ id: "own", name: "My own ladder", level: Number(own.level) || null, picks: ((p && p.legs) || []).map((l) => [l.player, l.side ? l.side[0].toUpperCase() + l.side.slice(1) : "", l.lineNum ?? l.line, l.market].filter((v) => v !== "" && v !== undefined && v !== null).join(" ")), odds: Number(p && p.odds) || null, status: p ? { PENDING: "Pending", HIT: "Hit", MISS: "Miss", VOID: "Void" }[p.status] || "Pending" : "Add your next pick from Props", coins: own.paid ? Number(own.stake) || 0 : 0, canCashOut: own.canCashOut === true, wins: Number(own.wins) || 0, after: Number(own.cashOutAfter) || 4, target: "own", canSwap: own.paid === true && !(own.pick && own.pick.status === "PENDING" && (own.pick.legs || []).some((l) => !(Date.parse(l.tipUTC) > Date.now()))) });
    }
    return out.slice(0, MAX);
  }
  const api = { entries, MAX };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.CKLadderBalls = api;
  if (typeof document === "undefined") return;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let list = [], open = null, people = [];
  // Swap: same level, same coins, someone else's picks from now on. Ladders you are already in are left out.
  function swapHtml(chosen) {
    const taken = new Set(list.map((e) => e.target));
    const to = [["tiffany_ai", "Tiffany AI"], ["own", "My own picks"], ...people].filter(([id]) => !taken.has(id));
    return to.length ? `<div class="lb-swap"><label for="lb-swap-to">Swap this ladder to</label><select id="lb-swap-to" data-swap-to>${to.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("")}</select><button type="button" class="lb-cash is-swap" data-swap-go>Swap</button></div>` : "";
  }
  function paint(host) {
    const chosen = list.find((e) => e.id === open);
    host.innerHTML = list.length
      ? `<div class="lb-row" role="group" aria-label="Your Ladder Challenges">${list.map((e, i) => `<button type="button" class="lb-ball" data-ball="${esc(e.id)}" aria-expanded="${e.id === open}" aria-controls="lb-panel" aria-label="Ladder ${i + 1}: ${esc(e.name)}${e.level ? ", level " + e.level : ""}"><img src="/art/ladder/balls/${i + 1}.webp" alt="" width="224" height="223"></button>`).join("")}</div>
        <div id="lb-panel" class="lb-panel" aria-live="polite" ${chosen ? "" : "hidden"}>${chosen ? `<strong>${esc(chosen.name)}${chosen.level ? ` · Level ${chosen.level}` : ""}</strong>${chosen.picks.map((p) => `<span>${esc(p)}</span>`).join("")}<small>${chosen.odds ? `Odds ${chosen.odds.toFixed(2)} · ` : ""}${esc(chosen.status)}</small>${chosen.coins ? `<small>${chosen.coins.toLocaleString("en-US", { maximumFractionDigits: 2 })} coins riding · ${chosen.canCashOut ? "You can cash out now" : `Cash out opens after ${chosen.after} hits (${chosen.wins} so far)`}</small>` : ""}${chosen.canCashOut ? `<button type="button" class="lb-cash" data-cash-out>Cash out ${chosen.coins.toLocaleString("en-US", { maximumFractionDigits: 2 })} coins</button>` : ""}${chosen.canSwap ? swapHtml(chosen) : ""}<span role="status" data-cash-note></span>` : ""}</div>`
      : `<p class="lb-empty">You're not in a Ladder Challenge yet. Join one and your first basketball appears here.</p>`;
  }
  async function load() {
    const shell = document.querySelector(".canvas-shell");
    if (!shell) return;
    let host = document.getElementById("ladder-balls");
    if (!host) {
      host = document.createElement("div"); host.id = "ladder-balls";
      shell.after(host);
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
        const swap = e.target.closest("[data-swap-go]");
        if (swap) {
          const chosen = list.find((x) => x.id === open), pick = host.querySelector("[data-swap-to]"), note = host.querySelector("[data-cash-note]");
          if (!chosen || !pick) return;
          if (swap.dataset.armed !== pick.value) { swap.dataset.armed = pick.value; swap.textContent = "Tap again to swap"; if (note) note.textContent = `You keep Level ${chosen.level} and your coins. From now on you ride ${pick.selectedOptions[0].text}.`; return; }
          swap.disabled = true;
          const r = await fetch("/api/ladder/follow", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "swap", from: chosen.target, to: pick.value }) }).catch(() => null);
          const d = r ? await r.json().catch(() => ({})) : {};
          if (r && r.ok) { open = d.to === "own" ? "own" : "follow:" + d.to; await load(); }
          else { swap.disabled = false; delete swap.dataset.armed; swap.textContent = "Swap"; if (note) note.textContent = d.error || "Could not swap. Please try again."; }
          return;
        }
        const b = e.target.closest("[data-ball]");
        if (!b) return;
        open = open === b.dataset.ball ? null : b.dataset.ball;
        paint(host);
        [...host.querySelectorAll("[data-ball]")].find((x) => x.dataset.ball === b.dataset.ball)?.focus({ preventScroll: true });
      });
    }
    const get = (u) => fetch(u, { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [follow, own, boards] = await Promise.all([get("/api/ladder/follow"), get("/api/ladder/personal?mode=member-game"), get("/api/public/leaderboards")]);
    people = ((boards && boards.ladderLeaders) || []).filter((r) => r && r.id && r.id !== "tiffany_ai" && r.id !== (follow && follow.viewer) && r.running && r.displayName).slice(0, 20).map((r) => [r.id, r.displayName]);
    if (!follow && !own) { host.hidden = true; return; } // signed out or unreachable: say nothing rather than "not in a ladder"
    host.hidden = false;
    list = entries({ follow, own: own && own.run });
    paint(host);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load); else load();
  api.refresh = load;
})(typeof window !== "undefined" ? window : globalThis);
