"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  Warehouse,
  ArrowLeftRight,
  BarChart3,
  Users,
  Printer,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import type { Profile } from "@/types/database";

const navItems = [
  { href: "/admin", label: "Bosh sahifa", icon: LayoutDashboard },
  { href: "/admin/products", label: "Tovarlar", icon: Package },
  { href: "/admin/warehouse", label: "Ombor", icon: Warehouse },
  { href: "/admin/transfers", label: "Ko'chirishlar", icon: ArrowLeftRight },
  { href: "/admin/reports", label: "Hisobotlar", icon: BarChart3 },
  { href: "/admin/users", label: "Foydalanuvchilar", icon: Users },
  { href: "/hardware", label: "Qurilmalarni tekshirish", icon: Printer },
];

export function AdminShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between border-r border-slate-200 bg-white text-slate-900">
      <div>
        <div className="border-b border-slate-200 px-5 py-4">
          <BrandLogo subtitle="Admin boshqaruvi" />
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-slate-900">
            {profile.full_name}
          </p>
          <span className="mt-1 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
            Admin (2 filial)
          </span>
        </div>

        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" />
            <span>Chiqish</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop chap menyu */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobil yuqori panel */}
      <div className="no-print flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 text-slate-900 lg:hidden">
        <BrandLogo size="sm" />
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
          aria-label="Menyuni ochish"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobil menyu */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Menyuni yopish"
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Asosiy kontent */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
