/* Replace Rocket Ladder Challenge surfaces with the Gemini 3D NBA Ladder. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  const hash = location.hash || "";
  if (PATH === "/dashboard" && /member=ladder/.test(hash)) {
    location.replace("/challenge-center");
    return;
  }

  function hideRocket() {
    document.querySelectorAll('[data-testid="rocket-ladder"], .rk').forEach((el) => {
      if (!el.hidden) el.hidden = true;
      if (el.style.display !== "none") el.style.display = "none";
    });
    if (document.getElementById("ck-gemini-ladder-bridge")) return;
    const rocket = document.querySelector('[data-testid="rocket-ladder"], .rk, [data-testid="challenge-nested-tabs"]');
    if (!rocket && !/member=ladder|member=challenges/.test(location.hash || "")) return;
    const host = document.querySelector(".mb-main") || document.getElementById("root");
    if (!host) return;
    const box = document.createElement("section");
    box.id = "ck-gemini-ladder-bridge";
    box.className = "ck-gemini-ladder-bridge";
    box.innerHTML = `<p>NBA Ladder Challenge</p><p>The 10-level 3D basketball ladder now lives on Challenge Center.</p><p><a href="/challenge-center">Open the 3D Ladder Arena →</a></p>`;
    host.prepend(box);
  }

  let ticking = false;
  const tick = () => {
    if (ticking) return;
    ticking = true;
    obs.disconnect();
    try { hideRocket(); } finally {
      ticking = false;
      obs.observe(document.documentElement, { childList: true, subtree: true });
    }
  };
  const obs = new MutationObserver(() => {
    if (!ticking) tick();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tick);
  else tick();
})();
