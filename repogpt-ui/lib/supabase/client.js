import { createBrowserClient } from "@supabase/ssr";

/**
 * Create a browser Supabase client using cookie-backed SSR storage.
 * Uses only the public URL and publishable key.
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in environment."
    );
  }

  return createBrowserClient(url, key);
}
