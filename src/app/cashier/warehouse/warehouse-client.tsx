"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  Package,
  Search,
} from "lucide-react";
import { BranchHeader } from "@/components/branch-header";
import { useSavedPrintSetting } from "@/lib/printer-prefs";
import { formatDateTimeUz, formatNumber, formatUZS } from "@/lib/format";
import type {
  BranchMovementItem,
  BranchStockItem,
} from "@/lib/branch-data";
import type { MovementType, Profile } from "@/types/database";

const MOVEMENT_BADGES: Record<
  MovementType,
  { label: string; cls: string }
> = {
  intake: { label: "Kirim", cls: "bg-emerald-50 text-emerald-700" },
  sale: { label: "Sotuv", cls: "bg-blue-50 text-blue-700" },
  return: { label: "Qaytarish", cls: "bg-amber-50 text-amber-800" },
  transfer_in: { label: "Kirim (o'tkazma)", cls: "bg-indigo-50 text-indigo-700" },
  transfer_out: { label: "Chiqim (o'tkazma)", cls: "bg-purple-50 text-purple-700" },
};

export function WarehouseClient({
  profile,
  items,
  movements,
}: {
  profile: Profile;
  items: BranchStockItem[];
  movements: BranchMovementItem[];
}) {
  const printerSetting = useSavedPrintSetting("browser", "");
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "low" | "in_stock">(
    "all"
  );

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalRetailValue = 0;
    let lowCount = 0;
    let inStockCount = 0;

    for (const item of items) {
      totalUnits += item.quantity;
      totalRetailValue += item.retail_value;
      if (item.is_low) lowCount += 1;
      if (item.quantity > 0) inStockCount += 1;
    }

    return { totalUnits, totalRetailValue, lowCount, inStockCount };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterMode === "low" && !item.is_low) return false;
      if (filterMode === "in_stock" && item.quantity <= 0) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, filterMode]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return movements;
    return movements.filter(
      (m) =>
        m.product_name.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        (m.note ?? "").toLowerCase().includes(q)
    );
  }, [movements, search]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <BranchHeader
        profile={profile}
        active="warehouse"
        printerMode={printerSetting.mode}
        printerName={printerSetting.printerName || null}
      />

      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 p-4 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Filial ombori — {profile.branch?.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Faqat o&apos;zingizning filialingizdagi tovar qoldiqlari va
              harakatlari.
            </p>
          </div>
        </div>

        {/* Statistika */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Mavjud tovar turlari
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {formatNumber(stats.inStockCount)}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {formatNumber(items.length)}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Jami tovar soni
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {formatNumber(stats.totalUnits)} dona
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Kam qolgan tovarlar
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {formatNumber(stats.lowCount)} ta
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">
              Sotuv qiymati (qoldiq)
            </p>
            <p className="mt-1 text-2xl font-bold text-blue-600">
              {formatUZS(stats.totalRetailValue)}
            </p>
          </div>
        </div>

        {/* Filtr va qidiruv */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("stock")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                tab === "stock"
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Package className="h-4 w-4" />
              <span>Ombor qoldig&apos;i ({filteredItems.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab("movements")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                tab === "movements"
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ArrowDownUp className="h-4 w-4" />
              <span>Harakatlar ({filteredMovements.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tab === "stock" && (
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setFilterMode("all")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    filterMode === "all"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  Barchasi
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("in_stock")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    filterMode === "in_stock"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  Omborda bor
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("low")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    filterMode === "low"
                      ? "bg-white text-amber-700 shadow-sm"
                      : "text-slate-600"
                  }`}
                >
                  Kam qolgan
                </button>
              </div>
            )}

            <div className="relative min-w-[230px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nomi yoki shtrix-kod..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* Jadval */}
        {tab === "stock" ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tovar nomi</th>
                    <th className="px-4 py-3">Shtrix-kod</th>
                    <th className="px-4 py-3">Kategoriya</th>
                    <th className="px-4 py-3 text-right">Sotish narxi</th>
                    <th className="px-4 py-3 text-right">Qoldiq</th>
                    <th className="px-4 py-3 text-right">Min.</th>
                    <th className="px-4 py-3 text-right">Jami qiymat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Mos keladigan tovar topilmadi.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => (
                      <tr key={item.product_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{item.name}</span>
                            {item.is_low && (
                              <span
                                title="Qoldiq minimal miqdordan past"
                                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Kam
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {item.barcode}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {item.category}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {formatUZS(item.selling_price)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            item.quantity <= 0
                              ? "text-red-600"
                              : item.is_low
                                ? "text-amber-700"
                                : "text-slate-900"
                          }`}
                        >
                          {formatNumber(item.quantity)} dona
                        </td>
                        <td className="px-4 py-3 text-right text-slate-500">
                          {formatNumber(item.min_stock)}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700">
                          {formatUZS(item.retail_value)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Sana</th>
                    <th className="px-4 py-3">Tovar</th>
                    <th className="px-4 py-3">Tur</th>
                    <th className="px-4 py-3 text-right">O&apos;zgarish</th>
                    <th className="px-4 py-3 text-right">Keyingi qoldiq</th>
                    <th className="px-4 py-3">Xodim</th>
                    <th className="px-4 py-3">Izoh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Ushbu filialda ombor harakatlari hali yo&apos;q.
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((m) => {
                      const badge = MOVEMENT_BADGES[m.movement_type];
                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                            {formatDateTimeUz(m.created_at)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">
                              {m.product_name}
                            </div>
                            <div className="font-mono text-xs text-slate-500">
                              {m.barcode}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-bold ${
                              m.quantity_change > 0
                                ? "text-emerald-700"
                                : "text-red-600"
                            }`}
                          >
                            {m.quantity_change > 0
                              ? `+${formatNumber(m.quantity_change)}`
                              : formatNumber(m.quantity_change)}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-slate-900">
                            {formatNumber(m.quantity_after)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {m.user_name}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {m.note ?? "-"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
