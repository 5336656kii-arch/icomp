import "server-only";
import fs from "fs";
import os from "os";
import path from "path";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 daqiqa

interface AttemptEntry {
  attempts: number;
  lockedUntil: number | null;
}

const STORE_FILE = path.join(os.tmpdir(), "icomp-login-attempts.json");

const globalStore = globalThis as unknown as {
  __icompLoginAttempts?: Map<string, AttemptEntry>;
};

function loadStore(): Map<string, AttemptEntry> {
  if (globalStore.__icompLoginAttempts) {
    return globalStore.__icompLoginAttempts;
  }

  const map = new Map<string, AttemptEntry>();
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Record<string, AttemptEntry>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v.attempts === "number") {
          map.set(k, v);
        }
      }
    }
  } catch {
    // ignore read errors
  }

  globalStore.__icompLoginAttempts = map;
  return map;
}

function saveStore(map: Map<string, AttemptEntry>) {
  try {
    const obj: Record<string, AttemptEntry> = {};
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      // Eski muddati o'tgan bloklarni tozalab saqlaymiz
      if (v.lockedUntil && v.lockedUntil <= now) continue;
      if (v.attempts > 0 || v.lockedUntil) {
        obj[k] = v;
      }
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(obj), "utf8");
  } catch {
    // ignore write errors
  }
}

export function normalizeClientKey(ipHeader: string | null): string {
  const raw = (ipHeader ?? "").split(",")[0]?.trim() || "local";
  if (raw === "::1" || raw === "::ffff:127.0.0.1" || raw === "127.0.0.1") {
    return "localhost";
  }
  return raw;
}

export function checkLockout(clientKey: string): {
  locked: boolean;
  remainingSeconds: number;
  attempts: number;
} {
  const store = loadStore();
  const entry = store.get(clientKey);
  if (!entry) {
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  const now = Date.now();
  if (entry.lockedUntil) {
    if (entry.lockedUntil > now) {
      return {
        locked: true,
        remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
        attempts: entry.attempts,
      };
    }
    // 5 daqiqa tugagan -> tozalaymiz
    store.delete(clientKey);
    saveStore(store);
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  return { locked: false, remainingSeconds: 0, attempts: entry.attempts };
}

export function recordFailedAttempt(clientKey: string): {
  locked: boolean;
  attempts: number;
  remainingAttempts: number;
  remainingSeconds: number;
} {
  const store = loadStore();
  const current = store.get(clientKey);
  const now = Date.now();

  if (current?.lockedUntil && current.lockedUntil > now) {
    return {
      locked: true,
      attempts: current.attempts,
      remainingAttempts: 0,
      remainingSeconds: Math.ceil((current.lockedUntil - now) / 1000),
    };
  }

  const nextAttempts = (current?.attempts ?? 0) + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_DURATION_MS;
    store.set(clientKey, { attempts: nextAttempts, lockedUntil });
    saveStore(store);
    return {
      locked: true,
      attempts: nextAttempts,
      remainingAttempts: 0,
      remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
    };
  }

  store.set(clientKey, { attempts: nextAttempts, lockedUntil: null });
  saveStore(store);
  return {
    locked: false,
    attempts: nextAttempts,
    remainingAttempts: MAX_FAILED_ATTEMPTS - nextAttempts,
    remainingSeconds: 0,
  };
}

export function clearFailedAttempts(clientKey: string) {
  const store = loadStore();
  if (store.has(clientKey)) {
    store.delete(clientKey);
    saveStore(store);
  }
}

export function formatRemainingUz(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0 && secs > 0) return `${mins} daqiqa ${secs} soniya`;
  if (mins > 0) return `${mins} daqiqa`;
  return `${secs} soniya`;
}
