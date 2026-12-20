/**
 * Fire a Meta event from the browser via both the Pixel and the
 * Conversions API (through /api/meta/capi), sharing one event_id so
 * Meta deduplicates them.
 *
 *   track("AddToCart", { content_ids: [id], value: 800, currency: "INR" })
 */
export function track(eventName, customData = {}) {
  if (typeof window === "undefined") return;
  if (!process.env.NEXT_PUBLIC_META_PIXEL_ID) return;

  const eventId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  try {
    const args = ["track", eventName, customData, { eventID: eventId }];
    if (typeof window.fbq === "function") {
      window.fbq(...args);
    } else {
      // Pixel script not initialised yet — MetaPixel flushes this queue on init.
      (window.__metaPending = window.__metaPending || []).push(args);
    }
  } catch {
    // never break the UI over analytics
  }

  try {
    fetch("/api/meta/capi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventName,
        eventId,
        eventSourceUrl: window.location.href,
        customData,
      }),
      keepalive: true, // survives page navigations (e.g. Buy Now → /cart)
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * If the visitor arrived from a Meta ad (?fbclid=...), make sure an _fbc
 * cookie exists so server events can be attributed even before the Pixel
 * script sets it.
 */
export function ensureFbcCookie() {
  if (typeof window === "undefined") return;
  const fbclid = new URLSearchParams(window.location.search).get("fbclid");
  if (!fbclid) return;
  if (document.cookie.split("; ").some((c) => c.startsWith("_fbc="))) return;
  const value = `fb.1.${Date.now()}.${fbclid}`;
  const maxAge = 60 * 60 * 24 * 90; // 90 days
  document.cookie = `_fbc=${value}; path=/; max-age=${maxAge}; SameSite=Lax`;
}
