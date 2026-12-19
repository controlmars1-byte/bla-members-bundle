(function () {
  const toggle = document.querySelector("[data-nav-toggle]");
  const menu = document.getElementById("mobile-nav");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("is-open");
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    menu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        menu.classList.remove("is-open");
        menu.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  const stage = document.querySelector("[data-stage]");
  const world = document.querySelector("[data-world]");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!stage || !world || reduce) return;

  const setTilt = (x, y) => {
    world.style.setProperty("--tilt-x", x.toFixed(2) + "deg");
    world.style.setProperty("--tilt-y", y.toFixed(2) + "deg");
  };

  stage.addEventListener("pointermove", (event) => {
    const box = stage.getBoundingClientRect();
    const px = (event.clientX - box.left) / box.width - 0.5;
    const py = (event.clientY - box.top) / box.height - 0.5;
    setTilt(8 - py * 10, -12 + px * 14);
  });
  stage.addEventListener("pointerleave", () => setTilt(8, -12));
})();
