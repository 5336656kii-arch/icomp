"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import {
  deriveAuthPassword,
  findAuthUserByPassword,
} from "@/lib/pin-auth";
import {
  checkLockout,
  clearFailedAttempts,
  formatRemainingUz,
  normalizeClientKey,
  recordFailedAttempt,
} from "@/lib/login-lockout";

export interface LoginActionState {
  error: string | null;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      error:
        "Supabase sozlamalari (.env.local) hali kiritilmagan. Avval .env.local faylini to'ldiring.",
    };
  }

  const reqHeaders = await headers();
  const clientKey = normalizeClientKey(
    reqHeaders.get("x-forwarded-for") ??
      reqHeaders.get("x-real-ip") ??
      reqHeaders.get("cf-connecting-ip")
  );
  const lockStatus = checkLockout(clientKey);
  if (lockStatus.locked) {
    return {
      error: `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(lockStatus.remainingSeconds)} ga bloklandi.`,
    };
  }

  const rawPassword = String(formData.get("pos_password") ?? "");
  if (!rawPassword) {
    return { error: "Parolni kiriting." };
  }

  let adminClient;
  try {
    adminClient = createAdminClient();
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "SUPABASE_SECRET_KEY (.env.local) sozlanmagan.",
    };
  }

  let matchedUser;
  try {
    matchedUser = await findAuthUserByPassword(adminClient, rawPassword);
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Foydalanuvchilarni tekshirishda xatolik",
    };
  }

  if (!matchedUser) {
    await new Promise((r) => setTimeout(r, 250));
    const failed = recordFailedAttempt(clientKey);
    if (failed.locked) {
      return {
        error: `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(failed.remainingSeconds)} ga bloklandi.`,
      };
    }
    return {
      error: `Parol noto'g'ri. Qolgan urinishlar: ${failed.remainingAttempts} ta.`,
    };
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, email, role, branch_id, is_active")
    .eq("id", matchedUser.id)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      error: "Foydalanuvchi profili topilmadi. Adminga murojaat qiling.",
    };
  }

  if (!profile.is_active) {
    return {
      error: "Sizning hisobingiz bloklangan (nofaol). Adminga murojaat qiling.",
    };
  }

  if (profile.role === "cashier" && !profile.branch_id) {
    return {
      error: "Kassirga filial biriktirilmagan. Adminga murojaat qiling.",
    };
  }

  const authPassword = deriveAuthPassword(rawPassword);
  const supabase = await createClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: profile.email,
    password: authPassword,
  });

  if (signInErr) {
    return { error: "Kirishda xatolik: " + signInErr.message };
  }

  clearFailedAttempts(clientKey);
  revalidatePath("/", "layout");

  if (profile.role === "admin") {
    redirect("/admin");
  }

  redirect("/cashier");
}
