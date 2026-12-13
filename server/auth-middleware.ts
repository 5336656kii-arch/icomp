import type { Request, Response } from "express";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createAnonClient, createUserClient } from "./supabase";
import type { Profile } from "../src/types/database";

export const ACCESS_COOKIE = "icomp_at";
export const REFRESH_COOKIE = "icomp_rt";

const COOKIE_BASE = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
};

export function setSessionCookies(res: Response, session: Session) {
  res.cookie(ACCESS_COOKIE, session.access_token, {
    ...COOKIE_BASE,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.cookie(REFRESH_COOKIE, session.refresh_token, {
    ...COOKIE_BASE,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, COOKIE_BASE);
  res.clearCookie(REFRESH_COOKIE, COOKIE_BASE);
}

export async function resolveSessionUser(
  req: Request,
  res: Response
): Promise<{
  userId: string | null;
  profile: Profile | null;
  supabase: SupabaseClient | null;
}> {
  const accessToken =
    typeof req.cookies?.[ACCESS_COOKIE] === "string"
      ? req.cookies[ACCESS_COOKIE]
      : "";
  const refreshToken =
    typeof req.cookies?.[REFRESH_COOKIE] === "string"
      ? req.cookies[REFRESH_COOKIE]
      : "";

  let activeToken = accessToken;
  let userClient = activeToken ? createUserClient(activeToken) : null;
  let userId: string | null = null;

  if (userClient) {
    const { data, error } = await userClient.auth.getUser(activeToken);
    if (!error && data?.user) {
      userId = data.user.id;
    } else {
      userClient = null;
    }
  }

  if (!userId && refreshToken) {
    try {
      const anon = createAnonClient();
      const { data, error } = await anon.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (!error && data?.session && data.user) {
        setSessionCookies(res, data.session);
        activeToken = data.session.access_token;
        userClient = createUserClient(activeToken);
        userId = data.user.id;
      }
    } catch {
      // ignore invalid refresh
    }
  }

  if (!userId || !userClient) {
    return { userId: null, profile: null, supabase: null };
  }

  const { data: profile } = await userClient
    .from("profiles")
    .select("*, branch:branches(*)")
    .eq("id", userId)
    .maybeSingle();

  return {
    userId,
    profile: (profile as Profile | null) ?? null,
    supabase: userClient,
  };
}

export interface ApiAuthSuccess {
  ok: true;
  userId: string;
  profile: Profile;
  supabase: SupabaseClient;
}

export type ApiAuthResult = ApiAuthSuccess | { ok: false };

export async function requireActiveApi(
  req: Request,
  res: Response
): Promise<ApiAuthResult> {
  const session = await resolveSessionUser(req, res);

  if (!session.userId || !session.supabase) {
    res.status(401).json({ error: "Avtorizatsiya talab qilinadi" });
    return { ok: false };
  }

  if (!session.profile || !session.profile.is_active) {
    res.status(403).json({ error: "Hisobingiz faol emas" });
    return { ok: false };
  }

  if (session.profile.role === "cashier" && !session.profile.branch_id) {
    res.status(403).json({ error: "Kassirga filial biriktirilmagan" });
    return { ok: false };
  }

  return {
    ok: true,
    userId: session.userId,
    profile: session.profile,
    supabase: session.supabase,
  };
}

export async function requireAdminApi(
  req: Request,
  res: Response
): Promise<ApiAuthResult> {
  const auth = await requireActiveApi(req, res);
  if (!auth.ok) return auth;

  if (auth.profile.role !== "admin") {
    res.status(403).json({ error: "Faqat admin ruxsatiga ega" });
    return { ok: false };
  }

  return auth;
}

export async function requireCashierApi(
  req: Request,
  res: Response
): Promise<ApiAuthResult> {
  const auth = await requireActiveApi(req, res);
  if (!auth.ok) return auth;

  if (auth.profile.role !== "cashier" || !auth.profile.branch_id) {
    res.status(403).json({ error: "Faqat filial kassiri kirishi mumkin" });
    return { ok: false };
  }

  return auth;
}
