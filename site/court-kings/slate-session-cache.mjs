// A full match-day slate can exceed sessionStorage's allowance. Caching is
// optional; prices and rankings always come from the unchanged live response.
export function cacheSessionSlate(getStorage, key, slate) {
  let storage;
  try {
    storage = getStorage();
    if (Array.isArray(slate?.props) && slate.props.length <= 1500) {
      storage.setItem(key, JSON.stringify({ at: Date.now(), data: slate }));
      return;
    }
    storage.removeItem(key);
  } catch {
    // Never bring yesterday's smaller cached slate back after a failed write.
    try { storage?.removeItem(key); } catch {}
  }
}
