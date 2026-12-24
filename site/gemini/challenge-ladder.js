(function () {
  const lastThreeEl = document.getElementById("tiffany-last-three");
  const climbersEl = document.getElementById("rocket-active-climbers");
  const finishersEl = document.getElementById("rocket-all-time-finishers");
  const preferences = document.querySelector("[data-ladder-preferences]");
  const sharing = document.querySelector("[data-copy-preference]");
  const prep = document.querySelector("[data-auto-preference]");
  const prepStatus = document.querySelector("[data-ladder-auto-prep-status]");
  const prepConfirmed = "Auto-preparation is off. You’re still following.";
  let followReadRevision = 0;
  const active = document.querySelector("[data-follow-preference]");
  const prefStatus = document.querySelector("[data-ladder-preference-status]");
  const potPanel = document.getElementById("follow-pot-panel");
  const state = { target: "", pct: 1, bankroll: 0, maxStakePct: 2, tiffanyLevel: 4, signed: false, following: false, shares: false, autoPrepare: true };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  // Read-only Challenge Center picker; the legacy demo board is not a source of eligible members.
  const picker = document.querySelector("[data-ladder-picker]");
  const topMember = picker && picker.querySelector("#ladder-top-member");
  if (picker) {
    const memberField = picker.querySelector("[data-ladder-member-field]");
    const syncSource = () => {
      memberField.hidden = !picker.querySelector('[name="ladder-view-source"][value="member"]').checked;
    };
    picker.addEventListener("change", syncSource);
    syncSource();
    const startBtn = picker.querySelector("[data-ladder-start]");
    const startStatus = picker.querySelector("[data-ladder-start-status]");
    const say = (text) => { if (startStatus) startStatus.textContent = text; };
    const coinInputs = [...picker.querySelectorAll('[name="ladder-view-coins"]')];
    let balance = null;
    const syncAmounts = () => {
      let checked = coinInputs.find((i) => i.checked);
      for (const input of coinInputs) {
        const short = balance != null && Number(input.value) > balance;
        input.disabled = short;
        input.closest("label").style.opacity = short ? "0.4" : "";
      }
      if (checked && checked.disabled) { const ok = coinInputs.find((i) => !i.disabled); if (ok) ok.checked = true; }
      if (startBtn) startBtn.disabled = coinInputs.every((i) => i.disabled);
    };
    fetch("/api/blt", { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((v) => {
      if (v && v.account && Number.isFinite(Number(v.account.balance))) { balance = Number(v.account.balance); syncAmounts(); }
    }).catch(() => {});
    if (startBtn) startBtn.addEventListener("click", async () => {
      const source = picker.querySelector('[name="ladder-view-source"]:checked');
      const target = source && source.value === "member" ? (topMember && topMember.value) : "tiffany_ai";
      if (!target) { say("Choose a member first."); return; }
      const coins = Number((coinInputs.find((i) => i.checked) || {}).value);
      startBtn.disabled = true;
      say("Starting…");
      try {
        const res = await fetch("/api/ladder/follow", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ target, coins, autoPrepare: true }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { say(j.error || "Could not start. Try again."); return; }
        say(`Started at Level ${j.joinedAtLevel || ""} with $${Number(j.startCoins || coins)}.`);
        if (balance != null) { balance = Math.max(0, balance - Number(j.startCoins || coins)); }
        setTimeout(() => location.reload(), 900);
      } catch (_) { say("Could not start. Try again."); }
      finally { startBtn.disabled = false; syncAmounts(); }
    });
  }

  function paintTopMembers(boards) {
    if (!topMember) return;
    const previous = topMember.value;
    const rows = boards && boards.ladderLeaders;
    const ok = Array.isArray(rows);
    const ranked = ok ? rows.filter((row) => row && row.id && row.id !== "tiffany_ai" && !row.demo && row.displayName
      && Number.isInteger(row.rank) && row.rank >= 1 && row.rank <= 10).sort((a, b) => a.rank - b.rank).slice(0, 10) : [];
    const placeholder = !ok ? "Member rankings unavailable" : ranked.length ? "Choose a member" : "No ranked members yet";
    topMember.replaceChildren(new Option(placeholder, ""));
    for (const row of ranked) topMember.add(new Option(`#${row.rank} · ${row.displayName}`, row.id));
    topMember.disabled = !ranked.length;
    if (ranked.some((row) => row.id === previous)) topMember.value = previous;
  }

  function fmtDate(value) {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toLocaleString() : value;
  }

  function outcomeOf(card) {
    if (!card) return "PENDING";
    if (card.pendingSlot === true || String(card.outcome || "").toUpperCase() === "PENDING") return "PENDING";
    const values = [card.outcome, card.statResult, card.result]
      .map((value) => String(value || "").toUpperCase())
      .filter(Boolean);
    if (values.some((value) => value === "HIT" || value === "WON" || value === "WIN")) return "HIT";
    if (values.some((value) => value === "LOST" || value === "LOSS")) return "LOST";
    if (values.some((value) => value === "VOID" || value === "MISS")) return values.find((value) => value === "VOID" || value === "MISS");
    return "PENDING";
  }

  // Always Days 1-10: resulted days from the official ladder, the live pending slot, then upcoming days.
  // Nothing is hard-coded: an unpublished day says so instead of showing a stale pick.
  function ladderDayCards(rows, level, who) {
    const byDay = new Map();
    for (const card of rows || []) {
      if (!card || !Number(card.day)) continue;
      const key = Number(card.day);
      const prev = byDay.get(key);
      if (!prev || (outcomeOf(prev) === "PENDING" && outcomeOf(card) !== "PENDING")) byDay.set(key, card);
    }
    const out = [];
    for (let day = 1; day <= 10; day++) {
      const card = byDay.get(day);
      if (card && ((card.legs || []).length || outcomeOf(card) !== "PENDING")) { out.push({ ...card, day, outcome: outcomeOf(card) }); continue; }
      const state = day === level ? "Awaiting publication" : day < level ? "Unavailable" : "Upcoming";
      out.push({ day, outcome: "PENDING", pendingSlot: day === level, legs: [], note: `${who}: ${state}`, placeholder: true });
    }
    return out;
  }
  // An observed final result is not a ladder settlement. This marker lives
  // only in the Challenge Center view and is never sent back to an API.
  const daySixBox = Object.freeze({
    gameId: "0022600421",
    text: "HIT · Shai Gilgeous-Alexander scored 31 points",
    source: "https://statsdmz.nba.com/pdfs/20261222/20261222_DETOKC_book.pdf#page=1",
  });
  function verifiedDaySix(payload) {
    if (payload?.locked || payload?.source !== "Ai_Tiffany" || payload.level !== 6 || payload.done !== 5) return null;
    const row = Array.isArray(payload.days) ? payload.days.find((day) => day?.day === 6) : null;
    const leg = row?.legs?.[0];
    if (!row || outcomeOf(row) !== "PENDING" || row.result && row.result !== "PENDING" ||
        row.statResult && row.statResult !== "PENDING" || row.publishToMembers !== true ||
        row.date !== "2026-12-23" || row.game !== "DET @ OKC" ||
        !(row.gameId === daySixBox.gameId || row.note?.includes("NBA event " + daySixBox.gameId)) ||
        row.odds !== 1.9 || row.legs?.length !== 1 || leg?.player !== "Shai Gilgeous-Alexander" ||
        leg.market !== "Points" || leg.line !== "Over 29.5" || leg.odds !== 1.9) return null;
    return row;
  }
  const publishedLevelSevenCard = Object.freeze({
    day: 7,
    date: "2026-12-24",
    game: "DEN @ LAL",
    outcome: "PENDING",
    result: "PENDING",
    statResult: null,
    pendingSlot: true,
    placeholder: false,
    publishToMembers: true,
    trackingOnly: true,
    odds: null,
    legs: Object.freeze([
      Object.freeze({
        player: "Luka Dončić",
        market: "Points",
        line: "Over 24.5 (25+)",
        game: "DEN @ LAL",
        odds: 1.15,
        book: "DraftKings (-660 · ~29.0% off 34.5)",
      }),
      Object.freeze({
        player: "Austin Reaves",
        market: "Points",
        line: "Over 17.5 (18+)",
        game: "DEN @ LAL",
        odds: 1.24,
        book: "DraftKings (-411 · ~25.5% off 23.5)",
      }),
    ]),
    labels: Object.freeze([
      "Luka Dončić Over 24.5 Points (25+)",
      "Austin Reaves Over 17.5 Points (18+)",
    ]),
    note: "Virtual Play Coins challenge · ESPN event 401910184 (DEN @ LAL). Combined SGM quote unavailable from public feed (correlated single-leg DraftKings prices shown for reference only, never multiplied). Play Coins have no cash value; no real wager placed.",
  });
  function awaitingDaySeven(p) {
    if (p.locked || p.source !== "Ai_Tiffany" || p.level !== 7 || p.done !== 6 || !Array.isArray(p.days)) return false;
    const six = p.days.find((day) => day?.day === 6);
    return six?.date === "2026-12-23" && outcomeOf(six) === "HIT" && !p.days.some((day) => day?.day === 7);
  }
  function tiffanyPropsCards(payload, verified) {
    const p = payload || {};
    let rows = [].concat(p.days || [], p.betHistory || [], p.resultedBets || [], p.lastThreeProps || [], p.pendingPicks || []);
    if (verified) {
      // Replace duplicates only in this local view; leave the underlying feeds intact.
      rows = [
        { ...verified, verifiedBoxScore: daySixBox },
        publishedLevelSevenCard,
        ...rows.filter((row) => Number(row?.day) !== 6 && Number(row?.day) !== 7),
      ];
    }
    // Level 6 is settled. Until Day 7 is recorded in the official ladder, keep showing its published card.
    else if (awaitingDaySeven(p)) rows = [publishedLevelSevenCard, ...rows];
    const level = verified ? 7 : Math.max(1, Math.min(10, Number(p.level) || 1));
    return ladderDayCards(rows, level, "Tiffany AI");
  }
  function paintVerifiedHud(verified) {
    const host = document.getElementById("hud-mult-detail");
    if (!host) return;
    let badge = document.getElementById("tiffany-verified-box-score");
    if (!verified) { badge?.remove(); return; }
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "tiffany-verified-box-score";
      badge.className = "text-[11px] font-semibold text-emerald-200 mt-1";
      host.after(badge);
    }
    badge.textContent = "Tiffany verified results: Level 7 · 6/10 complete. Results only; no Coins settled.";
  }

  const daysTabs = document.querySelectorAll("[data-days-source]");
  let lastOfficial = null;
  let daysSource = "tiffany";
  let daysPaint = 0;
  try { daysSource = localStorage.getItem("ck.ladder.daysSource") === "member" ? "member" : "tiffany"; } catch (_) {}
  async function paintDaysBox(official) {
    if (official) lastOfficial = official;
    const off = lastOfficial;
    const verified = verifiedDaySix(off);
    paintVerifiedHud(verified);
    for (const tab of daysTabs) tab.setAttribute("aria-pressed", String(tab.dataset.daysSource === daysSource));
    const turn = ++daysPaint;
    if (daysSource === "member") {
      const mine = await ownAcceptedPicks();
      if (turn !== daysPaint) return; // Another tab or refresh was chosen while this loaded.
      renderCards(lastThreeEl, mine.cards, mine.empty);
      if (lastThreeEl && mine.note) lastThreeEl.innerHTML += `<p class="lp-note">${esc(mine.note)}</p>`;
      return;
    }
    if (off?.locked) renderCards(lastThreeEl, [], "Sign in to see Tiffany's published Ladder picks.");
    else if (off) renderCards(lastThreeEl, tiffanyPropsCards(off, verified), "No published Ladder picks yet.");
  }
  // Only the signed-in member's own records: their Ladder pick, and other members' open Ladder picks they accepted themselves.
  // Neither answer names or exposes another member, and this never reads anyone else's history.
  async function ownAcceptedPicks() {
    const [own, alerts] = await Promise.all([json("/api/ladder/personal?mode=member-game"), json("/api/bot/alerts")]);
    if (own.status === 401) return { cards: [], empty: "Sign in to see the Ladder picks you accepted." };
    if (!own.ok) return { cards: [], empty: "Your accepted picks are unavailable right now. Refresh to try again." };
    const pick = own.json.run && own.json.run.pick, cards = [];
    if (pick) cards.push({ day: pick.level, date: pick.day, odds: pick.odds, outcome: pick.status, result: pick.status, memberPick: true,
      legs: (pick.legs || []).map((l) => ({ player: l.player, market: l.market, line: `${l.side === "under" ? "Under" : "Over"} ${l.lineNum}`, odds: l.odds })), note: "Your accepted Ladder pick. Play Coins only." });
    for (const a of (alerts.ok && alerts.json.alerts) || []) {
      if (a.accepted !== true || !a.source || a.source === "tiffany_ai") continue;
      const players = String(a.player || "").split(" + "), props = String(a.prop || "").split(" + "), lines = String(a.line || "").split(" + ");
      cards.push({ day: null, heading: "Accepted pick", date: a.postedAt, odds: a.odds, outcome: "PENDING", result: "PENDING", memberPick: true,
        legs: players.map((player, i) => ({ player, market: props[i] || "", line: (lines[i] || "").replace(/^./, (c) => c.toUpperCase()) })), note: "Another member's Ladder pick that you accepted for review. No bet was placed." });
    }
    return { cards, empty: "You have no accepted Ladder picks yet.", note: cards.length ? "The site keeps your latest Ladder pick only. Earlier history is unavailable." : "" };
  }
  for (const tab of daysTabs) tab.addEventListener("click", () => {
    daysSource = tab.dataset.daysSource === "member" ? "member" : "tiffany";
    try { localStorage.setItem("ck.ladder.daysSource", daysSource); } catch (_) {}
    paintDaysBox();
  });
  for (const tab of daysTabs) tab.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const other = [...daysTabs].find((t) => t !== tab);
    if (other) { other.focus(); other.click(); }
  });

  // Member history shows open picks plus the 30 newest finished ones in each section. Display only.
  function latestHistory(rows, max = 30) {
    const when = (c) => String(c.date || c.settledAt || c.at || "");
    const pro = (c) => c.units != null || c.source === "member"; // the server marks Ladder rows "member-ladder"
    const done = rows.filter((c) => outcomeOf(c) !== "PENDING").sort((a, b) => when(b).localeCompare(when(a)));
    const keep = new Set([...done.filter(pro).slice(0, max), ...done.filter((c) => !pro(c)).slice(0, max)]);
    return [...rows.filter((c) => outcomeOf(c) === "PENDING"), ...done.filter((c) => keep.has(c))];
  }

  function cardHtml(card) {
    const legs = (card.legs || []).map((leg, index) => {
      const label = [leg.player, leg.line, leg.market].filter(Boolean).join(" · ");
      const meta = [leg.game, leg.odds ? Number(leg.odds).toFixed(2) : null, leg.book, leg.availability].filter(Boolean).join(" · ");
      return `<div class="rounded-lg bg-slate-950/70 border border-emerald-400/20 px-3 py-2" data-parlay-leg="${index + 1}">
        <div class="font-bold text-white">${esc(label || (card.labels || []).join(" + "))}</div>
        <div class="text-[11px] text-emerald-200">${esc(meta)}</div>
      </div>`;
    }).join("");
    const verified = card.verifiedBoxScore === daySixBox;
    const outcome = verified ? "HIT" : outcomeOf(card);
    const kind = (card.legs || []).length > 1 ? " · 2-leg parlay" : "";
    const title = card.placeholder ? `Day ${card.day}` : `Day ${card.day || "—"} · ${card.date ? fmtDate(card.date) : "Published"} · ${outcome}${kind}`;
    const stats = [
      card.game || null,
      card.odds ? `Odds ${Number(card.odds).toFixed(2)}` : null,
      card.stakeAud != null ? `Stake A$${Number(card.stakeAud).toFixed(2)}` : null,
      card.returnAud != null ? `Return A$${Number(card.returnAud).toFixed(2)}` : null,
    ].filter(Boolean).join(" · ");
    const fallback = (card.labels || []).join(" + ") || (stats ? "" : (card.note || "Personal Ladder Challenge result"));
    return `<div class="rounded-xl border border-amber-400/25 bg-emerald-950/40 p-3" data-ladder-day="${esc(card.day || "")}" data-outcome="${esc(outcome)}">
      <div class="text-[11px] font-extrabold uppercase tracking-wider ${outcome === "HIT" ? "text-emerald-300" : "text-amber-200"}">${esc(title)}</div>
      ${stats ? `<div class="text-[12px] text-white mt-1">${esc(stats)}</div>` : (card.game ? `<div class="text-[12px] text-white mt-1">${esc(card.game)}</div>` : "")}
      <div class="mt-2 flex flex-col gap-1.5">${legs || (fallback ? `<div class="text-white">${esc(fallback)}</div>` : "")}</div>
      ${verified ? `<p class="text-emerald-300 font-bold mt-2" data-verified-box-score>${esc(daySixBox.text)}</p>
      <p class="text-sm mt-1">Official box score only. No Coins settled. <a class="underline" href="${esc(daySixBox.source)}" target="_blank" rel="noopener noreferrer">NBA final box score</a></p>` : ""}
      ${card.note && card.note !== fallback ? `<p class="text-[11px] text-white mt-2">${esc(card.note)}</p>` : ""}
    </div>`;
  }

  // Compact card (layout groundwork from #518): equal-size summary, and the complete original card one tap or key press away.
  const compactMarkets = Object.freeze({ points: "PTS", rebounds: "REB", assists: "AST", steals: "STL", blocks: "BLK", "points + rebounds + assists": "PRA",
    "points + rebounds": "PR", "points + assists": "PA", "rebounds + assists": "RA", "double-double": "Double-double", "made two-pointers": "2PM", "made three-pointers": "3PM", "three-pointers made": "3PM" });
  function shortName(value) {
    const parts = String(value || "").trim().split(/\s+/);
    return parts.length > 1 ? `${[...parts[0]][0]}. ${parts.slice(1).join(" ")}` : parts[0];
  }
  function compactDate(value) {
    const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? value + "T12:00:00Z" : value);
    return Number.isFinite(ms) ? new Date(ms).toLocaleDateString("en-AU", { day: "numeric", month: "short", ...(String(value).length === 10 ? { timeZone: "UTC" } : {}) }) : "";
  }
  function compactCardHtml(card, open) {
    const verified = card.verifiedBoxScore === daySixBox;
    const raw = verified ? "HIT" : outcomeOf(card), shown = raw === "LOST" ? "MISS" : raw, status = card.placeholder ? "" : shown.toLowerCase();
    const name = card.heading || `${card.memberPick ? "Level" : "Day"} ${card.day || "—"}`;
    const waiting = card.placeholder ? String(card.note || "").split(": ").pop() : "";
    const legs = (card.legs || []).length ? card.legs : waiting ? [] : [{ player: (card.labels || []).join(" + ") || "Details unavailable" }];
    const rows = legs.map((leg) => `<span class="lp-row"><b>${esc(leg.market ? shortName(leg.player) : leg.player)}</b><span>${esc([/^yes$/i.test(leg.line) ? "" : leg.line, compactMarkets[String(leg.market || "").toLowerCase()] || leg.market].filter(Boolean).join(" "))}</span></span>`).join("");
    const price = card.odds ? `Odds ${Number(card.odds).toFixed(2)}` : waiting ? "" : "Odds unavailable";
    const badge = status ? `<img class="lp-badge" src="/art/ladder-props/${esc(status)}.webp" alt="${esc(shown)}">` : `<span class="lp-wait">${esc(waiting)}</span>`;
    const face = `<span class="lp-top"><span class="lp-day">${esc(name)}${card.date ? ` <small>${esc(compactDate(card.date))}</small>` : ""}</span>${badge}</span>
        <span class="lp-rows">${rows || `<span class="lp-none">${esc(waiting === "Upcoming" ? "Not published yet" : waiting === "Unavailable" ? "Record unavailable" : "Next pick not published yet")}</span>`}</span>
        <span class="lp-meta"><span>${esc(card.game || "")}</span><span>${esc(price)}${verified ? " · box score only" : ""}</span></span>`;
    // An unpublished day has nothing to open. It keeps the same marker so days stay addressable.
    if (card.placeholder) return `<div class="lp-card is-empty" data-ladder-day="${esc(card.day || "")}" data-outcome="${esc(raw)}"><div class="lp-face">${face}</div></div>`;
    const key = `${name}|${card.date || ""}|${legs.map((l) => l.player).join()}`;
    return `<details class="lp-card is-${esc(status)}" data-lp-key="${esc(key)}"${open.has(key) ? " open" : ""}><summary class="lp-face">${face}</summary>${cardHtml(card)}</details>`;
  }
  function renderCards(el, cards, empty) {
    if (!el) return;
    const open = new Set(Array.from(el.querySelectorAll?.("details.lp-card[open]") || [], (d) => d.dataset.lpKey));
    el.innerHTML = cards && cards.length ? cards.map((card) => compactCardHtml(card, open)).join("") : `<p class="lp-note">${esc(empty)}</p>`;
  }

  async function json(url, method, body) {
    const res = await fetch(url, {
      method: method || "GET",
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  }

  function paintPreferences() {
    if (!preferences) return;
    const hasFollow = state.signed && state.following;
    sharing.hidden = !state.signed || !state.shares;
    prep.hidden = !hasFollow || !state.autoPrepare;
    active.hidden = !hasFollow;
    preferences.hidden = !hasFollow && sharing.hidden;
    if (hasFollow && !state.autoPrepare) {
      if (prepStatus.textContent !== prepConfirmed) prepStatus.textContent = prepConfirmed;
    } else if (!hasFollow || prepStatus.textContent === prepConfirmed) {
      prepStatus.textContent = "";
    }
  }

  function paintFollow(follow) {
    state.following = follow.following === true;
    state.autoPrepare = follow.autoPrepare !== false;
    if (follow.bankroll) state.bankroll = Number(follow.bankroll);
    paintPreferences();
  }

  function memberButton(row) {
    const id = row.id || row.displayName;
    const name = row.displayName || row.name || "Member";
    return `<button type="button" class="member-name-btn" data-member-id="${esc(id)}">${esc(name)}</button>`;
  }

  function paintRocketBoard(boards) {
    const climbers = Array.isArray(boards && boards.activeClimbers) ? boards.activeClimbers : [];
    const finishers = Array.isArray(boards && boards.allTimeFinishers) ? boards.allTimeFinishers : [];
    const followBtn = (row) => `<button type="button" class="px-3 py-2 rounded-xl text-[11px] font-black bg-emerald-500 text-slate-950" data-ck-copy="${esc(row.id)}" disabled>Copy</button>`;
    if (climbersEl) {
      climbersEl.innerHTML = climbers.length
        ? climbers.map((row) => `<div class="rocket-row flex items-center justify-between gap-3">
            <div>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level)} / ${esc(row.ladderTotal || 10)}${row.tier ? " · " + esc(row.tier) : ""}</div></div>
            ${followBtn(row)}
          </div>`).join("")
        : `<p class="text-white">No members are on Levels 7–10 yet.</p>`;
    }
    if (finishersEl) {
      finishersEl.innerHTML = finishers.length
        ? finishers.map((row) => `<div class="rocket-row flex items-center justify-between gap-3">
            <div><span class="text-emerald-300 font-extrabold mr-2">#${esc(row.rank)}</span>${memberButton(row)}<div class="text-[12px] text-emerald-200 mt-1">Level ${esc(row.level || 1)} · ${esc(Number(row.coins || 0).toFixed(2))} coins</div></div>
            <div class="flex items-center gap-2">
              <span class="runs-pill">${esc(row.runsBadge || ((row.completedLadders || 0) + "×"))} · ${esc(row.runsLabel || ((row.completedLadders || 0) + " runs"))}</span>
              ${followBtn(row)}
            </div>
          </div>`).join("")
        : `<p class="text-white">No completed Level 10 runs yet.</p>`;
    }
    document.querySelectorAll("[data-member-id]").forEach((btn) => {
      btn.addEventListener("click", () => openMember(btn.dataset.memberId));
    });
  }

  function paintDrawer(card) {
    const drawer = document.getElementById("member-drawer");
    if (!drawer) return;
    drawer.hidden = false;
    document.getElementById("drawer-name").textContent = card.displayName || "Member";
    document.getElementById("drawer-level").textContent = `Level ${card.level || 1} / ${card.ladderTotal || 10}${card.tier ? " · " + card.tier : ""}`;
    document.getElementById("drawer-meta").textContent = [
      card.completedLadders != null ? `${card.completedLadders} completed runs` : null,
      card.record ? `Record ${card.record}` : null,
    ].filter(Boolean).join(" · ");
    const history = latestHistory(card.betHistory || card.resultedBets || []);
    renderCards(document.getElementById("drawer-history"), history, "No resulted bets published for this member yet.");
    const followBtn = document.getElementById("drawer-follow");
    if (followBtn) {
      followBtn.dataset.followTarget = card.id;
      followBtn.dataset.followLevel = String(card.level || 1);
      followBtn.textContent = card.id === "tiffany_ai" ? "Follow Bet" : `Follow ${card.displayName || "Member"}`;
    }
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function openMember(id) {
    const card = await json("/api/public/follow-card?id=" + encodeURIComponent(id));
    if (!card.ok) return;
    paintDrawer(card.json);
  }

  async function refreshOfficialProps() {
    const official = await json("/api/ladder/official");
    if (!official.ok) return;
    state.tiffanyLevel = official.json.level || 4;
    paintDaysBox(official.json);
  }

  async function refreshRocketBoard() {
    await refreshOfficialProps();
    await refreshMemberOptions();
  }

  async function refreshMemberOptions() {
    const boards = await json("/api/public/leaderboards").catch(() => ({ ok: false, json: {} }));
    paintTopMembers(boards.ok ? boards.json : null);
    paintRocketBoard(boards.ok ? boards.json : {});
    document.dispatchEvent(new Event('ck:copy-rows'));

  }

  function openPotPanel(target, level) {
    state.target = target;
    state.pct = [1, 2, 4, 5].find((pct) => pct <= state.maxStakePct) || 1;
    if (potPanel) potPanel.hidden = false;
    const levelEl = document.getElementById("follow-pot-level");
    if (levelEl) {
      levelEl.textContent = Number(level) > 1
        ? `Current level ${level}. Joined at Level ${level} — Follow-only (no prizes). Only ladders started from Level 1 qualify for prizes.`
        : `Current level ${level}. Starting from Level 1 stays prize-eligible.`;
    }
    const box = document.getElementById("follow-pot-pcts");
    if (box) {
      box.innerHTML = [1, 2, 4, 5].map((pct) => {
        const stake = state.bankroll ? (state.bankroll * pct / 100).toFixed(2) : "—";
        return `<button type="button" class="pct-pick px-2 py-2 rounded-lg text-xs font-black ${pct === state.pct ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-900 text-white"} border border-emerald-400/25" data-follow-pct="${pct}" ${pct > state.maxStakePct ? "disabled" : ""}>${pct}% · $${stake}</button>`;
      }).join("");
      box.querySelectorAll("[data-follow-pct]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.pct = Number(btn.dataset.followPct);
          const preview = document.getElementById("follow-pot-preview");
          if (preview) preview.textContent = `Exact stake preview: ${state.pct}% of pot = $${(state.bankroll * state.pct / 100).toFixed(2)}`;
        });
      });
    }
    const preview = document.getElementById("follow-pot-preview");
    if (preview) preview.textContent = state.bankroll
      ? `Exact stake preview: ${state.pct}% of pot = $${(state.bankroll * state.pct / 100).toFixed(2)}`
      : "Sign in to preview the exact dollar stake.";
  }

  async function confirmFollow() {
    if (!state.target) return;
    const res = await json("/api/ladder/follow", "POST", { target: state.target, stakePct: state.pct, autoPrepare: state.autoPrepare });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    if (potPanel) potPanel.hidden = true;
    await refreshRocketBoard();
  }

  const runBox=document.querySelector('[data-member-game]');
  async function updateGame() {
    if(!runBox)return;
    const view=await json('/api/ladder/personal?mode=member-game');
    const run=view.json?.run;
    const text=runBox.querySelector('[data-run-result]'), start=runBox.querySelector('[data-run-start]'),pick=runBox.querySelector('[data-run-props]');
    runBox.querySelector('[data-run-day]').textContent='Day '+(run?.level||1)+' of 10';
    start.disabled=!view.ok || !!run&&!run.finished;
    start.textContent=run?.finished?'Start again':run?'Started':'Start ladder';
    start.dataset.action=run?.finished?'reset':'start';
    pick.disabled=!run || run.finished || run.pick?.status==='PENDING';
    const status=run?.pick?.status || '';
    text.textContent=!view.ok?'Sign in to start':status==='PENDING'?'Locked · Waiting for final':status;
    text.style.color=status==='HIT'?'#6ee7b7':status==='MISS'?'#fda4af':'';
  }
  runBox?.addEventListener('click',async e=>{
    if(e.target.closest('[data-run-props]')) location.assign('/dashboard?ladder=member#/?member=court-kings');
    const button=e.target.closest('[data-run-start]');if(!button)return;
    button.disabled=true;
    const result=await json('/api/ladder/personal','POST',{mode:'member-game',action:button.dataset.action,startCoins:Number(runBox.querySelector('select').value)});
    if(!result.ok){runBox.querySelector('[data-run-result]').textContent=result.json?.error||'Could not start';button.disabled=false;return;}
    await updateGame();
  });
  async function boot() {
    updateGame().catch(()=>{});
    const official = await json("/api/ladder/official");
    if (official.ok) {
      state.tiffanyLevel = official.json.level || 4;
      paintDaysBox(official.json);
      const cardsHost = document.getElementById("level-cards");
      const nextLevel = verifiedDaySix(official.json) ? 7 : (official.json.level || 5);
      if (window.CKLevelCards && (!cardsHost || cardsHost._ckLevel !== nextLevel || !document.querySelector("[data-level-card]"))) {
        window.CKLevelCards.render("level-cards", nextLevel, official.json.levelCards, { eligible: official.json.nftPrizeEligible !== false, title: "" });
      }
    }
    await refreshMemberOptions();
    const session = await json("/api/session");
    state.signed = session.ok;
    if (!state.signed) {
      state.shares = state.following = false;
      paintPreferences();
      return;
    }
    const revision = followReadRevision;
    const follow = await json("/api/ladder/follow");
    if (follow.ok && revision === followReadRevision) paintFollow(follow.json);
    const personal = await json("/api/ladder/personal");
    if (personal.ok) {
      state.shares = personal.json.allowCopy === true;
      paintPreferences();
      state.bankroll = Number(personal.json.bankroll || state.bankroll || 0);
      state.maxStakePct = Number(personal.json.maxStakePct || 2);
    }
  }

  document.getElementById("drawer-close")?.addEventListener("click", () => {
    const drawer = document.getElementById("member-drawer");
    if (drawer) drawer.hidden = true;
  });
  document.getElementById("drawer-follow")?.addEventListener("click", () => {
    const btn = document.getElementById("drawer-follow");
    if (!btn || !btn.dataset.followTarget) return;
    openPotPanel(btn.dataset.followTarget, Number(btn.dataset.followLevel) || 1);
  });
  document.body.addEventListener("click", async (event) => {
    const coinsBtn = event.target.closest("[data-follow-coins]");
    if (!coinsBtn) return;
    const res = await json("/api/ladder/follow", "POST", { target: coinsBtn.dataset.followCoins, coins: 100, autoPrepare: state.autoPrepare });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    if (!res.ok) { alert(res.json.error || "Could not follow."); return; }
    paintFollow(res.json);
    await refreshRocketBoard();
  });
  document.getElementById("btn-confirm-follow")?.addEventListener("click", () => confirmFollow());

  document.getElementById("stop-ladder-auto-prepare")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled || !state.signed || !state.following || !state.autoPrepare) return;
    button.disabled = true;
    prepStatus.textContent = "Turning off auto-preparation…";
    try {
      const res = await json("/api/ladder/follow", "POST", { action: "disable-auto-prepare" });
      if (!res.ok || res.json.following !== true || res.json.autoPrepare !== false) throw new Error();
      followReadRevision += 1; // Ignore any refresh that read the previous setting during this request.
      state.autoPrepare = false;
      paintPreferences();
    } catch {
      prepStatus.textContent = "Could not confirm the change. Refresh to check your setting.";
    } finally { button.disabled = false; }
  });

  // Revoking sharing uses the existing preference route only; never start a ladder as a fallback.
  document.getElementById("stop-sharing-ladder")?.addEventListener("click", async (event) => {
    if (!state.signed || !state.shares) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const res = await json("/api/ladder/personal", "POST", { action: "allow-copy", allowCopy: false });
      if (!res.ok || res.json.allowCopy !== false) throw new Error();
      state.shares = false;
      prefStatus.textContent = "Sharing is off.";
      paintPreferences();
    } catch {
      prefStatus.textContent = "Could not confirm the change. Refresh to check your setting.";
    } finally { button.disabled = false; }
  });

  boot().catch(() => {});
  window.CKChallengeLadder = { refresh: () => boot() };
})();
