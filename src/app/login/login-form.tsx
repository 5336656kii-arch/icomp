"use client";

import { useActionState, useState } from "react";
import { Lock, LogIn, AlertCircle, Loader2, Eye, EyeOff } from "lucide-react";
import { loginAction, type LoginActionState } from "./actions";

const initialState: LoginActionState = { error: null };

export function LoginForm({ initialError }: { initialError?: string | null }) {
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  const errorMessage = state.error ?? initialError;

  return (
    <form action={formAction} autoComplete="off" className="space-y-4">
      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="pos_password"
          className="mb-1.5 block text-sm font-semibold text-slate-700"
        >
          Parol
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="pos_password"
            name="pos_password"
            type={showPassword ? "text" : "password"}
            autoFocus
            autoComplete="new-password"
            required
            placeholder="Parolingizni kiriting..."
            className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-11 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Parolni yashirish" : "Parolni ko'rsatish"}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Tekshirilmoqda...</span>
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            <span>Kirish</span>
          </>
        )}
      </button>
    </form>
  );
}
