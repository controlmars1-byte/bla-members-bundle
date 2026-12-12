// Shot Clock Practice return link. Opened from the Kingz City Training Facility
// (?from=training) it returns there; any other entry keeps the original
// "Back to Streetball City" link. Relative paths work on member and guest hosts.
export function shotClockReturn(search = "") {
  const from = new URLSearchParams(search).get("from");
  return from === "training"
    ? { href: "./kingz-city/index.html#training", label: "← Back to Training Facility" }
    : { href: "./index.html", label: "← Back to Streetball City" };
}

if (typeof document !== "undefined") {
  const link = document.getElementById("shot-clock-back");
  if (link) {
    const { href, label } = shotClockReturn(location.search);
    link.href = href;
    link.textContent = label;
  }
}
