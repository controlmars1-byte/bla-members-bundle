// Full screen for the solo game: a button on the start card and a small one in the corner while running.
// Phones that cannot do it (iPhone Safari) never see the buttons.
(() => {
  const page = document.documentElement, ask = page.requestFullscreen || page.webkitRequestFullscreen;
  const on = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const card = document.getElementById("btn-full"), corner = document.getElementById("hud-full");
  if (!ask || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) return;
  const paint = () => { const f = on(); card.textContent = f ? "EXIT FULL SCREEN" : "FULL SCREEN"; corner.textContent = f ? "\u2715" : "\u26F6"; corner.setAttribute("aria-label", f ? "Exit full screen" : "Full screen"); };
  const flip = async (e) => {
    e.currentTarget.blur(); // so the space bar goes back to jumping
    try { if (on()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); else await ask.call(page, { navigationUI: "hide" }); } catch { /* the phone said no: the game carries on as it was */ }
  };
  for (const b of [card, corner]) { b.hidden = false; b.addEventListener("click", flip); }
  for (const name of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(name, paint);
  paint();
})();
