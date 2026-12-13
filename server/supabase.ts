import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, getSupabaseSecretKey } from "./env";

export function createAdminClient(): SupabaseClient {
  const { url } = getSupabasePublicEnv();
  const secretKey = getSupabaseSecretKey();

  if (!url || !secretKey || secretKey.includes("YOUR_SECRET")) {
    throw new Error("SUPABASE_SECRET_KEY (.env.local) sozlanmagan.");
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function createAnonClient(): SupabaseClient {
  const { url, key, isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    throw new Error("Supabase ulanish sozlamalari (.env.local) topilmadi.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function createUserClient(accessToken: string): SupabaseClient {
  const { url, key, isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    throw new Error("Supabase ulanish sozlamalari (.env.local) topilmadi.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
