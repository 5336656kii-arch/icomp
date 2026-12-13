import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AlertTriangle, LogOut } from "lucide-react";
import { getAuthState } from "@/lib/auth";
import {
  checkLockout,
  formatRemainingUz,
  normalizeClientKey,
} from "@/lib/login-lockout";
import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "./login-form";
import { InitialAdminSetupForm } from "./setup-forms";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const auth = await getAuthState();

  if (auth.envConfigured && auth.userId && auth.profile?.is_active) {
    if (auth.profile.role === "admin") {
      redirect("/admin");
    }
    if (auth.profile.role === "cashier" && auth.profile.branch_id) {
      redirect("/cashier");
    }
  }

  const inactiveNotice =
    auth.userId && (!auth.profile || !auth.profile.is_active)
      ? "Sizning hisobingiz faol emas yoki profil bazada topilmadi. Adminga murojaat qiling."
      : params.error === "inactive"
        ? "Hisobingiz faol emas yoki kirish huquqi cheklangan."
        : null;

  const reqHeaders = await headers();
  const clientKey = normalizeClientKey(
    reqHeaders.get("x-forwarded-for") ??
      reqHeaders.get("x-real-ip") ??
      reqHeaders.get("cf-connecting-ip")
  );
  const lockStatus = checkLockout(clientKey);
  const lockNotice = lockStatus.locked
    ? `5 marta noto'g'ri parol kiritildi. Kirish ${formatRemainingUz(lockStatus.remainingSeconds)} ga bloklandi.`
    : null;

  const loginInitialError = inactiveNotice ?? lockNotice;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <div className="mb-6">
          <BrandLogo size="lg" subtitle="Kassa va Ombor boshqaruv tizimi" />
        </div>

        {!auth.envConfigured ? (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Supabase ulanishi hali sozlanmagan</span>
            </div>
            <p className="leading-relaxed">
              Loyiha papkasida{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
                .env.local
              </code>{" "}
              faylini yarating va 3 ta Supabase kalitini kiriting. So&apos;ng
              serverni qayta ishga tushiring.
            </p>
          </div>
        ) : auth.userId && (!auth.profile || !auth.profile.is_active) ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {inactiveNotice}
            </div>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                <span>Chiqish</span>
              </button>
            </form>
          </div>
        ) : auth.needsInitialAdmin ? (
          <InitialAdminSetupForm />
        ) : (
          <LoginForm initialError={loginInitialError} />
        )}
      </div>
    </main>
  );
}
