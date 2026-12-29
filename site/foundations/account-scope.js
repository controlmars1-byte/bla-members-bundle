// Blocking bootstrap runs before any board bundle reads persisted state.
(() => {
  const owner = decodeURIComponent(document.currentScript.dataset.owner);
  document.documentElement.dataset.ckOwner = owner;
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
  try { reset(owner); } catch { /* Storage disabled. Account sync fails closed. */ }
})();
