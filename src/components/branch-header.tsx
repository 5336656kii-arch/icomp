"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  BarChart3,
  LogOut,
  Package,
  Printer,
  Receipt,
  ShoppingCart,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import type { Profile } from "@/types/database";

export type BranchNavKey = "cashier" | "warehouse" | "sales" | "reports";

const NAV_ITEMS: Array<{
  key: BranchNavKey;
  href: string;
  label: string;
  icon: typeof ShoppingCart;
}> = [
  { key: "cashier", href: "/cashier", label: "Kassa", icon: ShoppingCart },
  {
    key: "warehouse",
    href: "/cashier/warehouse",
    label: "Ombor",
    icon: Package,
  },
  { key: "sales", href: "/cashier/sales", label: "Sotuvlar", icon: Receipt },
  {
    key: "reports",
    href: "/cashier/reports",
    label: "Hisobotlar",
    icon: BarChart3,
  },
];

export function BranchHeader({
  profile,
  active,
  printerMode = "browser",
  printerName = null,
  extraActions,
}: {
  profile: Profile;
  active: BranchNavKey;
  printerMode?: "browser" | "direct";
  printerName?: string | null;
  extraActions?: ReactNode;
}) {
  return (
    <header className="no-print shrink-0 border-b border-slate-200 bg-white px-4 py-2.5">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="sm" />
          <span className="hidden h-5 w-px bg-slate-200 sm:inline-block" />
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
              {profile.branch?.name ?? "Filial"}
            </span>
            <span className="hidden text-xs font-medium text-slate-600 xl:inline">
              {profile.full_name}
            </span>
          </div>

          <nav
            aria-label="Filial bo'limlari"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition sm:text-sm ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {extraActions}

          <Link
            href="/hardware"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
            title={
              printerMode === "direct" && printerName
                ? `Faol printer: ${printerName}`
                : "Qurilmalar va printer sozlamalari"
            }
          >
            <Printer
              className={`h-4 w-4 ${
                printerMode === "direct" ? "text-emerald-600" : "text-slate-600"
              }`}
            />
            <span className="hidden sm:inline">
              {printerMode === "direct" ? "XP-365B" : "Qurilmalar"}
            </span>
          </Link>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              <span>Chiqish</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
