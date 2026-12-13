"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CreditCard,
  Receipt,
  RotateCcw,
} from "lucide-react";
import { BranchHeader } from "@/components/branch-header";
import { useSavedPrintSetting } from "@/lib/printer-prefs";
import { formatNumber, formatUZS } from "@/lib/format";
import type {
  BranchDailySummary,
  BranchStockItem,
  BranchTopProductItem,
} from "@/lib/branch-data";
import type { Profile } from "@/types/database";

export function BranchReportsClient({
  profile,
  summary,
  topProducts,
  dailyBreakdown,
  lowStockItems,
  dateFrom: initialFrom,
  dateTo: initialTo,
  todayStr,
  weekAgoStr,
  monthStartStr,
}: {
  profile: Profile;
  summary: {
    grossSales: number;
    returnsTotal: number;
    netSales: number;
    cashSales: number;
    cardSales: number;
    receiptCount: number;
    returnCount: number;
    itemsSoldNet: number;
  };
  topProducts: BranchTopProductItem[];
  dailyBreakdown: BranchDailySummary[];
  lowStockItems: BranchStockItem[];
  dateFrom: string;
  dateTo: string;
  todayStr: string;
  weekAgoStr: string;
  monthStartStr: string;
}) {
  const router = useRouter();
  const printerSetting = useSavedPrintSetting("browser", "");
  const [dateFrom, setDateFrom] = useState(initialFrom);
  const [dateTo, setDateTo] = useState(initialTo);

  function applyFilter(nextFrom: string, nextTo: string) {
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    const params = new URLSearchParams({ dateFrom: nextFrom, dateTo: nextTo });
    router.push(`/cashier/reports?${params.toString()}`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <BranchHeader
        profile={profile}
        active="reports"
        printerMode={printerSetting.mode}
        printerName={printerSetting.printerName || null}
      />

      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Filial hisobotlari — {profile.branch?.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Faqat ushbu filialning savdo tushumi, qaytarishlari va eng
              xaridorgir tovarlari.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => applyFilter(todayStr, todayStr)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Bugun
            </button>
            <button
              type="button"
              onClick={() => applyFilter(weekAgoStr, todayStr)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              7 kun
            </button>
            <button
              type="button"
              onClick={() => applyFilter(monthStartStr, todayStr)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Shu oy
            </button>
          </div>
        </div>

        {/* Sana filtri */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyFilter(dateFrom, dateTo);
          }}
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Boshlanish sanasi
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Tugash sanasi
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Ko&apos;rsatish
          </button>
        </form>

        {/* Asosiy ko'rsatkichlar */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <span>Sof tushum</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatUZS(summary.netSales)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Jami sotilgan: {formatNumber(summary.itemsSoldNet)} dona
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Receipt className="h-4 w-4 text-slate-600" />
              <span>Cheklar soni</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatNumber(summary.receiptCount)} ta
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Umumiy savdo: {formatUZS(summary.grossSales)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <Banknote className="h-4 w-4 text-emerald-600" />
              <span>Naqd to&apos;lovlar</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatUZS(summary.cashSales)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <CreditCard className="h-4 w-4 text-blue-600" />
              <span>Karta / Terminal</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-600">
              {formatUZS(summary.cardSales)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <RotateCcw className="h-4 w-4 text-red-600" />
              <span>Qaytarishlar</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {formatUZS(summary.returnsTotal)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {formatNumber(summary.returnCount)} ta qaytarish
            </p>
          </div>
        </div>

        {/* Ikki ustun: Top mahsulotlar va Kam qolganlar */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">
                Eng ko&apos;p sotilgan tovarlar (shu filial)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Tovar</th>
                    <th className="px-4 py-2.5 text-right">Sotildi</th>
                    <th className="px-4 py-2.5 text-right">Qaytarildi</th>
                    <th className="px-4 py-2.5 text-right">Sof dona</th>
                    <th className="px-4 py-2.5 text-right">Tushum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Tanlangan davrda sotuvlar topilmadi.
                      </td>
                    </tr>
                  ) : (
                    topProducts.map((p) => (
                      <tr key={p.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {p.barcode}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-700">
                          {formatNumber(p.sold_qty)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-red-600">
                          {p.returned_qty > 0
                            ? formatNumber(p.returned_qty)
                            : "-"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                          {formatNumber(p.net_qty)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-blue-700">
                          {formatUZS(p.net_revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>Kam qolgan tovarlar ({lowStockItems.length})</span>
              </h2>
              <Link
                href="/cashier/warehouse"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Ombor sahifasi →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Tovar</th>
                    <th className="px-4 py-2.5 text-right">Qoldiq</th>
                    <th className="px-4 py-2.5 text-right">Minimal</th>
                    <th className="px-4 py-2.5 text-right">Narx</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Kam qolgan tovarlar yo&apos;q.
                      </td>
                    </tr>
                  ) : (
                    lowStockItems.slice(0, 20).map((item) => (
                      <tr key={item.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {item.name}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold ${
                            item.quantity <= 0
                              ? "text-red-600"
                              : "text-amber-700"
                          }`}
                        >
                          {formatNumber(item.quantity)} dona
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-500">
                          {formatNumber(item.min_stock)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-700">
                          {formatUZS(item.selling_price)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Kunlik kesim */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              Kunlar kesimida savdo
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Sana</th>
                  <th className="px-4 py-2.5 text-right">Cheklar</th>
                  <th className="px-4 py-2.5 text-right">Jami savdo</th>
                  <th className="px-4 py-2.5 text-right">Qaytarishlar</th>
                  <th className="px-4 py-2.5 text-right">Sof tushum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      Kunlik ma&apos;lumotlar yo&apos;q.
                    </td>
                  </tr>
                ) : (
                  dailyBreakdown.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {d.date}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-700">
                        {formatNumber(d.receiptCount)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-700">
                        {formatUZS(d.grossSales)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-red-600">
                        {d.returnsTotal > 0 ? formatUZS(d.returnsTotal) : "-"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                        {formatUZS(d.netSales)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
