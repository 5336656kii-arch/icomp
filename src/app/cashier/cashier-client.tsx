"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Barcode,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { useBarcodeScanner } from "@/hooks/use-barcode-scanner";
import { STORE_NAME } from "@/components/brand-logo";
import { BranchHeader } from "@/components/branch-header";
import { Receipt80mm, type ReceiptData } from "@/components/receipt-80mm";
import {
  hasSavedPrintMode,
  readPrinterPrefs,
  savePrinterPrefs,
  type PrinterPrefs,
} from "@/lib/printer-prefs";
import { formatNumber, formatUZS } from "@/lib/format";
import type { CashierProduct, PaymentMethod, Profile } from "@/types/database";
import { CatalogModal } from "./catalog-modal";
import { ReturnsModal } from "./returns-modal";

interface CartItem {
  product_id: string;
  name: string;
  barcode: string;
  selling_price: number;
  stock_quantity: number;
  quantity: number;
}

type BannerState =
  | { type: "error"; text: string }
  | { type: "warning"; text: string }
  | { type: "success"; text: string }
  | null;

export function CashierClient({ profile }: { profile: Profile }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [banner, setBanner] = useState<BannerState>(null);

  const [lookingUp, setLookingUp] = useState(false);
  const [selling, setSelling] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [returnsOpen, setReturnsOpen] = useState(false);

  const [lastReceipt, setLastReceipt] = useState<ReceiptData | null>(null);
  const [printingReceipt, setPrintingReceipt] = useState<ReceiptData | null>(
    null
  );
  const [printerPrefs, setPrinterPrefs] = useState<PrinterPrefs>({
    mode: "browser",
    printerName: null,
  });

  const printTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    const saved = readPrinterPrefs();

    fetch("/api/hardware/printers")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (!json) {
          setPrinterPrefs(saved);
          return;
        }
        const recommended = (json.recommendedPrinterName as string | null) ?? null;
        if (!hasSavedPrintMode() && recommended) {
          const next: PrinterPrefs = { mode: "direct", printerName: recommended };
          savePrinterPrefs(next);
          setPrinterPrefs(next);
        } else if (saved.mode === "direct" && !saved.printerName && recommended) {
          const next: PrinterPrefs = { mode: "direct", printerName: recommended };
          savePrinterPrefs(next);
          setPrinterPrefs(next);
        } else {
          setPrinterPrefs(saved);
        }
      })
      .catch(() => {
        if (active) setPrinterPrefs(saved);
      });

    return () => {
      active = false;
    };
  }, []);

  const addProductToCart = useCallback((product: CashierProduct) => {
    const stock = Number(product.stock_quantity ?? 0);
    if (stock <= 0) {
      setBanner({
        type: "warning",
        text: `Omborda qoldiq yo'q: "${product.name}" (0 dona)`,
      });
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product_id === product.id);
      if (idx >= 0) {
        const current = prev[idx];
        if (current.quantity + 1 > stock) {
          setBanner({
            type: "warning",
            text: `Omborda yetarli qoldiq yo'q: "${product.name}" (mavjud: ${stock} dona)`,
          });
          return prev;
        }
        const updated = [...prev];
        updated[idx] = {
          ...current,
          stock_quantity: stock,
          selling_price: Number(product.selling_price),
          quantity: current.quantity + 1,
        };
        setBanner(null);
        return updated;
      }

      setBanner(null);
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          barcode: product.barcode,
          selling_price: Number(product.selling_price),
          stock_quantity: stock,
          quantity: 1,
        },
      ];
    });
  }, []);

  const handleBarcodeScan = useCallback(
    async (code: string) => {
      setLookingUp(true);
      try {
        const res = await fetch(
          `/api/cashier/lookup?barcode=${encodeURIComponent(code)}`
        );
        const json = await res.json();
        if (!res.ok) {
          setBanner({
            type: "error",
            text: json.error ?? "Shtrix-kodni tekshirishda xatolik",
          });
          return;
        }

        if (!json.found || !json.product) {
          setBanner({
            type: "error",
            text: `Noma'lum shtrix-kod: "${code}". Bunday tovar topilmadi!`,
          });
          return;
        }

        addProductToCart(json.product as CashierProduct);
      } catch {
        setBanner({
          type: "error",
          text: "Server bilan bog'lanishda xatolik",
        });
      } finally {
        setLookingUp(false);
      }
    },
    [addProductToCart]
  );

  const { scanInputProps, isFocused, focusScanInput } = useBarcodeScanner({
    enabled: !catalogOpen && !returnsOpen,
    onScan: handleBarcodeScan,
  });

  const triggerPrintReceipt = useCallback(
    async (receipt: ReceiptData, savedSaleNotice?: string) => {
      setPrintingReceipt(receipt);

      const prefs = readPrinterPrefs();
      const activeMode = prefs.mode === "direct" || printerPrefs.mode === "direct" ? "direct" : "browser";
      const activePrinter = prefs.printerName ?? printerPrefs.printerName;

      if (activeMode === "direct") {
        try {
          const res = await fetch("/api/hardware/print-direct", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              printerName: activePrinter,
              receipt,
            }),
          });
          const json = await res.json();
          if (!res.ok) {
            setBanner({
              type: "warning",
              text: savedSaleNotice
                ? `${savedSaleNotice} Lekin printer xatosi: ${json.error ?? "chop etilmadi"} — "Chekni qayta chiqarish" tugmasini bosing.`
                : `Printer xatosi: ${json.error ?? "chop etilmadi"}`,
            });
          } else if (savedSaleNotice) {
            setBanner({
              type: "success",
              text: `${savedSaleNotice} Chek "${json.printerName}" ga yuborildi.`,
            });
          } else {
            setBanner({
              type: "success",
              text: `Chek #${receipt.receiptNumber} "${json.printerName}" printeriga chiqarildi.`,
            });
          }
        } catch {
          setBanner({
            type: "warning",
            text: savedSaleNotice
              ? `${savedSaleNotice} Ammo printerga yuborishda xatolik yuz berdi — "Chekni qayta chiqarish" ni bosing.`
              : "Printerga yuborishda xatolik yuz berdi.",
          });
        } finally {
          focusScanInput();
        }
        return;
      }

      if (printTimerRef.current) {
        clearTimeout(printTimerRef.current);
      }

      printTimerRef.current = setTimeout(() => {
        try {
          window.print();
          if (savedSaleNotice) {
            setBanner({ type: "success", text: savedSaleNotice });
          }
        } catch {
          setBanner({
            type: "warning",
            text: savedSaleNotice
              ? `${savedSaleNotice} Ammo chek chop etishda xatolik yuz berdi — "Chekni qayta chiqarish" tugmasini bosing.`
              : "Chekni chop etishda xatolik yuz berdi. Printer ulanishini tekshiring.",
          });
        } finally {
          focusScanInput();
        }
      }, 90);
    },
    [focusScanInput, printerPrefs]
  );

  function updateItemQuantity(productId: string, nextQtyRaw: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product_id !== productId) return item;
          if (nextQtyRaw <= 0) return null;
          if (nextQtyRaw > item.stock_quantity) {
            setBanner({
              type: "warning",
              text: `"${item.name}" uchun maksimal qoldiq: ${item.stock_quantity} dona`,
            });
            return { ...item, quantity: item.stock_quantity };
          }
          setBanner(null);
          return { ...item, quantity: nextQtyRaw };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }

  function removeItem(productId: string) {
    setCart((prev) => prev.filter((item) => item.product_id !== productId));
    focusScanInput();
  }

  const totalAmount = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + item.selling_price * item.quantity,
        0
      ),
    [cart]
  );

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cashReceivedNum = cashReceived ? Number(cashReceived) : 0;
  const changeAmount =
    paymentMethod === "cash" ? cashReceivedNum - totalAmount : 0;

  const canCompleteSale =
    cart.length > 0 &&
    !selling &&
    (paymentMethod === "card" || cashReceivedNum >= totalAmount);

  async function handleSell() {
    if (!canCompleteSale) {
      if (paymentMethod === "cash" && cashReceivedNum < totalAmount) {
        setBanner({
          type: "warning",
          text: "Olingan naqd pul jami summadan kam.",
        });
      }
      return;
    }

    setSelling(true);
    setBanner(null);

    try {
      const res = await fetch("/api/cashier/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          cashReceived: paymentMethod === "cash" ? cashReceivedNum : null,
          items: cart.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
          })),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: json.error ?? "Sotuvni saqlashda xatolik",
        });
        focusScanInput();
        return;
      }

      const s = json.sale;
      const receipt: ReceiptData = {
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
      };

      // Sotuv bazada saqlandi: savatni darhol tozalaymiz, shunda qayta bosilib ikki marta sotilmaydi
      setCart([]);
      setCashReceived("");
      setLastReceipt(receipt);

      triggerPrintReceipt(
        receipt,
        `Sotuv #${receipt.receiptNumber} saqlandi (${formatUZS(
          receipt.totalAmount
        )}).`
      );
    } catch {
      setBanner({
        type: "error",
        text: "Server bilan bog'lanishda xatolik. Internetni tekshiring.",
      });
      focusScanInput();
    } finally {
      setSelling(false);
    }
  }

  const activeReceiptForPrint = printingReceipt ?? lastReceipt;

  return (
    <>
      <div className="no-print flex min-h-screen flex-col bg-slate-50 lg:h-screen lg:overflow-hidden">
        {/* Ixcham yuqori panel (1366x768 uchun mos) */}
        <BranchHeader
          profile={profile}
          active="cashier"
          printerMode={printerPrefs.mode}
          printerName={printerPrefs.printerName}
          extraActions={
            <button
              type="button"
              onClick={() => setReturnsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
            >
              <RotateCcw className="h-4 w-4 text-blue-600" />
              <span>Qaytarish</span>
            </button>
          }
        />

        {/* Asosiy kassa maydoni */}
        <main className="mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 gap-3 p-3 lg:grid-cols-12 lg:overflow-hidden">
          {/* Chap ustun: Katta skaner maydoni + Savat jadvali */}
          <div className="flex min-h-0 flex-col gap-3 lg:col-span-8">
            {/* Katta shtrix-kod skaner maydoni */}
            <div className="shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Shtrix-kod skaner
                  </span>
                  {isFocused ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Fokusda
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={focusScanInput}
                      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      Fokusni qaytarish
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Search className="h-3.5 w-3.5 text-blue-600" />
                    <span>Katalogdan qo&apos;shish</span>
                  </button>

                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCart([]);
                        setBanner(null);
                        focusScanInput();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Savatni tozalash</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <Barcode className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-blue-600" />
                <input
                  {...scanInputProps}
                  type="text"
                  placeholder="Tovarni skaner qiling yoki shtrix-kodni yozib Enter bosing..."
                  className="h-12 w-full rounded-xl border-2 border-blue-600 bg-blue-50/20 pl-12 pr-10 font-mono text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-100"
                />
                {lookingUp && (
                  <Loader2 className="absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-blue-600" />
                )}
              </div>

              {banner && (
                <div
                  className={`mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium ${
                    banner.type === "error"
                      ? "border-red-200 bg-red-50 text-red-700"
                      : banner.type === "warning"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {banner.type === "success" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{banner.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBanner(null);
                      focusScanInput();
                    }}
                    className="shrink-0 opacity-70 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Savat jadvali */}
            <div className="flex min-h-[260px] flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-blue-600" />
                  <h2 className="text-sm font-bold text-slate-900">Savat</h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {cart.length} xil tovar • {totalItemsCount} dona
                </span>
              </div>

              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="w-10 px-3 py-2.5 font-semibold">№</th>
                      <th className="px-3 py-2.5 font-semibold">Tovar</th>
                      <th className="px-3 py-2.5 font-semibold">Narxi</th>
                      <th className="px-3 py-2.5 font-semibold">Soni</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Summa
                      </th>
                      <th className="w-12 px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {cart.map((item, idx) => (
                      <tr key={item.product_id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono">{item.barcode}</span> •
                            Qoldiq: {item.stock_quantity} dona
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                          {formatUZS(item.selling_price)}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateItemQuantity(
                                  item.product_id,
                                  item.quantity - 1
                                );
                                focusScanInput();
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                              aria-label="Kamaytirish"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>

                            <input
                              type="text"
                              inputMode="numeric"
                              value={String(item.quantity)}
                              onChange={(e) => {
                                const raw = e.target.value.replace(
                                  /[^\d]/g,
                                  ""
                                );
                                if (raw === "") {
                                  // Bo'sh qolganda vaqtincha 1 ga tushirmasdan foydalanuvchi yozishini kutamiz
                                  setCart((prev) =>
                                    prev.map((row) =>
                                      row.product_id === item.product_id
                                        ? { ...row, quantity: 0 }
                                        : row
                                    )
                                  );
                                  return;
                                }
                                updateItemQuantity(
                                  item.product_id,
                                  Number(raw)
                                );
                              }}
                              onBlur={() => {
                                if (item.quantity <= 0) {
                                  updateItemQuantity(item.product_id, 1);
                                }
                              }}
                              className="w-12 text-center text-sm font-bold text-slate-900 outline-none"
                            />

                            <button
                              type="button"
                              onClick={() => {
                                updateItemQuantity(
                                  item.product_id,
                                  item.quantity + 1
                                );
                                focusScanInput();
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                              aria-label="Ko'paytirish"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold text-slate-900">
                          {formatUZS(item.selling_price * item.quantity)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeItem(item.product_id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label="O'chirish"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}

                    {cart.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-14 text-center text-slate-400"
                        >
                          Savat bo&apos;sh. Tovarni shtrix-kod skaner orqali
                          qo&apos;shing yoki &quot;Katalogdan qo&apos;shish&quot;
                          tugmasini bosing.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* O'ng ustun: Katta Jami summa + To'lov + Sotish */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-4">
            <div className="space-y-3">
              {/* Juda katta Jami summa */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <span>Jami to&apos;lov</span>
                  <span>{totalItemsCount} dona</span>
                </div>
                <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-slate-900 xl:text-4xl">
                  {formatUZS(totalAmount)}
                </p>
              </div>

              {/* To'lov turi */}
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  To&apos;lov turi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod("cash");
                      focusScanInput();
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition ${
                      paymentMethod === "cash"
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Banknote className="h-4 w-4" />
                    <span>Naqd</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethod("card");
                      focusScanInput();
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold transition ${
                      paymentMethod === "card"
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>Karta</span>
                  </button>
                </div>
              </div>

              {/* Naqd pul va Qaytim */}
              {paymentMethod === "cash" && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cash-received"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Olingan naqd (so&apos;m)
                    </label>
                    {totalAmount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCashReceived(String(Math.round(totalAmount)));
                          focusScanInput();
                        }}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Aniq summa
                      </button>
                    )}
                  </div>

                  <input
                    id="cash-received"
                    type="text"
                    inputMode="numeric"
                    value={cashReceived ? formatNumber(cashReceived) : ""}
                    onChange={(e) =>
                      setCashReceived(e.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder="0"
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-lg font-bold text-slate-900 outline-none focus:border-blue-600"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {[50000, 100000, 200000].map((addVal) => (
                      <button
                        key={addVal}
                        type="button"
                        onClick={() => {
                          setCashReceived(String(cashReceivedNum + addVal));
                          focusScanInput();
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        +{formatNumber(addVal)}
                      </button>
                    ))}
                    {cashReceived && (
                      <button
                        type="button"
                        onClick={() => {
                          setCashReceived("");
                          focusScanInput();
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                      >
                        0
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Qaytim:
                    </span>
                    {cart.length === 0 ? (
                      <span className="text-lg font-bold text-slate-400">
                        0 so&apos;m
                      </span>
                    ) : changeAmount >= 0 ? (
                      <span className="text-xl font-extrabold text-blue-700">
                        {formatUZS(changeAmount)}
                      </span>
                    ) : (
                      <span className="text-sm font-bold text-red-600">
                        Yetmayapti: {formatUZS(Math.abs(changeAmount))}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Katta Sotish va Chekni qayta chiqarish tugmalari */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={!canCompleteSale}
                onClick={handleSell}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-lg font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                {selling ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Saqlanmoqda...</span>
                  </>
                ) : (
                  <span>Sotish</span>
                )}
              </button>

              {lastReceipt && (
                <button
                  type="button"
                  onClick={() => triggerPrintReceipt(lastReceipt)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4 text-blue-600" />
                  <span>
                    Chekni qayta chiqarish (#{lastReceipt.receiptNumber})
                  </span>
                </button>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Katalog va Qaytarish modallari */}
      <CatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        onSelectProduct={addProductToCart}
      />

      <ReturnsModal
        open={returnsOpen}
        onClose={() => setReturnsOpen(false)}
        onReprintReceipt={(receipt) => triggerPrintReceipt(receipt)}
      />

      {/* Faqat chop etish vaqtida ko'rinadigan 80mm chek */}
      {activeReceiptForPrint && (
        <div className="print-only hidden">
          <Receipt80mm receipt={activeReceiptForPrint} />
        </div>
      )}
    </>
  );
}
