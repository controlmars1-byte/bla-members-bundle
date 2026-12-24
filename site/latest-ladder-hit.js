(function () {
  const card = document.querySelector(".ck-latest-hit");
  async function update() {
    try {
      const r = await fetch("/api/public/latest-ladder-hit", { credentials: "omit", cache: "no-store" });
      if (!r.ok) throw Error();
      const { hit } = await r.json();
      if (!hit || !Number.isInteger(hit.level) || hit.level < 1 || hit.level > 10 || typeof hit.pick !== "string" || !hit.pick.trim()) throw Error();
      card.querySelector("[data-hit-level]").textContent = "Level " + hit.level + " · HIT";
      card.querySelector("[data-hit-pick]").textContent = hit.pick;
      card.classList.add("ck-verified");
    } catch {
      card.classList.remove("ck-verified");
      card.querySelector("[data-hit-level]").textContent = "Result unavailable";
      card.querySelector("[data-hit-pick]").textContent = "";
    }
  }
  if (card) {
    update();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
    setInterval(() => { if (!document.hidden) update(); }, 60000);
  }
})();
