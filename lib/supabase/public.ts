import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cookie-less anon client for public catalogue reads.
 * Safe to use inside unstable_cache (no request-specific data).
 */
export const supabasePublic = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
);
