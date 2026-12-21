import "server-only";
import { createHash } from "node:crypto";

/**
 * Meta Conversions API sender. Shared by the browser-mirroring route
 * (app/api/meta/capi) and server-only events like Purchase (payment webhook).
 */

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v23.0";

export type CapiUserData = {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null; // ISO-2, e.g. "in"
  externalId?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
};

export type CapiEvent = {
  eventName: string;
  eventId: string;
  eventSourceUrl?: string | null;
  eventTime?: number; // unix seconds
  userData: CapiUserData;
  customData?: Record<string, unknown>;
};

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

const norm = (v?: string | null) => (v ? v.trim().toLowerCase() : "");

/** Phone: digits only, with country code. Assumes India (91) for 10-digit numbers. */
const normPhone = (v?: string | null) => {
  const digits = (v ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
};

const hashed = (v: string) => (v ? [sha256(v)] : undefined);

function buildUserData(u: CapiUserData) {
  return Object.fromEntries(
    Object.entries({
      em: hashed(norm(u.email)),
      ph: hashed(normPhone(u.phone)),
      fn: hashed(norm(u.firstName)),
      ln: hashed(norm(u.lastName)),
      ct: hashed(norm(u.city).replace(/\s+/g, "")),
      st: hashed(norm(u.state).replace(/\s+/g, "")),
      zp: hashed(norm(u.zip).replace(/\s+/g, "")),
      country: hashed(norm(u.country)),
      external_id: hashed(norm(u.externalId)),
      client_ip_address: u.clientIp || undefined,
      client_user_agent: u.userAgent || undefined,
      fbp: u.fbp || undefined,
      fbc: u.fbc || undefined,
    }).filter(([, v]) => v !== undefined)
  );
}

export function isCapiConfigured() {
  return !!(process.env.NEXT_PUBLIC_META_PIXEL_ID && process.env.META_CAPI_ACCESS_TOKEN);
}

export async function sendCapiEvent(event: CapiEvent): Promise<{ ok: boolean; error?: string }> {
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const token = process.env.META_CAPI_ACCESS_TOKEN;
  if (!pixelId || !token) return { ok: false, error: "CAPI not configured" };

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: event.eventName,
        event_time: event.eventTime ?? Math.floor(Date.now() / 1000),
        event_id: event.eventId,
        action_source: "website",
        event_source_url: event.eventSourceUrl || undefined,
        user_data: buildUserData(event.userData),
        custom_data: event.customData,
      },
    ],
  };
  if (process.env.META_TEST_EVENT_CODE) body.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      const text = await res.text();
      console.error("[CAPI] error", res.status, text);
      return { ok: false, error: text };
    }
    return { ok: true };
  } catch (err) {
    console.error("[CAPI] request failed", err);
    return { ok: false, error: String(err) };
  }
}
