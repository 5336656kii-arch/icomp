import crypto from "crypto";
import { Router, type Request } from "express";
import { getSupabasePublicEnv } from "../env";
import { createAdminClient, createAnonClient } from "../supabase";
import {
  deriveAuthPassword,
  findAuthUserByPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
} from "../pin-auth";
import {
  checkLockout,
  clearFailedAttempts,
  formatRemainingUz,
  normalizeClientKey,
  recordFailedAttempt,
} from "../lockout";
import {
  clearSessionCookies,
  resolveSessionUser,
  setSessionCookies,
} from "../auth-middleware";

function getClientKey(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const realIp = req.headers["x-real-ip"];
  const raw =
    (typeof forwarded === "string"
      ? forwarded
      : Array.isArray(forwarded)
        ? forwarded[0]
        : undefined) ??
    (typeof realIp === "string" ? realIp : undefined) ??
    req.ip ??
    null;
  return normalizeClientKey(raw);
}

export function createAuthRouter() {
  const router = Router();

  router.get("/api/auth/state", async (req, res) => {
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) {
      return res.json({
        envConfigured: false,
        userId: null,
        profile: null,
        needsInitialAdmin: false,
        lockError: null,
      });
    }

    const clientKey = getClientKey(req);
    const lock = checkLockout(clientKey);
    const lockError = lock.locked
      ? `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(lock.remainingSeconds)} ga bloklandi.`
      : null;

    let session = { userId: null as string | null, profile: null as unknown };
    try {
      const resolved = await resolveSessionUser(req, res);
      session = { userId: resolved.userId, profile: resolved.profile };
    } catch {
      // ignore broken cookies
    }

    let needsInitialAdmin = false;
    if (!session.userId) {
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
        // ignore
      }
    }

    return res.json({
      envConfigured: true,
      userId: session.userId,
      profile: session.profile,
      needsInitialAdmin,
      lockError,
    });
  });

  router.post("/api/setup-admin", async (req, res) => {
    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "SUPABASE_SECRET_KEY sozlanmagan",
      });
    }

    const { count: adminCount, error: countErr } = await adminClient
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");

    if (countErr) {
      return res.status(500).json({
        error: "Bazani tekshirishda xatolik: " + countErr.message,
      });
    }

    if ((adminCount ?? 0) > 0) {
      return res.status(403).json({
        error: "Admin allaqachon yaratilgan. Kirish orqali kiring.",
      });
    }

    const fullName = String(req.body?.fullName ?? "").trim() || "Admin";
    const rawPassword = String(req.body?.password ?? "");

    if (rawPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      });
    }

    try {
      const duplicateUser = await findAuthUserByPassword(
        adminClient,
        rawPassword
      );
      if (duplicateUser) {
        return res.status(400).json({
          error:
            "Bu parol allaqachon boshqa hisobda ishlatilmoqda. Noyob parol kiriting.",
        });
      }
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error ? err.message : "Parolni tekshirishda xatolik",
      });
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
      return res.status(400).json({
        error: createErr?.message || "Admin yaratishda xatolik",
      });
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
      return res.status(400).json({
        error: "Profil saqlashda xatolik: " + profileErr.message,
      });
    }

    const anon = createAnonClient();
    const { data: signInData, error: signInErr } =
      await anon.auth.signInWithPassword({
        email: internalEmail,
        password: authPassword,
      });

    if (signInErr || !signInData.session) {
      return res.status(400).json({
        error:
          "Admin yaratildi, lekin avtomatik kirishda xatolik: " +
          (signInErr?.message ?? ""),
      });
    }

    setSessionCookies(res, signInData.session);
    return res.status(201).json({ ok: true });
  });

  router.post("/api/auth/login", async (req, res) => {
    const { isConfigured } = getSupabasePublicEnv();
    if (!isConfigured) {
      return res.status(500).json({
        error:
          "Supabase sozlamalari (.env.local) hali kiritilmagan. Avval .env.local faylini to'ldiring.",
      });
    }

    const clientKey = getClientKey(req);
    const lock = checkLockout(clientKey);
    if (lock.locked) {
      return res.status(429).json({
        error: `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(lock.remainingSeconds)} ga bloklandi.`,
      });
    }

    const rawPassword = String(req.body?.password ?? "");
    if (!rawPassword) {
      return res.status(400).json({ error: "Parolni kiriting." });
    }

    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "SUPABASE_SECRET_KEY (.env.local) sozlanmagan.",
      });
    }

    let matchedUser;
    try {
      matchedUser = await findAuthUserByPassword(adminClient, rawPassword);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Foydalanuvchilarni tekshirishda xatolik",
      });
    }

    if (!matchedUser) {
      await new Promise((r) => setTimeout(r, 250));
      const failed = recordFailedAttempt(clientKey);
      if (failed.locked) {
        return res.status(429).json({
          error: `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(failed.remainingSeconds)} ga bloklandi.`,
        });
      }
      return res.status(401).json({
        error: `Parol noto'g'ri. Qolgan urinishlar: ${failed.remainingAttempts} ta.`,
      });
    }

    const { data: profile, error: profileErr } = await adminClient
      .from("profiles")
      .select("*, branch:branches(*)")
      .eq("id", matchedUser.id)
      .maybeSingle();

    if (profileErr || !profile) {
      return res.status(403).json({
        error: "Foydalanuvchi profili topilmadi. Adminga murojaat qiling.",
      });
    }

    if (!profile.is_active) {
      return res.status(403).json({
        error:
          "Sizning hisobingiz bloklangan (nofaol). Adminga murojaat qiling.",
      });
    }

    if (profile.role === "cashier" && !profile.branch_id) {
      return res.status(403).json({
        error: "Kassirga filial biriktirilmagan. Adminga murojaat qiling.",
      });
    }

    const anon = createAnonClient();
    const authPassword = deriveAuthPassword(rawPassword);
    const { data: signInData, error: signInErr } =
      await anon.auth.signInWithPassword({
        email: profile.email,
        password: authPassword,
      });

    if (signInErr || !signInData.session) {
      return res.status(400).json({
        error: "Kirishda xatolik: " + (signInErr?.message ?? ""),
      });
    }

    clearFailedAttempts(clientKey);
    setSessionCookies(res, signInData.session);

    return res.json({
      ok: true,
      profile,
      redirectTo: profile.role === "admin" ? "/admin" : "/cashier",
    });
  });

  router.post("/api/auth/logout", (_req, res) => {
    clearSessionCookies(res);
    return res.json({ ok: true });
  });

  router.post("/auth/signout", (_req, res) => {
    clearSessionCookies(res);
    return res.redirect(303, "/login");
  });

  return router;
}
