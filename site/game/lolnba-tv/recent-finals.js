const CATALOG_LIMIT = 256;
const CATALOG_BYTES = 64 * 1024;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TITLE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ,.'’!?&():-]*$/u;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const validDate = (stamp) => {
  if (typeof stamp !== "string" || !ISO_UTC.test(stamp)) return false;
  const date = new Date(stamp);
  return !Number.isNaN(date.valueOf()) && date.toISOString() === stamp;
};

/** Read a manually curated public catalog, never private race records. */
export function listRecentFinals(catalog, { now = new Date() } = {}) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.finals) || catalog.finals.length > CATALOG_LIMIT ||
      !(now instanceof Date) || Number.isNaN(now.valueOf())) {
    throw new TypeError("Invalid recent-finals catalog");
  }
  const multiplicity = new Map();
  for (const final of catalog.finals) {
    if (typeof final?.id === "string" && ID.test(final.id)) {
      multiplicity.set(final.id, (multiplicity.get(final.id) ?? 0) + 1);
    }
  }
  const approved = [];
  const current = now.toISOString();
  for (const final of catalog.finals) {
    if (final?.status !== "completed" || final.round !== "final" || final.publication !== "approved-for-tv" ||
        multiplicity.get(final.id) !== 1 || !Number.isSafeInteger(final.verifiedHumanRacerCount) ||
        final.verifiedHumanRacerCount < 5 || final.verifiedHumanRacerCount > 100 || typeof final.title !== "string" ||
        final.title.length > 80 || final.title.trim() !== final.title || !TITLE.test(final.title) ||
        !validDate(final.completedAt) || !validDate(final.approvedAt) ||
        final.completedAt > final.approvedAt || final.approvedAt > current ||
        final.media !== "replays/" + final.id + ".mp4") continue;
    approved.push({ id: final.id, title: final.title, completedAt: final.completedAt, media: final.media });
  }
  return approved.sort((a, b) => a.completedAt === b.completedAt
    ? (a.id < b.id ? -1 : 1) : (a.completedAt > b.completedAt ? -1 : 1)).slice(0, 12);
}

async function getPublicCatalog() {
  const response = await fetch(new URL("./published-finals.json", import.meta.url), {
    credentials: "omit", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok || !response.body) throw new Error("Finals catalog unavailable");
  const stream = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > CATALOG_BYTES) throw new Error("Finals catalog too large");
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await stream.cancel().catch(() => {});
  }
}

if (typeof document !== "undefined") {
  const byId = (id) => document.getElementById(id);
  const list = byId("finals");
  const status = byId("status");
  const player = byId("player");
  const video = byId("final-video");
  const playerStatus = byId("video-status");
  let openedBy;
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
  video.addEventListener("error", () => {
    if (!player.hidden) playerStatus.textContent = "This recording couldn’t be played.";
  });
  byId("close-player").addEventListener("click", () => {
    player.hidden = true;
    video.pause();
    video.removeAttribute("src");
    video.load();
    openedBy?.focus();
  });

  function showFinals(finals) {
    if (finals.length === 0) {
      list.hidden = true;
      status.textContent = "No finals have been published yet.";
      return;
    }
    status.textContent = finals.length + (finals.length === 1 ? " final available." : " finals available.");
    const rows = document.createDocumentFragment();
    for (const final of finals) {
      const card = document.createElement("li");
      const title = document.createElement("h3");
      title.textContent = final.title;
      const detail = document.createElement("p");
      const time = document.createElement("time");
      time.dateTime = final.completedAt;
      time.textContent = date.format(new Date(final.completedAt)) + " UTC";
      detail.append(time);
      const play = document.createElement("button");
      play.type = "button";
      play.textContent = "Watch final";
      play.setAttribute("aria-label", "Watch final: " + final.title);
      play.addEventListener("click", () => {
        openedBy = play;
        playerStatus.textContent = "";
        byId("now-playing").textContent = final.title;
        player.hidden = false;
        video.src = new URL(final.media, import.meta.url).href;
        video.play().catch(() => {});
        byId("now-playing").focus();
      });
      card.append(title, detail, play);
      rows.append(card);
    }
    list.replaceChildren(rows);
    list.hidden = false;
  }

  getPublicCatalog().then((catalog) => showFinals(listRecentFinals(catalog))).catch(() => {
    status.textContent = "Recent finals are unavailable right now.";
    list.hidden = true;
  });
}
