(function () {
  // Presentation paused while the NFT cards are redesigned; data and eligibility remain unchanged.
  const SHOW_NFT_PRIZE_DECK = false;
  const FALLBACK = [
    { level: 1, rocketName: "Starter", badge: "🚀", description: "Complete your first verified Ladder Challenge level.", name: "Rookie Launch NFT", rarity: "COMMON", tier: "common", edition: "#001", perk: "Collectible Starter Foil Card", boostPoints: 0, ladderTier: "Rookie", multiplier: 1.2 },
    { level: 2, rocketName: "Ignition", badge: "🔥", description: "Build momentum with your second verified level.", name: "Ignition Spark NFT", rarity: "COMMON", tier: "common", edition: "#002", perk: "Flame-Edge Collectible Card", boostPoints: 0, ladderTier: "Prospect", multiplier: 1.4 },
    { level: 3, rocketName: "Blue Flame", badge: "💠", description: "Reach the third stage of your Ladder Challenge journey.", name: "Blue Flame Holo NFT", rarity: "UNCOMMON", tier: "uncommon", edition: "#003", perk: "Holographic Blue Prism Card", boostPoints: 0, ladderTier: "Rising Star", multiplier: 1.6 },
    { level: 4, rocketName: "Reinforced Hull", badge: "🛡️", description: "Strengthen your run with a fourth completed level.", name: "Iron Shield Foil NFT", rarity: "RARE", tier: "rare", edition: "#004", perk: "Metallic Shield Collectible Card", boostPoints: 0, ladderTier: "Starter", multiplier: 1.8 },
    { level: 5, rocketName: "Twin Engines", badge: "⚡", description: "Unlock twin-engine flight at level five.", name: "Twin Engines Surge NFT", rarity: "RARE", tier: "rare", edition: "#005", perk: "NFT Prize Card + 5X Boost + 5 BP", boostPoints: 5, ladderTier: "Sixth Man", multiplier: 2.0 },
    { level: 6, rocketName: "Orbit", badge: "🪐", description: "Reach Orbit at level six.", name: "Orbital Rings Holo NFT", rarity: "EPIC", tier: "epic", edition: "#006", perk: "Zero-G Orbital Foil NFT + 5 BP", boostPoints: 5, ladderTier: "All-Star", multiplier: 2.2 },
    { level: 7, rocketName: "Advanced Flight", badge: "🌌", description: "Push beyond Orbit with a seventh completed level.", name: "Deep Space Flight NFT", rarity: "EPIC", tier: "epic", edition: "#007", perk: "Cosmic Nebula Holo NFT + 5 BP", boostPoints: 5, ladderTier: "Franchise", multiplier: 2.4 },
    { level: 8, rocketName: "Hyperdrive", badge: "💫", description: "Reach Hyperdrive at level eight.", name: "Hyperdrive Prism NFT", rarity: "LEGENDARY", tier: "legendary", edition: "#008", perk: "Gold-Edge Hyperdrive NFT + 5 BP", boostPoints: 5, ladderTier: "Superstar", multiplier: 3.0 },
    { level: 9, rocketName: "Elite", badge: "👑", description: "Enter the Elite tier at level nine.", name: "Court Kingz Crown NFT", rarity: "LEGENDARY", tier: "legendary", edition: "#009", perk: "Royal Gold Crown NFT + 5 BP", boostPoints: 5, ladderTier: "MVP", multiplier: 3.8 },
    { level: 10, rocketName: "Victory", badge: "🏆", description: "Complete all ten existing Ladder Challenge levels.", name: "Kingz Victory Grail NFT", rarity: "MYTHIC", tier: "mythic", edition: "#010 · 1/1", perk: "Mythic Championship Grail NFT", boostPoints: 5, ladderTier: "Legend", multiplier: 5.0 },
  ];
  const LEVEL1_NOTE = "Only ladders started from Level 1 qualify for NFT Card prizes. Late starters who follow mid-ladder can follow bets, but do not unlock or claim NFT Card prizes.";
  const decks = new Map();
  let catalog = FALLBACK.slice();

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function clamp(level) {
    const n = Number(level);
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(10, Math.round(n)));
  }

  function cardsFor(level, source, options) {
    const active = clamp(level);
    const eligible = !options || options.eligible !== false;
    const base = Array.isArray(source) && source.length === 10 ? source : catalog;
    return base.map((card) => {
      const reached = Number(card.level) <= active;
      const unlocked = eligible && reached;
      return {
        ...card,
        prizeType: "NFT Card",
        prizeLabel: card.prizeLabel || `Level ${card.level} NFT Card Prize`,
        eligible,
        reached,
        unlocked,
        current: Number(card.level) === active,
        status: unlocked ? "Unlocked" : "Locked",
        lockLabel: unlocked ? "Unlocked NFT Card" : eligible ? `🔒 Unlock at Level ${card.level}` : "🔒 Level 1 start required",
      };
    });
  }

  function cardHtml(card) {
    const locked = !card.unlocked;
    return `<article class="ck-level-card is-tier-${esc(card.tier)} ${locked ? "is-locked" : "is-unlocked"}${card.current ? " is-current" : ""}" data-level-card="${esc(card.level)}" data-unlocked="${locked ? "0" : "1"}" data-prize="nft-card">
      <div class="ck-level-card-top">
        <span class="ck-level-card-tag">♛ NFT CARD PRIZE · LEVEL ${esc(card.level)}</span>
        <span class="ck-level-card-serial">${esc(card.edition)}</span>
      </div>
      <div class="ck-level-card-center">
        <div class="ck-level-card-badge">${esc(card.badge)}</div>
        <div class="ck-level-card-copy">
          <span class="ck-level-card-rarity">${esc(card.rarity)} EDITION · ${esc(String(card.rocketName || "").toUpperCase())}</span>
          <strong class="ck-level-card-name">${esc(card.name)}</strong>
          <span class="ck-level-card-perk">${esc(card.perk)}</span>
        </div>
      </div>
      <p class="ck-level-card-desc">${esc(card.description || "")}</p>
      <p class="ck-level-card-meta">${esc(card.ladderTier || "")} · x${Number(card.multiplier || 0).toFixed(1)} multiplier</p>
      <div class="ck-level-card-foot">
        <span class="ck-level-card-status">${esc(card.lockLabel)}</span>
        <b>${card.boostPoints ? "+" + esc(card.boostPoints) + " BP" : "LVL " + esc(card.level)}</b>
      </div>
    </article>`;
  }

  function deckState(id) {
    if (!decks.has(id)) decks.set(id, { index: 0, dragX: 0, dragging: false, startX: 0, startY: 0, locked: null, active: false });
    return decks.get(id);
  }

  function paintDeck(el, rebuild) {
    const id = el.id || "level-cards";
    const state = deckState(id);
    const cards = el._ckCards || [];
    const card = cards[state.index] || cards[0];
    const stage = el.querySelector("[data-swipe-stage]");
    const hint = el.querySelector("[data-swipe-hint]");
    const prev = el.querySelector("[data-swipe-prev]");
    const next = el.querySelector("[data-swipe-next]");
    const tier = el.querySelector(".ck-swipe-tier");
    if (!card || !stage) return;
    if (rebuild !== false) stage.innerHTML = cardHtml(card);
    const article = stage.querySelector(".ck-level-card");
    if (article) {
      article.style.transform = state.dragX ? `translateX(${state.dragX}px) rotate(${(state.dragX * 0.035).toFixed(2)}deg)` : "";
      article.classList.toggle("is-dragging", !!state.dragging);
    }
    if (hint) hint.textContent = `← Swipe NFT Card prizes (${state.index + 1} / ${cards.length}) →`;
    if (tier) tier.textContent = `${card.rarity} NFT CARD`;
    if (prev) prev.disabled = state.index <= 0;
    if (next) next.disabled = state.index >= cards.length - 1;
    el.querySelectorAll("[data-swipe-dot]").forEach((dot) => {
      const on = Number(dot.dataset.swipeDot) === state.index;
      dot.classList.toggle("is-on", on);
      dot.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function go(el, nextIndex) {
    const state = deckState(el.id || "level-cards");
    const max = Math.max(0, (el._ckCards || []).length - 1);
    state.index = Math.max(0, Math.min(max, nextIndex));
    state.dragX = 0;
    paintDeck(el);
  }

  function bindDeck(el) {
    if (el._ckBound) return;
    el._ckBound = true;
    const state = deckState(el.id || "level-cards");
    el.addEventListener("click", (event) => {
      const prev = event.target.closest("[data-swipe-prev]");
      const next = event.target.closest("[data-swipe-next]");
      const dot = event.target.closest("[data-swipe-dot]");
      if (prev) go(el, state.index - 1);
      if (next) go(el, state.index + 1);
      if (dot) go(el, Number(dot.dataset.swipeDot));
    });
    const start = (x, y) => {
      state.active = true;
      state.startX = x;
      state.startY = y;
      state.locked = null;
      state.dragging = true;
    };
    const move = (x, y, event) => {
      if (!state.active) return;
      const dx = x - state.startX;
      const dy = y - state.startY;
      if (state.locked === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) state.locked = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      if (state.locked === "x") {
        if (event && event.cancelable) event.preventDefault();
        state.dragX = Math.max(-130, Math.min(130, dx));
        paintDeck(el, false);
      }
    };
    const end = () => {
      if (!state.active) return;
      if (state.locked === "x") {
        if (state.dragX < -42) go(el, state.index + 1);
        else if (state.dragX > 42) go(el, state.index - 1);
        else {
          state.dragX = 0;
          state.dragging = false;
          paintDeck(el, false);
        }
      }
      state.active = false;
      state.dragging = false;
      state.locked = null;
      state.dragX = 0;
      paintDeck(el, false);
    };
    const stageOf = () => el.querySelector("[data-swipe-stage]");
    el.addEventListener("touchstart", (event) => {
      if (!stageOf() || !stageOf().contains(event.target)) return;
      const t = event.touches && event.touches[0];
      if (t) start(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener("touchmove", (event) => {
      if (!state.active) return;
      const t = event.touches && event.touches[0];
      if (t) move(t.clientX, t.clientY, event);
    }, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    el.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      if (event.target.closest("button, a")) return;
      if (!stageOf() || !stageOf().contains(event.target)) return;
      start(event.clientX, event.clientY);
    });
    window.addEventListener("mousemove", (event) => {
      if (state.active) move(event.clientX, event.clientY, event);
    });
    window.addEventListener("mouseup", () => {
      if (state.active) end();
    });
    el.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") go(el, state.index - 1);
      if (event.key === "ArrowRight") go(el, state.index + 1);
    });
  }

  function render(target, level, source, options) {
    const el = typeof target === "string" ? document.getElementById(target) : target;
    if (!el) return cardsFor(level, source, options);
    const opts = options || {};
    const cards = cardsFor(level, source, opts);
    if (!SHOW_NFT_PRIZE_DECK) {
      el.hidden = true;
      el.removeAttribute("tabindex");
      el.replaceChildren();
      return cards;
    }
    el.hidden = false;
    const unlocked = cards.filter((card) => card.unlocked);
    const state = deckState(el.id || "level-cards");
    if (el._ckLevel !== clamp(level)) state.index = Math.max(0, clamp(level) - 1);
    el._ckLevel = clamp(level);
    el._ckCards = cards;
    el.classList.add("ck-level-cards");
    el.tabIndex = 0;
    // bare: card only. The prize rules text lives on the Settings page (owner request, 21 Dec 2026).
    const head = opts.bare ? "" : `
      <div class="ck-level-cards-head">
        <div>
          <h2>${esc(opts.title || "Ladder Challenge NFT Card Prizes")}</h2>
          <p>${unlocked.length} of 10 NFT Card prizes unlocked at Level ${clamp(level)}. Each level unlocks one NFT Card.</p>
          <p>${esc(opts.note || LEVEL1_NOTE)}</p>
        </div>
      </div>`;
    el.innerHTML = `${head}
      <div class="ck-swipe-wrap" data-testid="nft-prize-deck">
        <div class="ck-swipe-meta">
          <span class="ck-swipe-hint" data-swipe-hint></span>
          <span class="ck-swipe-tier">${esc((cards[state.index] || cards[0]).rarity)} NFT CARD</span>
        </div>
        <div class="ck-swipe-stage" data-swipe-stage></div>
        <div class="ck-swipe-nav">
          <button type="button" class="ck-swipe-btn" data-swipe-prev aria-label="Previous level NFT Card prize">‹ Prev</button>
          <div class="ck-swipe-dots" role="tablist" aria-label="Ladder Challenge NFT Card prizes">
            ${cards.map((card, idx) => `<button type="button" role="tab" class="ck-swipe-dot${card.unlocked ? " is-unlocked" : ""}" data-swipe-dot="${idx}" aria-label="Level ${card.level} NFT Card">L${card.level}</button>`).join("")}
          </div>
          <button type="button" class="ck-swipe-btn" data-swipe-next aria-label="Next level NFT Card prize">Next ›</button>
        </div>
      </div>
    `;
    bindDeck(el);
    paintDeck(el);
    return cards;
  }

  function renderSummary(target, level, source, label, options) {
    return render(target, level, source, { ...(options || {}), title: label || "NFT Card Prizes" });
  }

  async function loadCatalog() {
    try {
      const res = await fetch("/api/ladder/official", { credentials: "same-origin" });
      const json = await res.json().catch(() => ({}));
      if (Array.isArray(json.levelCards) && json.levelCards.length === 10) catalog = json.levelCards;
      return json;
    } catch {
      return {};
    }
  }

  window.CKLevelCards = { cardsFor, render, renderSummary, loadCatalog, getCatalog: () => catalog.slice() };
})();
