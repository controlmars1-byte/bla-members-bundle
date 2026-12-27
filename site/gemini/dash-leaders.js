/* Dashboard > Leaders: the same two boards as the Leaderboard page, in place of the old Boost Points view (owner, 26 Dec 2026).
   Real members only, from /api/public/leaderboards. */
(function () {
  const BOARD = `<section class="lbg"><div class="lbg-tabs" role="tablist" aria-label="Leaderboards"><button type="button" class="lbg-tab is-on" role="tab" id="dlb-tab-rocket" aria-controls="dlb-panel-rocket" aria-selected="true" data-lb-tab="rocket"><img src="/art/leaderboard/tab-ladder.webp" width="144" height="164" alt="" /><span>Ladder Challenge</span></button><button type="button" class="lbg-tab" role="tab" id="dlb-tab-pro" aria-controls="dlb-panel-pro" aria-selected="false" data-lb-tab="pro"><img src="/art/leaderboard/tab-pro.webp" width="144" height="144" alt="" /><span>Professional Bettors</span></button></div><section class="lb-board" id="dlb-panel-rocket" role="tabpanel" aria-labelledby="dlb-tab-rocket" data-lb-board="rocket"><div class="lbg-head"><div><h2><img src="/art/leaderboard/title-ladder.webp" width="900" height="130" alt="Ladder Challenge" /></h2><p>Ranked by strike rate: 10-level ladders completed out of ladders finished</p></div></div><div class="full-lb-scroll overflow-x-auto" tabindex="0" role="region" aria-label="Ladder Challenge ranks 1 to 50"><table class="w-full text-left border-collapse min-w-[680px]"><thead><tr><th scope="col" class="py-2 px-4 font-bold">Rank</th><th scope="col" class="py-2 px-4 font-bold">Member</th><th scope="col" class="py-2 px-4 font-bold">10-level strike</th><th scope="col" class="py-2 px-4 font-bold text-right">Level now</th></tr></thead><tbody id="dash-rocket-lb" class="text-sm"></tbody></table></div></section><section class="lb-board" id="dlb-panel-pro" role="tabpanel" aria-labelledby="dlb-tab-pro" data-lb-board="pro" hidden><div class="lbg-head"><div><h2><img src="/art/leaderboard/title-pro.webp" width="900" height="135" alt="Professional Bettors" /></h2><p>Ranked by hit rate, then weeks in a row in profit</p></div></div><div class="full-lb-scroll overflow-x-auto" tabindex="0" role="region" aria-label="Professional Bettors ranks 1 to 50"><table class="w-full text-left border-collapse min-w-[680px]"><thead><tr><th scope="col" class="py-2 px-4 font-bold">Rank</th><th scope="col" class="py-2 px-4 font-bold">Bettor</th><th scope="col" class="py-2 px-4 font-bold">Hit rate</th><th scope="col" class="py-2 px-4 font-bold">Weeks up in a row</th><th scope="col" class="py-2 px-4 font-bold text-right">Units</th></tr></thead><tbody id="dash-pro-lb" class="text-sm"></tbody></table></div></section></section>`;
  let data = null, last = 0, busy = false;
  function paint() {
    const p = window.CKLeaderboardPreview;
    if (p && data) p.paintBoard({ limit: 50, liveOnly: true, rocketBodyId: "dash-rocket-lb", proBodyId: "dash-pro-lb", liveRocket: data.ladderLeaders, livePro: data.progress });
  }
  async function load() {
    if (busy) return;
    busy = true; last = Date.now();
    try { const r = await fetch("/api/public/leaderboards", { credentials: "same-origin" }); if (r.ok) data = await r.json(); } catch (_) { /* tried again when the tab is next opened */ }
    busy = false; paint();
  }
  function mount() {
    const old = document.querySelector('[data-testid="boost-leaderboard"]');
    if (!old || !old.parentElement || !window.CKLeaderboardPreview) return;
    let box = old.parentElement.querySelector(":scope > .ck-dash-lb");
    if (!box) {
      box = document.createElement("div");
      box.className = "ck-dash-lb";
      box.innerHTML = BOARD + '<p class="ck-dash-lb-links"><a href="/leaderboard">Copy a member on the full leaderboard</a> · <a href="/info">How it works</a></p>';
      old.after(box);
      window.CKLeaderboardPreview.bindTabs(box);
      paint();
    }
    if (Date.now() - last > 60000) load();
  }
  let queued = false;
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mount(); }); } }).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
