/* Settings > My Coins: balance, one-time starting amount and recent Coin activity. */
(function () {
  const box = document.getElementById("my-coins");
  if (!box) return;
  const $ = (name) => box.querySelector("[data-coins-" + name + "]");
  const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const LABEL = { start: "Starting Coins", stake: "Coins played", win: "Win", loss: "Loss", void: "Returned", promo: "Coins added", adjust: "Adjustment", reversal: "Correction" };
  const form = $("form");

  function paint(v) {
    $("balance").textContent = num(v.balance);
    $("inplay").textContent = num(v.inPlay);
    $("started").textContent = v.chosen || v.linked ? num(v.started) : "Not chosen yet";
    form.hidden = v.chosen || v.linked;
    const input = form.elements.coins;
    const noLimit = v.maxCoins > 10000;
    input.max = String(v.maxCoins);
    $("limit").textContent = noLimit ? "Your yearly plan has no limit. The minimum is 100." : "Choose from 100 to " + num(v.maxCoins) + " on your plan.";
    $("rule").textContent = (form.hidden ? "Your starting Coins are set once. " : "You choose this once, so pick carefully. ")
      + "Build them up with your picks. Play Coins have no cash value and can't be cashed out for money.";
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
