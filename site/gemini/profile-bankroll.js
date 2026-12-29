/* Profile page: bankroll % (unit size). Same 1–5% save as the old Settings stake cap. */
(function () {
  const box = document.getElementById("profile-bankroll");
  if (!box) return;
  const status = box.querySelector("[data-bankroll-status]");
  const save = box.querySelector("[data-bankroll-save]");
  const buttons = [...box.querySelectorAll("[data-bankroll-pct]")];
  let chosen = null;
  let saved = null;

  function paint(pct) {
    chosen = pct;
    buttons.forEach((btn) => {
      const on = Number(btn.dataset.bankrollPct) === pct;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function say(text, err) {
    if (!status) return;
    status.hidden = !text;
    status.classList.toggle("is-err", Boolean(err));
    status.textContent = text || "";
  }

  async function load() {
    const r = await fetch("/api/account/stake-cap", { credentials: "same-origin", cache: "no-store" });
    if (!r.ok) return;
    const cap = await r.json().catch(() => ({}));
    const pct = Number(cap && cap.maxStakePct);
    if ([1, 2, 3, 4, 5].includes(pct)) {
      saved = pct;
      paint(pct);
    }
    box.hidden = false;
  }

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      paint(Number(btn.dataset.bankrollPct));
      say("");
    });
  });

  save?.addEventListener("click", async () => {
    if (![1, 2, 3, 4, 5].includes(chosen)) {
      say("Choose 1%, 2%, 3%, 4% or 5%.", true);
      return;
    }
    save.disabled = true;
    say("Saving…");
    try {
      const res = await fetch("/api/account/stake-cap", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ maxStakePct: chosen }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        saved = Number(json.maxStakePct);
        paint(saved);
        say("Bankroll % saved at " + saved + "%.");
      } else {
        if (saved) paint(saved);
        say(json.error || "Could not save bankroll %.", true);
      }
    } catch (_) {
      if (saved) paint(saved);
      say("Could not save bankroll %. Check your connection and try again.", true);
    } finally {
      save.disabled = false;
    }
  });

  load().catch(() => {});
})();
