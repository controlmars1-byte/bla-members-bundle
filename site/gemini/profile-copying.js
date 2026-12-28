/* Profile page: the members this member copies. Change what is copied, or cancel it (owner, 28 Dec 2026).
   The server saves every change; a ladder joined with Coins is only listed, because leaving it is a cash out. */
(function () {
  const box = document.getElementById("profile-copying");
  if (!box || new URLSearchParams(location.search).get("member")) return;
  const list = box.querySelector("[data-copying-list]"), status = box.querySelector("[data-copying-status]");
  const WHAT = [["pro", "Pro Bettor"], ["both", "Both"], ["ladder", "Ladder"]];
  const say = (text, err) => { status.textContent = text || ""; status.hidden = !text; status.classList.toggle("is-err", Boolean(err)); };
  const get = (url) => fetch(url, { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  async function send(body, done) {
    const buttons = box.querySelectorAll("button");
    buttons.forEach((b) => { b.disabled = true; });
    const r = await fetch("/api/ladder/follow", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r && r.ok) { await load(); say(done); return; }
    buttons.forEach((b) => { b.disabled = false; });
    say(d.error || "That did not save. Please try again.", true);
  }

  function copyRow(state) {
    const row = el("div", "ckpc-row"), who = el("p"), tabs = el("div", "ckpc-tabs"), stop = el("button", "ckpc-cancel", "Cancel copying");
    const name = state.targetName || "Member";
    who.append("Copying ", el("b", "", name));
    tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", "What to copy from " + name);
    for (const [what, label] of WHAT) {
      const b = el("button", "", label);
      b.type = "button"; b.dataset.copyWhat = what; b.setAttribute("aria-pressed", String(state.what === what));
      b.addEventListener("click", () => { if (state.what !== what) send({ action: "copy-what", what }, "Saved. You now copy " + (what === "both" ? "both their Pro Bettor and Ladder bets." : what === "pro" ? "their Pro Bettor bets only." : "their Ladder picks only.")); });
      tabs.append(b);
    }
    // Two taps, so one slip of the thumb never stops it.
    stop.type = "button"; stop.dataset.copyStop = "";
    stop.addEventListener("click", () => {
      if (stop.dataset.sure === undefined) {
        stop.dataset.sure = ""; stop.textContent = "Yes, stop copying " + name;
        setTimeout(() => { if (stop.isConnected && !stop.disabled) { delete stop.dataset.sure; stop.textContent = "Cancel copying"; } }, 5000);
        return;
      }
      send({ action: "stop-copy" }, "Cancelled. You no longer copy " + name + ".");
    });
    row.append(who, tabs, stop);
    return row;
  }
  function ladderRow(l) {
    const row = el("div", "ckpc-row"), who = el("p"), a = el("a", "", "Open Challenge Center to swap or cash out");
    who.append("On the ladder of ", el("b", "", l.target === "tiffany_ai" ? "Tiffany AI" : l.targetName || "Member"), l.myLevel ? " \u00b7 Level " + l.myLevel : "");
    a.href = "/challenge-center"; row.append(who, a);
    return row;
  }
  async function load() {
    const [state, follow] = await Promise.all([get("/api/ladder/follow?mode=member-copy"), get("/api/ladder/follow")]);
    if (!state) return;
    const copying = Boolean(state.target && state.what), rows = copying ? [copyRow(state)] : [];
    for (const l of (follow && follow.ladders) || []) if (l.target) rows.push(ladderRow(l));
    if (!copying) {
      const none = el("div", "ckpc-row"), p = el("p", "", rows.length ? "You are not copying anyone's Pro Bettor bets." : "You are not copying anyone yet."), a = el("a", "", "Find a member to copy on the Leaderboard");
      a.href = "/leaderboard"; none.append(p, a); rows.unshift(none);
    }
    list.replaceChildren(...rows);
    box.hidden = false;
    if (location.hash === "#profile-copying" && !box.dataset.shown) { box.dataset.shown = "1"; setTimeout(() => box.scrollIntoView({ behavior: "smooth", block: "center" }), 400); }
  }
  load();
})();
