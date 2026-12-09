const LABELS = new Map([
  ["dunk", "Dunk"], ["comeback-win", "Comeback win"], ["photo-finish", "Photo finish"],
  ["knockout", "Knockout"], ["collision", "Collision"], ["celebration", "Celebration"],
]);
export const MAX_FILE_BYTES = 512 * 1024;
const ALIAS = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]*$/u;
const TECH_KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const validInteger = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

export function readReplay(json) {
  if (typeof json !== "string" || json.length > MAX_FILE_BYTES ||
      new TextEncoder().encode(json).byteLength > MAX_FILE_BYTES) throw new Error("Replay file is too large.");
  let replay;
  try { replay = JSON.parse(json); } catch { throw new Error("That file is not valid JSON."); }
  const m = replay?.manifest;
  if (m?.schemaVersion !== 1 || ![30, 60].includes(m.tickRateHz) ||
      typeof m.physicsVersion !== "string" || !TECH_KEY.test(m.physicsVersion) ||
      typeof m.courseHash !== "string" || !SHA256.test(m.courseHash) ||
      typeof m.digest !== "string" || !SHA256.test(m.digest) ||
      !validInteger(m.seed, 0, 0xffffffff) || !validInteger(m.finishTick, 0, m.tickRateHz * 1800) ||
      typeof m.truncated !== "boolean" || !Array.isArray(replay?.events) ||
      !validInteger(m.eventCount, 0, 2048) || m.eventCount !== replay.events.length ||
      !Array.isArray(replay.highlights) || replay.highlights.length > Math.min(12, m.eventCount)) {
    throw new Error("That file is not a supported Cinema replay.");
  }
  const readEvent = (event) => {
    const { tick, kind, alias } = event ?? {};
    if (!validInteger(tick, 0, m.finishTick) || !LABELS.has(kind) ||
        typeof alias !== "string" || alias.length > 48 || alias.trim() !== alias || !ALIAS.test(alias)) {
      throw new Error("Replay has an unsupported event.");
    }
    return { tick, kind, alias, label: LABELS.get(kind) };
  };
  const ordered = (events) => {
    let last = -1;
    return events.map((event) => {
      const clean = readEvent(event);
      if (clean.tick < last) throw new Error("Replay events are out of order.");
      last = clean.tick;
      return clean;
    });
  };
  const events = ordered(replay.events);
  const highlights = ordered(replay.highlights);
  // A highlight must be a distinct occurrence already present in the timeline.
  const counts = new Map();
  const key = ({ tick, kind, alias }) => JSON.stringify([tick, kind, alias]);
  for (const event of events) counts.set(key(event), (counts.get(key(event)) ?? 0) + 1);
  for (const event of highlights) {
    const candidate = key(event);
    if (!counts.get(candidate)) throw new Error("Replay highlight is not in the event timeline.");
    counts.set(candidate, counts.get(candidate) - 1);
  }
  return { rate: m.tickRateHz, finishTick: m.finishTick, truncated: m.truncated, events, highlights };
}

export function formatTick(tick, rate) {
  const tenths = Math.floor(tick * 10 / rate);
  const minutes = String(Math.floor(tenths / 600)).padStart(2, "0");
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, "0");
  return minutes + ":" + seconds + "." + (tenths % 10);
}

export const SAMPLE_REPLAY = {
  "manifest": {
    "schemaVersion": 1,
    "physicsVersion": "cinema-sample-v1",
    "courseHash": "8d8b7f4b3abeb659fb3062843eb00a5aadbfaf9173175ffb537272e43dc03d67",
    "seed": 37,
    "tickRateHz": 60,
    "finishTick": 7217,
    "eventCount": 7,
    "truncated": false,
    "digest": "c1b3fe8c4b040ea8dcb7db7d294493a201fa05122a9211de6bffd0af0c38a71f"
  },
  "events": [
    {
      "tick": 743,
      "kind": "collision",
      "alias": "Baseline Ace"
    },
    {
      "tick": 1952,
      "kind": "dunk",
      "alias": "Street King"
    },
    {
      "tick": 3721,
      "kind": "knockout",
      "alias": "Café Hoops"
    },
    {
      "tick": 5586,
      "kind": "dunk",
      "alias": "Baseline Ace"
    },
    {
      "tick": 7094,
      "kind": "photo-finish",
      "alias": "Street King"
    },
    {
      "tick": 7094,
      "kind": "comeback-win",
      "alias": "Street King"
    },
    {
      "tick": 7168,
      "kind": "celebration",
      "alias": "Street King"
    }
  ],
  "highlights": [
    {
      "tick": 743,
      "kind": "collision",
      "alias": "Baseline Ace"
    },
    {
      "tick": 1952,
      "kind": "dunk",
      "alias": "Street King"
    },
    {
      "tick": 3721,
      "kind": "knockout",
      "alias": "Café Hoops"
    },
    {
      "tick": 5586,
      "kind": "dunk",
      "alias": "Baseline Ace"
    },
    {
      "tick": 7094,
      "kind": "photo-finish",
      "alias": "Street King"
    },
    {
      "tick": 7094,
      "kind": "comeback-win",
      "alias": "Street King"
    },
    {
      "tick": 7168,
      "kind": "celebration",
      "alias": "Street King"
    }
  ]
};

if (typeof document !== "undefined") {
  const byId = (id) => document.getElementById(id);
  const results = byId("results");
  const status = byId("status");
  const file = byId("replay-file");
  const clear = byId("clear");
  let latest = 0;

  function reset(message) {
    results.hidden = clear.hidden = true;
    byId("highlights").replaceChildren();
    byId("timeline").replaceChildren();
    status.textContent = message;
  }

  function addEvents(container, events, rate, cards) {
    const items = document.createDocumentFragment();
    for (const { tick, label, alias } of events) {
      const item = document.createElement("li");
      item.className = cards ? "item card" : "item";
      const title = document.createElement("strong");
      title.textContent = label;
      const timestamp = document.createElement("span");
      timestamp.className = "time";
      timestamp.textContent = formatTick(tick, rate);
      const who = document.createElement("span");
      who.className = "who";
      who.textContent = alias;
      item.append(title, timestamp, who);
      items.append(item);
    }
    container.replaceChildren(items);
  }

  function show(replay, sample) {
    const { rate, finishTick, truncated, events, highlights } = replay;
    byId("source-tag").textContent = sample ? "Sample data · not a real race" : "Local file · not verified";
    byId("race-info").textContent = "Race duration " + formatTick(finishTick, rate);
    byId("timeline-count").textContent = events.length + " events" + (truncated ? " · log limit reached" : "");
    byId("empty-highlights").hidden = highlights.length > 0;
    byId("timeline").hidden = events.length === 0;
    byId("empty-timeline").hidden = events.length > 0;
    addEvents(byId("highlights"), highlights, rate, true);
    addEvents(byId("timeline"), events, rate, false);
    clear.hidden = results.hidden = false;
    status.textContent = sample ? "Sample replay opened." : "Replay opened on this device only.";
  }

  byId("sample").addEventListener("click", () => {
    latest++;
    file.value = "";
    show(readReplay(JSON.stringify(SAMPLE_REPLAY)), true);
  });
  clear.addEventListener("click", () => {
    latest++;
    file.value = "";
    reset("No replay selected.");
    byId("sample").focus();
  });
  file.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    const request = ++latest;
    file.value = "";
    if (!chosen) return;
    try {
      if (chosen.size > MAX_FILE_BYTES) throw new Error("Replay file is too large.");
      reset("Opening replay on this device…");
      const text = await chosen.text();
      if (request !== latest) return;
      show(readReplay(text), false);
    } catch (error) {
      if (request === latest) reset(error.message || "Could not read this replay.");
    }
  });
}
