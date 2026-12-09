// Set only after both the menu and Ghost Practice are verified on the actual
// public build. Use the UTC verification timestamp from Date#toISOString.
// Initial public rollout: Render deploy dep-dcctssa9lscs73bmm14g (715f3f8).
// Preview URLs cannot opt in via query parameters or local storage.
export const VERIFIED_PUBLIC_LIVE_AT = "2026-12-09T23:04:40.878Z";
export const PUBLIC_ORIGIN = "https://bla-members-backup.onrender.com";
export const NEW_BANNER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const pathnames = new Set(["/game/kingz-city/", "/game/kingz-city/index.html"]);

export function ghostNewRemaining({ origin, pathname }, now, release = VERIFIED_PUBLIC_LIVE_AT) {
  if (origin !== PUBLIC_ORIGIN || !pathnames.has(pathname) ||
      typeof release !== "string" || !Number.isFinite(now)) return 0;
  const live = Date.parse(release);
  if (!Number.isFinite(live) || new Date(live).toISOString() !== release) return 0;
  const elapsed = now - live;
  return elapsed >= 0 && elapsed < NEW_BANNER_WINDOW_MS ? NEW_BANNER_WINDOW_MS - elapsed : 0;
}

const badge = globalThis.document?.querySelector("#ghost-new");
if (badge) {
  let activeTimer;
  const refresh = () => {
    clearTimeout(activeTimer);
    const remaining = ghostNewRemaining(globalThis.location, Date.now());
    badge.hidden = remaining === 0;
    if (remaining > 0) activeTimer = setTimeout(refresh, remaining);
  };
  refresh();
  globalThis.addEventListener("pageshow", refresh);
  globalThis.addEventListener("focus", refresh);
}
