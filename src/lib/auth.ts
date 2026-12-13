import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv, getSupabaseSecretKey } from "@/lib/supabase/env";
import type { Profile } from "@/types/database";

export interface AuthState {
  envConfigured: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  needsInitialAdmin: boolean;
}

export async function getAuthState(): Promise<AuthState> {
  await connection();
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      envConfigured: false,
      userId: null,
      email: null,
      profile: null,
      needsInitialAdmin: false,
    };
  }

  let needsInitialAdmin = false;

  const secretKey = getSupabaseSecretKey();
  if (
    secretKey &&
    !secretKey.includes("YOUR_SECRET") &&
    !secretKey.includes("BU_YERGA")
  ) {
    try {
      const adminClient = createAdminClient();
      const { data: adminProfiles, error: probeErr } = await adminClient
        .from("profiles")
        .select("id")
        .eq("role", "admin")
        .limit(1);

      if (!probeErr && (!adminProfiles || adminProfiles.length === 0)) {
        needsInitialAdmin = true;
      }
    } catch {
      // ignore probe errors
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      envConfigured: true,
      userId: null,
      email: null,
      profile: null,
      needsInitialAdmin,
    };
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*, branch:branches(*)")
    .eq("id", user.id)
    .maybeSingle();

  return {
    envConfigured: true,
    userId: user.id,
    email: user.email ?? null,
    profile: (profileData as Profile | null) ?? null,
    needsInitialAdmin,
  };
}

export async function requireActiveProfile(): Promise<Profile> {
  const state = await getAuthState();

  if (!state.envConfigured || !state.userId) {
    redirect("/login");
  }

  if (!state.profile || !state.profile.is_active) {
    redirect("/login?error=inactive");
  }

  return state.profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireActiveProfile();
  if (profile.role !== "admin") {
    redirect("/cashier");
  }
  return profile;
}

export async function requireCashier(): Promise<Profile> {
  const profile = await requireActiveProfile();
  if (profile.role !== "cashier" || !profile.branch_id) {
    redirect("/admin");
  }
  return profile;
}
