import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  deriveAuthPassword,
  findAuthUserByPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
} from "@/lib/pin-auth";

export async function POST(request: NextRequest) {
  let adminClient;
  try {
    adminClient = createAdminClient();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "SUPABASE_SECRET_KEY sozlanmagan",
      },
      { status: 500 }
    );
  }

  const { count: adminCount, error: countErr } = await adminClient
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");

  if (countErr) {
    return NextResponse.json(
      { error: "Bazani tekshirishda xatolik: " + countErr.message },
      { status: 500 }
    );
  }

  // Admin yaratilgach bu yo'l serverda butunlay yopiladi
  if ((adminCount ?? 0) > 0) {
    return NextResponse.json(
      { error: "Admin allaqachon yaratilgan. Kirish orqali kiring." },
      { status: 403 }
    );
  }

  let body: { fullName?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const fullName = String(body.fullName ?? "").trim() || "Admin";
  const rawPassword = String(body.password ?? "");

  if (rawPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      {
        error: `Parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      },
      { status: 400 }
    );
  }

  let duplicateUser;
  try {
    duplicateUser = await findAuthUserByPassword(adminClient, rawPassword);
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

  if (duplicateUser) {
    return NextResponse.json(
      {
        error:
          "Bu parol allaqachon boshqa hisobda ishlatilmoqda. Noyob parol kiriting.",
      },
      { status: 400 }
    );
  }

  const internalEmail = `admin-${crypto.randomUUID()}@pos.icomp.uz`;
  const authPassword = deriveAuthPassword(rawPassword);
  const pwHash = hashPassword(rawPassword);

  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      email: internalEmail,
      password: authPassword,
      email_confirm: true,
      app_metadata: { pw_hash: pwHash },
      user_metadata: { full_name: fullName },
    });

  if (createErr || !created.user) {
    return NextResponse.json(
      { error: createErr?.message || "Admin yaratishda xatolik" },
      { status: 400 }
    );
  }

  const userId = created.user.id;

  const { error: profileErr } = await adminClient.from("profiles").insert({
    id: userId,
    full_name: fullName,
    email: internalEmail,
    role: "admin",
    branch_id: null,
    is_active: true,
  });

  if (profileErr) {
    await adminClient.auth.admin.deleteUser(userId);
    return NextResponse.json(
      { error: "Profil saqlashda xatolik: " + profileErr.message },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: internalEmail,
    password: authPassword,
  });

  if (signInErr) {
    return NextResponse.json(
      {
        error:
          "Admin yaratildi, lekin avtomatik kirishda xatolik: " +
          signInErr.message,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
