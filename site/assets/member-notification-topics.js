/* Read-only member-content notifications; these never publish or place a slip. */
export const memberTopics = Object.freeze({
  "ai-watching": { label: "AI Watching", title: "AI Watching has a new entry", tab: "ai-watching" },
  "today-bets": { label: "Today’s Bets", title: "Today’s Bets has a new entry", tab: "bot" },
  "rocket-challenge": { label: "Ladder Challenge updates", title: "Ladder Challenge has an update", tab: "ladder" },
  "tiffany-picks": { label: "Tiffany_ai picks", title: "Tiffany_ai posted a new pick", tab: "bot" },
});

export function refreshMemberAlerts(prior, topicSince, snapshots, now) {
  const next = {};
  const items = [];
  const fresh = [];
  for (const [kind, info] of Object.entries(memberTopics)) {
    const since = topicSince[kind];
    if (typeof since !== "string" || !since) continue;
    const prev = prior?.[kind];
    const old = prev?.since === since ? prev : null;
    const observed = snapshots[kind]; // undefined means unavailable, not an empty list.
    if (!Array.isArray(observed)) {
      if (old) next[kind] = old;
      continue;
    }
    const visible = [...new Set(observed.filter((x) => typeof x === "string" && x.length > 0 && x.length < 800))].slice(0, 150);
    const seen = new Set(Array.isArray(old?.seen) ? old.seen : []);
    const inbox = Array.isArray(old?.inbox) ? old.inbox.filter((i) => Date.parse(now) - Date.parse(i.at) <= 86400000) : [];
    if (old) {
      const ids = visible.filter((id) => !seen.has(id));
      if (ids.length) {
        // One notification per topic per refresh. Never send prop/odds details to the lock screen.
        const item = { id: kind + ":" + now, kind, title: info.title, at: now, unread: true };
        inbox.unshift(item);
        fresh.push(item);
      }
    }
    for (const id of visible) seen.add(id);
    next[kind] = { since, seen: [...seen].slice(-300), inbox: inbox.slice(0, 15) };
    items.push(...next[kind].inbox);
  }
  return { next, items, fresh };
}
