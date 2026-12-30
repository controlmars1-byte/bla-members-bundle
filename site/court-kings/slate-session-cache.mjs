// A full match-day slate can exceed sessionStorage's allowance. Caching is
// optional; prices and rankings always come from the unchanged live response.
// Writing it takes a phone a moment, so that waits until the cards are on the screen.
export function cacheSessionSlate(getStorage, key, slate) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => store(getStorage, key, slate), { timeout: 8000 });
  else store(getStorage, key, slate);
}
function store(getStorage, key, slate) {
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
