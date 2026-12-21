import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  images: {
    // Some networks (NAT64/DNS64, common on Indian mobile ISPs) resolve the
    // Supabase host to 64:ff9b::/96 addresses, which Next treats as private
    // and refuses to optimize. Allow that for local runs only — on Vercel the
    // host resolves normally and the SSRF guard stays fully on. remotePatterns
    // below still restricts optimization to our Supabase host either way.
    dangerouslyAllowLocalIP: !process.env.VERCEL,
    // Product images uploaded via the admin dashboard live in Supabase Storage.
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
};

export default nextConfig;
