"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { formatDateTimeUz, formatUZS } from "@/lib/format";
import { STORE_NAME } from "@/components/brand-logo";
import type { ReceiptData } from "@/components/receipt-80mm";
import type { PaymentMethod, SaleStatus } from "@/types/database";

interface CashierSaleSummary {
  id: string;
  receipt_number: number;
  payment_method: PaymentMethod;
  total_amount: number;
  cash_received: number | null;
  change_amount: number | null;
  status: SaleStatus;
  created_at: string;
  cashier_name: string;
}

interface CashierSaleItemDetail {
  id: string;
  product_id: string;
  product_name: string;
  barcode: string;
  quantity: number;
  returned_quantity: number;
  available_to_return: number;
  unit_price: number;
  line_total: number;
}

interface CashierSaleDetail extends CashierSaleSummary {
  branch_id: string;
  branch_name: string;
  branch_address: string | null;
  branch_phone: string | null;
  items: CashierSaleItemDetail[];
}

const STATUS_LABELS: Record<SaleStatus, { label: string; cls: string }> = {
  completed: {
    label: "Sotilgan",
    cls: "bg-emerald-50 text-emerald-700",
  },
  partially_returned: {
    label: "Qisman qaytarilgan",
    cls: "bg-amber-50 text-amber-800",
  },
  returned: {
    label: "To'liq qaytarilgan",
    cls: "bg-red-50 text-red-700",
  },
};

export function ReturnsModal({
  open,
  onClose,
  onReprintReceipt,
}: {
  open: boolean;
  onClose: () => void;
  onReprintReceipt: (receipt: ReceiptData) => void;
}) {
  if (!open) return null;
  return (
    <ReturnsModalBody onClose={onClose} onReprintReceipt={onReprintReceipt} />
  );
}

function ReturnsModalBody({
  onClose,
  onReprintReceipt,
}: {
  onClose: () => void;
  onReprintReceipt: (receipt: ReceiptData) => void;
}) {
  const [search, setSearch] = useState("");
  const [sales, setSales] = useState<CashierSaleSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [selectedSale, setSelectedSale] = useState<CashierSaleDetail | null>(
    null
  );
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  const fetchSales = useCallback(async (q: string) => {
    setLoadingList(true);
    try {
      const res = await fetch(
        `/api/cashier/sales?search=${encodeURIComponent(q.trim())}`
      );
      const json = await res.json();
      if (res.ok) {
        setSales((json.sales as CashierSaleSummary[]) ?? []);
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSales(search);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, fetchSales]);

  async function loadSaleDetail(saleId: string) {
    setLoadingDetail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/cashier/sales/${encodeURIComponent(saleId)}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Chekni yuklashda xatolik");
        return;
      }
      const detail = json.sale as CashierSaleDetail;
      setSelectedSale(detail);
      const initMap: Record<string, number> = {};
      for (const item of detail.items) {
        initMap[item.id] = 0;
      }
      setReturnQtyMap(initMap);
      setReason("");
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setLoadingDetail(false);
    }
  }

  const totalRefund = selectedSale
    ? selectedSale.items.reduce((sum, item) => {
        const qty = returnQtyMap[item.id] ?? 0;
        return sum + qty * Number(item.unit_price);
      }, 0)
    : 0;

  async function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSale) return;

    const itemsToReturn = selectedSale.items
      .map((item) => ({
        sale_item_id: item.id,
        quantity: returnQtyMap[item.id] ?? 0,
      }))
      .filter((x) => x.quantity > 0);

    if (itemsToReturn.length === 0) {
      setError("Qaytarish uchun kamida bitta tovar sonini kiriting.");
      return;
    }

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/cashier/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          saleId: selectedSale.id,
          items: itemsToReturn,
          reason,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Qaytarishni saqlashda xatolik");
        return;
      }

      const refundAmt = Number(json.result?.total_refund ?? totalRefund);
      setNotice(
        `Qaytarish #${json.result?.return_number ?? ""} bajarildi! Qaytarilgan summa: ${formatUZS(refundAmt)}. Omborga qoldiq qo'shildi.`
      );
      await Promise.all([loadSaleDetail(selectedSale.id), fetchSales(search)]);
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReprintSelected() {
    if (!selectedSale) return;
    onReprintReceipt({
      storeName: STORE_NAME,
      branchName: selectedSale.branch_name,
      branchAddress: selectedSale.branch_address,
      branchPhone: selectedSale.branch_phone,
      receiptNumber: selectedSale.receipt_number,
      createdAt: selectedSale.created_at,
      cashierName: selectedSale.cashier_name,
      paymentMethod: selectedSale.payment_method,
      cashReceived: selectedSale.cash_received,
      changeAmount: selectedSale.change_amount,
      totalAmount: Number(selectedSale.total_amount),
      items: selectedSale.items.map((item) => ({
        productName: item.product_name,
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        lineTotal: Number(item.line_total),
      })),
    });
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Sarlavha */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="h-5 w-5 text-blue-600" />
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Qaytarish va oldingi cheklar
              </h3>
              <p className="text-xs text-slate-500">
                Faqat shu filialdagi sotuvlar ko&apos;rsatiladi. Qaytarish sotuv
                vaqtidagi narxda amalga oshiriladi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Kontent */}
        <div className="grid min-h-0 flex-1 md:grid-cols-12">
          {/* Chap: cheklar ro'yxati */}
          <div className="flex min-h-0 flex-col border-b border-slate-200 md:col-span-5 md:border-b-0 md:border-r">
            <div className="border-b border-slate-200 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Chek raqami bo'yicha qidirish..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-200 overflow-y-auto">
              {loadingList ? (
                <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                  Yuklanmoqda...
                </div>
              ) : sales.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Cheklar topilmadi.
                </div>
              ) : (
                sales.map((s) => {
                  const active = selectedSale?.id === s.id;
                  const statusMeta = STATUS_LABELS[s.status];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => loadSaleDetail(s.id)}
                      className={`w-full px-4 py-3 text-left transition ${
                        active ? "bg-blue-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          Chek #{s.receipt_number}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                        <span>{formatDateTimeUz(s.created_at)}</span>
                        <span className="font-semibold text-slate-800">
                          {formatUZS(s.total_amount)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* O'ng: chek tafsiloti va qaytarish */}
          <div className="flex min-h-0 flex-col overflow-y-auto p-5 md:col-span-7">
            {notice && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            {loadingDetail ? (
              <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
                Chek ma&apos;lumotlari yuklanmoqda...
              </div>
            ) : !selectedSale ? (
              <div className="flex flex-1 items-center justify-center text-center text-sm text-slate-500">
                Qaytarish yoki chekni qayta chiqarish uchun chap tarafdan chekni
                tanlang.
              </div>
            ) : (
              <form
                onSubmit={handleReturnSubmit}
                className="flex flex-1 flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div>
                      <p className="font-mono text-base font-bold text-slate-900">
                        Chek #{selectedSale.receipt_number}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTimeUz(selectedSale.created_at)} • Kassir:{" "}
                        {selectedSale.cashier_name} •{" "}
                        {selectedSale.payment_method === "cash"
                          ? "Naqd"
                          : "Karta"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleReprintSelected}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Chekni qayta chiqarish</span>
                    </button>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Tovar</th>
                          <th className="px-3 py-2.5 font-semibold">Narx</th>
                          <th className="px-3 py-2.5 font-semibold">
                            Sotildi / Qaytgan
                          </th>
                          <th className="px-3 py-2.5 font-semibold">
                            Qaytarish
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedSale.items.map((item) => {
                          const maxReturn = item.available_to_return;
                          const val = returnQtyMap[item.id] ?? 0;
                          return (
                            <tr key={item.id}>
                              <td className="px-3 py-2.5">
                                <p className="font-medium text-slate-900">
                                  {item.product_name}
                                </p>
                                <p className="font-mono text-xs text-slate-500">
                                  {item.barcode}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-slate-700">
                                {formatUZS(item.unit_price)}
                              </td>
                              <td className="px-3 py-2.5 text-xs text-slate-600">
                                <strong>{item.quantity}</strong> dona
                                {item.returned_quantity > 0 && (
                                  <span className="ml-1 text-red-600">
                                    (-{item.returned_quantity})
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                {maxReturn === 0 ? (
                                  <span className="text-xs text-slate-400">
                                    To&apos;liq qaytgan
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={String(val)}
                                      onChange={(e) => {
                                        const raw = e.target.value.replace(
                                          /[^\d]/g,
                                          ""
                                        );
                                        const num = raw ? Number(raw) : 0;
                                        setReturnQtyMap((prev) => ({
                                          ...prev,
                                          [item.id]: Math.min(num, maxReturn),
                                        }));
                                      }}
                                      className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm font-semibold outline-none focus:border-blue-600"
                                    />
                                    <span className="text-xs text-slate-500">
                                      / {maxReturn}
                                    </span>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Qaytarish sababi (ixtiyoriy)
                    </label>
                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Masalan: Mijozga mos kelmadi"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        Qaytariladigan summa:
                      </p>
                      <p className="text-xl font-extrabold text-slate-900">
                        {formatUZS(totalRefund)}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || totalRefund <= 0}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      {submitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      <span>Qaytarishni tasdiqlash</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
