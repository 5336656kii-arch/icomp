"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Download,
  Filter,
  History,
  Package,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import { formatDateTimeUz, formatUZS } from "@/lib/format";
import type { ReportPayload } from "@/lib/reports";
import type { Branch, MovementType, Product, Profile } from "@/types/database";

type ReportTab = "sales" | "products" | "stock" | "movements";

const MOVEMENT_BADGES: Record<MovementType, { label: string; cls: string }> = {
  intake: { label: "Ombor kirimi", cls: "bg-emerald-50 text-emerald-700" },
  sale: { label: "Sotuv", cls: "bg-blue-50 text-blue-700" },
  return: { label: "Qaytarish", cls: "bg-amber-50 text-amber-800" },
  transfer_out: {
    label: "Ko'chirish (chiqim)",
    cls: "bg-slate-100 text-slate-700",
  },
  transfer_in: {
    label: "Ko'chirish (kirim)",
    cls: "bg-sky-50 text-sky-700",
  },
};

export function ReportsClient({
  report,
  branches,
  users,
  products,
  todayStr,
  weekAgoStr,
  monthStartStr,
}: {
  report: ReportPayload;
  branches: Branch[];
  users: Array<Pick<Profile, "id" | "full_name" | "role" | "branch_id">>;
  products: Array<Pick<Product, "id" | "name" | "barcode">>;
  todayStr: string;
  weekAgoStr: string;
  monthStartStr: string;
}) {
  const router = useRouter();

  const [dateFrom, setDateFrom] = useState(report.filters.dateFrom);
  const [dateTo, setDateTo] = useState(report.filters.dateTo);
  const [branchId, setBranchId] = useState(report.filters.branchId);
  const [cashierId, setCashierId] = useState(report.filters.cashierId);
  const [productId, setProductId] = useState(report.filters.productId);
  const [tab, setTab] = useState<ReportTab>("sales");

  function buildQueryString(overrides?: {
    dateFrom?: string;
    dateTo?: string;
    branchId?: string;
    cashierId?: string;
    productId?: string;
  }) {
    const params = new URLSearchParams();
    params.set("dateFrom", overrides?.dateFrom ?? dateFrom);
    params.set("dateTo", overrides?.dateTo ?? dateTo);
    const b = overrides?.branchId ?? branchId;
    const c = overrides?.cashierId ?? cashierId;
    const p = overrides?.productId ?? productId;
    if (b) params.set("branchId", b);
    if (c) params.set("cashierId", c);
    if (p) params.set("productId", p);
    return params.toString();
  }

  function applyFilters(e?: React.FormEvent) {
    e?.preventDefault();
    router.push(`/admin/reports?${buildQueryString()}`);
  }

  function applyPreset(from: string, to: string) {
    setDateFrom(from);
    setDateTo(to);
    router.push(
      `/admin/reports?${buildQueryString({ dateFrom: from, dateTo: to })}`
    );
  }

  const exportUrl = `/api/admin/reports/export?${buildQueryString({
    dateFrom: report.filters.dateFrom,
    dateTo: report.filters.dateTo,
    branchId: report.filters.branchId,
    cashierId: report.filters.cashierId,
    productId: report.filters.productId,
  })}`;

  const totalStockCost = report.stockBalance.reduce(
    (s, r) => s + r.cost_value,
    0
  );
  const totalStockRetail = report.stockBalance.reduce(
    (s, r) => s + r.retail_value,
    0
  );

  return (
    <div className="space-y-6">
      {/* Sarlavha + Excel yuklab olish */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hisobotlar</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sana oralig&apos;i, filial, kassir va tovar bo&apos;yicha savdo,
            foyda, qoldiq va harakatlar hisoboti.
          </p>
        </div>

        <a
          href={exportUrl}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Download className="h-4 w-4" />
          <span>Excelga yuklab olish (.xlsx)</span>
        </a>
      </div>

      {/* Filtrlar */}
      <form
        onSubmit={applyFilters}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Filter className="h-4 w-4 text-blue-600" />
            <span>Filtrlar</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset(todayStr, todayStr)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Bugun
            </button>
            <button
              type="button"
              onClick={() => applyPreset(weekAgoStr, todayStr)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Oxirgi 7 kun
            </button>
            <button
              type="button"
              onClick={() => applyPreset(monthStartStr, todayStr)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Shu oy
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Boshlanish sanasi
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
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
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Filial
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Barcha filiallar</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Kassir / Xodim
            </label>
            <select
              value={cashierId}
              onChange={(e) => setCashierId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Barcha xodimlar</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.role === "admin" ? "Admin" : "Kassir"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Tovar
            </label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Barcha tovarlar</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Qo&apos;llash
            </button>
          </div>
        </div>
      </form>

      {/* Umumiy KPI kartalari */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Sof savdo
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-slate-900">
            {formatUZS(report.summary.netSales)}
          </p>
          {report.summary.returnsTotal > 0 && (
            <p className="mt-0.5 text-xs text-amber-700">
              Qaytarishlar ayrildi: -{formatUZS(report.summary.returnsTotal)}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Sof foyda
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-700">
            {formatUZS(report.summary.netProfit)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Tannarx: {formatUZS(report.summary.netCost)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Cheklar va tovar soni
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-slate-900">
            {report.summary.receiptCount} ta chek
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Sof sotilgan: {report.summary.itemsSoldNet} dona
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Ombor qiymati (kelish narxda)
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-slate-900">
            {formatUZS(totalStockCost)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Sotish qiymatida: {formatUZS(totalStockRetail)}
          </p>
        </div>
      </div>

      {/* Hisobot bo'limlari (Tabs) */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "sales" as const, label: "Savdo cheklari", icon: BarChart3 },
          {
            id: "products" as const,
            label: "Tovarlar bo'yicha foyda",
            icon: TrendingUp,
          },
          { id: "stock" as const, label: "Ombor qoldig'i", icon: Warehouse },
          {
            id: "movements" as const,
            label: "Qoldiq harakatlari",
            icon: History,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Jadval kontenti */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {tab === "sales" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Chek №</th>
                  <th className="px-4 py-3 font-semibold">Sana</th>
                  <th className="px-4 py-3 font-semibold">Filial</th>
                  <th className="px-4 py-3 font-semibold">Kassir</th>
                  <th className="px-4 py-3 font-semibold">To&apos;lov</th>
                  <th className="px-4 py-3 font-semibold">Dona</th>
                  <th className="px-4 py-3 font-semibold">Summa</th>
                  <th className="px-4 py-3 text-right font-semibold">Foyda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.sales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      #{s.receipt_number}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDateTimeUz(s.created_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.branch_name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.cashier_name}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {s.payment_method === "cash" ? "Naqd" : "Karta"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {s.filtered_qty}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatUZS(s.filtered_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatUZS(s.filtered_profit)}
                    </td>
                  </tr>
                ))}
                {report.sales.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Tanlangan filtrlar bo&apos;yicha sotuvlar topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "products" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Sotildi</th>
                  <th className="px-4 py-3 font-semibold">Qaytdi</th>
                  <th className="px-4 py-3 font-semibold">Sof soni</th>
                  <th className="px-4 py-3 font-semibold">Sof savdo</th>
                  <th className="px-4 py-3 font-semibold">Tannarx</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Sof foyda
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.byProduct.map((p) => (
                  <tr key={p.product_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {p.barcode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.sold_qty}</td>
                    <td className="px-4 py-3 text-red-600">{p.returned_qty}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {p.net_qty}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatUZS(p.net_revenue)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatUZS(p.net_cost)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {formatUZS(p.net_profit)}
                    </td>
                  </tr>
                ))}
                {report.byProduct.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Tovarlar bo&apos;yicha sotuv topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "stock" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Filial</th>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Qoldiq</th>
                  <th className="px-4 py-3 font-semibold">Kelish narxi</th>
                  <th className="px-4 py-3 font-semibold">Sotish narxi</th>
                  <th className="px-4 py-3 text-right font-semibold">
                    Ombor qiymati
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.stockBalance.map((st) => (
                  <tr
                    key={`${st.branch_id}-${st.product_id}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {st.branch_name}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {st.product_name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {st.barcode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          st.quantity === 0
                            ? "bg-red-50 text-red-700"
                            : st.quantity <= st.min_stock
                              ? "bg-amber-50 text-amber-800"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        <Package className="h-3 w-3" />
                        {st.quantity} dona
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatUZS(st.purchase_price)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatUZS(st.selling_price)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatUZS(st.cost_value)}
                    </td>
                  </tr>
                ))}
                {report.stockBalance.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Ombor qoldig&apos;i topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "movements" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Sana</th>
                  <th className="px-4 py-3 font-semibold">Filial</th>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Amal</th>
                  <th className="px-4 py-3 font-semibold">O&apos;zgarish</th>
                  <th className="px-4 py-3 font-semibold">Keyingi</th>
                  <th className="px-4 py-3 font-semibold">Xodim</th>
                  <th className="px-4 py-3 font-semibold">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {report.movements.map((m) => {
                  const badge = MOVEMENT_BADGES[m.movement_type];
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {formatDateTimeUz(m.created_at)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {m.branch_name}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {m.product_name}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {m.barcode}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 font-mono font-bold ${
                          m.quantity_change > 0
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        {m.quantity_change > 0
                          ? `+${m.quantity_change}`
                          : m.quantity_change}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {m.quantity_after}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {m.user_name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {m.note || "-"}
                      </td>
                    </tr>
                  );
                })}
                {report.movements.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      Harakatlar topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
