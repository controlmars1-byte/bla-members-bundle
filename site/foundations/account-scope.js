// Blocking bootstrap runs before any board bundle reads persisted state.
(() => {
  const owner = decodeURIComponent(document.currentScript.dataset.owner);
  document.documentElement.dataset.ckOwner = owner;
  if (document.currentScript.dataset.checkout) document.documentElement.dataset.ckCheckout = document.currentScript.dataset.checkout;
  const premium = document.currentScript.dataset.premium === "true";
  const themes = new Set(["npb.mb.style","npb.ck.theme","npb.mb.palette"]);
  const scoped = key => /^(bla\.|npb\.|ck\.)/.test(key) && !themes.has(key);
  function reset(next) {
    for (const store of [localStorage,sessionStorage]) {
      if (next === "guest" || store.getItem("account-context-owner") !== next) {
        for (const key of Object.keys(store)) if (scoped(key)) store.removeItem(key);
      }
      if (!premium && store.getItem("account-context-premium") !== "false") {
        store.removeItem("ck.universal.props.v1");
        store.removeItem("ck.board.slateCache.v1");
      }
      store.setItem("account-context-premium",String(premium));
      store.setItem("account-context-owner",next);
    }
  }
  window.ckResetAccountScope = reset;
  try {
    // Recover only the requested navigation destination after clearing another account.
    const settings = owner !== "guest" && location.pathname === "/dashboard" &&
      new URLSearchParams(location.hash.split("?")[1]).get("member") === "settings";
    const destination = settings && sessionStorage.getItem("ck.settings.go");
    reset(owner);
    if (settings) {
      sessionStorage.setItem("bla.tab", "settings");
      const go = destination && JSON.parse(destination);
      let search;
      if (go?.tab === "info" && go.at === "signal-results-info" && typeof go.search === "string") {
        const params = new URLSearchParams(go.search);
        const slate = params.get("slate");
        const signal = params.get("signal");
        if (/^\d{4}-\d{2}-\d{2}$/.test(slate) && Number.isFinite(Date.parse(slate)) &&
            new Date(slate).toISOString().slice(0, 10) === slate && params.getAll("slate").length === 1 &&
            params.getAll("signal").length <= 1 && [null, "King", "Queen"].includes(signal)) {
          search = "?slate=" + slate + (signal ? "&signal=" + signal : "");
        }
      }
      if (go?.tab === "info") sessionStorage.setItem("ck.settings.go", JSON.stringify({
        tab: "info", search, at: /^[a-z0-9-]{1,80}$/i.test(go.at) ? go.at : "settings-info"
      }));
    }
  } catch { /* Storage disabled. Account sync fails closed. */ }
})();
