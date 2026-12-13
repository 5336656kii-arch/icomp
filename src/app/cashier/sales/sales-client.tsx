"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Banknote,
  CreditCard,
  Loader2,
  Printer,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { STORE_NAME } from "@/components/brand-logo";
import { BranchHeader } from "@/components/branch-header";
import { Receipt80mm, type ReceiptData } from "@/components/receipt-80mm";
import { formatDateTimeUz, formatNumber, formatUZS } from "@/lib/format";
import { readPrinterPrefs, useSavedPrintSetting } from "@/lib/printer-prefs";
import type { BranchSaleSummaryItem } from "@/lib/branch-data";
import type { Profile, SaleStatus } from "@/types/database";

const STATUS_BADGES: Record<SaleStatus, { label: string; cls: string }> = {
  completed: { label: "Sotilgan", cls: "bg-emerald-50 text-emerald-700" },
  partially_returned: {
    label: "Qisman qaytarilgan",
    cls: "bg-amber-50 text-amber-800",
  },
  returned: { label: "To'liq qaytarilgan", cls: "bg-red-50 text-red-700" },
};

export function SalesClient({
  profile,
  sales,
  totalAmount,
  cashAmount,
  cardAmount,
  dateFrom: initialFrom,
  dateTo: initialTo,
  search: initialSearch,
  todayStr,
  weekAgoStr,
  monthStartStr,
}: {
  profile: Profile;
  sales: BranchSaleSummaryItem[];
  totalAmount: number;
  cashAmount: number;
  cardAmount: number;
  dateFrom: string;
  dateTo: string;
  search: string;
  todayStr: string;
  weekAgoStr: string;
  monthStartStr: string;
}) {
  const router = useRouter();
  const printerSetting = useSavedPrintSetting("browser", "");

  const [dateFrom, setDateFrom] = useState(initialFrom);
  const [dateTo, setDateTo] = useState(initialTo);
  const [search, setSearch] = useState(initialSearch);

  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptData | null>(
    null
  );
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [printStatus, setPrintStatus] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  function navigateFilters(nextFrom: string, nextTo: string, nextSearch: string) {
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    setSearch(nextSearch);
    const params = new URLSearchParams({
      dateFrom: nextFrom,
      dateTo: nextTo,
    });
    if (nextSearch.trim()) {
      params.set("search", nextSearch.trim());
    }
    router.push(`/cashier/sales?${params.toString()}`);
  }

  async function openReceipt(saleId: string) {
    setLoadingDetail(true);
    setPrintStatus(null);
    try {
      const res = await fetch(`/api/cashier/sales/${saleId}`);
      const json = await res.json();
      if (!res.ok || !json.sale) {
        setPrintStatus(json.error ?? "Chek ma'lumotini olishda xatolik");
        return;
      }
      const s = json.sale;
      setSelectedReceipt({
        storeName: STORE_NAME,
        branchName: s.branch_name,
        branchAddress: s.branch_address,
        branchPhone: s.branch_phone,
        receiptNumber: s.receipt_number,
        createdAt: s.created_at,
        cashierName: s.cashier_name,
        paymentMethod: s.payment_method,
        cashReceived: s.cash_received,
        changeAmount: s.change_amount,
        totalAmount: Number(s.total_amount),
        items: (s.items ?? []).map(
          (i: {
            product_name: string;
            quantity: number;
            unit_price: number;
            line_total: number;
          }) => ({
            productName: i.product_name,
            quantity: i.quantity,
            unitPrice: Number(i.unit_price),
            lineTotal: Number(i.line_total),
          })
        ),
      });
    } catch {
      setPrintStatus("Server bilan bog'lanishda xatolik");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handlePrint() {
    if (!selectedReceipt) return;
    const prefs = readPrinterPrefs();
    if (prefs.mode === "direct") {
      setPrinting(true);
      setPrintStatus(null);
      try {
        const res = await fetch("/api/hardware/print-direct", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            printerName: prefs.printerName,
            receipt: selectedReceipt,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setPrintStatus(json.error ?? "Printer xatosi");
        } else {
          setPrintStatus(`Chek "${json.printerName}" printeriga yuborildi.`);
        }
      } catch {
        setPrintStatus("Printerga yuborishda xatolik");
      } finally {
        setPrinting(false);
      }
      return;
    }

    setTimeout(() => window.print(), 100);
  }

  return (
    <>
      <div className="no-print flex min-h-screen flex-col bg-slate-50">
        <BranchHeader
          profile={profile}
          active="sales"
          printerMode={printerSetting.mode}
          printerName={printerSetting.printerName || null}
        />

        <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Filial sotuvlari — {profile.branch?.name}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Faqat ushbu filialda rasmiylashtirilgan cheklar ro&apos;yxati.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigateFilters(todayStr, todayStr, search)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Bugun
              </button>
              <button
                type="button"
                onClick={() => navigateFilters(weekAgoStr, todayStr, search)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                7 kun
              </button>
              <button
                type="button"
                onClick={() => navigateFilters(monthStartStr, todayStr, search)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Shu oy
              </button>
            </div>
          </div>

          {/* Statistika */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Receipt className="h-4 w-4 text-slate-600" />
                <span>Cheklar soni</span>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {formatNumber(sales.length)} ta
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Jami savdo</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {formatUZS(totalAmount)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Banknote className="h-4 w-4 text-emerald-600" />
                <span>Naqd to&apos;lov</span>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                {formatUZS(cashAmount)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <CreditCard className="h-4 w-4 text-blue-600" />
                <span>Karta / Terminal</span>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-blue-600">
                {formatUZS(cardAmount)}
              </p>
            </div>
          </div>

          {/* Filtr */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateFilters(dateFrom, dateTo, search);
            }}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Dan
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
                Gacha
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
            <div className="min-w-[210px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Chek raqami bo&apos;yicha qidirish
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Masalan: 1004"
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Qidirish
            </button>
          </form>

          {printStatus && !selectedReceipt && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              {printStatus}
            </div>
          )}

          {/* Jadval */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Chek #</th>
                    <th className="px-4 py-3">Sana va vaqt</th>
                    <th className="px-4 py-3">Mas&apos;ul</th>
                    <th className="px-4 py-3">To&apos;lov turi</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3 text-right">Summa</th>
                    <th className="px-4 py-3 text-right">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-sm text-slate-500"
                      >
                        Tanlangan davrda sotuvlar topilmadi.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => {
                      const badge = STATUS_BADGES[s.status];
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">
                            #{s.receipt_number}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                            {formatDateTimeUz(s.created_at)}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {s.cashier_name}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {s.payment_method === "card" ? "Karta" : "Naqd"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-slate-900">
                            {formatUZS(s.total_amount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={loadingDetail}
                              onClick={() => openReceipt(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Printer className="h-3.5 w-3.5 text-blue-600" />
                              <span>Chek</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Chek oynasi */}
      {selectedReceipt && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Chek #{selectedReceipt.receiptNumber}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedReceipt(null);
                  setPrintStatus(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {printStatus && (
              <div className="mb-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                {printStatus}
              </div>
            )}

            <div className="max-h-[60vh] overflow-y-auto rounded-xl bg-slate-50 p-3">
              <Receipt80mm receipt={selectedReceipt} preview />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedReceipt(null);
                  setPrintStatus(null);
                }}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Yopish
              </button>
              <button
                type="button"
                disabled={printing}
                onClick={handlePrint}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {printing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="h-4 w-4" />
                )}
                <span>Chop etish</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedReceipt && (
        <div className="print-only">
          <Receipt80mm receipt={selectedReceipt} />
        </div>
      )}
    </>
  );
}
