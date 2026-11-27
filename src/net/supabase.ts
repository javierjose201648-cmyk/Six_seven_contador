import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/** Null when the project is not configured: Práctica still works, online screens say so. */
export function getSupabase(): SupabaseClient | null {
  // Public values: the publishable key is limited by RLS. Secrets never get the VITE_ prefix.
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  // The heartbeat runs in a worker so that a background tab is not seen as offline.
  return (client ??= createClient(url, key, { realtime: { worker: true } }));
}
