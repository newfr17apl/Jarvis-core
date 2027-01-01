import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return false;
  if (url.includes("YOUR_PROJECT_REF") || key.includes("YOUR_SUPABASE_ANON_KEY")) return false;
  return true;
}

export function createSupabaseClient(bearerToken?: string): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim();
  return createClient(url, key, {
    global: bearerToken ? { headers: { Authorization: `Bearer ${bearerToken}` } } : undefined,
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
