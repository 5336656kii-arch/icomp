import "server-only";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

async function verifyRoleApi(
  requiredRole: "admin" | "cashier" | "any"
): Promise<
  | { ok: true; profile: Profile }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Avtorizatsiya talab qilinadi" },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*, branch:branches(*)")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Foydalanuvchi faol emas" },
        { status: 403 }
      ),
    };
  }

  if (requiredRole !== "any" && profile.role !== requiredRole) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            requiredRole === "admin"
              ? "Ruxsat yo'q: faqat admin bajara oladi"
              : "Ruxsat yo'q: faqat kassir bajara oladi",
        },
        { status: 403 }
      ),
    };
  }

  if (profile.role === "cashier" && !profile.branch_id) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Kassirga filial biriktirilmagan" },
        { status: 403 }
      ),
    };
  }

  return { ok: true, profile: profile as Profile };
}

export async function verifyAdminApi() {
  return verifyRoleApi("admin");
}

export async function verifyCashierApi() {
  return verifyRoleApi("cashier");
}

export async function verifyAnyActiveApi() {
  return verifyRoleApi("any");
}
