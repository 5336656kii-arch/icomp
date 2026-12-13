import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "./env";

export function createClient() {
  const { url, key, isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    throw new Error(
      "Supabase ulanish sozlamalari (.env.local) topilmadi."
    );
  }
  return createBrowserClient(url, key);
}
