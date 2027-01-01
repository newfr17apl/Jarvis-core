// Supabase client helpers.
//
// callerClient: uses the anon key plus the caller's JWT, so auth.uid() inside
// Postgres is the caller and the security-definer RPCs enforce roles.
// The service-role key is intentionally NOT used here. If a future function
// needs it, keep it server-side only and never return it or log it.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export function callerClient(token: string): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY must be set");
  }
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Returns the authenticated user for the request token, or null. */
export async function requireUser(client: SupabaseClient, token: string) {
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}
