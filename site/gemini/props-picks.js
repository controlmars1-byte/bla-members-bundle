/* Signed-in Props picks: Units vs % bankroll, running units tally, leaderboard feed. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  if (PATH !== "/dashboard" && PATH !== "/props") return;
  const MODE_KEY = "ck.props.stakeMode.v1";

  function guest() {
    return document.documentElement.classList.contains("ck-guest") || !document.documentElement.classList.contains("ck-auth-on");
  }

  function lastMode() {
    try { return localStorage.getItem(MODE_KEY) === "pct" ? "pct" : "units"; } catch (e) { return "units"; }
  }

  function saveMode(mode) {
    try { localStorage.setItem(MODE_KEY, mode === "pct" ? "pct" : "units"); } catch (e) {}
  }

  function unitsFrom(mode, value, unit, bankroll) {
    const n = Number(value) || 0;
    if (mode === "pct") return Math.round(((bankroll * (n / 100)) / unit) * 100) / 100;
    return Math.round(n * 100) / 100;
  }

  let book = { picks: [], unit: 10, bankroll: 500, netUnits: 0 };

  function netUnits(picks) {
    let units = 0;
    for (const pick of picks || []) {
      if (pick.result === "WON") units += (pick.units || 0) * Math.max(0, (pick.odds || 1.91) - 1);
      else if (pick.result === "LOST") units -= pick.units || 0;
    }
    return Math.round(units * 100) / 100;
  }

  function ensurePanel() {
    if (document.getElementById("ck-props-picks")) return;
    // `.mb-main` is inside `#root` (z-index 1). Falling back to `document.body`
    // mounts this card behind the fixed `.app-bg` (z-index 0), so it still
    // takes ~180px of flow height while only the page background shows.
    // Do not mount above My Progress: that gap is the empty band under the header.
    const host = document.querySelector(".mb-main");
    if (!host) return;
    const box = document.createElement("section");
    box.id = "ck-props-picks";
    box.className = "ck-glass ck-picks-panel";
    box.style.cssText = "margin:16px;padding:16px;border-radius:18px;color:#ffffff;background:rgba(13,21,18,.82);border:1px solid rgba(52,211,153,.18)";
    box.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
      <strong class="ck-picks-title" style="color:#ffffff">My Props Picks</strong>
      <a href="/leaderboard" style="color:#34d399;font-weight:800;font-size:12px">Live NBA Leaderboard →</a>
    </div>
    <p class="ck-picks-lead" style="color:#cbd5e1;font-size:12px">Stake in units or % of bankroll. Settled wins and losses update your units ranking.</p>
    <div data-picks-list style="color:#ffffff">Loading picks…</div>`;
    host.prepend(box);
  }

  let painting = false;
  let paintTimer = 0;
  let tallyObs = null;

  function isOwnPaintNode(node) {
    const el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el || !el.closest) return false;
    return Boolean(el.closest(".ck-picks-panel, #ck-props-picks, [data-units-tally]"));
  }

  function observeTallies() {
    if (!tallyObs || !document.body) return;
    tallyObs.observe(document.body, { childList: true, subtree: true });
  }

  function paintSlipTallies() {
    if (painting) return;
    painting = true;
    try {
      if (tallyObs) tallyObs.disconnect();
      document.querySelectorAll(".cks-slip-list li, [data-testid='ck-slip-items'] > *").forEach((item) => {
        let tally = item.querySelector("[data-units-tally]");
        if (!tally) {
          tally = document.createElement("div");
          tally.setAttribute("data-units-tally", "");
          tally.style.cssText = "margin-top:6px;font-size:11px;font-weight:800;color:#34d399";
          item.appendChild(tally);
        }
        const pending = (book.picks || []).filter((p) => p.result === "PENDING");
        const pendingUnits = pending.reduce((sum, p) => sum + (Number(p.units) || 0), 0);
        const next = `Units now ${book.netUnits >= 0 ? "+" : ""}${book.netUnits.toFixed(2)} U · slip risk ${pendingUnits.toFixed(2)} U`;
        if (tally.textContent !== next) tally.textContent = next;
      });
    } finally {
      painting = false;
      observeTallies();
    }
  }

  function schedulePaint() {
    if (painting || paintTimer) return;
    paintTimer = setTimeout(() => {
      paintTimer = 0;
      paintSlipTallies();
    }, 150);
  }

  async function loadPicks() {
    const res = await fetch("/api/props/picks", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = await res.json();
    book = {
      picks: Array.isArray(data.picks) ? data.picks : [],
      unit: Number(data.unit) || 10,
      bankroll: Number(data.bankroll) || 500,
      netUnits: netUnits(data.picks),
    };
    const list = document.querySelector("[data-picks-list]");
    if (list) {
      if (!book.picks.length) {
        list.innerHTML = `<p class="ck-picks-empty" style="color:#cbd5e1;font-size:13px">No props picks yet. Add a prop from the board and choose your stake.</p>`;
      } else {
        list.innerHTML = book.picks.slice().reverse().map((p) => `
          <div class="ck-picks-row" style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid rgba(255,255,255,.06);font-size:13px;color:#ffffff">
            <span style="color:#ffffff">${p.player} · ${p.side} ${p.line} ${p.market}<br><small style="color:#34d399">${p.units} U · ${p.pct}% bankroll · running ${book.netUnits >= 0 ? "+" : ""}${book.netUnits.toFixed(2)} U</small></span>
            <span>
              ${p.auto && p.result === "PENDING" ? "Settles after the game" : p.result === "PENDING" ? `<button data-settle="${p.id}" data-result="WON">W</button> <button data-settle="${p.id}" data-result="LOST">L</button>` : (p.result === "WON" ? "HIT" : p.result)}
            </span>
          </div>`).join("");
        list.querySelectorAll("[data-settle]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            await fetch("/api/props/picks/settle", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ id: btn.dataset.settle, result: btn.dataset.result }),
            });
            loadPicks();
          });
        });
      }
    }
    paintSlipTallies();
  }

  function rowFromButton(btn) {
    const card = btn.closest(".cks-row, .cks-card, .cks-mcard, [data-id]") || btn;
    const name = (card.querySelector(".cks-player-name, .cks-name") || {}).textContent || "";
    const lineText = (card.querySelector(".cks-prop-line, .cks-line") || {}).textContent || "";
    return {
      player: name.replace(/\s+Q$/, "").trim() || "Player",
      market: "PTS",
      side: /under/i.test(lineText) ? "under" : "over",
      line: Number((lineText.match(/(\d+(\.\d+)?)/) || [])[1] || 0) || 0.5,
      game: "",
    };
  }

  function openStakeModal(meta) {
    if (document.getElementById("ck-stake-modal")) return;
    const mode = lastMode();
    const modal = document.createElement("div");
    modal.id = "ck-stake-modal";
    modal.style.cssText = "position:fixed;inset:0;z-index:900;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px";
    modal.innerHTML = `<form class="ck-glass" style="width:min(420px,100%);padding:20px;border-radius:20px;color:#fff;background:rgba(13,21,18,.92);border:1px solid rgba(52,211,153,.28)">
      <h3 style="margin:0 0 8px">Stake this prop</h3>
      <p style="color:#94a3b8;font-size:13px">${meta.player} · ${meta.side} ${meta.line}</p>
      <div style="display:flex;gap:8px;margin:12px 0" data-stake-toggle>
        <button type="button" data-mode="units" class="${mode === "units" ? "ck-btn-emerald" : "ck-btn-gold"}" style="flex:1;padding:10px;border-radius:12px">Units</button>
        <button type="button" data-mode="pct" class="${mode === "pct" ? "ck-btn-emerald" : "ck-btn-gold"}" style="flex:1;padding:10px;border-radius:12px">% of Bankroll</button>
      </div>
      <input type="hidden" name="stakeMode" value="${mode}" />
      <label style="display:grid;gap:6px;margin:10px 0">Amount
        <input name="stakeValue" type="number" min="0.1" step="0.1" value="${mode === "pct" ? "2" : "1"}" />
      </label>
      <p data-units-preview style="color:#34d399;font-size:12px;font-weight:800"></p>
      <p style="color:#fbbf24;font-size:12px">Current units: ${book.netUnits >= 0 ? "+" : ""}${book.netUnits.toFixed(2)} U</p>
      <div style="display:flex;gap:8px;margin-top:12px">
        <button type="submit" class="ck-btn-emerald" style="padding:10px 14px;border-radius:12px">Save pick</button>
        <button type="button" data-close class="ck-btn-gold" style="padding:10px 14px;border-radius:12px">Cancel</button>
      </div>
    </form>`;
    document.body.appendChild(modal);
    const form = modal.querySelector("form");
    const preview = () => {
      const m = form.stakeMode.value;
      const u = unitsFrom(m, form.stakeValue.value, book.unit, book.bankroll);
      modal.querySelector("[data-units-preview]").textContent = `This pick risks ${u.toFixed(2)} units.`;
    };
    modal.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        form.stakeMode.value = btn.dataset.mode;
        saveMode(btn.dataset.mode);
        modal.querySelectorAll("[data-mode]").forEach((el) => {
          el.className = el.dataset.mode === btn.dataset.mode ? "ck-btn-emerald" : "ck-btn-gold";
        });
        preview();
      });
    });
    form.stakeValue.addEventListener("input", preview);
    preview();
    modal.querySelector("[data-close]").onclick = () => modal.remove();
    form.onsubmit = async (e) => {
      e.preventDefault();
      saveMode(form.stakeMode.value);
      const res = await fetch("/api/props/picks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...meta,
          stakeMode: form.stakeMode.value,
          stakeValue: Number(form.stakeValue.value),
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error || "Could not save that pick.");
        return;
      }
      modal.remove();
      loadPicks();
    };
  }

  document.addEventListener("click", (event) => {
    if (guest()) return;
    const btn = event.target.closest("[data-act='toggle-list'], [data-act='add-slip']");
    if (!btn) return;
    const label = (btn.textContent || "").trim();
    if (/In Slip|Saved/i.test(label)) return;
    setTimeout(() => openStakeModal(rowFromButton(btn)), 0);
  }, true);

  async function boot() {
    try {
      const sess = await fetch("/api/session", { credentials: "same-origin" });
      if (!sess.ok) return;
      document.documentElement.classList.add("ck-auth-on");
      ensurePanel();
      await loadPicks();
      tallyObs = new MutationObserver((records) => {
        if (painting) return;
        const oursOnly = records.every((rec) => {
          if (isOwnPaintNode(rec.target)) return true;
          const added = [...(rec.addedNodes || [])];
          const removed = [...(rec.removedNodes || [])];
          return added.concat(removed).every((node) => isOwnPaintNode(node));
        });
        if (oursOnly) return;
        schedulePaint();
      });
      observeTallies();
    } catch (e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.CKPropsPicks = { refresh: () => loadPicks() };
})();
