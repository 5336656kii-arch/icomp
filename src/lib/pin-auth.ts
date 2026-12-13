import "server-only";
import crypto from "crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { getSupabaseSecretKey } from "@/lib/supabase/env";

function requireSecretKey(): string {
  const secret = getSupabaseSecretKey();
  if (!secret || secret.includes("YOUR_SECRET") || secret.includes("BU_YERGA")) {
    throw new Error("SUPABASE_SECRET_KEY (.env.local) sozlanmagan.");
  }
  return secret;
}

/**
 * Bazada (app_metadata.pw_hash) saqlanadigan tuzlangan (salted) scrypt parol hashi.
 */
export function hashPassword(rawPassword: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(
  rawPassword: string,
  storedHash: unknown
): boolean {
  if (typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const actual = crypto.scryptSync(rawPassword, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Supabase Auth ichki sessiyasini yaratish uchun deterministik server kalitli parol.
 * Supabase Auth o'z navbatida uni bcrypt bilan hash qiladi.
 */
export function deriveAuthPassword(rawPassword: string): string {
  const secret = requireSecretKey();
  return crypto
    .createHmac("sha256", secret)
    .update(`icomp:auth:${rawPassword}`)
    .digest("hex");
}

export const MIN_PASSWORD_LENGTH = 6;

/**
 * Bazadagi barcha auth foydalanuvchilar orasidan kiritilgan parolga mos keladiganini topadi.
 */
export async function findAuthUserByPassword(
  adminClient: SupabaseClient,
  rawPassword: string,
  excludeUserId?: string
): Promise<User | null> {
  let page = 1;
  const perPage = 1000;

  while (true) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      throw new Error("Foydalanuvchilarni tekshirishda xatolik: " + error.message);
    }

    const users = data?.users ?? [];
    for (const user of users) {
      if (excludeUserId && user.id === excludeUserId) continue;
      if (verifyPasswordHash(rawPassword, user.app_metadata?.pw_hash)) {
        return user;
      }
    }

    if (users.length < perPage) {
      break;
    }
    page += 1;
  }

  return null;
}
