/* Profile page: top up play Coins. Up to 10,000 on a monthly or trial plan, no limit on a yearly plan.
   The server decides everything (plan limit, payment, credit); this only shows it. */
(function () {
  const box = document.getElementById("profile-topup");
  if (!box) return;
  const $ = (n) => box.querySelector("[data-topup-" + n + "]");
  const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const say = (t) => { const s = $("status"); s.textContent = t; s.hidden = !t; };

  function offer(v) {
    const form = document.createElement("form"), p = document.createElement("p");
    p.className = "ck-profile-edit-lead";
    p.textContent = "One payment lets you add Coins. You can add up to " + num(v.max) + " right now. Play Coins have no cash value and can't be cashed out.";
    form.append(p);
    if (!v.paid) {
      const a = document.createElement("a");
      a.className = "ck-profile-save-dp"; a.style.display = "inline-block"; a.style.textAlign = "center";
      a.href = "/membership/checkout/coins-add"; a.textContent = "Top up with Whop";
      form.append(a);
      return form;
    }
    const label = document.createElement("label"), input = document.createElement("input"), b = document.createElement("button");
    label.className = "ck-profile-lock-field"; label.textContent = "Payment received. How many Coins?";
    Object.assign(input, { type: "number", name: "coins", min: "100", max: String(v.max), step: "1", required: true, inputMode: "numeric" });
    label.append(input);
    b.type = "submit"; b.className = "ck-profile-save-dp"; b.textContent = "Top up Coins";
    form.append(label, b);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const coins = Number(input.value);
      if (!Number.isInteger(coins) || coins < 100 || coins > v.max) { say("Choose a whole number from 100 to " + num(v.max) + "."); return; }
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
    const add = v.add;
    const area = $("offers");
    if (add && add.enabled && add.can) area.replaceChildren(offer(add));
    else {
      const p = document.createElement("p");
      p.className = "ck-lock-note";
      p.textContent = add && add.enabled ? "You're at your plan's Coin limit, so there's nothing to top up right now." : "Top-ups aren't open yet.";
      area.replaceChildren(p);
    }
    box.hidden = false;
  }
  async function load() {
    const r = await fetch("/api/account/my-coins", { credentials: "same-origin", cache: "no-store" });
    if (r.ok) paint(await r.json());
  }
  load().catch(() => {});
})();
