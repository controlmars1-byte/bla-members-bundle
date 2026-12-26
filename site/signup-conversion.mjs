// Privacy-gated local GTM event. Never infer consent from a page view,
// cookie existence, default settings or continued use. Only an explicit
// CMP consent update can authorize this event. No direct GA request.
export function analyticsConsentGranted(dataLayer) {
  if (!Array.isArray(dataLayer)) return false;
  let granted = false;
  for (const item of dataLayer) {
    if (item?.[0] === "consent" && item?.[1] === "update" &&
        Object.prototype.hasOwnProperty.call(item[2] ?? {}, "analytics_storage")) {
      granted = item[2].analytics_storage === "granted";
    }
  }
  return granted;
}
export async function emitVerifiedSignup({ dataLayer, fetcher, pathname }) {
  if (pathname !== "/dashboard" || !analyticsConsentGranted(dataLayer)) return false;
  try {
    const response = await fetcher("/api/auth/join/conversion", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ analyticsConsent: "granted" })
    });
    if (!response.ok) return false;
    const receipt = await response.json();
    // Re-check consent immediately before local dispatch. A withdrawal during
    // the request suppresses this event rather than trying to replay it.
    if (receipt?.eligible !== true || !analyticsConsentGranted(dataLayer)) return false;
    dataLayer.push({ event: "sign_up", method: "email" });
    return true;
  } catch {
    return false;
  }
}
if (typeof window !== "undefined" && window.location.pathname === "/dashboard") {
  let inFlight = false;
  const attempt = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      await emitVerifiedSignup({ dataLayer: window.dataLayer, fetcher: window.fetch.bind(window), pathname: window.location.pathname });
    } finally {
      inFlight = false;
    }
  };
  // An approved CMP integration must append its explicit gtag consent update
  // before this notification. If it is absent, this remains fail-closed.
  window.addEventListener("ck:analytics-consent-changed", attempt);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attempt, { once: true });
  else void attempt();
}
