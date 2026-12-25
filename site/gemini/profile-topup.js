/* Profile page: top up play Coins. Up to 10,000 on a monthly or trial plan, no limit on a yearly plan.
   The server decides everything (plan limit, payment, credit); this only shows it. */
(function () {
  const box = document.getElementById("profile-topup");
  if (!box) return;
  const $ = (n) => box.querySelector("[data-topup-" + n + "]");
  const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const say = (t) => { const s = $("status"); s.textContent = t; s.hidden = !t; };

  // One row: how many Coins on the left, a big Top up button on the right.
  function row(v, room, noLimit) {
    const add = v.add || {}, form = document.createElement("form"), line = document.createElement("div");
    const label = document.createElement("label"), input = document.createElement("input"), b = document.createElement("button");
    form.noValidate = true;
    line.style.cssText = "display:flex;gap:12px;align-items:flex-end;flex-wrap:nowrap;margin-top:12px";
    label.className = "ck-profile-lock-field"; label.style.flex = "1 1 auto"; label.style.minWidth = "0";
    label.append(document.createTextNode(noLimit ? "How many Coins? (no limit)" : "How many Coins? (up to " + num(room) + ")"));
    Object.assign(input, { type: "number", name: "coins", min: "100", step: "1", required: true, inputMode: "numeric", placeholder: "100" });
    if (!noLimit) input.max = String(room);
    label.append(input);
    b.type = "submit"; b.className = "ck-profile-save-dp"; b.textContent = "Top up";
    b.style.cssText = "flex:0 0 auto;width:auto;min-width:120px;margin:0;padding:14px 28px;font-size:16px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;border-radius:14px";
    line.append(label, b); form.append(line);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const coins = Number(input.value);
      if (!Number.isInteger(coins) || coins < 100) { say("Type how many Coins, a whole number from 100."); return; }
      if (!noLimit && coins > room) { say(room >= 100 ? "The most you can add right now is " + num(room) + " Coins." : "You're at your plan's limit of 10,000 Coins. A yearly membership has no limit."); return; }
      if (!add.enabled) { say("Top-ups aren't open yet. Please check back soon."); return; }
      if (!add.paid) { window.location.href = "/membership/checkout/coins-add"; return; }
      if (!window.confirm("Add " + num(coins) + " Coins? This uses your payment.")) return;
      b.disabled = true;
      try {
        const r = await fetch("/api/account/coin-add", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ coins }) });
        const res = await r.json().catch(() => ({}));
        say(r.ok ? num(coins) + " Coins are in your balance." : res.error || "Could not top up. Please try again.");
        if (r.ok) await load();
      } catch (_) { say("Could not top up. Please try again."); }
      finally { b.disabled = false; }
    });
    return form;
  }

  function paint(v) {
    $("balance").textContent = "Your balance: " + num(v.balance) + " Coins" + (v.inPlay ? " (" + num(v.inPlay) + " in play)" : "") + ".";
    const noLimit = Number(v.maxCoins) > 10000;
    $("limit").textContent = noLimit ? "Your yearly plan has no top-up limit." : "Your plan holds up to 10,000 Coins. A yearly membership has no limit.";
    const room = v.add && v.add.enabled ? Number(v.add.max) : Math.max(0, Math.floor(Number(v.maxCoins) - Number(v.balance || 0) - Number(v.inPlay || 0)));
    $("offers").replaceChildren(row(v, room, noLimit));
    box.hidden = false;
  }
  async function load() {
    const r = await fetch("/api/account/my-coins", { credentials: "same-origin", cache: "no-store" });
    if (r.ok) paint(await r.json());
  }
  load().catch(() => {});
})();
