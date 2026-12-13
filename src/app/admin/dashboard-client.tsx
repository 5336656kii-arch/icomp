"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatUZS } from "@/lib/format";
import type { DashboardPayload } from "@/lib/reports";

export function DashboardClient({ data }: { data: DashboardPayload }) {
  const [scope, setScope] = useState<string>("ALL");

  const activeTopProducts = useMemo(() => {
    if (scope === "ALL") return data.topProductsAll;
    return (
      data.perBranch.find((b) => b.branch.id === scope)?.topProducts ?? []
    );
  }, [data, scope]);

  const activeLowStock = useMemo(() => {
    if (scope === "ALL") return data.lowStockAll;
    return (
      data.perBranch.find((b) => b.branch.id === scope)?.lowStockItems ?? []
    );
  }, [data, scope]);

  return (
    <div className="space-y-6">
      {/* Sarlavha */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bosh sahifa</h1>
          <p className="mt-1 text-sm text-slate-500">
            Bugungi ({data.todayStr}) savdo, foyda va ombor holati — har bir
            filial va umumiy ko&apos;rsatkichlar.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/warehouse"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Ombor kirimi
          </Link>
          <Link
            href="/admin/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <span>Hisobotlar</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Umumiy (2 filial) bugungi ko'rsatkichlar */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Bugungi savdo (Umumiy)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatUZS(data.total.netSales)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Bugungi foyda (Umumiy)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            {formatUZS(data.total.netProfit)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Bugungi cheklar
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.total.receiptCount} ta
          </p>
          {data.total.returnCount > 0 && (
            <p className="mt-1 text-xs text-amber-700">
              Qaytarishlar: {data.total.returnCount} ta
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Kam qolgan tovarlar
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.total.lowStockCount} ta
          </p>
        </div>
      </section>

      {/* Filiallar bo'yicha taqqoslash */}
      <section className="grid gap-4 md:grid-cols-2">
        {data.perBranch.map((b) => (
          <div
            key={b.branch.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {b.branch.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {b.branch.address || "Bugungi natijalar"}
                  </p>
                </div>
              </div>

              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {b.receiptCount} chek
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3.5 text-sm">
              <div>
                <p className="text-xs text-slate-500">Bugungi savdo</p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {formatUZS(b.netSales)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Bugungi foyda</p>
                <p className="mt-0.5 font-bold text-emerald-700">
                  {formatUZS(b.netProfit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Kam qoldiq</p>
                <p className="mt-0.5 font-bold text-amber-700">
                  {b.lowStockCount} ta
                </p>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Filial tanlash (Umumiy / 1-filial / 2-filial) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Ko&apos;rish kesimi:
        </span>
        <button
          type="button"
          onClick={() => setScope("ALL")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
            scope === "ALL"
              ? "bg-blue-600 text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          Umumiy (2 filial)
        </button>
        {data.perBranch.map((b) => (
          <button
            key={b.branch.id}
            type="button"
            onClick={() => setScope(b.branch.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              scope === b.branch.id
                ? "bg-blue-600 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {b.branch.name}
          </button>
        ))}
      </div>

      {/* Top tovarlar va Kam qolgan tovarlar */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* Top tovarlar */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">
              Bugun eng ko&apos;p sotilgan tovarlar
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Soni</th>
                  <th className="px-4 py-3 font-semibold">Savdo</th>
                  <th className="px-4 py-3 text-right font-semibold">Foyda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeTopProducts.map((p) => (
                  <tr key={p.product_id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {p.barcode}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800">
                      {p.net_qty} dona
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatUZS(p.net_revenue)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatUZS(p.net_profit)}
                    </td>
                  </tr>
                ))}

                {activeTopProducts.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Bugun hali sotuv bo&apos;lmagan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Kam qolgan tovarlar */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">
              Kam qolgan tovarlar
            </h2>
            <Link
              href="/admin/warehouse"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Ombor kirimi →
            </Link>
          </div>

          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Filial</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Qoldiq / Min
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeLowStock.map((item) => (
                  <tr key={`${item.branch_id}-${item.product_id}`}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {item.product_name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {item.barcode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.branch_name}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          item.quantity === 0
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {item.quantity} / {item.min_stock} dona
                      </span>
                    </td>
                  </tr>
                ))}

                {activeLowStock.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Barcha tovarlar yetarli miqdorda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
