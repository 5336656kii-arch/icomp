import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  deriveAuthPassword,
  findAuthUserByPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
} from "@/lib/pin-auth";
import type { UserRole } from "@/types/database";

export async function POST(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: {
    fullName?: string;
    password?: string;
    role?: UserRole;
    branchId?: string | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const fullName = String(body.fullName ?? "").trim();
  const rawPassword = String(body.password ?? "");
  const role: UserRole = body.role === "admin" ? "admin" : "cashier";
  const branchId = role === "cashier" ? (body.branchId ?? null) : null;

  if (fullName.length < 2) {
    return NextResponse.json(
      { error: "F.I.Sh kamida 2 ta belgidan iborat bo'lishi kerak" },
      { status: 400 }
    );
  }

  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      {
        error: `Parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      },
      { status: 400 }
    );
  }

  if (role === "cashier" && !branchId) {
    return NextResponse.json(
      { error: "Kassir uchun filialni tanlash majburiy" },
      { status: 400 }
    );
  }

  let adminClient;
  try {
    adminClient = createAdminClient();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Server kaliti sozlanmagan",
      },
      { status: 500 }
    );
  }

  let duplicate;
  try {
    duplicate = await findAuthUserByPassword(adminClient, rawPassword);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Parolni tekshirishda xatolik",
      },
      { status: 500 }
    );
  }

  if (duplicate) {
    return NextResponse.json(
      { error: "Bu parol boshqa hisobda band. Boshqa parol kiriting." },
      { status: 400 }
    );
  }

  const pwHash = hashPassword(rawPassword);
  const authPassword = deriveAuthPassword(rawPassword);
  const internalEmail = `user-${crypto.randomUUID()}@pos.icomp.uz`;

  const { data: createdAuth, error: authError } =
    await adminClient.auth.admin.createUser({
      email: internalEmail,
      password: authPassword,
      email_confirm: true,
      app_metadata: { pw_hash: pwHash },
      user_metadata: { full_name: fullName },
    });

  if (authError || !createdAuth.user) {
    return NextResponse.json(
      { error: authError?.message || "Foydalanuvchi yaratishda xatolik" },
      { status: 400 }
    );
  }

  const newUserId = createdAuth.user.id;

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .insert({
      id: newUserId,
      full_name: fullName,
      email: internalEmail,
      role,
      branch_id: branchId,
      is_active: true,
    })
    .select("*, branch:branches(*)")
    .single();

  if (profileError) {
    await adminClient.auth.admin.deleteUser(newUserId);
    return NextResponse.json(
      { error: "Profil saqlashda xatolik: " + profileError.message },
      { status: 400 }
    );
  }

  return NextResponse.json({ user: profile }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: {
    id?: string;
    fullName?: string;
    role?: UserRole;
    branchId?: string | null;
    isActive?: boolean;
    password?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json(
      { error: "Foydalanuvchi ID si ko'rsatilmagan" },
      { status: 400 }
    );
  }

  const fullName = String(body.fullName ?? "").trim();
  const role: UserRole = body.role === "admin" ? "admin" : "cashier";
  const branchId = role === "cashier" ? (body.branchId ?? null) : null;
  const isActive = Boolean(body.isActive);
  const rawNewPassword = body.password ? String(body.password) : "";

  if (fullName.length < 2) {
    return NextResponse.json(
      { error: "F.I.Sh kamida 2 ta belgidan iborat bo'lishi kerak" },
      { status: 400 }
    );
  }

  if (role === "cashier" && !branchId) {
    return NextResponse.json(
      { error: "Kassir uchun filialni tanlash majburiy" },
      { status: 400 }
    );
  }

  if (id === auth.profile.id && (!isActive || role !== "admin")) {
    return NextResponse.json(
      { error: "O'zingizning admin hisobingizni o'chirib bo'lmaydi" },
      { status: 400 }
    );
  }

  if (rawNewPassword && rawNewPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      {
        error: `Yangi parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      },
      { status: 400 }
    );
  }

  let adminClient;
  try {
    adminClient = createAdminClient();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Server kaliti sozlanmagan",
      },
      { status: 500 }
    );
  }

  let authPasswordToRefresh: string | null = null;
  if (rawNewPassword) {
    let conflict;
    try {
      conflict = await findAuthUserByPassword(adminClient, rawNewPassword, id);
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Parolni tekshirishda xatolik",
        },
        { status: 500 }
      );
    }

    if (conflict) {
      return NextResponse.json(
        { error: "Bu parol boshqa hisobda band. Boshqa parol kiriting." },
        { status: 400 }
      );
    }

    const { data: targetRes } = await adminClient.auth.admin.getUserById(id);
    const existingMeta = { ...(targetRes?.user?.app_metadata ?? {}) };
    delete existingMeta.pin_lookup;

    const newPwHash = hashPassword(rawNewPassword);
    const newAuthPassword = deriveAuthPassword(rawNewPassword);

    const { error: pwError } = await adminClient.auth.admin.updateUserById(id, {
      password: newAuthPassword,
      app_metadata: {
        ...existingMeta,
        pw_hash: newPwHash,
      },
    });
    if (pwError) {
      return NextResponse.json(
        { error: "Parolni yangilashda xatolik: " + pwError.message },
        { status: 400 }
      );
    }

    authPasswordToRefresh = newAuthPassword;
  }

  const { data: updated, error: updateError } = await adminClient
    .from("profiles")
    .update({
      full_name: fullName,
      role,
      branch_id: branchId,
      is_active: isActive,
    })
    .eq("id", id)
    .select("*, branch:branches(*)")
    .single();

  if (updateError) {
    return NextResponse.json(
      { error: "Profilni yangilashda xatolik: " + updateError.message },
      { status: 400 }
    );
  }

  // Agar admin o'z parolini o'zgartirgan bo'lsa, joriy sessiyani yangilab qo'yamiz
  if (authPasswordToRefresh && id === auth.profile.id && updated?.email) {
    const supabase = await createClient();
    await supabase.auth.signInWithPassword({
      email: updated.email,
      password: authPasswordToRefresh,
    });
  }

  return NextResponse.json({ user: updated });
}
