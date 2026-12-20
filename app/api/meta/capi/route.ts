import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isCapiConfigured, sendCapiEvent } from "@/lib/meta/capi";

/**
 * Mirrors browser Pixel events to the Conversions API with the same event_id
 * so Meta deduplicates them. Purchase is deliberately NOT accepted here —
 * it is only ever sent server-side from the verified payment webhook.
 */
const ALLOWED_EVENTS = [
  "PageView",
  "ViewContent",
  "AddToCart",
  "AddToWishlist",
  "InitiateCheckout",
  "Contact",
  "Search",
] as const;

const Body = z.object({
  eventName: z.enum(ALLOWED_EVENTS),
  eventId: z.string().min(8).max(100),
  eventSourceUrl: z.string().url().max(2000).optional(),
  customData: z
    .object({
      content_ids: z.array(z.string().max(200)).max(100).optional(),
      content_name: z.string().max(300).optional(),
      content_type: z.string().max(50).optional(),
      content_category: z.string().max(100).optional(),
      contents: z
        .array(z.object({ id: z.string().max(200), quantity: z.number().int().min(1).max(1000) }))
        .max(100)
        .optional(),
      value: z.number().min(0).max(10_000_000).optional(),
      currency: z.string().length(3).optional(),
      num_items: z.number().int().min(0).max(1000).optional(),
      search_string: z.string().max(200).optional(),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  if (!isCapiConfigured()) return new NextResponse(null, { status: 204 });

  let parsed;
  try {
    parsed = Body.safeParse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "invalid event" }, { status: 400 });

  const { eventName, eventId, eventSourceUrl, customData } = parsed.data;

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null;

  // Respond immediately; deliver to Meta after the response is sent.
  after(() =>
    sendCapiEvent({
      eventName,
      eventId,
      eventSourceUrl: eventSourceUrl ?? request.headers.get("referer"),
      userData: {
        clientIp,
        userAgent: request.headers.get("user-agent"),
        fbp: request.cookies.get("_fbp")?.value,
        fbc: request.cookies.get("_fbc")?.value,
      },
      customData,
    })
  );

  return new NextResponse(null, { status: 202 });
}
