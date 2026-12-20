"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { ensureFbcCookie, track } from "@/lib/meta/track";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;

/**
 * Loads the Meta Pixel and fires PageView (browser + CAPI, deduplicated)
 * on every client-side route change. Disabled on /admin and when no
 * pixel id is configured.
 */
export default function MetaPixel() {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  useEffect(() => {
    if (!PIXEL_ID || isAdmin) return;
    ensureFbcCookie();
    track("PageView");
  }, [pathname, isAdmin]);

  if (!PIXEL_ID || isAdmin) return null;

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${PIXEL_ID}');
(window.__metaPending||[]).forEach(function(a){fbq.apply(null,a)});window.__metaPending=[];`}
    </Script>
  );
}
