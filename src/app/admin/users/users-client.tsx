"use client";

import { useState } from "react";
import {
  UserPlus,
  Users,
  Building2,
  Pencil,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  ShieldCheck,
  UserCheck,
  KeyRound,
} from "lucide-react";
import type { Branch, Profile, UserRole } from "@/types/database";

export function UsersClient({
  initialUsers,
  initialBranches,
  currentUserId,
}: {
  initialUsers: Profile[];
  initialBranches: Branch[];
  currentUserId: string;
}) {
  const [users, setUsers] = useState<Profile[]>(initialUsers);
  const [branches, setBranches] = useState<Branch[]>(initialBranches);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("cashier");
  const [branchId, setBranchId] = useState(initialBranches[0]?.id ?? "");
  const [isActive, setIsActive] = useState(true);

  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function openCreateModal(preset?: {
    fullName?: string;
    role?: UserRole;
    branchId?: string;
  }) {
    setError(null);
    setFullName(preset?.fullName ?? "");
    setPassword("");
    setRole(preset?.role ?? "cashier");
    setBranchId(preset?.branchId ?? branches[0]?.id ?? "");
    setCreateOpen(true);
  }

  function openEditModal(u: Profile) {
    setError(null);
    setEditingUser(u);
    setFullName(u.full_name);
    setRole(u.role);
    setBranchId(u.branch_id ?? branches[0]?.id ?? "");
    setIsActive(u.is_active);
    setPassword("");
  }

  function openBranchModal(b: Branch) {
    setError(null);
    setEditingBranch(b);
    setBranchName(b.name);
    setBranchAddress(b.address ?? "");
    setBranchPhone(b.phone ?? "");
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("Parol kamida 6 ta belgidan iborat bo'lishi kerak");
      return;
    }
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          password,
          role,
          branchId: role === "cashier" ? branchId : null,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Foydalanuvchi yaratishda xatolik");
        return;
      }

      setUsers((prev) => [json.user as Profile, ...prev]);
      setCreateOpen(false);
      setNotice("Yangi foydalanuvchi muvaffaqiyatli yaratildi.");
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    if (password.length > 0 && password.length < 6) {
      setError("Yangi parol kamida 6 ta belgidan iborat bo'lishi kerak");
      return;
    }
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingUser.id,
          fullName,
          role,
          branchId: role === "cashier" ? branchId : null,
          isActive,
          password: password.length > 0 ? password : "",
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Yangilashda xatolik");
        return;
      }

      setUsers((prev) =>
        prev.map((item) =>
          item.id === editingUser.id ? (json.user as Profile) : item
        )
      );
      setEditingUser(null);
      setNotice("Foydalanuvchi ma'lumotlari yangilandi.");
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBranch) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingBranch.id,
          name: branchName,
          address: branchAddress,
          phone: branchPhone,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Filialni yangilashda xatolik");
        return;
      }

      const updatedBranch = json.branch as Branch;
      setBranches((prev) =>
        prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b))
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.branch_id === updatedBranch.id
            ? { ...u, branch: updatedBranch }
            : u
        )
      );
      setEditingBranch(null);
      setNotice("Filial ma'lumotlari yangilandi.");
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  const activeCashiersCount = users.filter(
    (u) => u.role === "cashier" && u.is_active
  ).length;

  return (
    <div className="space-y-6">
      {/* Sarlavha */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Foydalanuvchilar va Filiallar
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kassirlar yarating, ularni filialga biriktiring va filiallarni sozlang.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" />
          <span>Yangi kassir / foydalanuvchi</span>
        </button>
      </div>

      {/* Asosiy kirish parollari (3 ta rol) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-blue-600" />
              <span>Asosiy kirish parollari (3 ta rol)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Har bir rol va filial faqat o&apos;z paroli bilan kiradi (kamida 6
              ta belgi, parollar bir xil bo&apos;lishi mumkin emas).
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {(() => {
            const primaryAdmin =
              users.find((u) => u.id === currentUserId) ??
              users.find((u) => u.role === "admin" && u.is_active) ??
              users.find((u) => u.role === "admin") ??
              null;

            return (
              <div className="flex flex-col justify-between rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <ShieldCheck className="h-4 w-4 text-blue-600" />
                      <span>Admin</span>
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Faol
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    Ikkala filial va umumiy boshqaruv ({primaryAdmin?.full_name ?? "Admin"})
                  </p>
                </div>
                <div className="mt-3">
                  {primaryAdmin ? (
                    <button
                      type="button"
                      onClick={() => openEditModal(primaryAdmin)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Parolni o&apos;zgartirish</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })()}

          {branches.map((b) => {
            const branchCashiers = users.filter(
              (u) => u.role === "cashier" && u.branch_id === b.id
            );
            const primaryCashier =
              branchCashiers.find((u) => u.is_active) ??
              branchCashiers[0] ??
              null;

            return (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Building2 className="h-4 w-4 text-slate-600" />
                      <span>{b.name}</span>
                    </span>
                    {primaryCashier ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          primaryCashier.is_active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {primaryCashier.is_active ? "O'rnatilgan" : "Nofaol"}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        O&apos;rnatilmagan
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {primaryCashier
                      ? `Mas'ul: ${primaryCashier.full_name} — faqat shu filialni ko'radi`
                      : "Faqat shu filial kassa, ombor va hisobotlari"}
                  </p>
                </div>
                <div className="mt-3">
                  {primaryCashier ? (
                    <button
                      type="button"
                      onClick={() => openEditModal(primaryCashier)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Parolni o&apos;zgartirish</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        openCreateModal({
                          fullName: b.name,
                          role: "cashier",
                          branchId: b.id,
                        })
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Parol o&apos;rnatish</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Statistika */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Jami foydalanuvchilar
              </p>
              <p className="text-xl font-bold text-slate-900">{users.length}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                Faol kassirlar
              </p>
              <p className="text-xl font-bold text-slate-900">
                {activeCashiersCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Filiallar</p>
              <p className="text-xl font-bold text-slate-900">
                {branches.length} ta
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filiallar kartalari */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Do&apos;kon filiallari
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {branches.map((b) => (
            <div
              key={b.id}
              className="flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div>
                <p className="font-semibold text-slate-900">{b.name}</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Manzil: {b.address || "Ko'rsatilmagan"}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Telefon: {b.phone || "Ko'rsatilmagan"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openBranchModal(b)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Tahrirlash</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Foydalanuvchilar jadvali */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Foydalanuvchilar ro&apos;yxati
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">F.I.Sh</th>
                <th className="px-5 py-3 font-semibold">Rol</th>
                <th className="px-5 py-3 font-semibold">Filial</th>
                <th className="px-5 py-3 font-semibold">Holat</th>
                <th className="px-5 py-3 text-right font-semibold">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3.5 font-medium text-slate-900">
                    {u.full_name}
                    {u.id === currentUserId && (
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                        Siz
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    {u.role === "admin" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                        Kassir
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">
                    {u.role === "admin"
                      ? "Barcha filiallar"
                      : u.branch?.name ?? "Biriktirilmagan"}
                  </td>
                  <td className="px-5 py-3.5">
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Faol
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                        <XCircle className="h-3.5 w-3.5" />
                        Nofaol
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Tahrirlash</span>
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    Hozircha foydalanuvchilar yo&apos;q.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Yangi foydalanuvchi yaratish oynasi */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Yangi foydalanuvchi qo&apos;shish
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  F.I.Sh
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Masalan: Azizbek Karimov"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Parol (noyob, kamida 6 ta belgi)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kamida 6 ta belgi"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Rol
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
                  >
                    <option value="cashier">Kassir</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {role === "cashier" && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Filial
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Foydalanuvchini tahrirlash oynasi */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Foydalanuvchini tahrirlash
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleUpdateUser} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  F.I.Sh
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Rol
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    disabled={editingUser.id === currentUserId}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 disabled:bg-slate-100"
                  >
                    <option value="cashier">Kassir</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {role === "cashier" && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Filial
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Yangi parol (ixtiyoriy — bo&apos;sh qoldirsa o&apos;zgarmaydi)
                </label>
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Yangi parol (kamida 6 ta belgi)"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={editingUser.id === currentUserId}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Hisob faol (tizimga kira oladi)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filialni tahrirlash oynasi */}
      {editingBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Filial ma&apos;lumotlarini tahrirlash
              </h3>
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleUpdateBranch} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Filial nomi
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Manzil
                </label>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Telefon
                </label>
                <input
                  type="text"
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Saqlash</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
