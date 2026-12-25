(async function () {
  const session = window.CK_SESSION || await window.CKProfile.loadSession();
  if (!session) {
    location.replace("/sign-in");
    return;
  }

  const tabs = Array.from(document.querySelectorAll("[data-info-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-info-panel]"));
  function selectTab(key, focusTab) {
    tabs.forEach((tab) => {
      const on = tab.getAttribute("data-info-tab") === key;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.setAttribute("tabindex", on ? "0" : "-1");
      if (on && focusTab) tab.focus();
    });
    panels.forEach((panel) => {
      panel.hidden = panel.getAttribute("data-info-panel") !== key;
    });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab.getAttribute("data-info-tab"), false));
    tab.addEventListener("keydown", (e) => {
      let next = i;
      if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      else return;
      e.preventDefault();
      selectTab(tabs[next].getAttribute("data-info-tab"), true);
    });
  });
  if (location.hash === "#signal-results-info" || (window.CK_INFO_GO && window.CK_INFO_GO.at === "signal-results-info")) selectTab("results", false);
})();
