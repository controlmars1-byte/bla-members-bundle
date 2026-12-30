/* Approved graffiti lettering (owner's original art, 24 Dec 2026).
   Marks a label for its artwork only when the real text matches exactly. The text stays in the page for screen
   readers, and every link, button, count and route is untouched. Styles: graffiti-art.css */
(function (root) {
  const LABELS = [
    ["header nav a, #ck-public-nav nav a, .ck-nav-drawer-link", { props: "nav-props", "challenge center": "nav-challenge-center", leaderboard: "nav-leaderboard", "top prop results": "nav-top-prop-results", bot: "nav-bot", settings: "nav-settings" }],
    [".ck-public-signin, header [data-signed-out]", { "sign in": "members" }],
    [".cks-rail-head > span, .cks-filters-dialog-head strong", { "filters & sorting": "filters-sorting" }],
    [".cks-drawer-topbar > strong", { "player details": "player-details", "players cards": "players-cards" }],
    [".cks-hero-pill > span", { matchup: "matchup", "shot zones": "shot-zones", "game pace": "game-pace" }],
    [".cks-root th", { rank: "rank" }],
    [".cks-top-right-tools > button", { "top prop results": "top-prop-results", "top 50 scorers": "top-50-scorers", filters: "filters" }],
    [".cks-table [data-act='toggle-list']", { "+ add": "add" }],
    [":is(.cks-b3, .cks-mcard) [data-act='toggle-list']", { "+ add to slip": "add" }],
    [".cks-mobile-heat-row > span", { "score heat": "score-heat" }],
    [".ck-prog3d-title > strong", { "my progress": "my-progress" }],
    ["[data-gfx-label='overs-by-market']", { "overs by market": "overs-by-market" }],
  ];
  // "Filters & sorting (3)" is the same label with a live count, so the count is kept beside the art.
  function match(text, names) {
    const m = String(text || "").replace(/\s+/g, " ").trim().match(/^(.*?)(?: (\(\d+(?: active)?\)))?$/i);
    const art = names[m[1].toLowerCase()];
    return art ? { art, count: m[2] || "" } : null;
  }
  if (!root.document) { root.CKGraffitiMatch = match; return; }
  function paint() {
    for (const [selector, names] of LABELS) {
      for (const el of document.querySelectorAll(selector)) {
        const hit = match(el.textContent, names);
        if (!hit) { if (el.dataset.gfx) { delete el.dataset.gfx; delete el.dataset.gfxCount; } continue; }
        if (el.dataset.gfx !== hit.art) el.dataset.gfx = hit.art;
        if ((el.dataset.gfxCount || "") !== hit.count) el.dataset.gfxCount = hit.count;
        // Goes to the same sign-in page as before; the spoken name says both words.
        if (hit.art === "members" && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", "Members, sign in");
      }
    }
  }
  // Painted minutes badges: the live text label stays on screen until its own picture has really loaded, and if it never does.
  for (const name of ["role-falling", "minutes-increasing"]) {
    const img = new Image();
    img.onload = () => document.documentElement.classList.add(`ck-art-${name}`);
    img.src = `/art/graffiti/${name}.webp`;
  }
  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  paint();
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, characterData: true });
})(typeof window !== "undefined" ? window : globalThis);
