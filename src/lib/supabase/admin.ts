import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, getSupabaseSecretKey } from "./env";

export function createAdminClient() {
  const { url, isConfigured } = getSupabasePublicEnv();
  const secretKey = getSupabaseSecretKey();

  const looksPlaceholder =
    !secretKey ||
    secretKey.includes("YOUR_SECRET") ||
    secretKey.includes("BU_YERGA");

  if (!isConfigured || looksPlaceholder) {
    throw new Error(
      "SUPABASE_SECRET_KEY (.env.local) hali kiritilmagan. Supabase API Keys bo'limidan Secret (sb_secret_... yoki service_role) kalitni .env.local fayliga qo'ying."
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
