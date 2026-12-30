// The Props page (the homepage too) asks for its prices here, while its scripts are still on their way, instead of after them. site-speed.mjs puts this in
// the page itself. The first script that asks for an answer gets the one already on its way. The session answer is shared by everything that asks in the
// first seconds; the Challenge Center and the leaderboard use only that part. Every answer comes from the server to this page load, with the same sign-in
// as the page itself, and nothing is kept: accounts.js still checks whose page it is.
(function () {
  var hash = location.hash || "", path = location.pathname.replace(/\/+$/, ""), props = /^(|\/(props|dashboard|app|m))$/.test(path);
  if (!props && !/^\/(challenge-center|leaderboard)$/.test(path) || /[?&]tv=1(&|$)/.test(location.search + "&" + hash.replace(/^[^?]*\?/, "&"))) return;
  var ask = window.fetch, waiting = {}, early = ["session"];
  if (props && !/member=(?!court-kings)/.test(hash) && !/view=/.test(hash)) early.push("court-kings/slate", "court-kings/player-stats");
  early.forEach(function (route) {
    var answer = waiting["/api/" + route] = ask.call(window, "/api/" + route, { credentials: "same-origin", headers: { Accept: "application/json" } });
    answer.catch(function () {});
  });
  setTimeout(function () { waiting = {}; }, 10000);
  // The live scores of all games come from another site and are a lot to read. They wait until the first cards are up.
  var cards = props && new Promise(function (go) {
    setTimeout(go, early.length > 1 ? 6000 : 0);
    try {
      new PerformanceObserver(function (list, me) {
        if (list.getEntries().some(function (e) { return /\/api\/court-kings\/slate$/.test(e.name); })) { me.disconnect(); setTimeout(go, 1200); }
      }).observe({ type: "resource", buffered: true });
    } catch (_) { go(); }
  });
  window.fetch = function (url, options) {
    if (cards && typeof url === "string" && url.indexOf("https://site.api.espn.com/") === 0) { var late = arguments; return cards.then(function () { return ask.apply(window, late); }); }
    var args = arguments, get = !options || !options.method || options.method === "GET", answer = typeof url === "string" && get && waiting[url];
    // Something was saved, a new name for example: the session is asked for again. The page's own settings, saved by themselves, do not count.
    if (!get && String(url).indexOf("/api/account/state") < 0) delete waiting["/api/session"];
    if (!answer) return ask.apply(window, args);
    if (url !== "/api/session") delete waiting[url];
    return answer.then(function (r) { return url === "/api/session" ? r.clone() : r; }, function () { return ask.apply(window, args); });
  };
  if (!props) return;

  // Player cards far from the screen are not drawn until they come near it (board.css), so opening the list, a filter or a player is much quicker.
  // When the phone has nothing to do, each card is drawn once, a few at a time, to learn its real height. A card that is made again gets the height it
  // had, before anything is shown, so the page keeps its place when the list is refreshed.
  var html = document.documentElement, all = ".cks-root article[data-id]", heights = {}, frame = 0, busy = 0, seen = 0, width = innerWidth;
  var idle = function (then) { window.requestIdleCallback ? requestIdleCallback(then, { timeout: 200 }) : setTimeout(then, 40); };
  var each = function (list, what) { [].forEach.call(list, what); };
  html.setAttribute("data-ck-cards-wait", "");
  function known(card) { var h = heights[card.dataset.id]; if (h && !card.ckKnown) { card.ckKnown = 1; card.style.containIntrinsicBlockSize = "auto " + h + "px"; } return h; }
  function draw(drawn) {
    each(drawn || [], function (card) {
      var h = card.getBoundingClientRect().height; if (Math.abs(h - card.offsetHeight) > 1) h = card.offsetHeight; // turned or lifted right now
      if (card.isConnected && h) heights[card.dataset.id] = h - frame; card.style.contentVisibility = "";
    });
    var left = [], row = null; // whole rows: the cards of a row are as tall as the tallest
    each(document.querySelectorAll(all), function (card) { if (!known(card) && (left.length < 3 || card.offsetTop === row)) { left.push(card); row = card.offsetTop; } });
    if (!left.length || document.hidden) { busy = 0; return; }
    if (!frame) { var box = getComputedStyle(left[0]); frame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce(function (sum, side) { return sum + (parseFloat(box[side]) || 0); }, 0); }
    each(left, function (card) { card.style.contentVisibility = "visible"; });
    requestAnimationFrame(function () { idle(function () { draw(left); }); });
  }
  setInterval(function () { // Not before the cards have been there for a moment: the page is still busy then.
    seen = !busy && !document.hidden && [].some.call(document.querySelectorAll(all), function (card) { return !known(card); }) ? seen + 1 : 0;
    if (seen > 1) { busy = 1; idle(function () { draw(); }); }
  }, 1500);
  addEventListener("resize", function () { if (innerWidth !== width) { width = innerWidth; heights = {}; frame = 0; each(document.querySelectorAll(all), function (card) { card.ckKnown = 0; }); } });
  document.addEventListener("DOMContentLoaded", function () { new MutationObserver(function () { each(document.querySelectorAll(all), known); }).observe(document.body, { childList: true, subtree: true }); });
})();
