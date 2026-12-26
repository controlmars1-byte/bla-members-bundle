/* Settings > My Coins: balance, one-time starting amount and recent Coin activity. */
(function () {
  const box = document.getElementById("my-coins");
  if (!box) return;
  const $ = (name) => box.querySelector("[data-coins-" + name + "]");
  const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const LABEL = { start: "Starting Coins", stake: "Coins played", win: "Win", loss: "Loss", void: "Returned", promo: "Coins added", adjust: "Adjustment", reversal: "Correction" };
  const form = $("form");

  // Paid Coins stay out of the page completely unless the server says that purchase is switched on and usable now.
  const OFFERS = [
    { key: "optIn", path: "account/coin-topup", pay: "/membership/checkout/coins-again", title: "Opt in again", text: "You've lost all your Coins. One payment lets you choose a new starting amount." },
    { key: "add", path: "account/coin-add", pay: "/membership/checkout/coins-add", title: "Add to bankroll", text: "One payment lets you choose how many Coins to add." },
  ];
  function offerCard(o, v) {
    const card = document.createElement("form"), h = document.createElement("h3"), p = document.createElement("p");
    card.className = "mt-4 rounded-2xl border border-emerald-400/20 p-4";
    h.className = "text-sm font-black"; h.textContent = o.title;
    p.className = "text-sm text-slate-300 mt-1"; p.textContent = (v.free ? "Add more Coins to your bank roll investing spare change." : o.text) + " Up to " + num(v.max) + " Coins have no cash value and can't be cashed out but if you treat the $50 as an experiment. Connect the bot, give it a prompt, and see whether the automation can deliver a positive P&L on a small load as promised ;).";
    card.append(h, p);
    if (!v.paid) {
      const a = document.createElement("a");
      a.className = "ck-btn-emerald inline-block px-5 py-3 rounded-xl text-sm uppercase tracking-wider mt-3";
      a.href = o.pay; a.textContent = "Pay with Whop";
      card.append(a);
      return card;
    }
    const label = document.createElement("label"), input = document.createElement("input"), button = document.createElement("button");
    label.className = "ck-field mt-3"; label.textContent = v.free ? "How many Coins?" : "Payment received. How many Coins?";
    Object.assign(input, { type: "number", name: "coins", min: "100", max: String(v.max), step: "1", required: true, inputMode: "numeric" });
    label.append(input);
    button.type = "submit"; button.className = "ck-btn-emerald px-5 py-3 rounded-xl text-sm uppercase tracking-wider mt-3"; button.textContent = o.title;
    card.append(label, button);
    card.addEventListener("submit", async (event) => {
      event.preventDefault();
      const coins = Number(input.value);
      if (!window.confirm(o.title + " with " + num(coins) + " Coins?" + (v.free ? "" : " This uses your payment."))) return;
      button.disabled = true;
      try {
        const r = await fetch("/api/" + o.path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ coins }) });
        const res = await r.json().catch(() => ({}));
        $("status").textContent = r.ok ? num(coins) + " Coins are in your balance." : res.error || "Could not save. Please try again.";
        if (r.ok) await load();
      } catch (_) { $("status").textContent = "Could not save. Please try again."; }
      finally { button.disabled = false; }
    });
    return card;
  }

  function paint(v) {
    // Whole numbers up top; the exact amounts are in the hover text and in the activity list below.
    for (const [id, value] of [["balance", v.balance], ["inplay", v.inPlay]]) { $(id).textContent = Math.round(Number(value || 0)).toLocaleString("en-US"); $(id).title = num(value) + " Play Coins"; }
    $("started").textContent = v.chosen || v.linked ? num(v.started) : "Not chosen yet";
    form.hidden = v.chosen || v.linked;
    const input = form.elements.coins;
    const noLimit = v.maxCoins > 10000;
    input.max = String(v.maxCoins);
    $("limit").textContent = noLimit ? "Your yearly plan has no limit. The minimum is 100." : "Choose from 100 to " + num(v.maxCoins) + " on your plan.";
    $("rule").textContent = (form.hidden ? "Your starting Coins are set once. " : "You choose this once, so pick carefully. ")
      + "Connect your AI bot to Court Kingz, load just $50, and let it run.";
    const cards = OFFERS.filter((o) => v[o.key] && v[o.key].enabled && v[o.key].can).map((o) => offerCard(o, v[o.key]));
    $("offers").replaceChildren(...cards);
    $("offers").hidden = !cards.length;
    const list = $("list");
    list.replaceChildren(...(v.recent || []).map((t) => {
      const li = document.createElement("li");
      const when = new Date(t.at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
      li.textContent = when + " \u00b7 " + (LABEL[t.type] || "Activity") + (t.amount ? " " + (t.amount > 0 ? "+" : "\u2212") + num(Math.abs(t.amount)) : "") + " \u00b7 balance " + num(t.next);
      return li;
    }));
    $("recent").hidden = !(v.recent || []).length;
    box.hidden = false;
  }
  async function load() {
    const r = await fetch("/api/account/my-coins", { credentials: "same-origin", cache: "no-store" });
    if (r.ok) paint(await r.json());
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const coins = Number(form.elements.coins.value), button = form.querySelector("button");
    if (!Number.isInteger(coins) || coins < 100) { $("status").textContent = "Choose a whole number, 100 or more."; return; }
    if (!window.confirm("Start with " + num(coins) + " Coins? You can only choose once.")) return;
    button.disabled = true;
    try {
      const r = await fetch("/api/settings", { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ startBankroll: coins }) });
      const v = await r.json().catch(() => ({}));
      $("status").textContent = r.ok ? "Saved. You start with " + num(coins) + " Coins." : v.error || "Could not save. Please try again.";
      if (r.ok) await load();
    } catch (_) { $("status").textContent = "Could not save. Please try again."; }
    finally { button.disabled = false; }
  });
  load().catch(() => {});
})();
